import { Router } from 'express';
import { z } from 'zod';
import { requires } from '../lib/auth.js';
import { many, one, pool, tx, type Db } from '../lib/db.js';
import { kg, today } from '../lib/validate.js';

/** Dawra accompagne le producteur. Son évolution ne dépend que de quantités confirmées, jamais des estimations. */
export const dawra = Router();
dawra.use(requires('declarations.create'));

const DEFAULT_GOAL = 10;

async function streak(db: Db, uid: number) {
  // Jours consécutifs jusqu'à aujourd'hui : une suite de dates moins leur rang donne une valeur constante.
  const r = await one(db, `WITH s AS (SELECT day, day - (row_number() OVER (ORDER BY day))::int AS g FROM companion_days WHERE user_id=$1)
    SELECT count(*) AS n FROM s WHERE g = (SELECT g FROM s WHERE day = $2::date)`, [uid, today()]);
  return r!.n as number;
}

async function state(db: Db, uid: number) {
  const f = (await one(db, `SELECT
    (SELECT count(*) FROM waste_declarations WHERE user_id=$1) AS declarations,
    (SELECT count(*) FROM collection_requests WHERE requester_id=$1) AS requests,
    (SELECT count(DISTINCT article_id) FROM article_views WHERE user_id=$1) AS articles,
    coalesce((SELECT sum(i.collected_kg) FROM collection_confirmation_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE d.user_id=$1),0) AS collected_kg,
    coalesce((SELECT sum(i.collected_kg) FROM collection_confirmation_items i JOIN waste_declarations d ON d.id=i.declaration_id JOIN collection_confirmations c ON c.id=i.confirmation_id
      WHERE d.user_id=$1 AND date_trunc('month', c.collected_on) = date_trunc('month', $2::date)),0) AS month_kg,
    (SELECT coalesce(max(CASE WHEN b.status IN ('TERMINE','ARCHIVE') THEN 4 WHEN b.status IN ('EN_COMPOSTAGE','EN_MATURATION') THEN 3 END),0)
      FROM batch_inputs n JOIN compost_batches b ON b.id=n.batch_id JOIN collection_confirmation_items i ON i.id=n.confirmation_item_id JOIN waste_declarations d ON d.id=i.declaration_id WHERE d.user_id=$1) AS batch_stage,
    coalesce((SELECT monthly_kg FROM companion_goals WHERE user_id=$1), $3) AS goal_kg`, [uid, today(), DEFAULT_GOAL]))!;
  // 1 endormie, 2 éveillée (collecte confirmée), 3 en germe (compostage commencé), 4 en fleur (compost produit)
  const stage = Math.max(f.batch_stage, f.collected_kg > 0 ? 2 : 1);
  const steps = [
    { key: 'declaration', done: f.declarations > 0 }, { key: 'demande', done: f.requests > 0 },
    { key: 'article', done: f.articles > 0 }, { key: 'collecte', done: f.collected_kg > 0 },
  ];
  const { batch_stage: _b, ...facts } = f;
  return { stage, ...facts, streak: await streak(db, uid), steps, onboarded: steps.every((s) => s.done) };
}

/** Enregistre la visite du jour, attribue les badges gagnés et renvoie l'état de Dawra. */
dawra.post('/', async (req, res) => {
  const uid = req.user.id;
  res.json(await tx(async (db) => {
    await db.query('INSERT INTO companion_days (user_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING', [uid, today()]);
    const s = await state(db, uid);
    const earned = [
      s.declarations >= 1 && 'premiere-declaration', s.collected_kg > 0 && 'premiere-collecte', s.collected_kg >= 10 && 'collecte-10', s.collected_kg >= 50 && 'collecte-50', s.collected_kg >= 100 && 'collecte-100',
      s.stage >= 4 && 'premier-compost', s.articles >= 3 && 'lecteur', s.streak >= 7 && 'serie-7', s.streak >= 30 && 'serie-30', s.month_kg >= s.goal_kg && `objectif-${today().slice(0, 7)}`,
    ].filter(Boolean);
    if (earned.length) await db.query('INSERT INTO companion_badges (user_id, badge) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING', [uid, earned]);
    const badges = await many(db, 'SELECT badge, seen FROM companion_badges WHERE user_id=$1 ORDER BY earned_at, badge', [uid]);
    return { ...s, badges: badges.map((b) => b.badge), new_badges: badges.filter((b) => !b.seen).map((b) => b.badge) };
  }));
});
dawra.post('/seen', async (req, res) => { await pool.query('UPDATE companion_badges SET seen=true WHERE user_id=$1 AND NOT seen', [req.user.id]); res.status(204).end(); });
dawra.put('/goal', async (req, res) => {
  const b = z.object({ monthly_kg: kg('Objectif', 50_000).refine((v) => v >= 1, 'Objectif : 1 kg minimum.') }).parse(req.body);
  await pool.query('INSERT INTO companion_goals (user_id, monthly_kg) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET monthly_kg=$2, updated_at=now()', [req.user.id, b.monthly_kg]);
  res.json({ monthly_kg: b.monthly_kg });
});
