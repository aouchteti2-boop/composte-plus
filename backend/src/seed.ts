// Données de démonstration : comptes et opérations FICTIFS, marqués is_demo.  npm run seed [-- --reset]
import bcrypt from 'bcryptjs';
import { completeDemo } from './demo-extra.js';
import { config } from './lib/config.js';
import { many, one, pool, tx, type Db } from './lib/db.js';
import { migrate } from './migrate.js';
import { ARTICLES } from './seed-articles.js';

// Le mot de passe par défaut est public (README-DEV) : un serveur en ligne doit définir le sien.
const DEFAULT_PASSWORD = 'Demo2026!';
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || DEFAULT_PASSWORD;
const DOMAIN = 'demo.composteplus.test';

const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const at = (offset: number, hour = 9) => `${day(offset)} ${String(hour).padStart(2, '0')}:15:00`;

async function seed(db: Db) {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const org = async (name: string, type: string, person: string, address: string) =>
    (await one(db, 'INSERT INTO organizations (name,type,email,phone,address,responsible_person) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [name, type, `contact@${DOMAIN}`, '+216 70 000 000', address, person]))!.id;
  let n = 0;
  const user = async (login: string, name: string, role: string, type: string, address: string, orgId: number | null = null) => {
    n++;
    const id = (await one(db, `INSERT INTO users (full_name,email,phone,password_hash,role_code,user_type,address,organization_id,is_demo,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9) RETURNING id`,
      [name, `${login}@${DOMAIN}`, `+216 70 000 ${String(n).padStart(3, '0')}`, hash, role, type, address, orgId, at(-175 + n)]))!.id as number;
    await log(id, 'INSCRIPTION', 'user', id, -175 + n);
    return id;
  };
  const log = (uid: number, action: string, type: string, id: number | null, off: number, details = {}, hour = 9) =>
    db.query('INSERT INTO activity_logs (user_id,action,entity_type,entity_id,details,created_at) VALUES ($1,$2,$3,$4,$5,$6)', [uid, action, type, id, details, at(off, hour)]);
  const notif = (uid: number, title: string, message: string, type: string, id: number, off: number, read: boolean) =>
    db.query("INSERT INTO notifications (user_id,type,title,message,entity_type,entity_id,created_at,read_at) VALUES ($1,'COLLECTE',$2,$3,$4,$5,$6,$7)", [uid, title, message, type, id, at(off, 12), read ? at(off, 18) : null]);

  // --- Acteurs ---
  const coop = await org('Collecte Verte (démo)', 'COLLECTE', 'Responsable Fictif', 'Rue des Jasmins, Tunis');
  await org('Association Terre Vive (démo)', 'PARTENAIRE', 'Coordinatrice Fictive', 'Avenue de la République, Nabeul');
  const oResto = await org('Restaurant Le Citronnier (démo)', 'PRODUCTEUR', 'Karim Exemple', 'Rue du Port, La Goulette');
  const oCafe = await org('Café des Arcades (démo)', 'PRODUCTEUR', 'Leïla Exemple', 'Place centrale, Tunis');
  const oShop = await org('Marché du Quartier (démo)', 'PRODUCTEUR', 'Hatem Exemple', 'Rue du Marché, Ariana');
  const oSchool = await org('École Les Oliviers (démo)', 'PRODUCTEUR', 'Nadia Exemple', 'Rue des Écoles, Ben Arous');

  const admin = await user('admin', 'Admin Démo', 'ADMIN', 'PROFESSIONNEL', 'Siège, Tunis');
  const col1 = await user('collecteur', 'Sami Collecteur', 'COLLECTEUR', 'PROFESSIONNEL', 'Tunis', coop);
  const col2 = await user('collecteur2', 'Ines Collectrice', 'COLLECTEUR', 'PROFESSIONNEL', 'Ariana', coop);
  const man1 = await user('gestionnaire', 'Mounir Gestionnaire', 'GESTIONNAIRE', 'PROFESSIONNEL', 'Mornag');
  const man2 = await user('gestionnaire2', 'Salma Gestionnaire', 'GESTIONNAIRE', 'PROFESSIONNEL', 'Nabeul');
  const cit1 = await user('citoyen', 'Amira Citoyenne', 'PRODUCTEUR', 'CITOYEN', '12 rue des Orangers, Tunis');
  const cit2 = await user('menage', 'Famille Exemple', 'PRODUCTEUR', 'MENAGE', '5 rue des Palmiers, Ariana');
  const cit3 = await user('citoyen2', 'Youssef Citoyen', 'PRODUCTEUR', 'CITOYEN', '8 rue de la Paix, Ben Arous');
  const resto = await user('restaurant', 'Karim Exemple', 'PRODUCTEUR', 'RESTAURANT', 'Rue du Port, La Goulette', oResto);
  const cafe = await user('cafe', 'Leïla Exemple', 'PRODUCTEUR', 'CAFE', 'Place centrale, Tunis', oCafe);
  const shop = await user('marche', 'Hatem Exemple', 'PRODUCTEUR', 'MARCHE', 'Rue du Marché, Ariana', oShop);
  const school = await user('ecole', 'Nadia Exemple', 'PRODUCTEUR', 'ECOLE', 'Rue des Écoles, Ben Arous', oSchool);
  const farmer = await user('agriculteur', 'Béchir Agriculteur', 'BENEFICIAIRE', 'AGRICULTEUR', 'Route de Zaghouan, Mornag');

  const centre = async (name: string, address: string, manager: number, capacity: number) =>
    (await one(db, 'INSERT INTO composting_centres (name,address,email,phone,manager_id,capacity_kg) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [name, address, `centre@${DOMAIN}`, '+216 70 000 100', manager, capacity]))!.id as number;
  const c1 = await centre('Centre de Mornag (démo)', 'Route agricole, Mornag', man1, 20000);
  const c2 = await centre('Centre de Nabeul (démo)', 'Zone verte, Nabeul', man2, 12000);

  const ben = async (name: string, type: string, address: string, uid: number | null = null) => (await one(db, 'INSERT INTO beneficiaries (name,type,phone,address,user_id) VALUES ($1,$2,$3,$4,$5) RETURNING id', [name, type, '+216 70 000 200', address, uid]))!.id as number;
  const b1 = await ben('Béchir Agriculteur', 'AGRICULTEUR', 'Route de Zaghouan, Mornag', farmer);
  const b2 = await ben('Jardin partagé El Menzah (démo)', 'ASSOCIATION', 'El Menzah, Tunis');
  const b3 = await ben('Pépinière municipale (démo)', 'COLLECTIVITE', 'Nabeul');

  const cats = (await many(db, 'SELECT id FROM waste_categories ORDER BY id')).map((r) => r.id as number);
  const [FRUITS, PREP, CAFE, OEUFS, FEUILLES, HERBE, AGRI] = cats;
  const address = async (uid: number) => (await one(db, 'SELECT address FROM users WHERE id=$1', [uid]))!.address;

  const declare = async (uid: number, cat: number, kg: number, off: number, description: string, status = 'SOUMISE', reason: string | null = null) => {
    const reviewed = ['VALIDEE', 'REJETEE'].includes(status);
    const id = (await one(db, `INSERT INTO waste_declarations (user_id,category_id,estimated_kg,description,address,preferred_date,status,rejection_reason,reviewed_by,reviewed_at,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING id`,
      [uid, cat, kg, description, await address(uid), day(off + 3), status, reason, reviewed ? admin : null, reviewed ? at(off + 1) : null, at(off, 8)]))!.id as number;
    await log(uid, 'DECLARATION_CREEE', 'declaration', id, off, { kg_estimes: kg }, 8);
    if (reviewed) await log(admin, `DECLARATION_${status}`, 'declaration', id, off + 1, reason ? { motif: reason } : {});
    return id;
  };
  /** Crée une demande et la fait avancer jusqu'au statut voulu. "kgs" donne les quantités pesées. */
  const collect = async (uid: number, decl: number[], off: number, status: string, agent = col1, centreId = c1, kgs: number[] = []) => {
    const steps = { EN_ATTENTE: ['EN_ATTENTE'], ACCEPTEE: ['EN_ATTENTE', 'ACCEPTEE'], PLANIFIEE: ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE'], EN_COURS: ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS'],
      COLLECTEE: ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS', 'COLLECTEE'], ANNULEE: ['EN_ATTENTE', 'ANNULEE'], REFUSEE: ['EN_ATTENTE', 'REFUSEE'] }[status]!;
    const closed = ['ANNULEE', 'REFUSEE'].includes(status);
    const reason = status === 'REFUSEE' ? 'Adresse hors de la zone de collecte.' : status === 'ANNULEE' ? 'Déchets déjà compostés sur place.' : null;
    const id = (await one(db, 'INSERT INTO collection_requests (requester_id,address,preferred_date,status,closing_reason,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING id', [uid, await address(uid), day(off + 3), status, reason, at(off, 10)]))!.id as number;
    for (const d of decl) await db.query('INSERT INTO collection_request_items (request_id,declaration_id,is_active) VALUES ($1,$2,$3)', [id, d, !closed]);
    if (!closed) await db.query('UPDATE waste_declarations SET status=$2 WHERE id=ANY($1)', [decl, status === 'COLLECTEE' ? 'COLLECTEE' : 'EN_COLLECTE']);
    if (['PLANIFIEE', 'EN_COURS', 'COLLECTEE'].includes(status))
      await db.query('INSERT INTO collection_assignments (request_id,collector_id,centre_id,scheduled_on,assigned_by,created_at) VALUES ($1,$2,$3,$4,$5,$6)', [id, agent, centreId, day(off + 3), admin, at(off + 1)]);
    for (const [i, s] of steps.entries()) {
      const who = s === 'EN_ATTENTE' || s === 'ANNULEE' ? uid : ['EN_COURS', 'COLLECTEE'].includes(s) ? agent : admin;
      const o = Math.min(0, off + (i >= 3 ? 3 : i ? 1 : 0));
      await db.query('INSERT INTO collection_status_history (request_id,status,comment,user_id,created_at) VALUES ($1,$2,$3,$4,$5)', [id, s, closed && i ? reason : '', who, at(o, 10 + i)]);
      await log(who, `COLLECTE_${s}`, 'collection', id, o, {}, 10 + i);
    }
    if (status !== 'COLLECTEE') { if (status === 'PLANIFIEE') await notif(uid, 'Collecte planifiée', 'Votre collecte est planifiée.', 'collection', id, Math.min(0, off + 1), false); return []; }
    const cf = (await one(db, 'INSERT INTO collection_confirmations (request_id,centre_id,collector_id,confirmed_by,collected_on,created_at) VALUES ($1,$2,$3,$3,$4,$5) RETURNING id', [id, centreId, agent, day(off + 3), at(off + 3, 14)]))!.id;
    await notif(uid, 'Collecte terminée', 'Vos déchets organiques ont été collectés. Merci pour votre contribution.', 'collection', id, off + 3, off < -30);
    const items: { id: number; kg: number }[] = [];
    for (const [i, d] of decl.entries()) items.push({ id: (await one(db, 'INSERT INTO collection_confirmation_items (confirmation_id,declaration_id,collected_kg) VALUES ($1,$2,$3) RETURNING id', [cf, d, kgs[i]]))!.id, kg: kgs[i] });
    return items;
  };
  type Item = { id: number; kg: number };
  const batch = async (centreId: number, man: number, off: number, status: string, description: string, items: Item[], start?: number, end?: { off: number; kg: number; quality: string }) => {
    const id = (await one(db, `INSERT INTO compost_batches (reference,centre_id,manager_id,created_on,description,status,started_on,expected_on,completed_on,final_kg,available_kg,quality_observations,created_at) VALUES ($1::text,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12) RETURNING id`,
      [`tmp-${off}-${centreId}`, centreId, man, day(off), description, status, start !== undefined ? day(start) : null, day(off + 90), end ? day(end.off) : null, end?.kg ?? null, end?.quality ?? null, at(off)]))!.id as number;
    const ref = `LOT-${day(off).slice(0, 4)}-${String(id).padStart(4, '0')}`;
    await db.query('UPDATE compost_batches SET reference=$2 WHERE id=$1', [id, ref]);
    for (const it of items) await db.query('INSERT INTO batch_inputs (batch_id,confirmation_item_id,quantity_kg,added_by,created_at) VALUES ($1,$2,$3,$4,$5)', [id, it.id, it.kg, man, at(off)]);
    await log(man, 'LOT_CREE', 'batch', id, off);
    const m = (o: number, s: string, obs: string, act = '') => db.query('INSERT INTO batch_monitoring (batch_id,monitored_on,status,observations,actions,user_id,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, day(o), s, obs, act, man, at(o, 11)]);
    await m(off, 'CREE', 'Création du lot.');
    if (status !== 'CREE') await m(off + 1, 'EN_PREPARATION', 'Tri manuel des apports, quelques étiquettes retirées.', 'Broyage des gros morceaux');
    if (start !== undefined) { await m(start, 'EN_COMPOSTAGE', 'Mélange homogène, humidité correcte au toucher.', 'Mise en andain'); await m(start + 10, 'EN_COMPOSTAGE', 'Le tas s’est affaissé, odeur normale.', 'Retournement'); }
    if (['EN_MATURATION', 'TERMINE', 'ARCHIVE'].includes(status)) await m(start! + 40, 'EN_MATURATION', 'Matière brune et friable, peu de morceaux visibles.', 'Mise en maturation');
    if (end) { await m(end.off, 'TERMINE', end.quality, `Quantité finale : ${end.kg} kg`); await log(man, 'LOT_TERMINE', 'batch', id, end.off, { kg_finaux: end.kg }); }
    return id;
  };
  const give = async (batchId: number, b: number, kg: number, off: number, man: number, uid?: number) => {
    const id = (await one(db, 'INSERT INTO compost_distributions (batch_id,beneficiary_id,quantity_kg,distributed_on,recorded_by,created_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [batchId, b, kg, day(off), man, at(off, 15)]))!.id;
    await log(man, 'DISTRIBUTION_ENREGISTREE', 'distribution', id, off, { kg }, 15);
    if (uid) await notif(uid, 'Compost distribué', `${kg} kg de compost vous ont été remis.`, 'distribution', id, off, false);
  };

  // --- Cycle 1 : lots terminés ---
  const a1 = await collect(shop, [await declare(shop, FRUITS, 320, -150, 'Invendus de la semaine')], -149, 'COLLECTEE', col1, c1, [298]);
  const a2 = await collect(resto, [await declare(resto, PREP, 90, -148, 'Épluchures de cuisine'), await declare(resto, CAFE, 15, -148, 'Marc de café')], -147, 'COLLECTEE', col1, c1, [84.5, 13]);
  const a3 = await collect(school, [await declare(school, FEUILLES, 60, -145, 'Feuilles de la cour')], -144, 'COLLECTEE', col2, c1, [52]);
  const a4 = await collect(cit2, [await declare(cit2, FRUITS, 12, -140, 'Épluchures')], -139, 'COLLECTEE', col2, c2, [10.5]);
  const a5 = await collect(shop, [await declare(shop, FRUITS, 280, -138, 'Fruits abîmés'), await declare(shop, AGRI, 120, -138, 'Fanes et tiges')], -137, 'COLLECTEE', col2, c2, [265, 131]);
  const l1 = await batch(c1, man1, -140, 'TERMINE', 'Mélange de déchets de marché, de cuisine et de feuilles.', [...a1, ...a2, ...a3], -138, { off: -55, kg: 188, quality: 'Compost mûr, odeur de terre, texture fine.' });
  const l2 = await batch(c2, man2, -130, 'ARCHIVE', 'Fruits de marché et résidus agricoles.', [...a4, ...a5], -128, { off: -48, kg: 162, quality: 'Bonne texture après tamisage.' });
  await give(l1, b1, 80, -45, man1, farmer); await give(l1, b2, 35, -20, man1);
  await db.query("UPDATE compost_batches SET status='TERMINE' WHERE id=$1", [l2]);
  await give(l2, b3, 100, -40, man2); await give(l2, b1, 62, -28, man2, farmer);
  await db.query("UPDATE compost_batches SET status='ARCHIVE' WHERE id=$1", [l2]);

  // --- Cycle 2 : lots en cours ---
  const a6 = await collect(cafe, [await declare(cafe, CAFE, 40, -95, 'Marc de café du mois')], -94, 'COLLECTEE', col1, c1, [38.2]);
  const a7 = await collect(shop, [await declare(shop, FRUITS, 350, -90, 'Invendus')], -89, 'COLLECTEE', col1, c1, [341]);
  const a8 = await collect(cit1, [await declare(cit1, FRUITS, 6, -86, 'Épluchures de légumes'), await declare(cit1, OEUFS, 1, -86, 'Coquilles écrasées')], -85, 'COLLECTEE', col2, c1, [5.4, 0.8]);
  await batch(c1, man1, -80, 'EN_MATURATION', 'Déchets de marché enrichis en marc de café.', [...a6, ...a7, ...a8], -78);
  const a9 = await collect(resto, [await declare(resto, PREP, 110, -60, 'Préparations végétales')], -59, 'COLLECTEE', col2, c2, [102]);
  const a10 = await collect(school, [await declare(school, HERBE, 75, -55, 'Tonte du terrain')], -54, 'COLLECTEE', col2, c2, [68.5]);
  await batch(c2, man2, -48, 'EN_COMPOSTAGE', 'Résidus de restauration et tontes.', [...a9, ...a10], -46);
  const a11 = await collect(shop, [await declare(shop, AGRI, 200, -30, 'Fanes de légumes')], -29, 'COLLECTEE', col1, c1, [187]);
  await batch(c1, man1, -22, 'EN_PREPARATION', 'Résidus agricoles à équilibrer avec des matières sèches.', a11);

  // --- Opérations récentes, à différents statuts ---
  await collect(cit1, [await declare(cit1, FRUITS, 8, -14, 'Épluchures de la semaine')], -13, 'COLLECTEE', col1, c1, [7.2]);
  await collect(cafe, [await declare(cafe, CAFE, 35, -10, 'Marc de café')], -9, 'COLLECTEE', col2, c2, [33.6]);
  await collect(resto, [await declare(resto, PREP, 95, -4, 'Préparations végétales')], -3, 'EN_COURS', col1, c1);
  await collect(cit2, [await declare(cit2, FEUILLES, 20, -3, 'Feuilles du jardin')], -2, 'PLANIFIEE', col1, c1);
  await collect(school, [await declare(school, FEUILLES, 45, -2, 'Feuilles mortes')], -1, 'ACCEPTEE');
  await collect(cit3, [await declare(cit3, FRUITS, 5, -1, 'Fruits trop mûrs')], -1, 'EN_ATTENTE');
  await collect(cit3, [await declare(cit3, HERBE, 15, -20, 'Tonte', 'ANNULEE')], -19, 'ANNULEE');
  await collect(cit2, [await declare(cit2, HERBE, 18, -35, 'Tailles de haie', 'VALIDEE')], -34, 'REFUSEE');
  await declare(cit1, CAFE, 2, -1, 'Marc de café');
  await declare(resto, PREP, 30, -8, 'Restes de repas avec viande', 'REJETEE', 'La viande n’est pas acceptée au compostage.');

  for (const n of [0, 1, 2, 3, 6, 7]) await db.query('INSERT INTO companion_days VALUES ($1, $2)', [cit1, day(-n)]);

  // --- Contenu éducatif ---
  const ids: number[] = [];
  for (const [section, title, summary, content] of ARTICLES)
    ids.push((await one(db, 'INSERT INTO articles (section,title,summary,content,is_published,author_id,created_at) VALUES ($1,$2,$3,$4,true,$5,$6) RETURNING id', [section, title, summary, content, admin, at(-160)]))!.id);
  for (const [i, u] of [cit1, cit2, resto, school, farmer, cafe].entries())
    for (let k = 0; k <= i % 4; k++) await db.query('INSERT INTO article_views (article_id,user_id,viewed_at) VALUES ($1,$2,$3)', [ids[(i + k) % ids.length], u, at(-60 + i * 9 + k, 20)]);
}

try {
  if (config.isProd && process.env.ALLOW_DEMO_DATA !== 'true') throw new Error('Refusé en production. Pour une démonstration publique, définir ALLOW_DEMO_DATA=true.');
  if (config.isProd && (DEMO_PASSWORD === DEFAULT_PASSWORD || DEMO_PASSWORD.length < 12)) throw new Error('En ligne, définir DEMO_PASSWORD avec au moins 12 caractères, différent de celui du README-DEV.');
  await migrate();
  // Une répétition de la démonstration crée des comptes ordinaires : --force confirme leur suppression.
  if (await one(pool, 'SELECT 1 FROM users WHERE NOT is_demo') && !(process.argv.includes('--reset') && process.argv.includes('--force')))
    throw new Error('Cette base contient des comptes hors démonstration. Pour TOUT supprimer et recréer la démonstration : npm run seed -- --reset --force');
  if (process.argv.includes('--reset')) {
    await pool.query('TRUNCATE users, organizations, waste_declarations, composting_centres, collection_requests, compost_batches, beneficiaries, articles, notifications, activity_logs, sessions, password_resets RESTART IDENTITY CASCADE');
  }
  if (await one(pool, 'SELECT 1 FROM users')) throw new Error('Des données de démonstration existent déjà. Ajoutez "-- --reset" pour les recréer.');
  await tx(async (db) => { await seed(db); await completeDemo(db, DEMO_PASSWORD); });
  console.log(`Données de démonstration créées. Comptes : admin@${DOMAIN}, etc. ${config.isProd ? 'Mot de passe : variable DEMO_PASSWORD.' : `Mot de passe : ${DEMO_PASSWORD}`}`);
} catch (e: any) { console.error('Échec :', e.message); process.exitCode = 1; } finally { await pool.end(); }
