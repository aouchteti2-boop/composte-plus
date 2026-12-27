import { Router } from 'express';
import { z } from 'zod';
import { can, requires } from '../lib/auth.js';
import { many, one, paginate, pool, tx, Where } from '../lib/db.js';
import { conflict, invalid, notFound } from '../lib/errors.js';
import { log } from '../lib/events.js';
import { bool, id, kg, nullable, nullableEmail, optText, pageQuery, paired, position, text } from '../lib/validate.js';

export const organizations = Router();
export const centres = Router();
export const beneficiaries = Router();
export const categories = Router();

// ---------- Organisations ----------
const orgSelect = 'SELECT o.*, (SELECT count(*) FROM users u WHERE u.organization_id = o.id) AS members FROM organizations o';
const orgBody = z.object({
  name: text('Nom', 150, 2), type: z.enum(['PRODUCTEUR', 'COLLECTE', 'PARTENAIRE'], { error: "Type d'acteur invalide." }),
  email: nullableEmail, phone: nullable(30), address: nullable(300), responsible_person: nullable(120), is_active: z.boolean().default(true),
});
organizations.get('/', requires('actors.manage', 'users.manage'), async (req, res) => {
  const q = pageQuery.extend({ type: z.string().optional(), active: bool.optional() }).parse(req.query);
  const w = new Where().search(q.q, ['o.name', 'o.responsible_person', 'o.address']).add('o.type = ?', q.type).add('o.is_active = ?', q.active);
  res.json(await paginate(pool, orgSelect, w, 'name, id', q.page, q.size));
});
organizations.post('/', requires('actors.manage'), async (req, res) => {
  const b = orgBody.parse(req.body);
  const r = await tx(async (db) => {
    const o = await one(db, 'INSERT INTO organizations (name,type,email,phone,address,responsible_person,is_active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *', [b.name, b.type, b.email, b.phone, b.address, b.responsible_person, b.is_active]);
    await log(db, req.user.id, 'ORGANISATION_CREEE', 'organization', o.id, { nom: b.name });
    return o;
  });
  res.status(201).json(r);
});
organizations.put('/:id', requires('actors.manage'), async (req, res) => {
  const oid = id.parse(req.params.id); const b = orgBody.parse(req.body);
  res.json(await tx(async (db) => {
    const o = await one(db, 'UPDATE organizations SET name=$2,type=$3,email=$4,phone=$5,address=$6,responsible_person=$7,is_active=$8,updated_at=now() WHERE id=$1 RETURNING *', [oid, b.name, b.type, b.email, b.phone, b.address, b.responsible_person, b.is_active]);
    if (!o) throw notFound('Organisation');
    await log(db, req.user.id, 'ORGANISATION_MODIFIEE', 'organization', oid, { nom: b.name });
    return o;
  }));
});

// ---------- Centres de compostage ----------
const centreSelect = `SELECT c.*, u.full_name AS manager_name,
  (SELECT count(*) FROM compost_batches b WHERE b.centre_id=c.id AND b.status NOT IN ('TERMINE','ARCHIVE')) AS active_batches,
  (SELECT coalesce(sum(i.quantity_kg),0) FROM batch_inputs i JOIN compost_batches b ON b.id=i.batch_id WHERE b.centre_id=c.id AND b.status NOT IN ('TERMINE','ARCHIVE')) AS in_process_kg
  FROM composting_centres c LEFT JOIN users u ON u.id=c.manager_id`;
const centreBody = z.object({
  name: text('Nom', 150, 2), address: text('Adresse', 300, 3), email: nullableEmail, phone: nullable(30),
  manager_id: id.nullish().transform((v) => v ?? null), capacity_kg: kg('Capacité', 100_000_000).nullish().transform((v) => v ?? null),
  status: z.enum(['ACTIF', 'MAINTENANCE', 'FERME']).default('ACTIF'), ...position,
}).refine(paired, 'Position incomplète.');
async function checkManager(managerId: number | null) {
  if (managerId && !(await one(pool, "SELECT 1 FROM users WHERE id=$1 AND role_code='GESTIONNAIRE' AND is_active", [managerId]))) throw invalid('manager_id', 'Le responsable doit être un gestionnaire de centre actif.');
}
centres.get('/', requires('centres.manage', 'collections.manage', 'collections.perform', 'batches.manage'), async (req, res) => {
  const w = new Where();
  // Un gestionnaire ne voit que ses centres.
  if (!can(req.user, 'centres.manage', 'collections.perform')) w.add('c.manager_id = ?', req.user.id);
  res.json(await many(pool, `${centreSelect} ${w.sql} ORDER BY c.name`, w.params));
});
centres.post('/', requires('centres.manage'), async (req, res) => {
  const b = centreBody.parse(req.body); await checkManager(b.manager_id);
  res.status(201).json(await tx(async (db) => {
    const c = await one(db, 'INSERT INTO composting_centres (name,address,email,phone,manager_id,capacity_kg,status,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *', [b.name, b.address, b.email, b.phone, b.manager_id, b.capacity_kg, b.status, b.latitude, b.longitude]);
    await log(db, req.user.id, 'CENTRE_CREE', 'centre', c.id, { nom: b.name });
    return c;
  }));
});
centres.put('/:id', requires('centres.manage'), async (req, res) => {
  const cid = id.parse(req.params.id); const b = centreBody.parse(req.body); await checkManager(b.manager_id);
  res.json(await tx(async (db) => {
    const c = await one(db, 'UPDATE composting_centres SET name=$2,address=$3,email=$4,phone=$5,manager_id=$6,capacity_kg=$7,status=$8,latitude=$9,longitude=$10,updated_at=now() WHERE id=$1 RETURNING *', [cid, b.name, b.address, b.email, b.phone, b.manager_id, b.capacity_kg, b.status, b.latitude, b.longitude]);
    if (!c) throw notFound('Centre');
    await log(db, req.user.id, 'CENTRE_MODIFIE', 'centre', cid, { nom: b.name, statut: b.status });
    return c;
  }));
});

// ---------- Bénéficiaires ----------
const benSelect = `SELECT b.*, coalesce((SELECT sum(quantity_kg) FROM compost_distributions d WHERE d.beneficiary_id=b.id),0) AS received_kg FROM beneficiaries b`;
const benBody = z.object({
  name: text('Nom', 150, 2), type: z.enum(['AGRICULTEUR', 'ASSOCIATION', 'COLLECTIVITE', 'PARTICULIER', 'AUTRE'], { error: 'Type de bénéficiaire invalide.' }),
  phone: nullable(30), email: nullableEmail, address: nullable(300), is_active: z.boolean().default(true),
});
beneficiaries.get('/', requires('distributions.manage'), async (req, res) => {
  const q = pageQuery.extend({ active: bool.optional() }).parse(req.query);
  const w = new Where().search(q.q, ['b.name', 'b.address']).add('b.is_active = ?', q.active);
  res.json(await paginate(pool, benSelect, w, 'name, id', q.page, q.size));
});
beneficiaries.post('/', requires('distributions.manage'), async (req, res) => {
  const b = benBody.parse(req.body);
  res.status(201).json(await tx(async (db) => {
    const r = await one(db, 'INSERT INTO beneficiaries (name,type,phone,email,address,is_active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [b.name, b.type, b.phone, b.email, b.address, b.is_active]);
    await log(db, req.user.id, 'BENEFICIAIRE_CREE', 'beneficiary', r.id, { nom: b.name });
    return r;
  }));
});
beneficiaries.put('/:id', requires('distributions.manage'), async (req, res) => {
  const bid = id.parse(req.params.id); const b = benBody.parse(req.body);
  res.json(await tx(async (db) => {
    const r = await one(db, 'UPDATE beneficiaries SET name=$2,type=$3,phone=$4,email=$5,address=$6,is_active=$7,updated_at=now() WHERE id=$1 RETURNING *', [bid, b.name, b.type, b.phone, b.email, b.address, b.is_active]);
    if (!r) throw notFound('Bénéficiaire');
    await log(db, req.user.id, 'BENEFICIAIRE_MODIFIE', 'beneficiary', bid, { nom: b.name });
    return r;
  }));
});

// ---------- Catégories de déchets ----------
const catBody = z.object({ label: text('Libellé', 100, 2), description: optText(500), guidance: optText(500), is_active: z.boolean().default(true) });
categories.get('/', async (req, res) => {
  const all = can(req.user, 'categories.manage') && req.query.all === 'true';
  res.json(await many(pool, `SELECT id,label,description,guidance,is_active FROM waste_categories ${all ? '' : 'WHERE is_active'} ORDER BY id`));
});
categories.post('/', requires('categories.manage'), async (req, res) => {
  const b = catBody.parse(req.body);
  if (await one(pool, 'SELECT 1 FROM waste_categories WHERE lower(label)=lower($1)', [b.label])) throw conflict('Cette catégorie existe déjà.');
  res.status(201).json(await tx(async (db) => {
    const c = await one(db, 'INSERT INTO waste_categories (label,description,guidance,is_active) VALUES ($1,$2,$3,$4) RETURNING *', [b.label, b.description, b.guidance, b.is_active]);
    await log(db, req.user.id, 'CATEGORIE_CREEE', 'category', c.id, { libelle: b.label });
    return c;
  }));
});
categories.put('/:id', requires('categories.manage'), async (req, res) => {
  const cid = id.parse(req.params.id); const b = catBody.parse(req.body);
  res.json(await tx(async (db) => {
    const c = await one(db, 'UPDATE waste_categories SET label=$2,description=$3,guidance=$4,is_active=$5 WHERE id=$1 RETURNING *', [cid, b.label, b.description, b.guidance, b.is_active]);
    if (!c) throw notFound('Catégorie');
    await log(db, req.user.id, 'CATEGORIE_MODIFIEE', 'category', cid, { libelle: b.label });
    return c;
  }));
});
