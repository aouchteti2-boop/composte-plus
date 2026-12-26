import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { can, requires, type CurrentUser } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where, type Db } from '../lib/db.js';
import { AppError, conflict, forbidden, invalid, notFound } from '../lib/errors.js';
import { log, notify } from '../lib/events.js';
import { frKg } from '../lib/labels.js';
import { futureOrToday, id, kg, optText, pageQuery, text } from '../lib/validate.js';

export const declarations = Router();

const select = `SELECT d.id, d.user_id, d.category_id, c.label AS category_label, d.estimated_kg, d.description, d.address, d.preferred_date, d.extra_info,
  d.status, d.rejection_reason, d.reviewed_at, d.created_at, d.updated_at, u.full_name AS user_name, u.user_type,
  EXISTS (SELECT 1 FROM declaration_photos p WHERE p.declaration_id=d.id) AS has_photo,
  (SELECT collected_kg FROM collection_confirmation_items i WHERE i.declaration_id=d.id) AS collected_kg,
  (SELECT request_id FROM collection_request_items i WHERE i.declaration_id=d.id AND i.is_active) AS request_id
  FROM waste_declarations d JOIN waste_categories c ON c.id=d.category_id JOIN users u ON u.id=d.user_id`;
const EDITABLE = ['SOUMISE', 'VALIDEE'];

const body = z.object({
  category_id: id, estimated_kg: kg('Quantité estimée', 50_000), description: optText(1000), address: text('Adresse de collecte', 300, 3),
  preferred_date: futureOrToday, extra_info: optText(1000),
});

async function load(db: Db, did: number, user: CurrentUser, lock = false) {
  const d = await one(db, `SELECT * FROM waste_declarations WHERE id=$1 ${lock ? 'FOR UPDATE' : ''}`, [did]);
  if (!d) throw notFound('Déclaration');
  if (d.user_id === user.id || can(user, 'declarations.manage')) return d;
  // Le collecteur affecté ou le gestionnaire du centre de destination peut consulter la déclaration.
  const linked = await one(db, `SELECT 1 FROM collection_request_items i JOIN collection_assignments a ON a.request_id=i.request_id AND a.is_current
    JOIN composting_centres c ON c.id=a.centre_id WHERE i.declaration_id=$1 AND i.is_active AND (a.collector_id=$2 OR c.manager_id=$2)`, [did, user.id]);
  if (!lock && linked) return d;
  throw notFound('Déclaration');
}
async function checkCategory(cid: number) {
  if (!(await one(pool, 'SELECT 1 FROM waste_categories WHERE id=$1 AND is_active', [cid]))) throw invalid('category_id', 'Catégorie de déchets inconnue ou désactivée.');
}

declarations.get('/', requires('declarations.create', 'declarations.manage'), async (req, res) => {
  const q = pageQuery.extend({ status: z.string().optional(), category: id.optional(), type: z.string().optional(), available: z.literal('true').optional() }).parse(req.query);
  const w = new Where().search(q.q, ['u.full_name', 'd.address', 'd.description', "('DEC-' || lpad(d.id::text, 5, '0'))"])
    .add('d.status = ?', q.status).add('d.category_id = ?', q.category).add('u.user_type = ?', q.type)
    .add('d.created_at::date >= ?::date', q.from).add('d.created_at::date <= ?::date', q.to);
  if (!can(req.user, 'declarations.manage')) w.add('d.user_id = ?', req.user.id);
  if (q.available) w.add('d.status = ANY(?)', EDITABLE);
  res.json(await paginate(pool, select, w, 'created_at DESC, id DESC', q.page, q.size));
});

declarations.post('/', requires('declarations.create'), async (req, res) => {
  const b = body.parse(req.body); await checkCategory(b.category_id);
  const did = await tx(async (db) => {
    const d = await one(db, `INSERT INTO waste_declarations (user_id,category_id,estimated_kg,description,address,preferred_date,extra_info) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [req.user.id, b.category_id, b.estimated_kg, b.description, b.address, b.preferred_date, b.extra_info]);
    await log(db, req.user.id, 'DECLARATION_CREEE', 'declaration', d.id, { kg_estimes: b.estimated_kg });
    await notify(db, [req.user.id], 'DECLARATION', 'Déclaration enregistrée', `Votre déclaration de ${frKg(b.estimated_kg)} est enregistrée. Vous pouvez demander sa collecte.`, 'declaration', d.id);
    return d.id;
  });
  res.status(201).json(await one(pool, `${select} WHERE d.id=$1`, [did]));
});

declarations.get('/:id', async (req, res) => {
  const did = id.parse(req.params.id); await load(pool, did, req.user);
  const [d, history] = await Promise.all([
    one(pool, `${select} WHERE d.id=$1`, [did]),
    many(pool, `SELECT l.id, l.action, l.details, l.created_at, u.full_name AS user_name FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id WHERE l.entity_type='declaration' AND l.entity_id=$1 ORDER BY l.id`, [did]),
  ]);
  res.json({ ...d, history });
});

declarations.patch('/:id', requires('declarations.create', 'declarations.manage'), async (req, res) => {
  const did = id.parse(req.params.id);
  await tx(async (db) => {
    const d = await load(db, did, req.user, true);
    if (!EDITABLE.includes(d.status)) throw conflict('Cette déclaration ne peut plus être modifiée.', 'STATUT_INVALIDE');
    const changes = z.object(req.body?.preferred_date === d.preferred_date ? { ...body.shape, preferred_date: z.string() } : body.shape).partial().parse(req.body) as Partial<z.infer<typeof body>>;
    // Les valeurs par défaut de Zod ne doivent pas effacer des champs non transmis.
    const n = { ...d, ...Object.fromEntries(Object.entries(changes).filter(([k, v]) => v !== undefined && k in req.body)) };
    if (n.category_id !== d.category_id) await checkCategory(n.category_id);
    const mine = d.user_id === req.user.id;
    // Une modification par le déclarant annule la validation précédente.
    const status = mine && d.status === 'VALIDEE' ? 'SOUMISE' : d.status;
    await db.query(`UPDATE waste_declarations SET category_id=$2,estimated_kg=$3,description=$4,address=$5,preferred_date=$6,extra_info=$7,status=$8,updated_at=now() WHERE id=$1`,
      [did, n.category_id, n.estimated_kg, n.description, n.address, n.preferred_date, n.extra_info, status]);
    await log(db, req.user.id, 'DECLARATION_MODIFIEE', 'declaration', did, n.estimated_kg !== d.estimated_kg ? { anciens_kg: d.estimated_kg, nouveaux_kg: n.estimated_kg } : {});
  });
  res.json(await one(pool, `${select} WHERE d.id=$1`, [did]));
});

declarations.post('/:id/cancel', requires('declarations.create'), async (req, res) => {
  const did = id.parse(req.params.id);
  await tx(async (db) => {
    const d = await load(db, did, req.user, true);
    if (d.user_id !== req.user.id) throw forbidden();
    if (!EDITABLE.includes(d.status)) throw conflict('Cette déclaration ne peut plus être annulée.', 'STATUT_INVALIDE');
    await db.query("UPDATE waste_declarations SET status='ANNULEE',updated_at=now() WHERE id=$1", [did]);
    await log(db, req.user.id, 'DECLARATION_ANNULEE', 'declaration', did);
  });
  res.json(await one(pool, `${select} WHERE d.id=$1`, [did]));
});

declarations.post('/:id/review', requires('declarations.manage'), async (req, res) => {
  const did = id.parse(req.params.id);
  const b = z.object({ decision: z.enum(['VALIDEE', 'REJETEE']), reason: optText(500) }).parse(req.body);
  if (b.decision === 'REJETEE' && !b.reason) throw invalid('reason', 'Indiquez le motif du rejet.');
  await tx(async (db) => {
    const d = await load(db, did, req.user, true);
    if (d.status !== 'SOUMISE' && !(d.status === 'VALIDEE' && b.decision === 'REJETEE')) throw conflict('Cette déclaration a déjà été traitée.', 'STATUT_INVALIDE');
    await db.query('UPDATE waste_declarations SET status=$2,rejection_reason=$3,reviewed_by=$4,reviewed_at=now(),updated_at=now() WHERE id=$1', [did, b.decision, b.decision === 'REJETEE' ? b.reason : null, req.user.id]);
    await log(db, req.user.id, `DECLARATION_${b.decision}`, 'declaration', did, b.reason ? { motif: b.reason } : {});
    const ok = b.decision === 'VALIDEE';
    await notify(db, [d.user_id], 'DECLARATION', ok ? 'Déclaration validée' : 'Déclaration rejetée', ok ? 'Votre déclaration a été validée.' : `Votre déclaration a été rejetée. Motif : ${b.reason}`, 'declaration', did);
  });
  res.json(await one(pool, `${select} WHERE d.id=$1`, [did]));
});

// ---------- Photo ----------
/** Le type réel est lu dans le contenu : l'extension et le type annoncé par le client ne sont pas fiables. */
function sniff(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

declarations.put('/:id/photo', requires('declarations.create'), upload.single('photo'), async (req, res) => {
  const did = id.parse(req.params.id);
  if (!req.file) throw invalid('photo', 'Aucune photo reçue.');
  const mime = sniff(req.file.buffer);
  if (!mime) throw new AppError(400, 'FICHIER_INVALIDE', 'Format non accepté. Utilisez une photo JPEG, PNG ou WebP.');
  await tx(async (db) => {
    const d = await load(db, did, req.user, true);
    if (!EDITABLE.includes(d.status)) throw conflict('Cette déclaration ne peut plus être modifiée.', 'STATUT_INVALIDE');
    await db.query('INSERT INTO declaration_photos (declaration_id,mime,data) VALUES ($1,$2,$3) ON CONFLICT (declaration_id) DO UPDATE SET mime=$2,data=$3,created_at=now()', [did, mime, req.file!.buffer]);
    await log(db, req.user.id, 'PHOTO_AJOUTEE', 'declaration', did);
  });
  res.status(204).end();
});
declarations.get('/:id/photo', async (req, res) => {
  const did = id.parse(req.params.id); await load(pool, did, req.user);
  const p = await one(pool, 'SELECT mime,data FROM declaration_photos WHERE declaration_id=$1', [did]);
  if (!p) throw notFound('Photo');
  res.set({ 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'" }).send(p.data);
});
