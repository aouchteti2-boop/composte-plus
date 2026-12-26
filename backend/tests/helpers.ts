import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/lib/db.js';
import { today } from '../src/lib/validate.js';

export { app, pool, request, today };
export const PASSWORD = 'Secret123';
let n = 0;

export async function reset() {
  await pool.query('TRUNCATE users, organizations, waste_declarations, composting_centres, collection_requests, compost_batches, beneficiaries, articles, notifications, activity_logs, sessions, password_resets RESTART IDENTITY CASCADE');
}
export async function makeUser(role: string, type = 'PROFESSIONNEL') {
  const email = `u${++n}@test.tn`;
  const { rows } = await pool.query("INSERT INTO users (full_name,email,phone,password_hash,role_code,user_type,address) VALUES ($1,$2,'+216 00 000 000',$3,$4,$5,'Tunis') RETURNING id", [`${role} ${n}`, email, bcrypt.hashSync(PASSWORD, 4), role, type]);
  const r = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return { id: rows[0].id as number, email, token: r.body.token as string, ...client(r.body.token) };
}
export function client(token: string) {
  const h = { Authorization: `Bearer ${token}` };
  return {
    get: (u: string) => request(app).get('/api' + u).set(h),
    post: (u: string, b: object = {}) => request(app).post('/api' + u).set(h).send(b),
    put: (u: string, b: object = {}) => request(app).put('/api' + u).set(h).send(b),
    patch: (u: string, b: object = {}) => request(app).patch('/api' + u).set(h).send(b),
    del: (u: string) => request(app).delete('/api' + u).set(h),
  };
}
export type Actor = Awaited<ReturnType<typeof makeUser>>;

/** Jeu d'acteurs complet avec un centre actif. */
export async function world() {
  await reset();
  const [admin, agent, agent2, manager, manager2, citizen, citizen2] = [await makeUser('ADMIN'), await makeUser('COLLECTEUR'), await makeUser('COLLECTEUR'), await makeUser('GESTIONNAIRE'), await makeUser('GESTIONNAIRE'), await makeUser('PRODUCTEUR', 'CITOYEN'), await makeUser('PRODUCTEUR', 'RESTAURANT')];
  const centre = (await admin.post('/centres', { name: 'Centre A', address: 'Mornag', manager_id: manager.id, capacity_kg: 1000 })).body.id as number;
  const centre2 = (await admin.post('/centres', { name: 'Centre B', address: 'Nabeul', manager_id: manager2.id })).body.id as number;
  const category = (await pool.query('SELECT id FROM waste_categories ORDER BY id LIMIT 1')).rows[0].id as number;
  return { admin, agent, agent2, manager, manager2, citizen, citizen2, centre, centre2, category };
}
export type World = Awaited<ReturnType<typeof world>>;

export const declaration = (w: World, kg = 10, extra: object = {}) => ({ category_id: w.category, estimated_kg: kg, description: 'Épluchures', address: 'Rue 1, Tunis', preferred_date: today(), ...extra });
export async function declare(w: World, kg = 10, who = w.citizen) { return (await who.post('/declarations', declaration(w, kg))).body.id as number; }
export async function ask(w: World, ids: number[], who = w.citizen) { return (await who.post('/collections', { declaration_ids: ids, address: 'Rue 1, Tunis', preferred_date: today() })).body.id as number; }
export const assign = (w: World, rid: number, agent = w.agent, centre = w.centre) => w.admin.post(`/collections/${rid}/assign`, { collector_id: agent.id, centre_id: centre, scheduled_on: today() });
/** Collecte confirmée de bout en bout ; renvoie l'identifiant de l'apport utilisable dans un lot. */
export async function collected(w: World, estimated: number, real: number) {
  const d = await declare(w, estimated); const r = await ask(w, [d]);
  await assign(w, r); await w.agent.post(`/collections/${r}/start`);
  const c = await w.agent.post(`/collections/${r}/confirm`, { collected_on: today(), items: [{ declaration_id: d, collected_kg: real }] });
  return { declaration: d, request: r, item: c.body.items[0].confirmation_item_id as number };
}
export async function finishedBatch(w: World, input: number, final: number, available = final) {
  const c = await collected(w, input, input);
  const b = (await w.manager.post('/batches', { centre_id: w.centre, created_on: today() })).body.id as number;
  await w.manager.post(`/batches/${b}/inputs`, { items: [{ confirmation_item_id: c.item, quantity_kg: input }] });
  for (const s of ['EN_PREPARATION', 'EN_COMPOSTAGE', 'EN_MATURATION']) await w.manager.post(`/batches/${b}/monitoring`, { monitored_on: today(), status: s });
  const done = await w.manager.post(`/batches/${b}/complete`, { final_kg: final, available_kg: available, completed_on: today() });
  return { batch: b, done };
}
