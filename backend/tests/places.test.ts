import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { completeDemo } from '../src/demo-extra.js';
import { allowedEndpoint } from '../src/lib/push.js';
import { app, ask, assign, collected, declare, makeUser, pool, request, today, world, type World } from './helpers.js';

let w: World;
beforeAll(async () => { w = await world(); });
afterAll(() => pool.end());

describe('Carte', () => {
  it('place les demandes et les centres, selon le rôle', async () => {
    const d = await declare(w, 5); const body = { declaration_ids: [d], address: 'Rue 1, Tunis', preferred_date: today() };
    expect((await w.citizen.post('/collections', { ...body, latitude: 36.8 })).status).toBe(400);
    const r = (await w.citizen.post('/collections', { ...body, latitude: 36.8, longitude: 10.18 })).body; expect(r).toMatchObject({ latitude: 36.8, longitude: 10.18 });
    const sans = await ask(w, [await declare(w, 3)]);
    const c = (await w.admin.get('/centres')).body[0]; await w.admin.put(`/centres/${c.id}`, { ...c, latitude: 36.67, longitude: 10.29 });
    let m = (await w.admin.get('/map')).body; expect(m.centres).toHaveLength(1); expect(m.requests.map((x: any) => x.id)).toEqual([r.id]); expect(m.missing.map((x: any) => x.id)).toEqual([sans]);
    expect((await w.agent.get('/map')).body.requests).toHaveLength(0);
    await assign(w, r.id); await assign(w, sans);
    expect((await w.agent2.post(`/collections/${sans}/position`, { latitude: 36.7, longitude: 10.2 })).status).toBe(403);
    expect((await w.agent.post(`/collections/${sans}/position`, { latitude: 36.7, longitude: 10.2 })).status).toBe(200);
    m = (await w.agent.get('/map')).body; expect(m.requests).toHaveLength(2); expect(m.missing).toHaveLength(0);
    expect((await w.agent2.get('/map')).body.requests).toHaveLength(0); expect((await w.citizen.get('/map')).status).toBe(403);
  });
});

describe('Confirmation hors connexion', () => {
  it("n'enregistre qu'une fois une pesée envoyée deux fois, même sans début signalé", async () => {
    const d = await declare(w, 8); const r = await ask(w, [d]); await assign(w, r);
    const body = { collected_on: today(), client_ref: randomUUID(), items: [{ declaration_id: d, collected_kg: 7.5 }] };
    expect((await w.agent.post(`/collections/${r}/confirm`, { ...body, client_ref: undefined })).status).toBe(409);
    for (let i = 0; i < 2; i++) { const a = await w.agent.post(`/collections/${r}/confirm`, body); expect(a.status).toBe(200); expect(a.body).toMatchObject({ status: 'COLLECTEE', collected_kg: 7.5 }); }
    expect((await w.agent.post(`/collections/${r}/confirm`, { ...body, client_ref: randomUUID() })).body.code).toBe('DEJA_CONFIRMEE');
    expect((await w.agent.get(`/collections/${r}`)).body.history.map((h: any) => h.status)).toEqual(['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS', 'COLLECTEE']);
  });
});

describe('Classement', () => {
  it('compte les kilos confirmés et masque un quartier avec un seul participant', async () => {
    w = await world(); await collected(w, 100, 30);
    await w.citizen.patch('/auth/me', { full_name: 'Citoyen Test', phone: '+216 00 000 000', address: 'Tunis', district: 'El Menzah' });
    expect((await w.citizen.get('/ranking')).body).toMatchObject({ has_place: true, items: [] });
    await w.citizen2.patch('/auth/me', { full_name: 'Resto Test', phone: '+216 00 000 000', address: 'Tunis', district: ' el menzah ' });
    const d = await declare(w, 20, w.citizen2); const r = await ask(w, [d], w.citizen2); await assign(w, r); await w.agent.post(`/collections/${r}/start`); await w.agent.post(`/collections/${r}/confirm`, { collected_on: today(), items: [{ declaration_id: d, collected_kg: 12 }] });
    expect((await w.citizen.get('/ranking')).body.items).toEqual([{ rank: 1, name: expect.stringMatching(/menzah/i), kg: 42, people: 2, mine: true }]);
    expect((await w.agent.get('/ranking')).body).toMatchObject({ has_place: false, items: [{ mine: false }] });
    expect((await w.citizen.get('/ranking?by=ecole')).body.items).toEqual([]);
    await w.citizen.patch('/auth/me', { full_name: 'Citoyen Test', phone: '+216 00 000 000', address: 'Tunis' }); expect((await w.citizen.get('/auth/me')).body.district).toBe('El Menzah');
  });
});

describe('Notifications du navigateur', () => {
  it('garde une seule clé et refuse une adresse inconnue', async () => {
    const [a, b] = [await w.agent.get('/push/key'), await w.admin.get('/push/key')]; expect(a.body.key).toBe(b.body.key); expect(JSON.stringify(a.body)).not.toContain('private');
    const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
    expect((await w.agent.post('/push/subscribe', { endpoint: 'https://169.254.169.254/x', keys })).status).toBe(400);
    expect((await w.agent.post('/push/subscribe', { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys })).status).toBe(204);
    expect((await w.admin.post('/push/unsubscribe', { endpoint: 'https://fcm.googleapis.com/fcm/send/abc' })).status).toBe(204);
    expect((await pool.query('SELECT user_id FROM push_subscriptions')).rows).toEqual([{ user_id: w.agent.id }]);
    expect(allowedEndpoint('https://googleapis.com.evil.tn/x')).toBe(false); expect(allowedEndpoint('http://fcm.googleapis.com/x')).toBe(false);
    expect((await request(app).get('/api/push/key')).status).toBe(401);
  });
});

describe('Compléments de démonstration', () => {
  it('ne touche pas une vraie base et ne crée pas de doublon', async () => {
    const n = async () => (await pool.query('SELECT count(*) AS n FROM users')).rows[0].n; const before = await n(); await completeDemo(pool as any, 'x'); expect(await n()).toBe(before);
    await makeUser('ADMIN'); await pool.query("UPDATE users SET is_demo=true WHERE role_code IN ('ADMIN','COLLECTEUR')"); await pool.query("UPDATE composting_centres SET name=name||' (démo)'");
    await completeDemo(pool as any, 'x'); const after = await n(); await completeDemo(pool as any, 'x'); expect(await n()).toBe(after); expect(after).toBe(before + 3);
    expect((await w.admin.get('/ranking?by=ecole&period=tout')).body.items.map((i: any) => i.name)).toEqual(['École Les Pins (démo)', 'École Ibn Khaldoun (démo)']);
  });
});
