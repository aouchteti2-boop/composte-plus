// Scénario de démonstration en 10 étapes sur une base VIERGE (voir docs/14-tests.md).
// Les étapes du citoyen passent par l'API, avec les mêmes requêtes que l'application Android ; les autres par l'interface web.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:4100';
const ADMIN = { email: process.env.ADMIN_EMAIL ?? 'admin@test.tn', password: process.env.ADMIN_PASSWORD };
const PASS = 'Scenario123';
const step = (n, t) => console.log(`${String(n).padStart(2)}. ${t} : OK`);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());

const mobile = (token) => async (method, path, body) => {
  const r = await fetch(`${BASE}/api${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  const j = r.status === 204 ? null : await r.json(); assert.ok(r.ok, `${method} ${path} : ${JSON.stringify(j)}`); return j;
};
const browser = await chromium.launch(); const errors = [];
async function login(email, password) {
  const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1360, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('response', (r) => r.status() >= 500 && errors.push(`${r.status()} ${r.url()}`));
  await p.goto(BASE + '/connexion'); await p.getByLabel('Adresse e-mail').fill(email); await p.getByLabel('Mot de passe').fill(password); await p.getByRole('button', { name: 'Se connecter' }).click(); await p.locator('.shell').waitFor(); return p;
}
const toast = (p, t) => p.locator('.toast', { hasText: t }).waitFor();
const menu = (p, t) => p.locator('.side').getByRole('link', { name: t, exact: true }).click();
const button = (p, t) => p.getByRole('button', { name: t, exact: true });

// Préparation : l'administrateur crée les équipes et le centre.
const admin = await login(ADMIN.email, ADMIN.password);
async function account(name, email, role) {
  await menu(admin, 'Utilisateurs'); await button(admin, 'Créer un compte').click(); const d = admin.getByRole('dialog');
  await d.getByLabel('Nom complet').fill(name); await d.getByLabel('Adresse e-mail').fill(email); await d.getByLabel('Téléphone').fill('+216 70 000 000'); await d.getByLabel('Adresse', { exact: true }).fill('Tunis'); await d.getByLabel('Rôle').selectOption({ label: role }); await d.getByLabel('Mot de passe provisoire').fill(PASS); await button(d, 'Créer le compte').click(); await toast(admin, 'Compte créé'); await d.waitFor({ state: 'detached' });
}
await account('Agent Test', 'agent@test.tn', 'Agent de collecte'); await account('Gestionnaire Test', 'gestion@test.tn', 'Gestionnaire de centre');
await menu(admin, 'Centres de compostage'); await button(admin, 'Ajouter un centre').click();
{ const d = admin.getByRole('dialog'); await d.getByLabel('Nom').fill('Centre Test'); await d.getByLabel('Adresse', { exact: true }).fill('Mornag'); await d.getByLabel('Responsable').selectOption({ label: 'Gestionnaire Test' }); await d.getByLabel('Capacité').fill('5000'); await button(d, 'Enregistrer').click(); await toast(admin, 'Centre enregistré'); }

const reg = await mobile()('POST', '/auth/register', { full_name: 'Citoyenne Test', email: 'citoyenne@test.tn', phone: '+216 70 111 111', password: PASS, user_type: 'CITOYEN', address: '1 rue Test, Tunis' });
const citizen = mobile(reg.token); step(1, 'Le citoyen s’inscrit');
const cats = await citizen('GET', '/categories');
const dec = await citizen('POST', '/declarations', { category_id: cats[0].id, estimated_kg: 50, description: 'Épluchures', address: '1 rue Test, Tunis', preferred_date: today }); step(2, 'Le citoyen déclare 50 kg');
const col = await citizen('POST', '/collections', { declaration_ids: [dec.id], address: '1 rue Test, Tunis', preferred_date: today }); step(3, 'La demande de collecte est créée');

await menu(admin, 'Demandes de collecte'); await admin.getByRole('button', { name: `COL-${String(col.id).padStart(5, '0')}` }).click(); await button(admin, 'Affecter et planifier').click();
{ const d = admin.getByRole('dialog'); await d.getByLabel('Agent de collecte').selectOption({ label: 'Agent Test' }); await d.getByLabel('Centre de destination').selectOption({ label: 'Centre Test' }); await button(d, 'Planifier la collecte').click(); await toast(admin, 'Collecte planifiée'); }
assert.equal((await citizen('GET', `/collections/${col.id}`)).status, 'PLANIFIEE'); step(4, 'L’administrateur affecte un agent');

const agent = await login('agent@test.tn', PASS); await agent.goto(new URL('/collectes', agent.url()).href); await agent.locator('.cell-link').first().click(); await button(agent, 'Commencer la collecte').click(); await button(agent.getByRole('dialog'), 'Commencer la collecte').click(); await toast(agent, 'Collecte commencée');
await button(agent, 'Confirmer la collecte').click(); await agent.getByRole('dialog').getByLabel(cats[0].label).fill('46.5'); await agent.getByRole('dialog').getByRole('button', { name: /Confirmer 46,5/ }).click(); await toast(agent, 'Collecte confirmée');
assert.equal((await citizen('GET', '/stats/me')).collected_kg, 46.5); step(5, 'L’agent confirme 46,5 kg');

const man = await login('gestion@test.tn', PASS); await menu(man, 'Lots de compost'); await button(man, 'Créer un lot').click(); await button(man.getByRole('dialog'), 'Créer le lot').click(); await toast(man, 'créé');
await button(man, 'Ajouter des déchets').click(); { const d = man.getByRole('dialog'); await d.getByTitle('Tout utiliser').click(); await d.getByRole('button', { name: /Ajouter 46,5/ }).click(); await toast(man, 'Déchets ajoutés'); } step(6, 'Le gestionnaire verse les déchets dans un lot');
for (const s of ['En préparation', 'En cours de compostage', 'En maturation']) { await button(man, 'Ajouter un suivi').click(); const d = man.getByRole('dialog'); await d.getByLabel('Étape du lot').selectOption({ label: s }); await d.getByLabel('Observations').fill(`Observation : ${s}`); await button(d, 'Enregistrer le suivi').click(); await toast(man, 'Suivi enregistré'); await d.waitFor({ state: 'detached' }); await man.locator('.steps li.now', { hasText: s }).waitFor(); }
assert.equal((await citizen('GET', '/stats/me')).processed_kg, 46.5); step(7, 'Le gestionnaire suit le lot manuellement');
await button(man, 'Terminer le lot').click(); { const d = man.getByRole('dialog'); await d.getByLabel('Quantité finale').fill('18.6'); await d.getByLabel('Quantité disponible').fill('18.6'); await button(d, 'Terminer le lot').click(); await toast(man, 'Lot terminé'); } await man.locator('.figures', { hasText: /40\s%/ }).waitFor(); step(8, 'Production enregistrée : 18,6 kg, rendement 40 %');

await menu(man, 'Distribution du compost'); await button(man, 'Bénéficiaires').click(); await button(man, 'Ajouter un bénéficiaire').click(); { const d = man.getByRole('dialog'); await d.getByLabel('Nom').fill('Ferme Test'); await d.getByLabel('Type').selectOption({ label: 'Agriculteur' }); await button(d, 'Enregistrer').click(); await toast(man, 'Bénéficiaire enregistré'); await d.waitFor({ state: 'detached' }); }
await button(man, 'Enregistrer une distribution').click(); { const d = man.getByRole('dialog'); await d.getByLabel('Lot').selectOption({ index: 1 }); await d.getByLabel('Bénéficiaire').selectOption({ label: 'Ferme Test' }); await d.getByLabel('Quantité').fill('20'); await button(d, 'Enregistrer la distribution').click(); await d.getByText(/Maximum : 18,6/).waitFor(); await d.getByLabel('Quantité').fill('10'); await button(d, 'Enregistrer la distribution').click(); await toast(man, 'Distribution enregistrée'); } step(9, 'Distribution de 10 kg (20 kg refusés : stock insuffisant)');

await menu(admin, 'Tableau de bord'); await admin.locator('.strata', { hasText: /18,6/ }).waitFor(); const strata = await admin.locator('.strata b').allInnerTexts(); assert.deepEqual(strata.map((s) => s.replace(/\s/g, ' ')), ['50 kg', '46,5 kg', '46,5 kg', '18,6 kg', '10 kg']);
await menu(admin, 'Objectifs et ODD'); await admin.locator('.odd', { hasText: 'Vie terrestre' }).getByText(/18,6/).waitFor(); step(10, 'Tableau de bord et ODD à jour');
assert.deepEqual(errors, [], 'erreurs techniques'); await browser.close(); console.log('Scénario complet réussi, sans erreur technique.');
