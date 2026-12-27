import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collected, declare, finishedBatch, pool, today, world, type World } from './helpers.js';

let w: World;
beforeAll(async () => { w = await world(); });
afterAll(() => pool.end());
const visit = async (who = w.citizen) => (await who.post('/kompi')).body;

describe('Kompi', () => {
  it('dort tant que rien n’est confirmé, même après une déclaration', async () => {
    expect(await visit()).toMatchObject({ stage: 1, streak: 1, onboarded: false, badges: [] });
    await declare(w, 500);
    const s = await visit(); expect(s).toMatchObject({ stage: 1, collected_kg: 0, month_kg: 0 }); expect(s.new_badges).toEqual(['premiere-declaration']);
  });
  it('s’éveille avec une collecte confirmée', async () => {
    await w.citizen.post('/kompi/seen'); await collected(w, 9, 6);
    const s = await visit(); expect(s).toMatchObject({ stage: 2, collected_kg: 6, month_kg: 6, goal_kg: 10 }); expect(s.new_badges).toEqual(['premiere-collecte']);
  });
  it('fleurit quand le lot est terminé et valide l’objectif du mois', async () => {
    await finishedBatch(w, 8, 3);
    const s = await visit(); expect(s.stage).toBe(4); expect(s.badges).toEqual(expect.arrayContaining(['premier-compost', 'collecte-10', `objectif-${today().slice(0, 7)}`]));
    expect((await visit(w.citizen2)).stage).toBe(1);
  });
  it('compte les jours consécutifs et repart à 1 après une interruption', async () => {
    const add = (n: number) => pool.query('INSERT INTO companion_days VALUES ($1, $2::date - $3::int)', [w.citizen2.id, today(), n]);
    await add(1); await add(2); await add(4); expect((await visit(w.citizen2)).streak).toBe(3);
  });
  it('règle l’objectif et refuse les valeurs invalides et les autres rôles', async () => {
    expect((await w.citizen.put('/kompi/goal', { monthly_kg: 25 })).status).toBe(200); expect((await visit()).goal_kg).toBe(25);
    expect((await w.citizen.put('/kompi/goal', { monthly_kg: 0.5 })).status).toBe(400); expect((await w.agent.post('/kompi')).status).toBe(403);
  });
});
