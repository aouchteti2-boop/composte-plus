import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as mail from '../src/lib/mail.js';
import { app, client, makeUser, PASSWORD, pool, request, reset } from './helpers.js';

const base = { full_name: 'Amira Test', email: 'Amira@Test.tn', phone: '+216 20 000 000', password: PASSWORD, user_type: 'CITOYEN', address: 'Rue 1, Tunis' };
const post = (u: string, b: object) => request(app).post('/api/auth' + u).send(b);
beforeAll(reset);
afterAll(() => pool.end());

describe('Inscription', () => {
  it('crée un compte producteur et ouvre une session', async () => {
    const r = await post('/register', base);
    expect(r.status).toBe(201);
    expect(r.body.user).toMatchObject({ email: 'amira@test.tn', role_code: 'PRODUCTEUR' });
    expect(JSON.stringify(r.body)).not.toContain('password');
    expect((await client(r.body.token).get('/auth/me')).status).toBe(200);
  });
  it('refuse une adresse déjà utilisée, même avec une autre casse', async () => {
    expect((await post('/register', { ...base, email: 'AMIRA@test.tn' })).body.code).toBe('EMAIL_UTILISE');
  });
  it('exige le nom de l’établissement pour un restaurant', async () => {
    const r = await post('/register', { ...base, email: 'r@test.tn', user_type: 'RESTAURANT' });
    expect(r.status).toBe(400); expect(r.body.fields.organization_name).toBeTruthy();
  });
  it('refuse un mot de passe faible et ne permet pas de choisir un rôle privilégié', async () => {
    expect((await post('/register', { ...base, email: 'a1@test.tn', password: 'court' })).status).toBe(400);
    const r = await post('/register', { ...base, email: 'a2@test.tn', role_code: 'ADMIN' });
    expect(r.body.user.role_code).toBe('PRODUCTEUR');
    expect((await post('/register', { ...base, email: 'a3@test.tn', user_type: 'PROFESSIONNEL' })).status).toBe(400);
  });
  it('crée la fiche bénéficiaire d’un agriculteur', async () => {
    const r = await post('/register', { ...base, email: 'agri@test.tn', user_type: 'AGRICULTEUR' });
    expect(r.body.user.role_code).toBe('BENEFICIAIRE');
    expect((await pool.query('SELECT 1 FROM beneficiaries WHERE user_id=$1', [r.body.user.id])).rowCount).toBe(1);
  });
});

describe('Connexion et session', () => {
  it('connecte avec les bons identifiants', async () => { expect((await post('/login', { email: 'amira@test.tn', password: PASSWORD })).body.token).toBeTruthy(); });
  it('donne la même réponse pour un mot de passe faux et un compte inconnu', async () => {
    const a = await post('/login', { email: 'amira@test.tn', password: 'Mauvais123' }); const b = await post('/login', { email: 'inconnu@test.tn', password: 'Mauvais123' });
    expect(a.status).toBe(401); expect(a.body).toEqual(b.body);
  });
  it('refuse un accès sans session', async () => { expect((await request(app).get('/api/declarations')).status).toBe(401); });
  it('invalide le jeton à la déconnexion', async () => {
    const u = await makeUser('PRODUCTEUR', 'CITOYEN');
    expect((await u.post('/auth/logout')).status).toBe(204); expect((await u.get('/auth/me')).status).toBe(401);
  });
  it('utilise un cookie HttpOnly sur le web et bloque les requêtes intersites', async () => {
    const u = await makeUser('ADMIN');
    const r = await request(app).post('/api/auth/login').set('X-Client', 'web').send({ email: u.email, password: PASSWORD });
    const cookie = r.headers['set-cookie'][0];
    expect(r.body.token).toBeUndefined(); expect(cookie).toMatch(/HttpOnly/); expect(cookie).toMatch(/SameSite=Strict/);
    const c = cookie.split(';')[0];
    expect((await request(app).get('/api/auth/me').set('Cookie', c)).status).toBe(200);
    expect((await request(app).post('/api/categories').set('Cookie', c).send({ label: 'Test' })).status).toBe(403);
  });
  it('coupe immédiatement l’accès d’un compte désactivé', async () => {
    const admin = await makeUser('ADMIN'); const u = await makeUser('PRODUCTEUR', 'CITOYEN');
    expect((await admin.patch(`/users/${u.id}`, { is_active: false })).status).toBe(200);
    expect((await u.get('/auth/me')).status).toBe(401);
    expect((await post('/login', { email: u.email, password: PASSWORD })).body.code).toBe('COMPTE_DESACTIVE');
    expect((await admin.patch(`/users/${admin.id}`, { is_active: false })).status).toBe(409);
  });
});

describe('Récupération du mot de passe', () => {
  it('réinitialise avec le bon code, une seule fois', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue();
    const u = await makeUser('PRODUCTEUR', 'CITOYEN');
    await post('/forgot-password', { email: u.email });
    const code = String(spy.mock.calls.at(-1)![2]).match(/\d{6}/)![0];
    const wrong = code === '000000' ? '111111' : '000000';
    expect((await post('/reset-password', { email: u.email, code: wrong, password: 'Nouveau123' })).status).toBe(400);
    expect((await post('/reset-password', { email: u.email, code, password: 'Nouveau123' })).status).toBe(200);
    expect((await post('/reset-password', { email: u.email, code, password: 'Autre1234' })).status).toBe(400);
    expect((await u.get('/auth/me')).status).toBe(401);
    expect((await post('/login', { email: u.email, password: 'Nouveau123' })).status).toBe(200);
  });
  it('bloque un code après cinq essais', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue(); const u = await makeUser('PRODUCTEUR', 'CITOYEN');
    await post('/forgot-password', { email: u.email }); const code = String(spy.mock.calls.at(-1)![2]).match(/\d{6}/)![0]; const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await post('/reset-password', { email: u.email, code: wrong, password: 'Nouveau123' });
    expect((await post('/reset-password', { email: u.email, code, password: 'Nouveau123' })).status).toBe(400);
  });
  it('ne révèle pas si le compte existe', async () => {
    const a = await post('/forgot-password', { email: 'amira@test.tn' }); const b = await post('/forgot-password', { email: 'personne@test.tn' });
    expect(a.body).toEqual(b.body); expect(a.status).toBe(b.status);
  });
});
