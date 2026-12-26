import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import { one, pool } from './db.js';
import { AppError, forbidden } from './errors.js';

export interface CurrentUser {
  id: number; full_name: string; email: string; role_code: string; user_type: string; permissions: string[]; session_id: number;
}
declare global { namespace Express { interface Request { user: CurrentUser } } }

export const COOKIE = 'cp_session';
export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, secure: config.isProd, path: '/api', maxAge: config.sessionDays * 86400_000 };

/** Vérifie la session à chaque requête : une désactivation ou un changement de rôle prend effet immédiatement. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const cookie = req.cookies?.[COOKIE] as string | undefined;
  const token = bearer ?? cookie;
  if (!token) throw new AppError(401, 'NON_CONNECTE', 'Vous devez être connecté.');
  // Protection CSRF : un site tiers ne peut pas ajouter cet en-tête sans accord CORS.
  if (!bearer && !['GET', 'HEAD'].includes(req.method) && req.headers['x-client'] !== 'web') throw forbidden();
  const user = await one<CurrentUser>(pool, `
    SELECT u.id, u.full_name, u.email, u.role_code, u.user_type, s.id AS session_id,
           ARRAY(SELECT permission_code FROM role_permissions WHERE role_code = u.role_code) AS permissions
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.is_active`, [sha256(token)]);
  if (!user) throw new AppError(401, 'SESSION_EXPIREE', 'Votre session a expiré. Reconnectez-vous.');
  req.user = user;
  next();
}

export const can = (user: CurrentUser, ...perms: string[]) => perms.some((p) => user.permissions.includes(p));
/** Exige au moins une des permissions indiquées. */
export const requires = (...perms: string[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!can(req.user, ...perms)) throw forbidden();
  next();
};
