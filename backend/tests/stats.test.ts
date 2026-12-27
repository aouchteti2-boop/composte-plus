import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ask, collected, declare, finishedBatch, pool, request, app, today, world, type World } from './helpers.js';

let w: World;
beforeAll(async () => {
  w = await world();
  await declare(w, 100);                                   // déclaré, jamais collecté
  const x = await declare(w, 1000); await w.citizen.post(`/declarations/${x}/cancel`); // annulé : exclu
  await ask(w, [await declare(w, 50, w.citizen2)], w.citizen2); // demandé, non confirmé
  await collected(w, 40, 30);                              // collecté, jamais traité
  const { batch } = await finishedBatch(w, 60, 24);        // collecté 60, traité 60, produit 24
  const ben = (await w.manager.post('/beneficiaries', { name: 'Ferme', type: 'AGRICULTEUR' })).body.id;
  await w.manager.post('/distributions', { batch_id: batch, beneficiary_id: ben, quantity_kg: 9, distributed_on: today() });
});
afterAll(() => pool.end());
const dash = async (q = '') => (await w.admin.get('/stats/dashboard' + q)).body;

describe('Indicateurs', () => {
  it('sépare déclaré, collecté, traité, produit et distribué', async () => {
    expect(await dash()).toMatchObject({ declared_kg: 250, collected_kg: 90, processed_kg: 60, produced_kg: 24, distributed_kg: 9, stock_kg: 15, average_yield: 40, requests: 3, completed: 2, completion_rate: 66.7, batches: 1 });
  });
  it('filtre par période', async () => {
    expect(await dash('?from=2020-01-01&to=2020-12-31')).toMatchObject({ declared_kg: 0, collected_kg: 0, processed_kg: 0, produced_kg: 0, completion_rate: null, by_month: [] });
    expect((await dash(`?from=${today()}&to=${today()}`)).collected_kg).toBe(90);
  });
  it('filtre par type, statut, centre et catégorie', async () => {
    expect(await dash('?type=RESTAURANT')).toMatchObject({ declared_kg: 50, collected_kg: 0 });
    expect(await dash('?status=EN_ATTENTE')).toMatchObject({ requests: 1, collected_kg: 0, declared_kg: 50 });
    expect(await dash(`?centre=${w.centre2}`)).toMatchObject({ collected_kg: 0, produced_kg: 0 });
    expect(await dash(`?category=${w.category}`)).toMatchObject({ collected_kg: 90 });
    expect(await dash(`?category=${w.category + 1}`)).toMatchObject({ collected_kg: 0, declared_kg: 0 });
  });
  it('liste le travail du jour, réservé à l’administration', async () => {
    const t = (await w.admin.get('/stats/today')).body;
    expect(t).toMatchObject({ to_assign: { count: 1, items: [{ estimated_kg: 50, status: 'EN_ATTENTE' }] }, upcoming: { count: 0, late: 0 }, unbatched_kg: 30, batches: { count: 0 } });
    expect(t.centres.reduce((n: number, c: any) => n + c.stock_kg, 0)).toBe(15);
    expect((await w.citizen.get('/stats/today')).status).toBe(403); expect((await w.manager.get('/stats/today')).status).toBe(403);
  });
  it('publie seulement des totaux sur la page d’accueil', async () => {
    const r = await request(app).get('/api/public'); expect(r.status).toBe(200);
    expect(r.body).toEqual({ declared_kg: 250, collected_kg: 90, processed_kg: 60, produced_kg: 24, distributed_kg: 9, demo: false });
  });
  it('calcule la contribution personnelle', async () => {
    expect((await w.citizen.get('/stats/me')).body).toMatchObject({ declared_kg: 200, collected_kg: 90, processed_kg: 60, completed: 2 });
    expect((await w.citizen2.get('/stats/me')).body).toMatchObject({ declared_kg: 50, collected_kg: 0, processed_kg: 0 });
  });
  it('fournit les sept objectifs et les quatre ODD', async () => {
    expect((await w.admin.get('/stats/objectives')).body).toHaveLength(7);
    const odd = (await w.admin.get('/stats/odd')).body; expect(odd.map((o: any) => o.number)).toEqual([11, 12, 13, 15]);
  });
});

describe('Rapports', () => {
  it('produit chaque rapport en JSON, CSV et PDF', async () => {
    const list = (await w.admin.get('/reports')).body; expect(list).toHaveLength(9);
    for (const { key } of list) {
      expect((await w.admin.get(`/reports/${key}`)).status, key).toBe(200);
      expect((await w.admin.get(`/reports/${key}?format=csv&from=2020-01-01&to=${today()}`)).status, key).toBe(200);
      const pdf = await w.admin.get(`/reports/${key}?format=pdf`).buffer().parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); });
      expect((pdf.body as Buffer).subarray(0, 5).toString(), key).toBe('%PDF-');
    }
  });
  it('totalise uniquement les quantités confirmées', async () => { expect((await w.admin.get('/reports/dechets_collectes')).body.totals.kg).toBe(90); });
  it('neutralise les formules dans le CSV', async () => {
    await request(app).post('/api/auth/register').send({ full_name: '=1+1 Pirate', email: 'p@test.tn', phone: '+216 00 000 000', password: 'Secret123', user_type: 'CITOYEN', address: 'Tunis' })
      .then((r) => request(app).post('/api/declarations').set('Authorization', `Bearer ${r.body.token}`).send({ category_id: w.category, estimated_kg: 1, address: 'Tunis', preferred_date: today() }));
    const t = (await w.admin.get('/reports/declarations?format=csv')).text; expect(t).toContain("'=1+1"); expect(t).toContain('1,00');
  });
});
