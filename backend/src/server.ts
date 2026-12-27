import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app } from './app.js';
import { config } from './lib/config.js';
import { one, pool } from './lib/db.js';
import { migrate } from './migrate.js';

await migrate();
// Démonstration en ligne : remplit une base vide au premier démarrage, jamais ensuite.
if (process.env.ALLOW_DEMO_DATA === 'true' && !(await one(pool, 'SELECT 1 FROM users LIMIT 1'))) {
  const script = fileURLToPath(new URL('./seed.js', import.meta.url));
  if (existsSync(script)) execFileSync(process.execPath, [script], { stdio: 'inherit' });
}
app.listen(config.port, () => console.log(`COMPOSTE PLUS : API disponible sur http://localhost:${config.port}/api`));
