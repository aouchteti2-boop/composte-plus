import * as webpush from 'web-push';
import { config } from './config.js';
import { many, one, pool } from './db.js';

let keys: Promise<{ publicKey: string; privateKey: string }> | undefined;
/** Clés du serveur, créées au premier usage puis gardées dans la base. */
export function pushKeys() {
  return keys ??= (async () => {
    const fresh = webpush.generateVAPIDKeys();
    await pool.query("INSERT INTO app_settings (key, value) VALUES ('vapid', $1) ON CONFLICT DO NOTHING", [JSON.stringify(fresh)]);
    const k = JSON.parse((await one(pool, "SELECT value FROM app_settings WHERE key='vapid'"))!.value);
    webpush.setVapidDetails(config.publicUrl, k.publicKey, k.privateKey);
    return k;
  })().catch((e) => { keys = undefined; throw e; });
}

/** Services de notification des navigateurs connus : le serveur n'envoie jamais de requête vers une autre adresse. */
const HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
export function allowedEndpoint(url: string) {
  try { const u = new URL(url); return u.protocol === 'https:' && !u.port && HOSTS.some((h) => h.test(u.hostname)); } catch { return false; }
}

/** Envoie aux navigateurs abonnés les notifications créées par la dernière opération. */
export async function flushPush() {
  const list = await many(pool, 'UPDATE notifications SET pushed=true WHERE NOT pushed RETURNING id, user_id, title, message, entity_type, entity_id');
  if (!list.length) return;
  const subs = await many(pool, 'SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ANY($1)', [[...new Set(list.map((n) => n.user_id))]]);
  if (!subs.length) return;
  await pushKeys();
  await Promise.allSettled(list.flatMap((n) => subs.filter((s) => s.user_id === n.user_id).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ id: n.id, title: n.title, message: n.message, type: n.entity_type, entity: n.entity_id }), { TTL: 86_400, timeout: 10_000 });
    } catch (e: any) {
      // Abonnement supprimé par le navigateur.
      if (e.statusCode === 404 || e.statusCode === 410) await pool.query('DELETE FROM push_subscriptions WHERE id=$1', [s.id]);
      else console.error('Notification non envoyée :', e.statusCode ?? e.message);
    }
  })));
}
