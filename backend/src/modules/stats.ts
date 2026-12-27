import { Router } from 'express';
import { z } from 'zod';
import { requires } from '../lib/auth.js';
import { many, one, pool, Where } from '../lib/db.js';
import { id, pageQuery } from '../lib/validate.js';

export const stats = Router();

const filters = pageQuery.pick({ from: true, to: true }).extend({ category: id.optional(), type: z.string().optional(), status: z.string().optional(), centre: id.optional() });
export type StatFilters = z.infer<typeof filters>;
export const parseFilters = (q: unknown) => filters.parse(q);

/**
 * Règles de calcul. Chaque quantité vient de sa propre table et n'est jamais déduite d'une autre :
 *  - déclaré   : estimations saisies par les producteurs, hors déclarations annulées ou rejetées ;
 *  - collecté  : quantités pesées et confirmées par un agent, à la date de collecte ;
 *  - traité    : apports des lots dont le compostage a commencé, à la date de début ;
 *  - produit   : masse finale saisie par le gestionnaire, à la date de clôture ;
 *  - distribué : distributions enregistrées, à la date de distribution.
 */
const declared = (f: StatFilters) => new Where().add("d.status NOT IN ('ANNULEE','REJETEE') AND ? = 1", 1)
  .add('d.created_at::date >= ?::date', f.from).add('d.created_at::date <= ?::date', f.to).add('d.category_id = ?', f.category).add('u.user_type = ?', f.type)
  .add(`EXISTS (SELECT 1 FROM collection_request_items i JOIN collection_requests r ON r.id=i.request_id LEFT JOIN collection_assignments a ON a.request_id=r.id AND a.is_current WHERE i.declaration_id=d.id AND i.is_active AND a.centre_id = ?)`, f.centre)
  .add('EXISTS (SELECT 1 FROM collection_request_items i JOIN collection_requests r ON r.id=i.request_id WHERE i.declaration_id=d.id AND r.status = ?)', f.status);
const DECLARED = 'FROM waste_declarations d JOIN users u ON u.id=d.user_id JOIN waste_categories k ON k.id=d.category_id';

const requested = (f: StatFilters) => new Where().add('r.created_at::date >= ?::date', f.from).add('r.created_at::date <= ?::date', f.to).add('u.user_type = ?', f.type).add('r.status = ?', f.status).add('a.centre_id = ?', f.centre)
  .add('EXISTS (SELECT 1 FROM collection_request_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE i.request_id=r.id AND d.category_id = ?)', f.category);
const REQUESTED = 'FROM collection_requests r JOIN users u ON u.id=r.requester_id LEFT JOIN collection_assignments a ON a.request_id=r.id AND a.is_current';

const collected = (f: StatFilters) => new Where().add('f.collected_on >= ?::date', f.from).add('f.collected_on <= ?::date', f.to).add('d.category_id = ?', f.category).add('u.user_type = ?', f.type).add('f.centre_id = ?', f.centre).add("? = 'COLLECTEE'", f.status);
const COLLECTED = 'FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id JOIN waste_declarations d ON d.id=i.declaration_id JOIN users u ON u.id=d.user_id JOIN waste_categories k ON k.id=d.category_id';

const processed = (f: StatFilters) => new Where().add('b.started_on >= ?::date', f.from).add('b.started_on <= ?::date', f.to).add('d.category_id = ?', f.category).add('u.user_type = ?', f.type).add('b.centre_id = ?', f.centre).add("b.status <> ALL(?)", ['CREE', 'EN_PREPARATION']);
const PROCESSED = 'FROM batch_inputs n JOIN compost_batches b ON b.id=n.batch_id JOIN collection_confirmation_items i ON i.id=n.confirmation_item_id JOIN waste_declarations d ON d.id=i.declaration_id JOIN users u ON u.id=d.user_id';

/** Lots, production et distribution mélangent plusieurs producteurs et catégories : seuls le centre et la période s'y appliquent. */
const batchW = (f: StatFilters, col: string) => new Where().add(`${col} >= ?::date`, f.from).add(`${col} <= ?::date`, f.to).add('b.centre_id = ?', f.centre);

const val = async (sql: string, w: Where) => (await one(pool, `${sql} ${w.sql}`, w.params))!.n as number;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export async function quantities(f: StatFilters) {
  const [declared_kg, declarations, collected_kg, processed_kg, produced_kg, distributed_kg, batches, requests, completed, stock] = await Promise.all([
    val(`SELECT coalesce(sum(d.estimated_kg),0) AS n ${DECLARED}`, declared(f)),
    val(`SELECT count(*) AS n ${DECLARED}`, declared(f)),
    val(`SELECT coalesce(sum(i.collected_kg),0) AS n ${COLLECTED}`, collected(f)),
    val(`SELECT coalesce(sum(n.quantity_kg),0) AS n ${PROCESSED}`, processed(f)),
    val('SELECT coalesce(sum(b.final_kg),0) AS n FROM compost_batches b', batchW(f, 'b.completed_on')),
    val('SELECT coalesce(sum(d.quantity_kg),0) AS n FROM compost_distributions d JOIN compost_batches b ON b.id=d.batch_id', batchW(f, 'd.distributed_on')),
    val('SELECT count(*) AS n FROM compost_batches b', batchW(f, 'b.created_on')),
    val(`SELECT count(*) AS n ${REQUESTED}`, requested(f)),
    val(`SELECT count(*) FILTER (WHERE r.status='COLLECTEE') AS n ${REQUESTED}`, requested(f)),
    val("SELECT coalesce(sum(b.available_kg),0) - coalesce(sum((SELECT sum(quantity_kg) FROM compost_distributions x WHERE x.batch_id=b.id)),0) AS n FROM compost_batches b", new Where().add('b.status = ?', 'TERMINE').add('b.centre_id = ?', f.centre)),
  ]);
  return { declared_kg, declarations, collected_kg, processed_kg, produced_kg, distributed_kg, batches, requests, completed, stock_kg: stock, completion_rate: pct(completed, requests) };
}

/** Rendement moyen pondéré des lots terminés sur la période. */
async function averageYield(f: StatFilters) {
  const w = batchW(f, 'b.completed_on').add('b.final_kg > ?', 0);
  const r = await one(pool, `SELECT sum(b.final_kg) AS out, sum((SELECT sum(quantity_kg) FROM batch_inputs WHERE batch_id=b.id)) AS inp FROM compost_batches b ${w.sql}`, w.params);
  return pct(r!.out ?? 0, r!.inp ?? 0);
}

stats.get('/dashboard', requires('stats.view'), async (req, res) => {
  const f = parseFilters(req.query);
  const dw = declared(f), cw = collected(f), rw = requested(f);
  const byMonth = async (sql: string, w: Where) => new Map((await many(pool, `${sql} ${w.sql} GROUP BY 1`, w.params)).map((r) => [r.m, r.n]));
  const [q, users, status, dec, col, recent, yieldPct, dm, cm, pm, centres] = await Promise.all([
    quantities(f),
    one(pool, 'SELECT count(*) AS total, count(*) FILTER (WHERE is_active) AS active FROM users'),
    many(pool, `SELECT r.status, count(*) AS n ${REQUESTED} ${rw.sql} GROUP BY 1`, rw.params),
    many(pool, `SELECT k.label, sum(d.estimated_kg) AS kg ${DECLARED} ${dw.sql} GROUP BY 1`, dw.params),
    many(pool, `SELECT k.label, sum(i.collected_kg) AS kg ${COLLECTED} ${cw.sql} GROUP BY 1`, cw.params),
    many(pool, 'SELECT l.id,l.action,l.entity_type,l.entity_id,l.details,l.created_at,u.full_name AS user_name FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id WHERE l.action NOT IN (\'CONNEXION\',\'DECONNEXION\') ORDER BY l.created_at DESC, l.id DESC LIMIT 8'),
    averageYield(f),
    byMonth(`SELECT to_char(d.created_at,'YYYY-MM') AS m, sum(d.estimated_kg) AS n ${DECLARED}`, dw),
    byMonth(`SELECT to_char(f.collected_on,'YYYY-MM') AS m, sum(i.collected_kg) AS n ${COLLECTED}`, cw),
    byMonth(`SELECT to_char(b.completed_on,'YYYY-MM') AS m, sum(b.final_kg) AS n FROM compost_batches b`, batchW(f, 'b.completed_on').add('b.final_kg > ?', 0)),
    many(pool, `SELECT c.id, c.name, coalesce((SELECT sum(i.collected_kg) FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id WHERE f.centre_id=c.id),0) AS collected_kg, coalesce((SELECT sum(final_kg) FROM compost_batches b WHERE b.centre_id=c.id),0) AS produced_kg FROM composting_centres c ORDER BY c.name`),
  ]);
  // Série mensuelle continue, sans trou : un mois sans opération vaut 0.
  const keys = [...dm.keys(), ...cm.keys(), ...pm.keys()].sort();
  const months: { month: string; declared: number; collected: number; produced: number }[] = [];
  if (keys.length) {
    let [y, m] = keys[0].split('-').map(Number);
    const end = keys[keys.length - 1];
    for (;;) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      months.push({ month: k, declared: dm.get(k) ?? 0, collected: cm.get(k) ?? 0, produced: pm.get(k) ?? 0 });
      if (k >= end) break;
      if (++m > 12) { m = 1; y++; }
    }
  }
  const cats = [...new Set([...dec, ...col].map((r) => r.label as string))].map((label) => ({ label, declared: dec.find((r) => r.label === label)?.kg ?? 0, collected: col.find((r) => r.label === label)?.kg ?? 0 })).sort((a, b) => b.declared - a.declared);
  res.json({ ...q, users, average_yield: yieldPct, requests_by_status: status, by_category: cats, by_month: months.slice(-12), centres, recent });
});

/** Travail du jour de l'administration. Ces données décrivent la situation actuelle : aucun filtre ne s'y applique. */
stats.get('/today', requires('stats.view'), async (_req, res) => {
  const kgOf = '(SELECT coalesce(sum(d.estimated_kg),0) FROM collection_request_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE i.request_id=r.id AND i.is_active)';
  const IN_PROGRESS = "b.status IN ('EN_PREPARATION','EN_COMPOSTAGE','EN_MATURATION')";
  const [assign, next, waiting, batches, centres] = await Promise.all([
    many(pool, `SELECT r.id, r.status, u.full_name AS requester_name, r.address, r.preferred_date, ${kgOf} AS estimated_kg FROM collection_requests r JOIN users u ON u.id=r.requester_id WHERE r.status IN ('EN_ATTENTE','ACCEPTEE') ORDER BY r.preferred_date, r.id`),
    many(pool, `SELECT r.id, r.status, u.full_name AS requester_name, r.address, a.scheduled_on, a.scheduled_on < CURRENT_DATE AS late, g.full_name AS collector_name, ${kgOf} AS estimated_kg FROM collection_requests r JOIN users u ON u.id=r.requester_id JOIN collection_assignments a ON a.request_id=r.id AND a.is_current JOIN users g ON g.id=a.collector_id WHERE r.status IN ('PLANIFIEE','EN_COURS') ORDER BY a.scheduled_on, r.id`),
    // Déchets pesés qui ne sont encore entrés dans aucun lot.
    one(pool, 'SELECT coalesce(sum(i.collected_kg - coalesce((SELECT sum(n.quantity_kg) FROM batch_inputs n WHERE n.confirmation_item_id=i.id),0)),0) AS kg FROM collection_confirmation_items i'),
    many(pool, `SELECT b.id, b.reference, c.name AS centre_name, b.status, b.started_on, b.expected_on, coalesce(b.expected_on < CURRENT_DATE,false) AS late, (SELECT coalesce(sum(n.quantity_kg),0) FROM batch_inputs n WHERE n.batch_id=b.id) AS input_kg, (SELECT max(m.monitored_on) FROM batch_monitoring m WHERE m.batch_id=b.id) AS last_monitored_on FROM compost_batches b JOIN composting_centres c ON c.id=b.centre_id WHERE ${IN_PROGRESS} ORDER BY b.expected_on NULLS LAST, b.id`),
    many(pool, `SELECT c.id, c.name, c.status, c.capacity_kg, (SELECT coalesce(sum(n.quantity_kg),0) FROM batch_inputs n JOIN compost_batches b ON b.id=n.batch_id WHERE b.centre_id=c.id AND ${IN_PROGRESS}) AS in_progress_kg,
      (SELECT coalesce(sum(b.available_kg),0) FROM compost_batches b WHERE b.centre_id=c.id AND b.status='TERMINE') - (SELECT coalesce(sum(x.quantity_kg),0) FROM compost_distributions x JOIN compost_batches b ON b.id=x.batch_id WHERE b.centre_id=c.id AND b.status='TERMINE') AS stock_kg FROM composting_centres c WHERE c.status <> 'FERME' ORDER BY c.name`),
  ]);
  res.json({ to_assign: { count: assign.length, items: assign.slice(0, 4) }, upcoming: { count: next.length, late: next.filter((r) => r.late).length, items: next.slice(0, 4) }, unbatched_kg: waiting!.kg, batches: { count: batches.length, late: batches.filter((b) => b.late).length, items: batches.slice(0, 4) }, centres });
});

/** Les sept objectifs du projet et leurs indicateurs. */
stats.get('/objectives', requires('stats.view'), async (req, res) => {
  const f = parseFilters(req.query); const q = await quantities(f);
  const vw = new Where().add('viewed_at::date >= ?::date', f.from).add('viewed_at::date <= ?::date', f.to);
  const [actors, readers, monitored] = await Promise.all([
    one(pool, `SELECT (SELECT count(*) FROM users WHERE is_active) + (SELECT count(*) FROM organizations WHERE is_active) AS active, (SELECT count(*) FROM users) + (SELECT count(*) FROM organizations) AS total`),
    one(pool, `SELECT count(DISTINCT user_id) AS n, count(*) AS views FROM article_views ${vw.sql}`, vw.params),
    val("SELECT count(*) AS n FROM compost_batches b", batchW(f, 'b.created_on').add('(SELECT count(*) FROM batch_monitoring m WHERE m.batch_id=b.id) > ?', 1)),
  ]);
  const saved = await val(`SELECT count(*) AS n ${DECLARED}`, new Where().add('d.created_at::date >= ?::date', f.from).add('d.created_at::date <= ?::date', f.to));
  const rows = [
    { objective: 'Faciliter la déclaration des déchets', indicator: 'Déclarations enregistrées', value: saved, unit: '', detail: `dont ${q.declarations} actives (hors annulées et rejetées)` },
    { objective: 'Améliorer la collecte', indicator: 'Demandes de collecte réalisées', value: q.completion_rate, unit: '%', detail: `${q.completed} réalisées sur ${q.requests} demandes` },
    { objective: 'Suivre le compostage', indicator: 'Lots enregistrés', value: q.batches, unit: '', detail: `dont ${monitored} suivis après leur création` },
    { objective: 'Faciliter la coordination', indicator: 'Acteurs actifs', value: actors!.active, unit: '', detail: `sur ${actors!.total} comptes et organisations inscrits` },
    { objective: 'Valoriser les déchets organiques', indicator: 'Déchets collectés et confirmés', value: q.collected_kg, unit: 'kg', detail: 'Somme des quantités confirmées par les agents' },
    { objective: 'Sensibiliser les utilisateurs', indicator: 'Lecteurs du contenu éducatif', value: readers!.n, unit: '', detail: `${readers!.views} consultations au total` },
  ];
  rows.push({ objective: 'Fournir des statistiques', indicator: 'Indicateurs calculés et affichés', value: rows.length + 1, unit: '', detail: 'Indicateurs présentés dans ce tableau' });
  res.json(rows);
});

stats.get('/odd', requires('stats.view'), async (req, res) => {
  const f = parseFilters(req.query); const q = await quantities(f);
  const producers = await val(`SELECT count(DISTINCT d.user_id) AS n ${COLLECTED}`, collected(f));
  const served = await val('SELECT count(DISTINCT d.beneficiary_id) AS n FROM compost_distributions d JOIN compost_batches b ON b.id=d.batch_id', batchW(f, 'd.distributed_on'));
  const cats = await val(`SELECT count(DISTINCT d.category_id) FILTER (WHERE i.collected_kg > 0) AS n ${COLLECTED}`, collected(f));
  res.json([
    { number: 11, title: 'Villes et communautés durables', summary: 'Mieux organiser la collecte des déchets organiques.', indicators: [
      { label: 'Collectes réalisées', value: q.completed, unit: '' }, { label: 'Taux de réalisation des demandes', value: q.completion_rate, unit: '%' }, { label: 'Producteurs collectés', value: producers, unit: '' }] },
    { number: 12, title: 'Consommation et production responsables', summary: 'Trier et valoriser les déchets organiques.', indicators: [
      { label: 'Déchets collectés et confirmés', value: q.collected_kg, unit: 'kg' }, { label: 'Déchets entrés en compostage', value: q.processed_kg, unit: 'kg' }, { label: 'Catégories collectées', value: cats, unit: '' }] },
    { number: 13, title: 'Lutte contre les changements climatiques', summary: "Suivre les déchets organiques détournés de l'élimination.", note: 'Aucune réduction de CO₂ n’est calculée : elle exigerait une méthodologie reconnue et des mesures complémentaires.', indicators: [
      { label: "Déchets détournés de l'élimination, confirmés par leur mise en compostage", value: q.processed_kg, unit: 'kg' }, { label: 'Part des déchets collectés mise en compostage', value: pct(q.processed_kg, q.collected_kg), unit: '%' }] },
    { number: 15, title: 'Vie terrestre', summary: 'Produire et distribuer du compost utile aux sols.', note: "La plateforme mesure le compost distribué, pas l'amélioration des sols.", indicators: [
      { label: 'Compost produit', value: q.produced_kg, unit: 'kg' }, { label: 'Compost distribué', value: q.distributed_kg, unit: 'kg' }, { label: 'Bénéficiaires servis', value: served, unit: '' }] },
  ]);
});

/** Contribution personnelle (application mobile). */
stats.get('/me', requires('declarations.create'), async (req, res) => {
  const u = req.user.id;
  const [t, history, open] = await Promise.all([
    one(pool, `SELECT
      (SELECT coalesce(sum(estimated_kg),0) FROM waste_declarations WHERE user_id=$1 AND status NOT IN ('ANNULEE','REJETEE')) AS declared_kg,
      (SELECT count(*) FROM waste_declarations WHERE user_id=$1 AND status NOT IN ('ANNULEE','REJETEE')) AS declarations,
      (SELECT coalesce(sum(i.collected_kg),0) FROM collection_confirmation_items i JOIN waste_declarations d ON d.id=i.declaration_id WHERE d.user_id=$1) AS collected_kg,
      (SELECT count(*) FROM collection_requests WHERE requester_id=$1) AS requests,
      (SELECT count(*) FROM collection_requests WHERE requester_id=$1 AND status='COLLECTEE') AS completed,
      (SELECT coalesce(sum(n.quantity_kg),0) FROM batch_inputs n JOIN compost_batches b ON b.id=n.batch_id JOIN collection_confirmation_items i ON i.id=n.confirmation_item_id JOIN waste_declarations d ON d.id=i.declaration_id WHERE d.user_id=$1 AND b.status NOT IN ('CREE','EN_PREPARATION')) AS processed_kg`, [u]),
    many(pool, `SELECT f.request_id, f.collected_on, c.name AS centre_name, sum(d.estimated_kg) AS declared_kg, sum(i.collected_kg) AS collected_kg,
      coalesce(sum((SELECT sum(n.quantity_kg) FROM batch_inputs n JOIN compost_batches b ON b.id=n.batch_id WHERE n.confirmation_item_id=i.id AND b.status NOT IN ('CREE','EN_PREPARATION'))),0) AS processed_kg
      FROM collection_confirmations f JOIN collection_confirmation_items i ON i.confirmation_id=f.id JOIN waste_declarations d ON d.id=i.declaration_id JOIN composting_centres c ON c.id=f.centre_id
      WHERE d.user_id=$1 GROUP BY f.id, c.name ORDER BY f.collected_on DESC, f.id DESC LIMIT 100`, [u]),
    many(pool, "SELECT status, count(*) AS n FROM collection_requests WHERE requester_id=$1 GROUP BY 1", [u]),
  ]);
  res.json({ ...t, requests_by_status: open, history });
});
