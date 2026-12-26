import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { requires } from '../lib/auth.js';
import { config } from '../lib/config.js';
import { many, one, paginate, pool, tx, Where, type Db } from '../lib/db.js';
import { AppError, conflict, invalid, notFound } from '../lib/errors.js';
import { log } from '../lib/events.js';
import { bool, email, id, pageQuery, password, phone, text } from '../lib/validate.js';

export const users = Router();

const ROLES = ['ADMIN', 'COLLECTEUR', 'GESTIONNAIRE', 'PRODUCTEUR', 'BENEFICIAIRE'] as const;
const TYPES = ['CITOYEN', 'MENAGE', 'RESTAURANT', 'CAFE', 'MARCHE', 'COMMERCE', 'ECOLE', 'INSTITUTION', 'AGRICULTEUR', 'PROFESSIONNEL'] as const;
const select = `SELECT u.id, u.full_name, u.email, u.phone, u.role_code, r.label AS role_label, u.user_type, u.address, u.is_active, u.is_demo,
  u.last_login_at, u.created_at, u.organization_id, o.name AS organization_name
  FROM users u JOIN roles r ON r.code = u.role_code LEFT JOIN organizations o ON o.id = u.organization_id`;

users.get('/', requires('users.manage'), async (req, res) => {
  const q = pageQuery.extend({ role: z.string().optional(), type: z.string().optional(), active: bool.optional() }).parse(req.query);
  const w = new Where().search(q.q, ['u.full_name', 'u.email', 'u.phone', 'o.name']).add('u.role_code = ?', q.role).add('u.user_type = ?', q.type).add('u.is_active = ?', q.active);
  res.json(await paginate(pool, select, w, 'created_at DESC, id DESC', q.page, q.size));
});

/** Listes courtes pour les menus de sélection. */
users.get('/options/:role', requires('users.manage', 'centres.manage', 'collections.manage'), async (req, res) => {
  const role = z.enum(['COLLECTEUR', 'GESTIONNAIRE']).parse(req.params.role);
  res.json(await many(pool, `SELECT u.id, u.full_name, o.name AS organization_name FROM users u LEFT JOIN organizations o ON o.id=u.organization_id WHERE u.role_code=$1 AND u.is_active ORDER BY u.full_name`, [role]));
});

users.get('/:id', requires('users.manage'), async (req, res) => {
  const uid = id.parse(req.params.id);
  const u = await one(pool, `${select} WHERE u.id=$1`, [uid]);
  if (!u) throw notFound('Utilisateur');
  const [counts, activity] = await Promise.all([
    one(pool, `SELECT (SELECT count(*) FROM waste_declarations WHERE user_id=$1) AS declarations,
      (SELECT count(*) FROM collection_requests WHERE requester_id=$1) AS requests,
      (SELECT count(*) FROM collection_confirmations WHERE collector_id=$1) AS collections,
      (SELECT count(*) FROM compost_batches WHERE manager_id=$1) AS batches`, [uid]),
    many(pool, 'SELECT id, action, entity_type, entity_id, details, created_at FROM activity_logs WHERE user_id=$1 ORDER BY id DESC LIMIT 30', [uid]),
  ]);
  res.json({ ...u, counts, activity });
});

const base = z.object({
  full_name: text('Nom complet', 120, 2), email, phone, address: text('Adresse', 300, 3),
  role_code: z.enum(ROLES), user_type: z.enum(TYPES), organization_id: id.nullish().transform((v) => v ?? null),
});
const consistent = (b: { role_code: string; user_type: string }) => {
  const expected = b.role_code === 'BENEFICIAIRE' ? b.user_type === 'AGRICULTEUR'
    : b.role_code === 'PRODUCTEUR' ? !['AGRICULTEUR', 'PROFESSIONNEL'].includes(b.user_type) : b.user_type === 'PROFESSIONNEL';
  if (!expected) throw invalid('user_type', "Le type d'utilisateur ne correspond pas au rôle choisi.");
};
/** Un compte bénéficiaire possède toujours une fiche bénéficiaire. */
async function ensureBeneficiary(db: Db, uid: number, role: string) {
  if (role === 'BENEFICIAIRE') {
    await db.query(`INSERT INTO beneficiaries (name, type, phone, email, address, user_id)
      SELECT full_name, 'AGRICULTEUR', phone, email, address, id FROM users WHERE id=$1 ON CONFLICT (user_id) DO NOTHING`, [uid]);
  }
}

users.post('/', requires('users.manage'), async (req, res) => {
  const b = base.extend({ password }).parse(req.body);
  consistent(b);
  const hash = await bcrypt.hash(b.password, config.isTest ? 4 : 12);
  const u = await tx(async (db) => {
    if (await one(db, 'SELECT 1 FROM users WHERE lower(email)=$1', [b.email])) throw new AppError(409, 'EMAIL_UTILISE', 'Un compte existe déjà avec cette adresse e-mail.', { email: 'Adresse déjà utilisée.' });
    const r = await one(db, `INSERT INTO users (full_name,email,phone,password_hash,role_code,user_type,address,organization_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [b.full_name, b.email, b.phone, hash, b.role_code, b.user_type, b.address, b.organization_id]);
    await ensureBeneficiary(db, r.id, b.role_code);
    await log(db, req.user.id, 'UTILISATEUR_CREE', 'user', r.id, { role: b.role_code });
    return r;
  });
  res.status(201).json(u);
});

users.patch('/:id', requires('users.manage'), async (req, res) => {
  const uid = id.parse(req.params.id);
  const b = base.partial().extend({ is_active: z.boolean().optional(), organization_id: id.nullish() }).parse(req.body);
  await tx(async (db) => {
    const old = await one(db, 'SELECT * FROM users WHERE id=$1 FOR UPDATE', [uid]);
    if (!old) throw notFound('Utilisateur');
    const n = { ...old, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) };
    if (uid === req.user.id && (n.role_code !== old.role_code || !n.is_active)) throw conflict('Vous ne pouvez pas modifier votre propre rôle ni désactiver votre compte.');
    consistent(n);
    if (n.email !== old.email && await one(db, 'SELECT 1 FROM users WHERE lower(email)=$1 AND id<>$2', [n.email, uid])) throw new AppError(409, 'EMAIL_UTILISE', 'Adresse e-mail déjà utilisée.', { email: 'Adresse déjà utilisée.' });
    if (old.role_code === 'COLLECTEUR' && (n.role_code !== 'COLLECTEUR' || !n.is_active)
      && await one(db, "SELECT 1 FROM collection_assignments a JOIN collection_requests r ON r.id=a.request_id WHERE a.collector_id=$1 AND a.is_current AND r.status IN ('PLANIFIEE','EN_COURS')", [uid]))
      throw conflict('Cet agent a des collectes en cours. Réaffectez-les avant de modifier son compte.');
    if (old.role_code === 'GESTIONNAIRE' && (n.role_code !== 'GESTIONNAIRE' || !n.is_active)
      && await one(db, 'SELECT 1 FROM composting_centres WHERE manager_id=$1', [uid]))
      throw conflict('Ce gestionnaire est responsable d’un centre. Désignez un autre responsable avant de modifier son compte.');
    await db.query(`UPDATE users SET full_name=$2,email=$3,phone=$4,address=$5,role_code=$6,user_type=$7,organization_id=$8,is_active=$9,updated_at=now() WHERE id=$1`,
      [uid, n.full_name, n.email, n.phone, n.address, n.role_code, n.user_type, n.organization_id, n.is_active]);
    await ensureBeneficiary(db, uid, n.role_code);
    if (!n.is_active) await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [uid]);
    const action = n.is_active !== old.is_active ? (n.is_active ? 'UTILISATEUR_ACTIVE' : 'UTILISATEUR_DESACTIVE') : 'UTILISATEUR_MODIFIE';
    await log(db, req.user.id, action, 'user', uid, n.role_code !== old.role_code ? { ancien_role: old.role_code, nouveau_role: n.role_code } : {});
  });
  res.json(await one(pool, `${select} WHERE u.id=$1`, [uid]));
});
