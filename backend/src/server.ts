import { app } from './app.js';
import { config } from './lib/config.js';
import { migrate } from './migrate.js';

await migrate();
app.listen(config.port, () => console.log(`COMPOSTE PLUS : API disponible sur http://localhost:${config.port}/api`));
