import bcrypt from 'bcryptjs';
import { one, type Db } from './lib/db.js';

/** Positions et quartiers FICTIFS des comptes de démonstration (points publics approximatifs, aucune adresse réelle). */
const PLACES: [string, number, number, string | null][] = [
  ['Route agricole, Mornag', 36.6787, 10.2905, null], ['Zone verte, Nabeul', 36.4513, 10.7357, null],
  ['12 rue des Orangers, Tunis', 36.8065, 10.1815, 'Tunis centre'], ['Place centrale, Tunis', 36.7992, 10.1797, 'Tunis centre'],
  ['5 rue des Palmiers, Ariana', 36.8625, 10.1956, 'Ariana ville'], ['Rue du Marché, Ariana', 36.8665, 10.1647, 'Ariana ville'],
  ['8 rue de la Paix, Ben Arous', 36.7531, 10.2189, 'Ben Arous'], ['Rue des Écoles, Ben Arous', 36.7435, 10.232, 'Ben Arous'],
  ['Rue du Port, La Goulette', 36.8183, 10.305, 'La Goulette'], ['Avenue des Pins, Ariana', 36.8571, 10.1789, 'Ariana ville'], ['Rue du Stade, Tunis', 36.8142, 10.1655, 'Tunis centre'],
];

/** Complète une base de démonstration : positions, quartiers et deux écoles de plus pour le classement. Peut être relancé sans créer de doublon. */
export async function completeDemo(db: Db, password: string) {
  if (!(await one(db, "SELECT 1 FROM users WHERE is_demo AND role_code='ADMIN'"))) return;
  if (!(await one(db, "SELECT 1 FROM users WHERE is_demo AND email='ecole2@demo.composteplus.test'"))) await schools(db, password);
  for (const [address, lat, lng, district] of PLACES) {
    await db.query("UPDATE composting_centres SET latitude=$2,longitude=$3 WHERE address=$1 AND name LIKE '%(démo)' AND latitude IS NULL", [address, lat, lng]);
    if (district) {
      await db.query('UPDATE users SET district=$2 WHERE address=$1 AND is_demo AND district IS NULL', [address, district]);
      await db.query('UPDATE collection_requests r SET latitude=$2,longitude=$3 FROM users u WHERE u.id=r.requester_id AND u.is_demo AND r.address=$1 AND r.latitude IS NULL', [address, lat, lng]);
    }
  }
}

async function schools(db: Db, password: string) {
  const hash = await bcrypt.hash(password, 12); const get = async (sql: string, p: unknown[] = []) => (await one(db, sql, p))?.id as number;
  const admin = await get("SELECT id FROM users WHERE is_demo AND role_code='ADMIN' ORDER BY id LIMIT 1"), agent = await get("SELECT id FROM users WHERE is_demo AND role_code='COLLECTEUR' ORDER BY id LIMIT 1"), centre = await get("SELECT id FROM composting_centres WHERE name LIKE '%(démo)' ORDER BY id LIMIT 1"), cat = await get("SELECT id FROM waste_categories WHERE label ILIKE '%feuilles%' ORDER BY id LIMIT 1");
  if (!agent || !centre || !cat) return;
  const LIST: [string, string, string, string, [number, number, number][]][] = [
    ['ecole2', 'École Les Pins (démo)', 'Sonia Exemple', 'Avenue des Pins, Ariana', [[48, 60, 55.5], [9, 25, 22.4]]],
    ['ecole3', 'École Ibn Khaldoun (démo)', 'Tarek Exemple', 'Rue du Stade, Tunis', [[37, 40, 36.8], [6, 18, 17.1]]],
  ];
  for (const [login, school, person, address, visits] of LIST) {
    const org = await get("INSERT INTO organizations (name,type,email,phone,address,responsible_person) VALUES ($1,'PRODUCTEUR',$2,'+216 70 000 000',$3,$4) RETURNING id", [school, `${login}@demo.composteplus.test`, address, person]);
    const uid = await get("INSERT INTO users (full_name,email,phone,password_hash,role_code,user_type,address,organization_id,is_demo,created_at) VALUES ($1,$2,'+216 70 000 050',$3,'PRODUCTEUR','ECOLE',$4,$5,true,now()-interval '60 days') RETURNING id", [person, `${login}@demo.composteplus.test`, hash, address, org]);
    for (const [ago, est, real] of visits) {
      const d = await get("INSERT INTO waste_declarations (user_id,category_id,estimated_kg,description,address,preferred_date,status,created_at) VALUES ($1,$2,$3,'Feuilles de la cour',$4,CURRENT_DATE-$5::int,'COLLECTEE',now()-make_interval(days=>$5::int+2)) RETURNING id", [uid, cat, est, address, ago]);
      const r = await get("INSERT INTO collection_requests (requester_id,address,preferred_date,status,created_at,updated_at) VALUES ($1,$2,CURRENT_DATE-$3::int,'COLLECTEE',now()-make_interval(days=>$3::int+2),now()-make_interval(days=>$3::int)) RETURNING id", [uid, address, ago]);
      await db.query('INSERT INTO collection_request_items (request_id,declaration_id) VALUES ($1,$2)', [r, d]);
      await db.query('INSERT INTO collection_assignments (request_id,collector_id,centre_id,scheduled_on,assigned_by) VALUES ($1,$2,$3,CURRENT_DATE-$4::int,$5)', [r, agent, centre, ago, admin]);
      for (const [i, s] of ['EN_ATTENTE', 'ACCEPTEE', 'PLANIFIEE', 'EN_COURS', 'COLLECTEE'].entries()) await db.query('INSERT INTO collection_status_history (request_id,status,user_id,created_at) VALUES ($1,$2,$3,now()-make_interval(days=>$4::int,hours=>$5::int))', [r, s, i === 0 ? uid : i < 3 ? admin : agent, ago, 8 - i]);
      const c = await get('INSERT INTO collection_confirmations (request_id,centre_id,collector_id,confirmed_by,collected_on) VALUES ($1,$2,$3,$3,CURRENT_DATE-$4::int) RETURNING id', [r, centre, agent, ago]);
      await db.query('INSERT INTO collection_confirmation_items (confirmation_id,declaration_id,collected_kg) VALUES ($1,$2,$3)', [c, d, real]);
    }
  }
}
