import { Router } from 'express';
import { z } from 'zod';
import { can, requires, type CurrentUser } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where, type Db } from '../lib/db.js';
import { conflict, forbidden, invalid, notFound } from '../lib/errors.js';
import { adminIds, log, notify } from '../lib/events.js';
import { frDate, frKg } from '../lib/labels.js';
import { futureOrToday, id, kgOrZero, optText, pageQuery, paired, pastOrToday, position, text } from '../lib/validate.js';

export const collections = Router();

/**
 * Transitions autorisées. COLLECTEE n'est accessible que par la confirmation de collecte,
 * et PLANIFIEE que par l'affectation d'un agent.
 */
const NEXT: Record<string, string[]> = {
  EN_ATTENTE: ['ACCEPTEE', 'PLANIFIEE', 'REFUSEE', 'ANNULEE'],
  ACCEPTEE: ['PLANIFIEE', 'REFUSEE', 'ANNULEE'],
  PLANIFIEE: ['PLANIFIEE', 'EN_COURS', 'ANNULEE'],
  EN_COURS: ['COLLECTEE', 'ANNULEE'],
  COLLECTEE: [], ANNULEE: [], REFUSEE: [],
};
function assertNext(from: string, to: string) {
  if (!NEXT[from].includes(to)) throw conflict("Ce changement de statut n'est pas autorisé.", 'TRANSITION_INVALIDE');
}

const select = `SELECT r.id, r.latitude, r.longitude, r.requester_id, u.full_name AS requester_name, u.phone AS requester_phone, u.user_type, r.address, r.preferred_date, r.notes, r.status, r.closing_reason, r.created_at, r.updated_at,
  a.collector_id, cu.full_name AS collector_name, a.centre_id, c.name AS centre_name, a.scheduled_on, cf.collected_on,
  (SELECT count(*) FROM collection_request_items i WHERE i.request_id=r.id) AS declarations_count,
  (SELECT sum(d.estimated_kg) FROM collection_request_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE i.request_id=r.id) AS estimated_kg,
  (SELECT sum(ci.collected_kg) FROM collection_confirmation_items ci WHERE ci.confirmation_id=cf.id) AS collected_kg
  FROM collection_requests r JOIN users u ON u.id=r.requester_id
  LEFT JOIN collection_assignments a ON a.request_id=r.id AND a.is_current
  LEFT JOIN users cu ON cu.id=a.collector_id LEFT JOIN composting_centres c ON c.id=a.centre_id
  LEFT JOIN collection_confirmations cf ON cf.request_id=r.id`;

/** Limite la visibilité : tout pour l'administrateur, sinon ses demandes, ses collectes ou celles de son centre. */
function scope(w: Where, user: CurrentUser) {
  if (!can(user, 'collections.manage')) w.add('(r.requester_id = ? OR a.collector_id = ? OR c.manager_id = ?)', user.id, user.id, user.id);
  return w;
}
async function detail(rid: number, user: CurrentUser) {
  const w = scope(new Where().add('r.id = ?', rid), user);
  const r = await one(pool, `${select} ${w.sql}`, w.params);
  if (!r) throw notFound('Demande de collecte');
  const [items, history, confirmation] = await Promise.all([
    many(pool, `SELECT d.id, k.label AS category_label, d.estimated_kg, d.description, d.extra_info, ci.id AS confirmation_item_id, ci.collected_kg,
      EXISTS (SELECT 1 FROM declaration_photos p WHERE p.declaration_id=d.id) AS has_photo
      FROM collection_request_items i JOIN waste_declarations d ON d.id=i.declaration_id JOIN waste_categories k ON k.id=d.category_id
      LEFT JOIN collection_confirmation_items ci ON ci.declaration_id=d.id AND ci.confirmation_id=(SELECT id FROM collection_confirmations WHERE request_id=$1)
      WHERE i.request_id=$1 ORDER BY d.id`, [rid]),
    many(pool, 'SELECT h.id, h.status, h.comment, h.created_at, u.full_name AS user_name FROM collection_status_history h JOIN users u ON u.id=h.user_id WHERE h.request_id=$1 ORDER BY h.id', [rid]),
    one(pool, `SELECT f.id, f.collected_on, f.notes, f.created_at, u.full_name AS confirmed_by_name FROM collection_confirmations f JOIN users u ON u.id=f.confirmed_by WHERE f.request_id=$1`, [rid]),
  ]);
  return { ...r, items, history, confirmation: confirmation ?? null };
}
async function lock(db: Db, rid: number) {
  const r = await one(db, 'SELECT * FROM collection_requests WHERE id=$1 FOR UPDATE', [rid]);
  if (!r) throw notFound('Demande de collecte');
  return r;
}
const current = (db: Db, rid: number) => one(db, 'SELECT * FROM collection_assignments WHERE request_id=$1 AND is_current', [rid]);
async function setStatus(db: Db, rid: number, status: string, userId: number, comment = '') {
  await db.query('UPDATE collection_requests SET status=$2,updated_at=now() WHERE id=$1', [rid, status]);
  await db.query('INSERT INTO collection_status_history (request_id,status,comment,user_id) VALUES ($1,$2,$3,$4)', [rid, status, comment, userId]);
  await log(db, userId, `COLLECTE_${status}`, 'collection', rid, comment ? { commentaire: comment } : {});
}

collections.get('/', requires('declarations.create', 'collections.manage', 'collections.perform', 'batches.manage'), async (req, res) => {
  const q = pageQuery.extend({ status: z.string().optional(), centre: id.optional(), collector: id.optional(), type: z.string().optional(), open: z.literal('true').optional() }).parse(req.query);
  const w = scope(new Where(), req.user).search(q.q, ['u.full_name', 'r.address', 'cu.full_name', "('COL-' || lpad(r.id::text, 5, '0'))"])
    .add('r.status = ?', q.status).add('a.centre_id = ?', q.centre).add('a.collector_id = ?', q.collector).add('u.user_type = ?', q.type)
    .add('r.created_at::date >= ?::date', q.from).add('r.created_at::date <= ?::date', q.to);
  if (q.open) w.add('r.status = ANY(?)', ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS']);
  res.json(await paginate(pool, select, w, 'created_at DESC, id DESC', q.page, q.size));
});

collections.post('/', requires('declarations.create'), async (req, res) => {
  const b = z.object({
    declaration_ids: z.array(id).min(1, 'Sélectionnez au moins une déclaration.').max(50).transform((a) => [...new Set(a)]),
    address: text('Adresse de collecte', 300, 3), preferred_date: futureOrToday, notes: optText(1000), ...position,
  }).refine(paired, 'Position incomplète.').parse(req.body);
  const rid = await tx(async (db) => {
    const ds = await many(db, 'SELECT id,status,estimated_kg FROM waste_declarations WHERE id=ANY($1) AND user_id=$2 ORDER BY id FOR UPDATE', [b.declaration_ids, req.user.id]);
    if (ds.length !== b.declaration_ids.length) throw invalid('declaration_ids', 'Une déclaration sélectionnée est introuvable.');
    if (ds.some((d) => !['SOUMISE', 'VALIDEE'].includes(d.status))) throw conflict('Une déclaration sélectionnée est déjà en collecte ou n’est plus disponible.', 'STATUT_INVALIDE');
    const r = await one(db, 'INSERT INTO collection_requests (requester_id,address,preferred_date,notes,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [req.user.id, b.address, b.preferred_date, b.notes, b.latitude, b.longitude]);
    await db.query('INSERT INTO collection_request_items (request_id,declaration_id) SELECT $1, unnest($2::int[])', [r.id, b.declaration_ids]);
    await db.query("UPDATE waste_declarations SET status='EN_COLLECTE',updated_at=now() WHERE id=ANY($1)", [b.declaration_ids]);
    await setStatus(db, r.id, 'EN_ATTENTE', req.user.id);
    const total = ds.reduce((s, d) => s + d.estimated_kg, 0);
    await notify(db, await adminIds(db), 'COLLECTE', 'Nouvelle demande de collecte', `${req.user.full_name} demande la collecte de ${frKg(total)} estimés.`, 'collection', r.id);
    return r.id;
  });
  res.status(201).json(await detail(rid, req.user));
});

collections.get('/:id', async (req, res) => { res.json(await detail(id.parse(req.params.id), req.user)); });

/** L'administrateur ou l'agent affecté place la demande sur la carte quand le producteur n'a pas donné sa position. */
collections.post('/:id/position', requires('collections.manage', 'collections.perform'), async (req, res) => {
  const rid = id.parse(req.params.id); const b = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).parse(req.body);
  await tx(async (db) => {
    await lock(db, rid); if (!can(req.user, 'collections.manage')) await assertOperator(db, rid, req.user);
    await db.query('UPDATE collection_requests SET latitude=$2,longitude=$3,updated_at=now() WHERE id=$1', [rid, b.latitude, b.longitude]);
    await log(db, req.user.id, 'COLLECTE_POSITION', 'collection', rid);
  });
  res.json(await detail(rid, req.user));
});

collections.post('/:id/accept', requires('collections.manage'), async (req, res) => {
  const rid = id.parse(req.params.id);
  await tx(async (db) => {
    const r = await lock(db, rid); assertNext(r.status, 'ACCEPTEE');
    await setStatus(db, rid, 'ACCEPTEE', req.user.id);
    await notify(db, [r.requester_id], 'COLLECTE', 'Demande acceptée', 'Votre demande de collecte est acceptée. Une date vous sera communiquée.', 'collection', rid);
  });
  res.json(await detail(rid, req.user));
});

collections.post('/:id/assign', requires('collections.manage'), async (req, res) => {
  const rid = id.parse(req.params.id);
  const b = z.object({ collector_id: id, centre_id: id, scheduled_on: futureOrToday }).parse(req.body);
  await tx(async (db) => {
    const r = await lock(db, rid); assertNext(r.status, 'PLANIFIEE');
    const agent = await one(db, "SELECT full_name FROM users WHERE id=$1 AND role_code='COLLECTEUR' AND is_active", [b.collector_id]);
    if (!agent) throw invalid('collector_id', 'Choisissez un agent de collecte actif.');
    if (!(await one(db, "SELECT 1 FROM composting_centres WHERE id=$1 AND status='ACTIF'", [b.centre_id]))) throw invalid('centre_id', 'Choisissez un centre de compostage actif.');
    const old = await current(db, rid);
    if (r.status === 'EN_ATTENTE') await setStatus(db, rid, 'ACCEPTEE', req.user.id);
    await db.query('UPDATE collection_assignments SET is_current=false WHERE request_id=$1 AND is_current', [rid]);
    await db.query('INSERT INTO collection_assignments (request_id,collector_id,centre_id,scheduled_on,assigned_by) VALUES ($1,$2,$3,$4,$5)', [rid, b.collector_id, b.centre_id, b.scheduled_on, req.user.id]);
    await setStatus(db, rid, 'PLANIFIEE', req.user.id, `Collecte prévue le ${frDate(b.scheduled_on)}, agent : ${agent.full_name}`);
    await notify(db, [r.requester_id], 'COLLECTE', 'Collecte planifiée', `Votre collecte est prévue le ${frDate(b.scheduled_on)}.`, 'collection', rid);
    await notify(db, [b.collector_id], 'COLLECTE', 'Nouvelle collecte à effectuer', `Collecte prévue le ${frDate(b.scheduled_on)} : ${r.address}.`, 'collection', rid);
    if (old && old.collector_id !== b.collector_id) await notify(db, [old.collector_id], 'COLLECTE', 'Collecte réaffectée', 'Une collecte qui vous était confiée a été attribuée à un autre agent.', 'collection', rid);
  });
  res.json(await detail(rid, req.user));
});

/** Seul l'agent affecté ou un administrateur peut agir sur la collecte. */
async function assertOperator(db: Db, rid: number, user: CurrentUser) {
  const a = await current(db, rid);
  if (!a) throw conflict("Aucun agent n'est affecté à cette collecte.", 'TRANSITION_INVALIDE');
  if (a.collector_id !== user.id && !can(user, 'collections.manage')) throw forbidden("Cette collecte n'est pas affectée à votre compte.");
  return a;
}

collections.post('/:id/start', requires('collections.manage', 'collections.perform'), async (req, res) => {
  const rid = id.parse(req.params.id);
  await tx(async (db) => {
    const r = await lock(db, rid); await assertOperator(db, rid, req.user); assertNext(r.status, 'EN_COURS');
    await setStatus(db, rid, 'EN_COURS', req.user.id);
    await notify(db, [r.requester_id], 'COLLECTE', 'Collecte en cours', "L'agent de collecte a commencé votre collecte.", 'collection', rid);
  });
  res.json(await detail(rid, req.user));
});

collections.post('/:id/confirm', requires('collections.manage', 'collections.perform'), async (req, res) => {
  const rid = id.parse(req.params.id);
  const b = z.object({
    collected_on: pastOrToday, notes: optText(1000), client_ref: z.uuid().optional(),
    items: z.array(z.object({ declaration_id: id, collected_kg: kgOrZero('Quantité collectée') })).min(1).max(50),
  }).parse(req.body);
  await tx(async (db) => {
    const r = await lock(db, rid); const a = await assertOperator(db, rid, req.user);
    // Envoi répété après une coupure de réseau : la confirmation existe déjà, rien n'est ajouté.
    if (b.client_ref && await one(db, 'SELECT 1 FROM collection_confirmations WHERE request_id=$1 AND client_ref=$2', [rid, b.client_ref])) return;
    // Hors connexion, l'agent n'a pas pu signaler le début de la collecte.
    if (b.client_ref && r.status === 'PLANIFIEE') { await setStatus(db, rid, 'EN_COURS', req.user.id); r.status = 'EN_COURS'; }
    if (r.status === 'COLLECTEE') throw conflict('Cette collecte a déjà été confirmée.', 'DEJA_CONFIRMEE');
    assertNext(r.status, 'COLLECTEE');
    if (b.collected_on < String((await one(db, 'SELECT created_at::date AS d FROM collection_requests WHERE id=$1', [rid])).d)) throw invalid('collected_on', 'La date de collecte ne peut pas précéder la demande.');
    const expected = (await many(db, 'SELECT declaration_id FROM collection_request_items WHERE request_id=$1', [rid])).map((x) => x.declaration_id).sort();
    const got = b.items.map((x) => x.declaration_id).sort();
    if (expected.length !== got.length || expected.some((v, i) => v !== got[i])) throw invalid('items', 'Indiquez la quantité collectée pour chaque déclaration de la demande.');
    const total = Math.round(b.items.reduce((s, x) => s + x.collected_kg, 0) * 100) / 100;
    if (total <= 0) throw invalid('items', 'La quantité totale collectée doit être supérieure à 0.');
    const c = await one(db, 'INSERT INTO collection_confirmations (request_id,centre_id,collector_id,confirmed_by,collected_on,notes,client_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [rid, a.centre_id, a.collector_id, req.user.id, b.collected_on, b.notes, b.client_ref ?? null]);
    for (const it of b.items) await db.query('INSERT INTO collection_confirmation_items (confirmation_id,declaration_id,collected_kg) VALUES ($1,$2,$3)', [c.id, it.declaration_id, it.collected_kg]);
    await db.query("UPDATE waste_declarations SET status='COLLECTEE',updated_at=now() WHERE id=ANY($1)", [expected]);
    await setStatus(db, rid, 'COLLECTEE', req.user.id, `${frKg(total)} collectés`);
    await notify(db, [r.requester_id], 'COLLECTE', 'Collecte terminée', `${frKg(total)} de déchets organiques ont été collectés. Merci pour votre contribution.`, 'collection', rid);
    const manager = await one(db, 'SELECT manager_id FROM composting_centres WHERE id=$1', [a.centre_id]);
    if (manager?.manager_id) await notify(db, [manager.manager_id], 'COLLECTE', 'Déchets reçus au centre', `${frKg(total)} sont disponibles pour un lot de compost.`, 'collection', rid);
  });
  res.json(await detail(rid, req.user));
});

async function close(req: any, status: 'ANNULEE' | 'REFUSEE') {
  const rid = id.parse(req.params.id);
  const { reason } = z.object({ reason: optText(500) }).parse(req.body ?? {});
  const admin = can(req.user, 'collections.manage');
  if (admin && !reason) throw invalid('reason', 'Indiquez le motif.');
  await tx(async (db) => {
    const r = await lock(db, rid);
    if (!admin && r.requester_id !== req.user.id) throw notFound('Demande de collecte');
    if (!admin && r.status === 'EN_COURS') throw conflict('La collecte a commencé : elle ne peut plus être annulée.', 'TRANSITION_INVALIDE');
    assertNext(r.status, status);
    const a = await current(db, rid);
    await db.query('UPDATE collection_requests SET closing_reason=$2 WHERE id=$1', [rid, reason || null]);
    // Les déclarations redeviennent disponibles pour une autre demande.
    await db.query("UPDATE waste_declarations SET status=CASE WHEN reviewed_at IS NOT NULL THEN 'VALIDEE' ELSE 'SOUMISE' END,updated_at=now() WHERE id IN (SELECT declaration_id FROM collection_request_items WHERE request_id=$1 AND is_active)", [rid]);
    await db.query('UPDATE collection_request_items SET is_active=false WHERE request_id=$1', [rid]);
    await setStatus(db, rid, status, req.user.id, reason);
    const label = status === 'ANNULEE' ? 'annulée' : 'refusée';
    if (admin) await notify(db, [r.requester_id], 'COLLECTE', `Demande ${label}`, `Votre demande de collecte a été ${label}. Motif : ${reason}`, 'collection', rid);
    else await notify(db, await adminIds(db), 'COLLECTE', 'Demande annulée', `${req.user.full_name} a annulé sa demande de collecte.`, 'collection', rid);
    if (a) await notify(db, [a.collector_id], 'COLLECTE', 'Collecte annulée', `La collecte prévue le ${frDate(a.scheduled_on)} est annulée.`, 'collection', rid);
  });
  return detail(rid, req.user);
}
collections.post('/:id/cancel', requires('declarations.create', 'collections.manage'), async (req, res) => { res.json(await close(req, 'ANNULEE')); });
collections.post('/:id/refuse', requires('collections.manage'), async (req, res) => { res.json(await close(req, 'REFUSEE')); });
