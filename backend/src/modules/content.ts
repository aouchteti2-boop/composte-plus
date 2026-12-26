import { Router } from 'express';
import { z } from 'zod';
import { can, requires } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where } from '../lib/db.js';
import { notFound } from '../lib/errors.js';
import { log, notify } from '../lib/events.js';
import { id, pageQuery, text } from '../lib/validate.js';

export const articles = Router();
export const notifications = Router();
export const logs = Router();

const body = z.object({
  title: text('Titre', 150, 3), section: z.enum(['DEFINITION', 'COMPOSTABLES', 'TRI', 'PRINCIPES', 'BONNES_PRATIQUES', 'ERREURS', 'BENEFICES'], { error: 'Rubrique invalide.' }),
  summary: text('Résumé', 300, 3), content: text('Contenu', 20000, 10), is_published: z.boolean().default(false),
});
articles.get('/', async (req, res) => {
  const all = can(req.user, 'content.manage');
  res.json(await many(pool, `SELECT a.id,a.title,a.section,a.summary,a.is_published,a.created_at,a.updated_at
    ${all ? ', (SELECT count(*) FROM article_views v WHERE v.article_id=a.id) AS views, (SELECT count(DISTINCT user_id) FROM article_views v WHERE v.article_id=a.id) AS readers' : ''}
    FROM articles a ${all ? '' : 'WHERE a.is_published'} ORDER BY array_position(ARRAY['DEFINITION','COMPOSTABLES','TRI','PRINCIPES','BONNES_PRATIQUES','ERREURS','BENEFICES'], a.section), a.id`));
});
articles.get('/:id', async (req, res) => {
  const admin = can(req.user, 'content.manage');
  const a = await one(pool, `SELECT * FROM articles WHERE id=$1 ${admin ? '' : 'AND is_published'}`, [id.parse(req.params.id)]);
  if (!a) throw notFound('Article');
  // Les relectures par l'équipe éditoriale ne comptent pas comme des consultations.
  if (!admin) await pool.query('INSERT INTO article_views (article_id,user_id) VALUES ($1,$2)', [a.id, req.user.id]);
  res.json(a);
});
articles.post('/', requires('content.manage'), async (req, res) => {
  const b = body.parse(req.body);
  res.status(201).json(await tx(async (db) => {
    const a = await one(db, 'INSERT INTO articles (title,section,summary,content,is_published,author_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [b.title, b.section, b.summary, b.content, b.is_published, req.user.id]);
    await log(db, req.user.id, 'ARTICLE_CREE', 'article', a.id, { titre: b.title });
    return a;
  }));
});
articles.put('/:id', requires('content.manage'), async (req, res) => {
  const aid = id.parse(req.params.id); const b = body.parse(req.body);
  res.json(await tx(async (db) => {
    const a = await one(db, 'UPDATE articles SET title=$2,section=$3,summary=$4,content=$5,is_published=$6,updated_at=now() WHERE id=$1 RETURNING *', [aid, b.title, b.section, b.summary, b.content, b.is_published]);
    if (!a) throw notFound('Article');
    await log(db, req.user.id, 'ARTICLE_MODIFIE', 'article', aid, { titre: b.title, publie: b.is_published });
    return a;
  }));
});
articles.delete('/:id', requires('content.manage'), async (req, res) => {
  const aid = id.parse(req.params.id);
  await tx(async (db) => {
    const a = await one(db, 'DELETE FROM articles WHERE id=$1 RETURNING title', [aid]);
    if (!a) throw notFound('Article');
    await log(db, req.user.id, 'ARTICLE_SUPPRIME', 'article', aid, { titre: a.title });
  });
  res.status(204).end();
});

// ---------- Notifications ----------
notifications.get('/', async (req, res) => {
  const q = pageQuery.parse(req.query);
  const list = await paginate(pool, 'SELECT n.id,n.type,n.title,n.message,n.entity_type,n.entity_id,n.read_at,n.created_at FROM notifications n', new Where().add('n.user_id = ?', req.user.id), 'created_at DESC, id DESC', q.page, q.size);
  res.json({ ...list, unread: (await one(pool, 'SELECT count(*) AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL', [req.user.id]))!.n });
});
notifications.post('/read', async (req, res) => {
  const b = z.object({ ids: z.array(id).max(200).optional() }).parse(req.body ?? {});
  await pool.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL AND ($2::int[] IS NULL OR id=ANY($2))', [req.user.id, b.ids ?? null]);
  res.status(204).end();
});
notifications.post('/announce', requires('content.manage'), async (req, res) => {
  const b = z.object({ title: text('Titre', 120, 3), message: text('Message', 1000, 3), role: z.enum(['TOUS', 'COLLECTEUR', 'GESTIONNAIRE', 'PRODUCTEUR', 'BENEFICIAIRE']) }).parse(req.body);
  const n = await tx(async (db) => {
    const ids = (await many(db, "SELECT id FROM users WHERE is_active AND ($1='TOUS' OR role_code=$1)", [b.role])).map((u) => u.id);
    await notify(db, ids, 'ANNONCE', b.title, b.message);
    await log(db, req.user.id, 'ANNONCE_ENVOYEE', 'announcement', null, { titre: b.title, destinataires: ids.length });
    return ids.length;
  });
  res.status(201).json({ recipients: n });
});

// ---------- Journal ----------
logs.get('/', requires('logs.view'), async (req, res) => {
  const q = pageQuery.parse(req.query);
  const w = new Where().search(q.q, ['u.full_name', 'l.action', 'l.entity_type']).add('l.created_at::date >= ?::date', q.from).add('l.created_at::date <= ?::date', q.to);
  res.json(await paginate(pool, 'SELECT l.id,l.action,l.entity_type,l.entity_id,l.details,l.created_at,u.full_name AS user_name FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id', w, 'created_at DESC, id DESC', q.page, q.size));
});
