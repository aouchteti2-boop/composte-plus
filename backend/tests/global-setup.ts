import './env.js';
export default async function () {
  const { pool } = await import('../src/lib/db.js');
  if (!process.env.DATABASE_URL!.includes('test')) throw new Error('Les tests exigent une base dont le nom contient "test".');
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  const { migrate } = await import('../src/migrate.js');
  await migrate();
  await pool.end();
}
