import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authenticate } from './lib/auth.js';
import { config } from './lib/config.js';
import { one, pool } from './lib/db.js';
import { errorHandler, notFound } from './lib/errors.js';
import { beneficiaries, categories, centres, organizations } from './modules/actors.js';
import { auth } from './modules/auth.js';
import { batches } from './modules/batches.js';
import { collections } from './modules/collections.js';
import { articles, logs, notifications } from './modules/content.js';
import { kompi } from './modules/kompi.js';
import { declarations } from './modules/declarations.js';
import { distributions } from './modules/distributions.js';
import { flushPush } from './lib/push.js';
import { map, push, ranking } from './modules/places.js';
import { reports } from './modules/reports.js';
import { quantities, stats } from './modules/stats.js';
import { users } from './modules/users.js';

export const app = express();
app.disable('x-powered-by');
if (config.isProd) app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'] } },
  // OpenStreetMap demande de connaître le site qui affiche ses cartes.
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
app.use(cors({ origin: config.corsOrigins, credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

const api = express.Router();
api.get('/health', async (_req, res) => { await pool.query('SELECT 1'); res.json({ status: 'ok' }); });
/** Permet aux interfaces de signaler clairement la présence de données de démonstration. */
api.get('/meta', async (_req, res) => { res.json({ demo: !!(await one(pool, 'SELECT 1 FROM users WHERE is_demo LIMIT 1')) }); });
/** Chiffres publics de la page d'accueil : des totaux seulement, recalculés au plus une fois par minute. */
let figures: { at: number; data: unknown } | undefined;
api.get('/public', async (_req, res) => {
  if (!figures || Date.now() - figures.at > 60_000) {
    const q = await quantities({});
    figures = { at: Date.now(), data: { declared_kg: q.declared_kg, collected_kg: q.collected_kg, processed_kg: q.processed_kg, produced_kg: q.produced_kg, distributed_kg: q.distributed_kg, demo: !!(await one(pool, 'SELECT 1 FROM users WHERE is_demo LIMIT 1')) } };
  }
  res.json(figures.data);
});
api.use('/auth', auth);
api.use(authenticate);
api.use((req, res, next) => { if (req.method !== 'GET' && !config.isTest) res.on('finish', () => { flushPush().catch((e) => console.error('Notifications :', e.message)); }); next(); });
api.use('/users', users);
api.use('/organizations', organizations);
api.use('/centres', centres);
api.use('/beneficiaries', beneficiaries);
api.use('/categories', categories);
api.use('/declarations', declarations);
api.use('/kompi', kompi);
api.use('/dawra', kompi); // ancien nom, encore utilisé par les applications déjà installées
api.use('/collections', collections);
api.use('/batches', batches);
api.use('/distributions', distributions);
api.use('/articles', articles);
api.use('/notifications', notifications);
api.use('/logs', logs);
api.use('/map', map);
api.use('/ranking', ranking);
api.use('/push', push);
api.use('/stats', stats);
api.use('/reports', reports);
api.use(() => { throw notFound('Ressource'); });
app.use('/api', api);

// En production, le serveur livre aussi l'application web compilée (même origine que l'API).
const webDir = fileURLToPath(new URL('../../web/dist/', import.meta.url));
if (existsSync(webDir)) {
  app.use(express.static(webDir, { index: false }));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile('index.html', { root: webDir }) : next()));
}
app.use(errorHandler);
