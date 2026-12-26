import pg from 'pg';
import { config } from './config.js';

// numeric et bigint -> number (les masses restent très en dessous des limites de précision)
pg.types.setTypeParser(1700, (v) => Number(v));
pg.types.setTypeParser(20, (v) => Number(v));
// date -> chaîne AAAA-MM-JJ, pour éviter tout décalage de fuseau horaire
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: true } : undefined,
  max: 10,
  options: '-c timezone=Africa/Tunis',
});
pool.on('error', (e) => console.error('Connexion PostgreSQL perdue :', e.message));

export type Db = Pick<pg.PoolClient, 'query'>;

export async function many<T = any>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query(sql, params)).rows as T[];
}
export async function one<T = any>(db: Db, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await db.query(sql, params)).rows[0] as T | undefined;
}

/** Exécute fn dans une transaction : tout est enregistré, ou rien. */
export async function tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

/** Construit une clause WHERE paramétrée. "?" est remplacé par le numéro du paramètre. */
export class Where {
  private parts: string[] = [];
  params: unknown[] = [];
  add(sql: string, ...values: unknown[]) {
    if (values.some((v) => v === undefined || v === '')) return this;
    let i = 0;
    this.parts.push(sql.replace(/\?/g, () => { this.params.push(values[i++]); return `$${this.params.length}`; }));
    return this;
  }
  /** Recherche insensible à la casse sur plusieurs colonnes. */
  search(term: string | undefined, cols: string[]) {
    if (!term) return this;
    this.params.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
    this.parts.push(`(${cols.map((c) => `${c} ILIKE $${this.params.length}`).join(' OR ')})`);
    return this;
  }
  get sql() { return this.parts.length ? `WHERE ${this.parts.join(' AND ')}` : ''; }
}

export async function paginate(db: Db, select: string, where: Where, orderBy: string, page: number, size: number) {
  const n = where.params.length;
  const rows = await many(db,
    `SELECT q.*, count(*) OVER() AS _total FROM (${select} ${where.sql}) q ORDER BY ${orderBy} LIMIT $${n + 1} OFFSET $${n + 2}`,
    [...where.params, size, (page - 1) * size]);
  const total = rows[0]?._total ?? (page > 1 ? (await one(db, `SELECT count(*) AS n FROM (${select} ${where.sql}) q`, where.params))!.n : 0);
  rows.forEach((r) => delete r._total);
  return { items: rows, total, page, size };
}
