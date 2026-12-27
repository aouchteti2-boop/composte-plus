import { Router } from 'express';
import { z } from 'zod';
import { can, requires } from '../lib/auth.js';
import { many, one, pool, Where } from '../lib/db.js';
import { invalid } from '../lib/errors.js';
import { allowedEndpoint, pushKeys } from '../lib/push.js';
import { today } from '../lib/validate.js';

// ---------- Carte ----------
export const map = Router();
map.get('/', requires('centres.manage', 'collections.manage', 'collections.perform', 'batches.manage'), async (req, res) => {
  const u = req.user; const all = can(u, 'collections.manage');
  const cw = new Where().add("c.status <> ? AND c.latitude IS NOT NULL", 'FERME'); if (!can(u, 'centres.manage', 'collections.perform')) cw.add('c.manager_id = ?', u.id);
  const rw = new Where().add('r.status = ANY(?)', ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS']); if (!all) rw.add('(a.collector_id = ? OR c.manager_id = ?)', u.id, u.id);
  const [centres, requests] = await Promise.all([
    many(pool, `SELECT c.id, c.name, c.address, c.phone, c.status, c.latitude, c.longitude FROM composting_centres c ${cw.sql} ORDER BY c.name`, cw.params),
    many(pool, `SELECT r.id, r.status, r.address, r.latitude, r.longitude, r.preferred_date, p.full_name AS requester_name, a.scheduled_on, a.centre_id, a.collector_id, g.full_name AS collector_name,
      (SELECT coalesce(sum(d.estimated_kg),0) FROM collection_request_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE i.request_id=r.id) AS estimated_kg
      FROM collection_requests r JOIN users p ON p.id=r.requester_id LEFT JOIN collection_assignments a ON a.request_id=r.id AND a.is_current LEFT JOIN users g ON g.id=a.collector_id LEFT JOIN composting_centres c ON c.id=a.centre_id
      ${rw.sql} ORDER BY coalesce(a.scheduled_on, r.preferred_date), r.id LIMIT 500`, rw.params),
  ]);
  res.json({ centres, requests: requests.filter((r) => r.latitude !== null), missing: requests.filter((r) => r.latitude === null) });
});

// ---------- Classement ----------
export const ranking = Router();
/** Seuls les kilos pesés et confirmés comptent. Un quartier n'apparaît qu'à partir de deux participants, pour ne pas révéler l'activité d'une seule personne. */
ranking.get('/', async (req, res) => {
  const q = z.object({ by: z.enum(['quartier', 'ecole']).default('quartier'), period: z.enum(['mois', 'tout']).default('mois') }).parse(req.query);
  const params: unknown[] = []; const month = q.period === 'mois' ? (params.push(today()), "AND date_trunc('month', f.collected_on) = date_trunc('month', $1::date)") : '';
  const school = q.by === 'ecole'; const key = school ? 'o.id::text' : 'lower(trim(u.district))'; const name = school ? 'min(o.name)' : 'min(trim(u.district))';
  const rows = await many(pool, `SELECT ${key} AS key, ${name} AS name, sum(i.collected_kg) AS kg, count(DISTINCT u.id) AS people
    FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id JOIN waste_declarations d ON d.id=i.declaration_id JOIN users u ON u.id=d.user_id LEFT JOIN organizations o ON o.id=u.organization_id
    WHERE i.collected_kg > 0 ${month} AND ${school ? "u.user_type='ECOLE' AND o.id IS NOT NULL" : "coalesce(trim(u.district),'') <> ''"}
    GROUP BY 1 ${school ? '' : 'HAVING count(DISTINCT u.id) >= 2'} ORDER BY kg DESC, name LIMIT 50`, params);
  const me = await one(pool, 'SELECT district, organization_id, user_type FROM users WHERE id=$1', [req.user.id]);
  const mine = school ? (me!.user_type === 'ECOLE' ? String(me!.organization_id) : null) : me!.district?.trim().toLowerCase() || null;
  res.json({ by: q.by, period: q.period, has_place: mine !== null, items: rows.map(({ key: k, ...r }, i) => ({ rank: i + 1, ...r, mine: k === mine })) });
});
/** Quartiers déjà saisis par plusieurs personnes, proposés pour éviter les doublons. */
ranking.get('/districts', async (_req, res) => {
  res.json((await many(pool, "SELECT min(trim(district)) AS name FROM users WHERE coalesce(trim(district),'') <> '' GROUP BY lower(trim(district)) HAVING count(*) >= 2 ORDER BY 1")).map((r) => r.name));
});

// ---------- Notifications du navigateur ----------
export const push = Router();
push.get('/key', async (_req, res) => { res.json({ key: (await pushKeys()).publicKey }); });
push.post('/subscribe', async (req, res) => {
  const b = z.object({ endpoint: z.string().max(1000), keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }) }).parse(req.body);
  if (!allowedEndpoint(b.endpoint)) throw invalid('endpoint', "Ce navigateur n'est pas pris en charge pour les notifications.");
  await pool.query('INSERT INTO push_subscriptions (user_id,endpoint,p256dh,auth) VALUES ($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET user_id=$1,p256dh=$3,auth=$4', [req.user.id, b.endpoint, b.keys.p256dh, b.keys.auth]);
  res.status(204).end();
});
push.post('/unsubscribe', async (req, res) => {
  const b = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
  await pool.query('DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2', [b.endpoint, req.user.id]); res.status(204).end();
});
