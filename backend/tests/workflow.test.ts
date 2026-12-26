import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, ask, assign, collected, declaration, declare, finishedBatch, makeUser, pool, request, today, world, type World } from './helpers.js';

let w: World;
beforeAll(async () => { w = await world(); });
afterAll(() => pool.end());
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

describe('Déclarations', () => {
  it('enregistre une déclaration et notifie son auteur', async () => {
    const r = await w.citizen.post('/declarations', declaration(w, 12.5));
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ estimated_kg: 12.5, status: 'SOUMISE' });
    expect((await w.citizen.get('/notifications')).body.items[0].title).toBe('Déclaration enregistrée');
  });
  it.each([0, -5, 'abc', 1.234, 60000])('refuse la quantité %s', async (kg) => { expect((await w.citizen.post('/declarations', declaration(w, kg as number))).status).toBe(400); });
  it('refuse les informations manquantes et une date passée', async () => {
    const r = await w.citizen.post('/declarations', { estimated_kg: 5 });
    expect(r.status).toBe(400); expect(Object.keys(r.body.fields)).toEqual(expect.arrayContaining(['category_id', 'address', 'preferred_date']));
    expect((await w.citizen.post('/declarations', declaration(w, 5, { preferred_date: '2020-01-01' }))).status).toBe(400);
  });
  it('modifie partiellement sans effacer les autres champs, puis annule', async () => {
    const d = await declare(w, 5);
    const r = await w.citizen.patch(`/declarations/${d}`, { estimated_kg: 7 });
    expect(r.body).toMatchObject({ estimated_kg: 7, description: 'Épluchures' });
    expect((await w.citizen.post(`/declarations/${d}/cancel`)).body.status).toBe('ANNULEE');
    expect((await w.citizen.patch(`/declarations/${d}`, { estimated_kg: 8 })).status).toBe(409);
  });
  it('protège les déclarations des autres utilisateurs', async () => {
    const d = await declare(w, 5);
    expect((await w.citizen2.get(`/declarations/${d}`)).status).toBe(404);
    expect((await w.citizen2.patch(`/declarations/${d}`, { estimated_kg: 1 })).status).toBe(404);
    expect((await w.citizen2.post(`/declarations/${d}/cancel`)).status).toBe(404);
    expect((await w.agent.get('/declarations')).status).toBe(403);
    expect((await w.citizen2.get('/declarations')).body.total).toBe(0);
  });
  it('exige un motif de rejet', async () => {
    const d = await declare(w, 5);
    expect((await w.admin.post(`/declarations/${d}/review`, { decision: 'REJETEE' })).status).toBe(400);
    expect((await w.admin.post(`/declarations/${d}/review`, { decision: 'REJETEE', reason: 'Viande' })).body.status).toBe('REJETEE');
  });
  it('contrôle le contenu réel de la photo et son accès', async () => {
    const d = await declare(w, 5); const up = (b: Buffer, name: string) => request(app).put(`/api/declarations/${d}/photo`).set('Authorization', `Bearer ${w.citizen.token}`).attach('photo', b, { filename: name, contentType: 'image/png' });
    expect((await up(Buffer.from('<script>alert(1)</script>'), 'x.png')).status).toBe(400);
    expect((await up(Buffer.alloc(6 * 1024 * 1024), 'gros.png')).status).toBe(400);
    expect((await up(PNG, 'ok.png')).status).toBe(204);
    expect((await w.citizen.get(`/declarations/${d}/photo`)).headers['content-type']).toBe('image/png');
    expect((await w.citizen2.get(`/declarations/${d}/photo`)).status).toBe(404);
  });
});

describe('Collecte', () => {
  it('suit le parcours complet et refuse une seconde confirmation', async () => {
    const d = await declare(w, 10); const r = await ask(w, [d]);
    expect((await w.citizen.get(`/declarations/${d}`)).body.status).toBe('EN_COLLECTE');
    expect((await assign(w, r)).body).toMatchObject({ status: 'PLANIFIEE', collector_id: w.agent.id });
    const payload = { collected_on: today(), items: [{ declaration_id: d, collected_kg: 9.4 }] };
    expect((await w.agent.post(`/collections/${r}/confirm`, payload)).status).toBe(409);
    expect((await w.agent2.post(`/collections/${r}/start`)).status).toBe(403);
    expect((await w.citizen.post(`/collections/${r}/confirm`, payload)).status).toBe(403);
    await w.agent.post(`/collections/${r}/start`);
    expect((await w.citizen.post(`/collections/${r}/cancel`)).status).toBe(409);
    const ok = await w.agent.post(`/collections/${r}/confirm`, payload);
    expect(ok.body).toMatchObject({ status: 'COLLECTEE', collected_kg: 9.4 });
    expect(ok.body.history.map((h: any) => h.status)).toEqual(['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS', 'COLLECTEE']);
    expect((await w.agent.post(`/collections/${r}/confirm`, payload)).body.code).toBe('DEJA_CONFIRMEE');
  });
  it('n’accepte qu’une confirmation parmi plusieurs simultanées', async () => {
    const d = await declare(w, 10); const r = await ask(w, [d]); await assign(w, r); await w.agent.post(`/collections/${r}/start`);
    const all = await Promise.all(Array.from({ length: 5 }, () => w.agent.post(`/collections/${r}/confirm`, { collected_on: today(), items: [{ declaration_id: d, collected_kg: 10 }] })));
    expect(all.filter((x) => x.status === 200)).toHaveLength(1);
    expect((await pool.query('SELECT 1 FROM collection_confirmations WHERE request_id=$1', [r])).rowCount).toBe(1);
  });
  it('refuse une déclaration déjà en collecte ou appartenant à autrui', async () => {
    const d = await declare(w, 10); await ask(w, [d]);
    const again = { declaration_ids: [d], address: 'Rue 1', preferred_date: today() };
    expect((await w.citizen.post('/collections', again)).status).toBe(409); expect((await w.citizen2.post('/collections', again)).status).toBe(400);
  });
  it('libère les déclarations après une annulation ou un refus', async () => {
    const d = await declare(w, 10); const r = await ask(w, [d]);
    expect((await w.citizen.post(`/collections/${r}/cancel`)).body.status).toBe('ANNULEE');
    expect((await w.citizen.get(`/declarations/${d}`)).body.status).toBe('SOUMISE');
    const r2 = await ask(w, [d]); expect(r2).toBeTruthy();
    expect((await w.admin.post(`/collections/${r2}/refuse`)).status).toBe(400);
    expect((await w.admin.post(`/collections/${r2}/refuse`, { reason: 'Hors zone' })).body.status).toBe('REFUSEE');
    expect((await assign(w, r2)).body.code).toBe('TRANSITION_INVALIDE');
  });
  it('vérifie les quantités confirmées et la visibilité', async () => {
    const d = await declare(w, 10); const r = await ask(w, [d]); await assign(w, r); await w.agent.post(`/collections/${r}/start`);
    const c = (items: object[]) => w.agent.post(`/collections/${r}/confirm`, { collected_on: today(), items });
    expect((await c([{ declaration_id: d, collected_kg: 0 }])).status).toBe(400); expect((await c([{ declaration_id: d, collected_kg: -1 }])).status).toBe(400); expect((await c([{ declaration_id: 99999, collected_kg: 1 }])).status).toBe(400);
    expect((await w.agent2.get(`/collections/${r}`)).status).toBe(404); expect((await w.manager2.get(`/collections/${r}`)).status).toBe(404); expect((await w.manager.get(`/collections/${r}`)).status).toBe(200);
  });
});

describe('Compostage', () => {
  it('crée, alimente, suit, termine un lot et calcule le rendement', async () => {
    const c = await collected(w, 100, 80);
    const b = (await w.manager.post('/batches', { centre_id: w.centre, created_on: today() })).body;
    expect(b.reference).toMatch(/^LOT-\d{4}-\d{4}$/);
    const mon = (status: string, x: object = {}) => w.manager.post(`/batches/${b.id}/monitoring`, { monitored_on: today(), status, ...x });
    expect((await mon('EN_COMPOSTAGE')).body.code).toBe('TRANSITION_INVALIDE');
    await mon('EN_PREPARATION'); expect((await mon('EN_COMPOSTAGE')).body.code).toBe('LOT_VIDE');
    const add = (q: number) => w.manager.post(`/batches/${b.id}/inputs`, { items: [{ confirmation_item_id: c.item, quantity_kg: q }] });
    expect((await add(80.01)).body.code).toBe('INTRANT_EXCESSIF');
    await add(50); expect((await add(30)).body.input_kg).toBe(80); expect((await add(1)).body.code).toBe('INTRANT_EXCESSIF');
    await mon('EN_COMPOSTAGE', { observations: 'Mélange homogène' }); expect((await add(1)).status).toBe(409);
    expect((await mon('EN_COMPOSTAGE')).status).toBe(400); expect((await mon('EN_COMPOSTAGE', { actions: 'Retournement' })).status).toBe(201);
    const done = (final_kg: number, available_kg = final_kg) => w.manager.post(`/batches/${b.id}/complete`, { final_kg, available_kg, completed_on: today() });
    expect((await done(30)).body.code).toBe('TRANSITION_INVALIDE');
    await mon('EN_MATURATION'); expect((await mon('TERMINE')).status).toBe(409);
    expect((await done(81)).status).toBe(400); expect((await done(30, 31)).status).toBe(400); expect((await done(0)).status).toBe(400);
    const r = await done(28); expect(r.body).toMatchObject({ status: 'TERMINE', yield_percent: 35, remaining_kg: 28 });
    expect(r.body.monitoring).toHaveLength(6);
    expect((await w.manager.post(`/batches/${b.id}/archive`)).body.code).toBe('STOCK_RESTANT');
  });
  it('réserve chaque lot au gestionnaire de son centre', async () => {
    const b = (await w.manager.post('/batches', { centre_id: w.centre, created_on: today() })).body.id;
    expect((await w.manager2.get(`/batches/${b}`)).status).toBe(404); expect((await w.agent.get('/batches')).status).toBe(403);
    expect((await w.manager2.post('/batches', { centre_id: w.centre, created_on: today() })).status).toBe(400);
    const c = await collected(w, 5, 5); const other = (await w.manager2.post('/batches', { centre_id: w.centre2, created_on: today() })).body.id;
    expect((await w.manager2.post(`/batches/${other}/inputs`, { items: [{ confirmation_item_id: c.item, quantity_kg: 5 }] })).status).toBe(400);
  });
});

describe('Distribution', () => {
  it('met à jour le stock et refuse tout dépassement', async () => {
    const { batch } = await finishedBatch(w, 100, 40, 35); const ben = (await w.manager.post('/beneficiaries', { name: 'Ferme test', type: 'AGRICULTEUR' })).body.id;
    const give = (q: number, who = w.manager) => who.post('/distributions', { batch_id: batch, beneficiary_id: ben, quantity_kg: q, distributed_on: today() });
    expect((await give(36)).body.code).toBe('STOCK_INSUFFISANT'); expect((await give(20)).status).toBe(201);
    expect((await w.manager.get(`/batches/${batch}`)).body.remaining_kg).toBe(15);
    expect((await give(5, w.manager2)).status).toBe(404); expect((await give(-1)).status).toBe(400);
    const all = await Promise.all([give(10), give(10), give(10)]);
    expect(all.filter((x) => x.status === 201)).toHaveLength(1);
    expect((await give(5)).status).toBe(201); expect((await w.manager.get(`/batches/${batch}`)).body.remaining_kg).toBe(0);
    expect((await w.manager.post(`/batches/${batch}/archive`)).body.status).toBe('ARCHIVE');
  });
  it('protège aussi le stock au niveau de la base', async () => {
    const { batch } = await finishedBatch(w, 50, 10); const ben = (await w.manager.post('/beneficiaries', { name: 'Ferme 2', type: 'AGRICULTEUR' })).body.id;
    await expect(pool.query('INSERT INTO compost_distributions (batch_id,beneficiary_id,quantity_kg,distributed_on,recorded_by) VALUES ($1,$2,11,current_date,$3)', [batch, ben, w.manager.id])).rejects.toThrow('STOCK_INSUFFISANT');
  });
});

describe('Permissions', () => {
  it.each(['/users', '/logs', '/stats/dashboard', '/reports', '/organizations'])('réserve %s à l’administration', async (u) => {
    for (const a of [w.citizen, w.agent, w.manager]) expect((await a.get(u)).status).toBe(403);
    expect((await w.admin.get(u)).status).toBe(200);
  });
  it('empêche un agent engagé de changer de rôle', async () => {
    const r = await ask(w, [await declare(w, 3)]); await assign(w, r, w.agent2);
    expect((await w.admin.patch(`/users/${w.agent2.id}`, { is_active: false })).status).toBe(409);
  });
  it('masque les brouillons et ne compte que les lecteurs', async () => {
    const a = { title: 'Article', section: 'TRI', summary: 'Résumé', content: 'Contenu suffisant' };
    const id = (await w.admin.post('/articles', a)).body.id; expect((await w.citizen.get(`/articles/${id}`)).status).toBe(404);
    await w.admin.put(`/articles/${id}`, { ...a, is_published: true }); await w.citizen.get(`/articles/${id}`); await w.admin.get(`/articles/${id}`);
    expect((await w.admin.get('/articles')).body[0].views).toBe(1); expect((await w.citizen.post('/articles', a)).status).toBe(403);
  });
  it('donne au bénéficiaire le compost disponible, sans le reste', async () => {
    const f = await makeUser('BENEFICIAIRE', 'AGRICULTEUR'); expect((await f.get('/distributions/available')).status).toBe(200); expect((await f.get('/distributions/mine')).status).toBe(200); expect((await f.get('/distributions')).status).toBe(403);
  });
});
