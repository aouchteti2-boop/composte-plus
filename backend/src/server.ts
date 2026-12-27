import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app } from './app.js';
import { config } from './lib/config.js';
import { completeDemo } from './demo-extra.js';
import { one, pool, tx } from './lib/db.js';
import { migrate } from './migrate.js';

await migrate();
// Démonstration en ligne : remplit une base vide au premier démarrage, puis la complète quand de nouvelles fonctions arrivent.
if (process.env.ALLOW_DEMO_DATA === 'true') {
  const script = fileURLToPath(new URL('./seed.js', import.meta.url));
  if (!(await one(pool, 'SELECT 1 FROM users LIMIT 1')) && existsSync(script)) execFileSync(process.execPath, [script], { stdio: 'inherit' });
  else if (process.env.DEMO_PASSWORD) await tx((db) => completeDemo(db, process.env.DEMO_PASSWORD!));
}
app.listen(config.port, () => console.log(`COMPOSTE PLUS : API disponible sur http://localhost:${config.port}/api`));
