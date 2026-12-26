import { Router } from 'express';
import { can, requires } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where } from '../lib/db.js';
import { AppError, invalid, notFound } from '../lib/errors.js';
import { log, notify } from '../lib/events.js';
import { frKg } from '../lib/labels.js';
import { id, kg, optText, pageQuery, pastOrToday } from '../lib/validate.js';
import { z } from 'zod';

export const distributions = Router();

const select = `SELECT d.id, d.batch_id, b.reference, c.name AS centre_name, d.beneficiary_id, e.name AS beneficiary_name, e.type AS beneficiary_type, d.quantity_kg, d.distributed_on, d.notes, u.full_name AS recorded_by_name, d.created_at
  FROM compost_distributions d JOIN compost_batches b ON b.id=d.batch_id JOIN composting_centres c ON c.id=b.centre_id JOIN beneficiaries e ON e.id=d.beneficiary_id JOIN users u ON u.id=d.recorded_by`;

distributions.get('/', requires('distributions.manage'), async (req, res) => {
  const q = pageQuery.extend({ centre: id.optional() }).parse(req.query);
  const w = new Where().search(q.q, ['b.reference', 'e.name']).add('b.centre_id = ?', q.centre).add('d.distributed_on >= ?::date', q.from).add('d.distributed_on <= ?::date', q.to);
  if (!can(req.user, 'centres.manage')) w.add('c.manager_id = ?', req.user.id);
  res.json(await paginate(pool, select, w, 'distributed_on DESC, id DESC', q.page, q.size));
});

/** Compost disponible par centre : visible des bénéficiaires, sans détail interne. */
distributions.get('/available', requires('compost.view'), async (_req, res) => {
  res.json(await many(pool, `SELECT c.id AS centre_id, c.name AS centre_name, c.address, c.phone, sum(b.available_kg - coalesce(d.kg,0)) AS remaining_kg
    FROM compost_batches b JOIN composting_centres c ON c.id=b.centre_id LEFT JOIN (SELECT batch_id, sum(quantity_kg) AS kg FROM compost_distributions GROUP BY 1) d ON d.batch_id=b.id
    WHERE b.status='TERMINE' GROUP BY c.id HAVING sum(b.available_kg - coalesce(d.kg,0)) > 0 ORDER BY c.name`));
});
distributions.get('/mine', requires('compost.view'), async (req, res) => {
  res.json(await many(pool, `SELECT d.id, b.reference, c.name AS centre_name, d.quantity_kg, d.distributed_on, d.notes FROM compost_distributions d
    JOIN beneficiaries e ON e.id=d.beneficiary_id JOIN compost_batches b ON b.id=d.batch_id JOIN composting_centres c ON c.id=b.centre_id WHERE e.user_id=$1 ORDER BY d.distributed_on DESC, d.id DESC`, [req.user.id]));
});

distributions.post('/', requires('distributions.manage'), async (req, res) => {
  const b = z.object({ batch_id: id, beneficiary_id: id, quantity_kg: kg('Quantité distribuée'), distributed_on: pastOrToday, notes: optText(1000) }).parse(req.body);
  const did = await tx(async (db) => {
    // Le verrou sur le lot met en file les distributions simultanées : le stock ne peut pas devenir négatif.
    const lot = await one(db, 'SELECT b.*, c.manager_id AS centre_manager FROM compost_batches b JOIN composting_centres c ON c.id=b.centre_id WHERE b.id=$1 FOR UPDATE OF b', [b.batch_id]);
    if (!lot || (!can(req.user, 'centres.manage') && lot.centre_manager !== req.user.id)) throw notFound('Lot de compost');
    if (lot.status !== 'TERMINE') throw new AppError(409, 'LOT_NON_TERMINE', "Ce lot n'est pas ouvert à la distribution.");
    if (b.distributed_on < lot.completed_on) throw invalid('distributed_on', 'La distribution ne peut pas précéder la fin du lot.');
    const ben = await one(db, 'SELECT user_id FROM beneficiaries WHERE id=$1 AND is_active', [b.beneficiary_id]);
    if (!ben) throw invalid('beneficiary_id', 'Choisissez un bénéficiaire actif.');
    const used = (await one(db, 'SELECT coalesce(sum(quantity_kg),0) AS n FROM compost_distributions WHERE batch_id=$1', [b.batch_id]))!.n;
    const left = Math.round((lot.available_kg - used) * 100) / 100;
    if (b.quantity_kg > left) throw new AppError(409, 'STOCK_INSUFFISANT', `Stock insuffisant : il reste ${frKg(left)} dans ce lot.`, { quantity_kg: `Maximum : ${frKg(left)}.` });
    const d = await one(db, 'INSERT INTO compost_distributions (batch_id,beneficiary_id,quantity_kg,distributed_on,notes,recorded_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [b.batch_id, b.beneficiary_id, b.quantity_kg, b.distributed_on, b.notes, req.user.id]);
    await log(db, req.user.id, 'DISTRIBUTION_ENREGISTREE', 'distribution', d.id, { lot: lot.reference, kg: b.quantity_kg });
    if (ben.user_id) await notify(db, [ben.user_id], 'DISTRIBUTION', 'Compost distribué', `${frKg(b.quantity_kg)} de compost vous ont été remis (lot ${lot.reference}).`, 'distribution', d.id);
    return d.id;
  });
  res.status(201).json(await one(pool, `${select} WHERE d.id=$1`, [did]));
});
