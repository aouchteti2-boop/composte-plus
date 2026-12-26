import { many, type Db } from './db.js';

/** Journal d'activité : à appeler dans la même transaction que l'opération. */
export async function log(db: Db, userId: number | null, action: string, entityType: string, entityId: number | null, details: object = {}) {
  await db.query('INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [userId, action, entityType, entityId, details]);
}

export async function notify(db: Db, userIds: number[], type: string, title: string, message: string, entityType: string | null = null, entityId: number | null = null) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await db.query(`INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id)
    SELECT unnest($1::int[]), $2, $3, $4, $5, $6`, [ids, type, title, message, entityType, entityId]);
}

export async function adminIds(db: Db) {
  return (await many<{ id: number }>(db, "SELECT id FROM users WHERE role_code = 'ADMIN' AND is_active")).map((r) => r.id);
}
