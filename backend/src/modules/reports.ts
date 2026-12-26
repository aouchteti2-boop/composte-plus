import PDFDocument from 'pdfkit';
import { Router } from 'express';
import { z } from 'zod';
import { requires } from '../lib/auth.js';
import { many, pool, Where } from '../lib/db.js';
import { log } from '../lib/events.js';
import { batchStatus, collectionStatus, declarationStatus, frDate, userType } from '../lib/labels.js';
import { today } from '../lib/validate.js';
import { batchSelect } from './batches.js';
import { parseFilters, quantities, type StatFilters } from './stats.js';

export const reports = Router();
reports.use(requires('stats.view'));

type Col = { key: string; label: string; kind?: 'kg' | 'date' | 'pct' | 'int'; map?: Record<string, string> };
type Report = { title: string; cols: Col[]; rows: (f: StatFilters) => Promise<any[]> };
const range = (w: Where, col: string, f: StatFilters) => w.add(`${col}::date >= ?::date`, f.from).add(`${col}::date <= ?::date`, f.to);

const REPORTS: Record<string, Report> = {
  declarations: { title: 'Déclarations de déchets', cols: [
    { key: 'ref', label: 'Référence' }, { key: 'd', label: 'Date', kind: 'date' }, { key: 'name', label: 'Déclarant' }, { key: 'type', label: 'Type', map: userType }, { key: 'cat', label: 'Catégorie' }, { key: 'kg', label: 'Estimé (kg)', kind: 'kg' }, { key: 'status', label: 'Statut', map: declarationStatus }],
    rows: (f) => { const w = range(new Where(), 'd.created_at', f).add('d.category_id = ?', f.category).add('u.user_type = ?', f.type); return many(pool, `SELECT 'DEC-'||lpad(d.id::text,5,'0') AS ref, d.created_at::date AS d, u.full_name AS name, u.user_type AS type, k.label AS cat, d.estimated_kg AS kg, d.status FROM waste_declarations d JOIN users u ON u.id=d.user_id JOIN waste_categories k ON k.id=d.category_id ${w.sql} ORDER BY d.id`, w.params); } },
  dechets_collectes: { title: 'Déchets collectés (quantités confirmées)', cols: [
    { key: 'ref', label: 'Collecte' }, { key: 'd', label: 'Date', kind: 'date' }, { key: 'name', label: 'Producteur' }, { key: 'cat', label: 'Catégorie' }, { key: 'est', label: 'Estimé (kg)', kind: 'kg' }, { key: 'kg', label: 'Collecté (kg)', kind: 'kg' }, { key: 'centre', label: 'Centre' }],
    rows: (f) => { const w = range(new Where(), 'f.collected_on', f).add('d.category_id = ?', f.category).add('u.user_type = ?', f.type).add('f.centre_id = ?', f.centre); return many(pool, `SELECT 'COL-'||lpad(f.request_id::text,5,'0') AS ref, f.collected_on AS d, u.full_name AS name, k.label AS cat, d.estimated_kg AS est, i.collected_kg AS kg, c.name AS centre FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id JOIN waste_declarations d ON d.id=i.declaration_id JOIN users u ON u.id=d.user_id JOIN waste_categories k ON k.id=d.category_id JOIN composting_centres c ON c.id=f.centre_id ${w.sql} ORDER BY f.collected_on, i.id`, w.params); } },
  categories: { title: 'Déchets par catégorie', cols: [
    { key: 'cat', label: 'Catégorie' }, { key: 'n', label: 'Déclarations', kind: 'int' }, { key: 'est', label: 'Déclaré (kg)', kind: 'kg' }, { key: 'kg', label: 'Collecté (kg)', kind: 'kg' }],
    rows: (f) => many(pool, `SELECT k.label AS cat,
      (SELECT count(*) FROM waste_declarations d WHERE d.category_id=k.id AND d.status NOT IN ('ANNULEE','REJETEE') AND ($1::date IS NULL OR d.created_at::date>=$1) AND ($2::date IS NULL OR d.created_at::date<=$2)) AS n,
      (SELECT coalesce(sum(estimated_kg),0) FROM waste_declarations d WHERE d.category_id=k.id AND d.status NOT IN ('ANNULEE','REJETEE') AND ($1::date IS NULL OR d.created_at::date>=$1) AND ($2::date IS NULL OR d.created_at::date<=$2)) AS est,
      (SELECT coalesce(sum(i.collected_kg),0) FROM collection_confirmation_items i JOIN collection_confirmations f ON f.id=i.confirmation_id JOIN waste_declarations d ON d.id=i.declaration_id WHERE d.category_id=k.id AND ($1::date IS NULL OR f.collected_on>=$1) AND ($2::date IS NULL OR f.collected_on<=$2)) AS kg
      FROM waste_categories k ORDER BY k.id`, [f.from || null, f.to || null]) },
  collectes: { title: 'Opérations de collecte', cols: [
    { key: 'ref', label: 'Référence' }, { key: 'd', label: 'Demandée le', kind: 'date' }, { key: 'name', label: 'Demandeur' }, { key: 'agent', label: 'Agent' }, { key: 'centre', label: 'Centre' }, { key: 'plan', label: 'Prévue le', kind: 'date' }, { key: 'done', label: 'Réalisée le', kind: 'date' }, { key: 'status', label: 'Statut', map: collectionStatus }],
    rows: (f) => { const w = range(new Where(), 'r.created_at', f).add('r.status = ?', f.status).add('u.user_type = ?', f.type).add('a.centre_id = ?', f.centre); return many(pool, `SELECT 'COL-'||lpad(r.id::text,5,'0') AS ref, r.created_at::date AS d, u.full_name AS name, x.full_name AS agent, c.name AS centre, a.scheduled_on AS plan, f.collected_on AS done, r.status FROM collection_requests r JOIN users u ON u.id=r.requester_id LEFT JOIN collection_assignments a ON a.request_id=r.id AND a.is_current LEFT JOIN users x ON x.id=a.collector_id LEFT JOIN composting_centres c ON c.id=a.centre_id LEFT JOIN collection_confirmations f ON f.request_id=r.id ${w.sql} ORDER BY r.id`, w.params); } },
  lots: { title: 'Lots de compost', cols: [
    { key: 'reference', label: 'Référence' }, { key: 'centre_name', label: 'Centre' }, { key: 'created_on', label: 'Créé le', kind: 'date' }, { key: 'manager_name', label: 'Responsable' }, { key: 'input_kg', label: 'Apports (kg)', kind: 'kg' }, { key: 'status', label: 'Statut', map: batchStatus }],
    rows: (f) => { const w = range(new Where(), 'b.created_on', f).add('b.centre_id = ?', f.centre); return many(pool, `${batchSelect} ${w.sql} ORDER BY b.id`, w.params); } },
  production: { title: 'Production de compost', cols: [
    { key: 'reference', label: 'Lot' }, { key: 'centre_name', label: 'Centre' }, { key: 'completed_on', label: 'Terminé le', kind: 'date' }, { key: 'input_kg', label: 'Apports (kg)', kind: 'kg' }, { key: 'final_kg', label: 'Compost (kg)', kind: 'kg' }, { key: 'yield_percent', label: 'Rendement', kind: 'pct' }],
    rows: (f) => { const w = range(new Where().add('b.final_kg > ?', 0), 'b.completed_on', f).add('b.centre_id = ?', f.centre); return many(pool, `${batchSelect} ${w.sql} ORDER BY b.completed_on, b.id`, w.params); } },
  distribution: { title: 'Distribution du compost', cols: [
    { key: 'd', label: 'Date', kind: 'date' }, { key: 'ref', label: 'Lot' }, { key: 'centre', label: 'Centre' }, { key: 'name', label: 'Bénéficiaire' }, { key: 'kg', label: 'Quantité (kg)', kind: 'kg' }],
    rows: (f) => { const w = range(new Where(), 'd.distributed_on', f).add('b.centre_id = ?', f.centre); return many(pool, `SELECT d.distributed_on AS d, b.reference AS ref, c.name AS centre, e.name, d.quantity_kg AS kg FROM compost_distributions d JOIN compost_batches b ON b.id=d.batch_id JOIN composting_centres c ON c.id=b.centre_id JOIN beneficiaries e ON e.id=d.beneficiary_id ${w.sql} ORDER BY d.distributed_on, d.id`, w.params); } },
  participation: { title: 'Participation des utilisateurs', cols: [
    { key: 'type', label: "Type d'utilisateur", map: userType }, { key: 'users', label: 'Inscrits', kind: 'int' }, { key: 'active', label: 'Ayant déclaré', kind: 'int' }, { key: 'n', label: 'Déclarations', kind: 'int' }, { key: 'readers', label: 'Lecteurs', kind: 'int' }],
    rows: (f) => many(pool, `SELECT u.user_type AS type, count(DISTINCT u.id) AS users, count(DISTINCT d.user_id) AS active, count(DISTINCT d.id) AS n, count(DISTINCT v.user_id) AS readers FROM users u
      LEFT JOIN waste_declarations d ON d.user_id=u.id AND ($1::date IS NULL OR d.created_at::date>=$1) AND ($2::date IS NULL OR d.created_at::date<=$2)
      LEFT JOIN article_views v ON v.user_id=u.id AND ($1::date IS NULL OR v.viewed_at::date>=$1) AND ($2::date IS NULL OR v.viewed_at::date<=$2)
      WHERE u.role_code IN ('PRODUCTEUR','BENEFICIAIRE') GROUP BY 1 ORDER BY 1`, [f.from || null, f.to || null]) },
  indicateurs: { title: 'Indicateurs environnementaux', cols: [{ key: 'label', label: 'Indicateur' }, { key: 'v', label: 'Valeur', kind: 'kg' }, { key: 'unit', label: 'Unité' }, { key: 'src', label: 'Source' }],
    rows: async (f) => { const q = await quantities(f); return [
      { label: 'Déchets déclarés', v: q.declared_kg, unit: 'kg', src: 'Estimation des producteurs' },
      { label: 'Déchets collectés', v: q.collected_kg, unit: 'kg', src: 'Confirmation des agents' },
      { label: 'Déchets traités', v: q.processed_kg, unit: 'kg', src: 'Apports des lots en compostage' },
      { label: 'Compost produit', v: q.produced_kg, unit: 'kg', src: 'Saisie des gestionnaires' },
      { label: 'Compost distribué', v: q.distributed_kg, unit: 'kg', src: 'Distributions enregistrées' },
      { label: 'Demandes de collecte réalisées', v: q.completion_rate, unit: '%', src: 'Réalisées / total des demandes' }]; } },
};

const nf = (n: number, d: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n).replace(/[\u202f\u00a0]/g, ' ');
function display(c: Col, v: any): string {
  if (v === null || v === undefined || v === '') return '–';
  if (c.map) return c.map[v] ?? String(v);
  if (c.kind === 'date') return frDate(String(v));
  if (c.kind === 'kg') return nf(v, 2);
  if (c.kind === 'pct') return `${nf(v, 1)} %`;
  return String(v);
}
/** Neutralise les formules : un tableur exécuterait un texte commençant par =, +, - ou @. */
function csvCell(c: Col, v: any): string {
  let s = c.kind === 'kg' && typeof v === 'number' ? v.toFixed(2).replace('.', ',') : display(c, v);
  if (s === '–') s = '';
  if (!c.kind && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

reports.get('/', (_req, res) => { res.json(Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title }))); });

reports.get('/:key', async (req, res) => {
  const key = z.enum(Object.keys(REPORTS) as [string, ...string[]], { error: 'Rapport inconnu.' }).parse(req.params.key);
  const format = z.enum(['json', 'csv', 'pdf']).default('json').parse(req.query.format);
  const f = parseFilters(req.query); const r = REPORTS[key]; const rows = await r.rows(f);
  const totals = Object.fromEntries(r.cols.filter((c) => (c.kind === 'kg' || c.kind === 'int') && key !== 'indicateurs').map((c) => [c.key, Math.round(rows.reduce((s, x) => s + (x[c.key] ?? 0), 0) * 100) / 100]));
  if (format === 'json') { res.json({ key, title: r.title, cols: r.cols.map(({ map: _m, ...c }) => c), rows: rows.map((x) => Object.fromEntries(r.cols.map((c) => [c.key, c.map ? display(c, x[c.key]) : x[c.key]]))), totals }); return; }
  await log(pool as any, req.user.id, 'RAPPORT_EXPORTE', 'report', null, { rapport: r.title, format });
  const file = `composte-plus-${key.replace(/_/g, '-')}-${today()}`;
  if (format === 'csv') {
    const body = [r.cols.map((c) => c.label).join(';'), ...rows.map((x) => r.cols.map((c) => csvCell(c, x[c.key])).join(';'))].join('\r\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}.csv"` }).send('\uFEFF' + body);
    return;
  }
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, bufferPages: true, info: { Title: r.title, Author: 'COMPOSTE PLUS' } });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${file}.pdf"` });
  doc.pipe(res);
  const W = doc.page.width - 80; const right = (c: Col) => !!c.kind && c.kind !== 'date';
  doc.fillColor('#1d4d35').font('Helvetica-Bold').fontSize(18).text(r.title);
  const period = f.from || f.to ? `Période : ${f.from ? `du ${frDate(f.from)}` : 'depuis le début'} ${f.to ? `au ${frDate(f.to)}` : "à aujourd'hui"}` : 'Toute la période';
  doc.fillColor('#5b665f').font('Helvetica').fontSize(9).text(`COMPOSTE PLUS. ${period}. Édité le ${frDate(today())}.`).moveDown(1);
  const weights = r.cols.map((c) => (right(c) || c.kind === 'date' ? 1 : 1.6)); const sum = weights.reduce((a, b) => a + b, 0); const widths = weights.map((w) => (w / sum) * W);
  const line = (cells: string[], bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    const h = Math.max(...cells.map((t, i) => doc.heightOfString(t, { width: widths[i] - 10 }))) + 8;
    if (doc.y + h > doc.page.height - 50) { doc.addPage(); if (!bold) line(r.cols.map((c) => c.label), true); doc.font('Helvetica').fontSize(9); }
    const y = doc.y; let x = 40;
    cells.forEach((t, i) => { doc.fillColor('#1b2420').text(t, x + 5, y + 4, { width: widths[i] - 10, align: right(r.cols[i]) ? 'right' : 'left' }); x += widths[i]; });
    doc.moveTo(40, y + h).lineTo(40 + W, y + h).lineWidth(bold ? 1 : 0.5).strokeColor(bold ? '#1d4d35' : '#d5dbd5').stroke();
    doc.x = 40; doc.y = y + h;
  };
  line(r.cols.map((c) => c.label), true);
  rows.forEach((x) => line(r.cols.map((c) => display(c, x[c.key]))));
  if (!rows.length) doc.moveDown().fillColor('#5b665f').text('Aucune donnée pour cette période.');
  else if (Object.keys(totals).length) line(r.cols.map((c, i) => (i === 0 ? 'Total' : c.key in totals ? display(c, totals[c.key]) : '')), true);
  const n = doc.bufferedPageRange().count;
  for (let i = 0; i < n; i++) { doc.switchToPage(i); doc.page.margins.bottom = 0; doc.font('Helvetica').fontSize(8).fillColor('#5b665f').text(`Page ${i + 1} sur ${n}`, 40, doc.page.height - 30, { width: W, align: 'right', lineBreak: false }); }
  doc.end();
});
