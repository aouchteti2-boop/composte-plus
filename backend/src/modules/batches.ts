import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { can, requires, type CurrentUser } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where, type Db } from '../lib/db.js';
import { conflict, invalid, notFound } from '../lib/errors.js';
import { log } from '../lib/events.js';
import { batchStatus, frKg } from '../lib/labels.js';
import { date, id, kg, kgOrZero, optText, pageQuery, pastOrToday, today } from '../lib/validate.js';

export const batches = Router();
batches.use(requires('batches.manage'));

/** TERMINE n'est accessible que par la clôture, qui exige la masse finale pesée. */
const NEXT: Record<string, string> = { CREE: 'EN_PREPARATION', EN_PREPARATION: 'EN_COMPOSTAGE', EN_COMPOSTAGE: 'EN_MATURATION', EN_MATURATION: 'TERMINE', TERMINE: 'ARCHIVE' };
const OPEN_FOR_INPUT = ['CREE', 'EN_PREPARATION'];

export const batchSelect = `SELECT b.id, b.reference, b.centre_id, c.name AS centre_name, b.manager_id, u.full_name AS manager_name, b.created_on, b.description, b.notes, b.status,
  b.started_on, b.expected_on, b.completed_on, b.final_kg, b.available_kg, b.quality_observations, b.created_at, b.updated_at,
  coalesce(i.input_kg,0) AS input_kg, coalesce(d.distributed_kg,0) AS distributed_kg,
  b.available_kg - coalesce(d.distributed_kg,0) AS remaining_kg,
  CASE WHEN b.final_kg IS NOT NULL AND i.input_kg > 0 THEN round(b.final_kg / i.input_kg * 100, 1) END AS yield_percent
  FROM compost_batches b JOIN composting_centres c ON c.id=b.centre_id JOIN users u ON u.id=b.manager_id
  LEFT JOIN (SELECT batch_id, sum(quantity_kg) AS input_kg FROM batch_inputs GROUP BY 1) i ON i.batch_id=b.id
  LEFT JOIN (SELECT batch_id, sum(quantity_kg) AS distributed_kg FROM compost_distributions GROUP BY 1) d ON d.batch_id=b.id`;

const isAdmin = (u: CurrentUser) => can(u, 'centres.manage');

async function lock(db: Db, bid: number, user: CurrentUser) {
  const b = await one(db, 'SELECT b.*, c.manager_id AS centre_manager FROM compost_batches b JOIN composting_centres c ON c.id=b.centre_id WHERE b.id=$1 FOR UPDATE OF b', [bid]);
  if (!b || (!isAdmin(user) && b.centre_manager !== user.id)) throw notFound('Lot de compost');
  return b;
}
async function detail(bid: number, user: CurrentUser) {
  const w = new Where().add('b.id = ?', bid);
  if (!isAdmin(user)) w.add('c.manager_id = ?', user.id);
  const b = await one(pool, `${batchSelect} ${w.sql}`, w.params);
  if (!b) throw notFound('Lot de compost');
  const [inputs, monitoring, distributions, history] = await Promise.all([
    many(pool, `SELECT i.id, i.quantity_kg, i.created_at, k.label AS category_label, ci.collected_kg, f.request_id, f.collected_on, u.full_name AS added_by_name
      FROM batch_inputs i JOIN collection_confirmation_items ci ON ci.id=i.confirmation_item_id JOIN collection_confirmations f ON f.id=ci.confirmation_id
      JOIN waste_declarations d ON d.id=ci.declaration_id JOIN waste_categories k ON k.id=d.category_id JOIN users u ON u.id=i.added_by WHERE i.batch_id=$1 ORDER BY i.id`, [bid]),
    many(pool, 'SELECT m.id, m.monitored_on, m.status, m.observations, m.actions, m.created_at, u.full_name AS user_name FROM batch_monitoring m JOIN users u ON u.id=m.user_id WHERE m.batch_id=$1 ORDER BY m.monitored_on DESC, m.id DESC', [bid]),
    many(pool, 'SELECT d.id, d.quantity_kg, d.distributed_on, d.notes, e.name AS beneficiary_name FROM compost_distributions d JOIN beneficiaries e ON e.id=d.beneficiary_id WHERE d.batch_id=$1 ORDER BY d.distributed_on DESC, d.id DESC', [bid]),
    many(pool, "SELECT l.id, l.action, l.details, l.created_at, u.full_name AS user_name FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id WHERE l.entity_type='batch' AND l.entity_id=$1 ORDER BY l.id DESC", [bid]),
  ]);
  return { ...b, inputs, monitoring, distributions, history };
}
const inputTotal = async (db: Db, bid: number) => (await one(db, 'SELECT coalesce(sum(quantity_kg),0) AS n FROM batch_inputs WHERE batch_id=$1', [bid]))!.n as number;
const track = (db: Db, bid: number, on: string, status: string, observations: string, actions: string, uid: number) =>
  db.query('INSERT INTO batch_monitoring (batch_id,monitored_on,status,observations,actions,user_id) VALUES ($1,$2,$3,$4,$5,$6)', [bid, on, status, observations, actions, uid]);

batches.get('/', async (req, res) => {
  const q = pageQuery.extend({ status: z.string().optional(), centre: id.optional(), distributable: z.literal('true').optional() }).parse(req.query);
  const w = new Where().search(q.q, ['b.reference', 'b.description', 'c.name']).add('b.status = ?', q.status).add('b.centre_id = ?', q.centre)
    .add('b.created_on >= ?::date', q.from).add('b.created_on <= ?::date', q.to);
  if (!isAdmin(req.user)) w.add('c.manager_id = ?', req.user.id);
  if (q.distributable) w.add("b.status = ? AND b.available_kg > coalesce(d.distributed_kg,0)", 'TERMINE');
  res.json(await paginate(pool, batchSelect, w, 'created_on DESC, id DESC', q.page, q.size));
});

/** Déchets collectés dont une partie n'a pas encore été versée dans un lot. */
batches.get('/available-inputs', async (req, res) => {
  const { centre } = z.object({ centre: id }).parse(req.query);
  const w = new Where().add('f.centre_id = ?', centre);
  if (!isAdmin(req.user)) w.add('c.manager_id = ?', req.user.id);
  res.json(await many(pool, `SELECT * FROM (SELECT ci.id AS confirmation_item_id, f.request_id, f.collected_on, k.label AS category_label, ci.collected_kg,
      ci.collected_kg - coalesce((SELECT sum(quantity_kg) FROM batch_inputs WHERE confirmation_item_id=ci.id),0) AS remaining_kg
    FROM collection_confirmation_items ci JOIN collection_confirmations f ON f.id=ci.confirmation_id JOIN composting_centres c ON c.id=f.centre_id
    JOIN waste_declarations d ON d.id=ci.declaration_id JOIN waste_categories k ON k.id=d.category_id ${w.sql}) q WHERE remaining_kg > 0 ORDER BY collected_on, confirmation_item_id`, w.params));
});

batches.post('/', async (req, res) => {
  const b = z.object({ centre_id: id, created_on: pastOrToday, expected_on: date.nullish().or(z.literal('').transform(() => null)), description: optText(1000), notes: optText(2000) }).parse(req.body);
  if (b.expected_on && b.expected_on < b.created_on) throw invalid('expected_on', 'La date prévue doit suivre la date de création.');
  const bid = await tx(async (db) => {
    const c = await one(db, "SELECT manager_id,status FROM composting_centres WHERE id=$1", [b.centre_id]);
    if (!c || (!isAdmin(req.user) && c.manager_id !== req.user.id)) throw invalid('centre_id', 'Centre de compostage introuvable.');
    if (c.status !== 'ACTIF') throw invalid('centre_id', "Ce centre n'est pas en activité.");
    if (!c.manager_id) throw invalid('centre_id', "Ce centre n'a pas de gestionnaire responsable.");
    const r = await one(db, 'INSERT INTO compost_batches (reference,centre_id,manager_id,created_on,expected_on,description,notes) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [randomUUID(), b.centre_id, c.manager_id, b.created_on, b.expected_on ?? null, b.description, b.notes]);
    await db.query('UPDATE compost_batches SET reference=$2 WHERE id=$1', [r.id, `LOT-${b.created_on.slice(0, 4)}-${String(r.id).padStart(4, '0')}`]);
    await track(db, r.id, b.created_on, 'CREE', 'Création du lot.', '', req.user.id);
    await log(db, req.user.id, 'LOT_CREE', 'batch', r.id);
    return r.id;
  });
  res.status(201).json(await detail(bid, req.user));
});

batches.get('/:id', async (req, res) => { res.json(await detail(id.parse(req.params.id), req.user)); });

batches.patch('/:id', async (req, res) => {
  const bid = id.parse(req.params.id);
  const b = z.object({ description: z.string().trim().max(1000).optional(), notes: z.string().trim().max(2000).optional(), expected_on: date.nullable().optional() }).parse(req.body);
  await tx(async (db) => {
    const o = await lock(db, bid, req.user);
    if (o.status === 'ARCHIVE') throw conflict('Un lot archivé ne peut plus être modifié.', 'STATUT_INVALIDE');
    if (b.expected_on && b.expected_on < o.created_on) throw invalid('expected_on', 'La date prévue doit suivre la date de création.');
    const n = { ...o, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) };
    await db.query('UPDATE compost_batches SET description=$2,notes=$3,expected_on=$4,updated_at=now() WHERE id=$1', [bid, n.description, n.notes, n.expected_on]);
    await log(db, req.user.id, 'LOT_MODIFIE', 'batch', bid);
  });
  res.json(await detail(bid, req.user));
});

batches.post('/:id/inputs', async (req, res) => {
  const bid = id.parse(req.params.id);
  const { items } = z.object({ items: z.array(z.object({ confirmation_item_id: id, quantity_kg: kg() })).min(1, 'Sélectionnez au moins un apport.').max(100) }).parse(req.body);
  await tx(async (db) => {
    const b = await lock(db, bid, req.user);
    if (!OPEN_FOR_INPUT.includes(b.status)) throw conflict('Les apports ne sont possibles que pendant la préparation du lot.', 'STATUT_INVALIDE');
    // Ordre de verrouillage constant pour éviter les interblocages entre lots.
    for (const it of [...items].sort((x, y) => x.confirmation_item_id - y.confirmation_item_id)) {
      const src = await one(db, 'SELECT f.centre_id FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id WHERE i.id=$1 FOR UPDATE OF i', [it.confirmation_item_id]);
      if (!src || src.centre_id !== b.centre_id) throw invalid('items', "Ces déchets n'ont pas été livrés à ce centre.");
      await db.query(`INSERT INTO batch_inputs (batch_id,confirmation_item_id,quantity_kg,added_by) VALUES ($1,$2,$3,$4)
        ON CONFLICT (batch_id,confirmation_item_id) DO UPDATE SET quantity_kg=batch_inputs.quantity_kg+EXCLUDED.quantity_kg`, [bid, it.confirmation_item_id, it.quantity_kg, req.user.id]);
    }
    await log(db, req.user.id, 'APPORTS_AJOUTES', 'batch', bid, { kg: items.reduce((s, x) => s + x.quantity_kg, 0) });
  });
  res.status(201).json(await detail(bid, req.user));
});

batches.delete('/:id/inputs/:inputId', async (req, res) => {
  const bid = id.parse(req.params.id); const iid = id.parse(req.params.inputId);
  await tx(async (db) => {
    const b = await lock(db, bid, req.user);
    if (!OPEN_FOR_INPUT.includes(b.status)) throw conflict('Les apports ne sont plus modifiables.', 'STATUT_INVALIDE');
    const r = await one(db, 'DELETE FROM batch_inputs WHERE id=$1 AND batch_id=$2 RETURNING quantity_kg', [iid, bid]);
    if (!r) throw notFound('Apport');
    await log(db, req.user.id, 'APPORT_RETIRE', 'batch', bid, { kg: r.quantity_kg });
  });
  res.json(await detail(bid, req.user));
});

/** Suivi manuel, avec passage facultatif à l'étape suivante. */
batches.post('/:id/monitoring', async (req, res) => {
  const bid = id.parse(req.params.id);
  const m = z.object({ monitored_on: pastOrToday, status: z.string(), observations: optText(2000), actions: optText(2000) }).parse(req.body);
  await tx(async (db) => {
    const b = await lock(db, bid, req.user);
    if (['TERMINE', 'ARCHIVE'].includes(b.status)) throw conflict('Ce lot est terminé : le suivi est clos.', 'STATUT_INVALIDE');
    if (m.monitored_on < b.created_on) throw invalid('monitored_on', 'Le suivi ne peut pas précéder la création du lot.');
    if (m.status !== b.status) {
      if (NEXT[b.status] !== m.status) throw conflict(`Étape non autorisée. Étape suivante : ${batchStatus[NEXT[b.status]]}.`, 'TRANSITION_INVALIDE');
      if (m.status === 'TERMINE') throw conflict('Utilisez la clôture du lot pour enregistrer la quantité finale.', 'TRANSITION_INVALIDE');
      if (m.status === 'EN_COMPOSTAGE' && (await inputTotal(db, bid)) <= 0) throw conflict('Ajoutez au moins un apport de déchets avant de lancer le compostage.', 'LOT_VIDE');
      await db.query("UPDATE compost_batches SET status=$2, started_on=CASE WHEN $2='EN_COMPOSTAGE' THEN $3::date ELSE started_on END, updated_at=now() WHERE id=$1", [bid, m.status, m.monitored_on]);
    } else if (!m.observations && !m.actions) throw invalid('observations', 'Saisissez une observation ou une action.');
    await track(db, bid, m.monitored_on, m.status, m.observations, m.actions, req.user.id);
    await log(db, req.user.id, m.status !== b.status ? 'LOT_ETAPE' : 'LOT_SUIVI', 'batch', bid, m.status !== b.status ? { de: batchStatus[b.status], vers: batchStatus[m.status] } : {});
  });
  res.status(201).json(await detail(bid, req.user));
});

batches.post('/:id/complete', async (req, res) => {
  const bid = id.parse(req.params.id);
  const f = z.object({ final_kg: kg('Quantité finale'), available_kg: kgOrZero('Quantité disponible'), completed_on: pastOrToday, quality_observations: optText(2000) }).parse(req.body);
  await tx(async (db) => {
    const b = await lock(db, bid, req.user);
    if (b.status !== 'EN_MATURATION') throw conflict('Seul un lot en maturation peut être terminé.', 'TRANSITION_INVALIDE');
    const input = await inputTotal(db, bid);
    if (f.final_kg > input) throw invalid('final_kg', `La quantité finale ne peut pas dépasser les ${frKg(input)} de déchets utilisés.`);
    if (f.available_kg > f.final_kg) throw invalid('available_kg', 'La quantité disponible ne peut pas dépasser la quantité finale.');
    if (f.completed_on < (b.started_on ?? b.created_on)) throw invalid('completed_on', 'La date de fin doit suivre le début du compostage.');
    await db.query("UPDATE compost_batches SET status='TERMINE',final_kg=$2,available_kg=$3,completed_on=$4,quality_observations=$5,updated_at=now() WHERE id=$1", [bid, f.final_kg, f.available_kg, f.completed_on, f.quality_observations]);
    await track(db, bid, f.completed_on, 'TERMINE', f.quality_observations || 'Lot terminé.', `Quantité finale : ${frKg(f.final_kg)}`, req.user.id);
    await log(db, req.user.id, 'LOT_TERMINE', 'batch', bid, { kg_finaux: f.final_kg });
  });
  res.json(await detail(bid, req.user));
});

batches.post('/:id/archive', async (req, res) => {
  const bid = id.parse(req.params.id);
  await tx(async (db) => {
    const b = await lock(db, bid, req.user);
    if (b.status !== 'TERMINE') throw conflict('Seul un lot terminé peut être archivé.', 'TRANSITION_INVALIDE');
    const left = b.available_kg - (await one(db, 'SELECT coalesce(sum(quantity_kg),0) AS n FROM compost_distributions WHERE batch_id=$1', [bid]))!.n;
    if (left > 0) throw conflict(`Il reste ${frKg(left)} à distribuer avant l'archivage.`, 'STOCK_RESTANT');
    await db.query("UPDATE compost_batches SET status='ARCHIVE',updated_at=now() WHERE id=$1", [bid]);
    await track(db, bid, today(), 'ARCHIVE', 'Lot archivé.', '', req.user.id);
    await log(db, req.user.id, 'LOT_ARCHIVE', 'batch', bid);
  });
  res.json(await detail(bid, req.user));
});
