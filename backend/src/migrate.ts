import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from './lib/db.js';

/** Applique, dans l'ordre et une seule fois, les fichiers SQL du dossier migrations. */
export async function migrate() {
  const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727274)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const f of (await readdir(dir)).filter((n) => n.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await client.query('BEGIN');
      try {
        await client.query(await readFile(dir + f, 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
        await client.query('COMMIT');
      } catch (e) { await client.query('ROLLBACK'); throw e; }
      console.log('Migration appliquée :', f);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(727274)');
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) migrate().then(() => pool.end());
