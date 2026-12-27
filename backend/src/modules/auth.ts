import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { authenticate, COOKIE, cookieOptions, newToken, sha256 } from '../lib/auth.js';
import { config } from '../lib/config.js';
import { one, pool, tx, type Db } from '../lib/db.js';
import { AppError, invalid } from '../lib/errors.js';
import { log } from '../lib/events.js';
import { sendMail } from '../lib/mail.js';
import { email, nullable, password, phone, text } from '../lib/validate.js';

export const auth = Router();

export const PRODUCER_TYPES = ['CITOYEN', 'MENAGE', 'RESTAURANT', 'CAFE', 'MARCHE', 'COMMERCE', 'ECOLE', 'INSTITUTION'] as const;
const ORG_TYPES = ['RESTAURANT', 'CAFE', 'MARCHE', 'COMMERCE', 'ECOLE', 'INSTITUTION'];

const limiter = rateLimit({
  windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest,
  // Render place chaque requête derrière Cloudflare, qui fournit l'adresse réelle du visiteur : sans elle, tous partageraient la même limite.
  keyGenerator: (req) => ipKeyGenerator((process.env.RENDER && req.get('cf-connecting-ip')) || req.ip || ''),
  message: { code: 'TROP_DE_TENTATIVES', message: 'Trop de tentatives. Réessayez dans quelques minutes.' },
});

const profileSql = `
  SELECT u.id, u.full_name, u.email, u.phone, u.role_code, r.label AS role_label, u.user_type, u.address, u.district, u.is_demo,
         u.created_at, o.name AS organization_name,
         ARRAY(SELECT permission_code FROM role_permissions WHERE role_code = u.role_code ORDER BY 1) AS permissions
  FROM users u JOIN roles r ON r.code = u.role_code LEFT JOIN organizations o ON o.id = u.organization_id
  WHERE u.id = $1`;
const profile = (db: Db, id: number) => one(db, profileSql, [id]);

async function openSession(db: Db, userId: number, client: 'web' | 'mobile') {
  const token = newToken();
  await db.query("INSERT INTO sessions (user_id, token_hash, client, expires_at) VALUES ($1,$2,$3, now() + make_interval(days => $4))", [userId, sha256(token), client, config.sessionDays]);
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()', [userId]);
  return token;
}

const registerBody = z.object({
  full_name: text('Nom complet', 120, 2), email, phone, password,
  user_type: z.enum([...PRODUCER_TYPES, 'AGRICULTEUR'], { error: "Type d'utilisateur invalide." }),
  address: text('Adresse', 300, 3), district: nullable(80), organization_name: nullable(150),
}).refine((b) => !ORG_TYPES.includes(b.user_type) || b.organization_name, { path: ['organization_name'], message: "Le nom de l'établissement est obligatoire." });

// Inscription publique : uniquement producteurs et bénéficiaires. Les comptes professionnels sont créés par un administrateur.
auth.post('/register', limiter, async (req, res) => {
  const b = registerBody.parse(req.body);
  const hash = await bcrypt.hash(b.password, config.isTest ? 4 : 12);
  const out = await tx(async (db) => {
    if (await one(db, 'SELECT 1 FROM users WHERE lower(email) = $1', [b.email])) throw new AppError(409, 'EMAIL_UTILISE', 'Un compte existe déjà avec cette adresse e-mail.', { email: 'Adresse déjà utilisée.' });
    const farmer = b.user_type === 'AGRICULTEUR';
    let orgId: number | null = null;
    if (b.organization_name) {
      orgId = (await one(db, 'INSERT INTO organizations (name, type, email, phone, address, responsible_person) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [b.organization_name, farmer ? 'PARTENAIRE' : 'PRODUCTEUR', b.email, b.phone, b.address, b.full_name])).id;
    }
    const u = await one(db, `INSERT INTO users (full_name, email, phone, password_hash, role_code, user_type, address, organization_id, district)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [b.full_name, b.email, b.phone, hash, farmer ? 'BENEFICIAIRE' : 'PRODUCTEUR', b.user_type, b.address, orgId, b.district]);
    if (farmer) {
      await db.query("INSERT INTO beneficiaries (name, type, phone, email, address, user_id) VALUES ($1,'AGRICULTEUR',$2,$3,$4,$5)", [b.organization_name ?? b.full_name, b.phone, b.email, b.address, u.id]);
    }
    await log(db, u.id, 'INSCRIPTION', 'user', u.id, { type: b.user_type });
    return { token: await openSession(db, u.id, 'mobile'), user: await profile(db, u.id) };
  });
  res.status(201).json(out);
});

const DUMMY_HASH = bcrypt.hashSync('valeur-factice', config.isTest ? 4 : 12);
auth.post('/login', limiter, async (req, res) => {
  const b = z.object({ email, password: z.string({ error: 'Mot de passe obligatoire.' }).min(1, 'Mot de passe obligatoire.').max(200) }).parse(req.body);
  const u = await one(pool, 'SELECT id, password_hash, is_active FROM users WHERE lower(email) = $1', [b.email]);
  // Comparaison effectuée même si le compte n'existe pas, pour ne pas le révéler par le temps de réponse.
  const ok = await bcrypt.compare(b.password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok) throw new AppError(401, 'IDENTIFIANTS_INVALIDES', 'Adresse e-mail ou mot de passe incorrect.');
  if (!u.is_active) throw new AppError(403, 'COMPTE_DESACTIVE', "Ce compte est désactivé. Contactez l'administrateur.");
  const web = req.headers['x-client'] === 'web';
  const out = await tx(async (db) => {
    const token = await openSession(db, u.id, web ? 'web' : 'mobile');
    await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
    await log(db, u.id, 'CONNEXION', 'user', u.id, { client: web ? 'web' : 'mobile' });
    return { token, user: await profile(db, u.id) };
  });
  // Sur le web, le jeton reste dans un cookie HttpOnly, inaccessible au JavaScript.
  if (web) { res.cookie(COOKIE, out.token, cookieOptions).json({ user: out.user }); return; }
  res.json(out);
});

auth.post('/logout', authenticate, async (req, res) => {
  await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [req.user.session_id]);
  await log(pool as unknown as Db, req.user.id, 'DECONNEXION', 'user', req.user.id);
  const { maxAge: _m, ...opts } = cookieOptions;
  res.clearCookie(COOKIE, opts).status(204).end();
});

auth.post('/forgot-password', limiter, async (req, res) => {
  const b = z.object({ email }).parse(req.body);
  const u = await one(pool, 'SELECT id, email FROM users WHERE lower(email) = $1 AND is_active', [b.email]);
  if (u) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await tx(async (db) => {
      await db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [u.id]);
      await db.query("INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES ($1,$2, now() + interval '15 minutes')", [u.id, sha256(`${u.id}:${code}`)]);
    });
    // Envoi sans attente : la durée de la réponse ne révèle pas l'existence du compte.
    sendMail(u.email, 'Votre code de récupération COMPOSTE PLUS', `Votre code est : ${code}\nIl est valable 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`)
      .catch((e) => console.error("Échec de l'envoi de l'e-mail :", e.message));
  }
  res.json({ message: 'Si un compte existe avec cette adresse, un code de récupération vient de lui être envoyé.' });
});

auth.post('/reset-password', limiter, async (req, res) => {
  const b = z.object({ email, code: z.string().trim().regex(/^\d{6}$/, 'Le code comporte 6 chiffres.'), password }).parse(req.body);
  const hash = await bcrypt.hash(b.password, config.isTest ? 4 : 12);
  const ok = await tx(async (db) => {
    const r = await one(db, `SELECT p.id, p.user_id, p.code_hash FROM password_resets p JOIN users u ON u.id = p.user_id
      WHERE lower(u.email) = $1 AND u.is_active AND p.used_at IS NULL AND p.expires_at > now() AND p.attempts < 5
      ORDER BY p.id DESC LIMIT 1 FOR UPDATE OF p`, [b.email]);
    if (!r) return false;
    if (r.code_hash !== sha256(`${r.user_id}:${b.code}`)) {
      await db.query('UPDATE password_resets SET attempts = attempts + 1 WHERE id = $1', [r.id]);
      return false;
    }
    await db.query('UPDATE password_resets SET used_at = now() WHERE id = $1', [r.id]);
    await db.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [r.user_id, hash]);
    await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [r.user_id]);
    await log(db, r.user_id, 'MOT_DE_PASSE_REINITIALISE', 'user', r.user_id);
    return true;
  });
  if (!ok) throw new AppError(400, 'CODE_INVALIDE', 'Code incorrect ou expiré.', { code: 'Code incorrect ou expiré.' });
  res.json({ message: 'Mot de passe modifié. Vous pouvez vous connecter.' });
});

auth.get('/me', authenticate, async (req, res) => { res.json(await profile(pool, req.user.id)); });

auth.patch('/me', authenticate, async (req, res) => {
  const b = z.object({ full_name: text('Nom complet', 120, 2), phone, address: text('Adresse', 300, 3), district: nullable(80).optional() }).parse(req.body);
  await tx(async (db) => {
    await db.query('UPDATE users SET full_name=$2, phone=$3, address=$4, district=CASE WHEN $6 THEN $5 ELSE district END, updated_at=now() WHERE id=$1', [req.user.id, b.full_name, b.phone, b.address, b.district ?? null, 'district' in req.body]);
    await db.query('UPDATE beneficiaries SET phone=$2, address=$3, updated_at=now() WHERE user_id=$1', [req.user.id, b.phone, b.address]);
    await log(db, req.user.id, 'PROFIL_MODIFIE', 'user', req.user.id);
  });
  res.json(await profile(pool, req.user.id));
});

auth.post('/change-password', authenticate, limiter, async (req, res) => {
  const b = z.object({ current_password: z.string().min(1, 'Mot de passe actuel obligatoire.').max(200), password }).parse(req.body);
  const u = await one(pool, 'SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await bcrypt.compare(b.current_password, u!.password_hash))) throw invalid('current_password', 'Mot de passe actuel incorrect.');
  const hash = await bcrypt.hash(b.password, config.isTest ? 4 : 12);
  await tx(async (db) => {
    await db.query('UPDATE users SET password_hash=$2, updated_at=now() WHERE id=$1', [req.user.id, hash]);
    await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL', [req.user.id, req.user.session_id]);
    await log(db, req.user.id, 'MOT_DE_PASSE_MODIFIE', 'user', req.user.id);
  });
  res.json({ message: 'Mot de passe modifié.' });
});
