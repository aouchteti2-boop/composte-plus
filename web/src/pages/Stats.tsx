import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { get, qs } from '../api';
import { COLLECTION, date, kg, num, pct, USER_TYPES, withUnit } from '../format';
import { FilterDates, Filters, FilterSelect, PageHead, Period, Query, Table, useFilters } from '../ui';

export function Reports() {
  const f = useFilters(); const key = f.values.rapport || 'declarations'; const { rapport: _r, page: _p, ...filters } = f.values;
  const list = useQuery({ queryKey: ['reports'], queryFn: () => get<{ key: string; title: string }[]>('/reports'), staleTime: Infinity });
  const q = useQuery({ queryKey: ['report', key, filters], queryFn: () => get(`/reports/${key}` + qs(filters)) });
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => get<any[]>('/categories') }); const centres = useQuery({ queryKey: ['centres'], queryFn: () => get<any[]>('/centres') });
  const uses = (...k: string[]) => k.includes(key);
  const show = (c: any, v: any) => (v === null || v === '' ? '–' : c.kind === 'date' ? date(v) : c.kind === 'pct' ? pct(v) : typeof v === 'number' ? num(v) : v);
  return <><PageHead title="Statistiques et rapports" sub="Choisissez un rapport et une période, puis exportez-le."><a className="btn plain" href={`/api/reports/${key}${qs({ ...filters, format: 'csv' })}`} download><Download size={17} />Exporter en CSV</a><a className="btn primary" href={`/api/reports/${key}${qs({ ...filters, format: 'pdf' })}`} download><Download size={17} />Exporter en PDF</a></PageHead>
    <Filters f={f}><label className="filter"><span>Rapport</span><select style={{ maxWidth: 320 }} value={key} onChange={(e) => f.set('rapport', e.target.value)}>{(list.data ?? []).map((r) => <option key={r.key} value={r.key}>{r.title}</option>)}</select></label><FilterDates f={f} />
      {uses('declarations', 'dechets_collectes') && <FilterSelect f={f} k="category" label="Catégorie" options={(cats.data ?? []).map((c) => [c.id, c.label])} />}{uses('declarations', 'dechets_collectes', 'collectes', 'indicateurs') && <FilterSelect f={f} k="type" label="Type d'utilisateur" options={Object.entries(USER_TYPES)} />}{uses('collectes') && <FilterSelect f={f} k="status" label="Statut" options={Object.entries(COLLECTION)} />}{uses('dechets_collectes', 'collectes', 'lots', 'production', 'distribution', 'indicateurs') && <FilterSelect f={f} k="centre" label="Centre" options={(centres.data ?? []).map((c) => [c.id, c.name])} />}</Filters>
    <Query q={q}>{(d: any) => <section className="panel flush"><div className="panel-title"><h2>{d.title}</h2></div><Table rows={d.rows.map((r: any, i: number) => ({ ...r, id: i }))} empty="Aucune donnée pour cette période" hint="Élargissez les dates ou effacez les filtres." cols={d.cols.map((c: any) => ({ h: c.label, num: ['kg', 'int', 'pct'].includes(c.kind), c: (r: any) => show(c, r[c.key]) }))} />
      {d.rows.length > 0 && Object.keys(d.totals).length > 0 && <p style={{ padding: '12px 16px', borderTop: '2px solid var(--trait)' }}><strong>Total : </strong>{d.cols.filter((c: any) => c.key in d.totals).map((c: any) => `${c.label.replace(' (kg)', '')} ${c.kind === 'kg' ? kg(d.totals[c.key]) : num(d.totals[c.key])}`).join(', ')}</p>}</section>}</Query></>;
}

const ODD: Record<number, string> = { 11: '#c9742b', 12: '#a58545', 13: '#147a4c', 15: '#7aa22c' };
export function Odd() {
  const f = useFilters(); const o = useQuery({ queryKey: ['objectives', f.values], queryFn: () => get<any[]>('/stats/objectives' + qs(f.values)) }); const q = useQuery({ queryKey: ['odd', f.values], queryFn: () => get<any[]>('/stats/odd' + qs(f.values)) });
  return <><PageHead title="Objectifs et ODD" sub="Indicateurs du projet et contribution aux Objectifs de développement durable, calculés sur les données enregistrées et confirmées." /><Filters f={f}><Period f={f} /><FilterDates f={f} /></Filters>
    <div className="stack"><Query q={o}>{(rows) => <section className="panel flush"><div className="panel-title"><h2>Objectifs du projet</h2></div><Table rows={rows} rowKey={(r: any) => r.objective} cols={[{ h: 'Objectif', c: (r: any) => <strong>{r.objective}</strong> }, { h: 'Indicateur', c: (r: any) => r.indicator }, { h: 'Valeur', num: true, c: (r: any) => <strong>{withUnit(r.value, r.unit)}</strong> }, { h: 'Précision', c: (r: any) => r.detail }]} /></section>}</Query>
      <Query q={q}>{(rows) => <div className="halves">{rows.map((r: any) => <section className="panel odd" key={r.number} style={{ '--o': ODD[r.number] } as React.CSSProperties}><div className="n" aria-label={`ODD ${r.number}`}>{r.number}</div><div><h2>{r.title}</h2><p>{r.summary}</p><ul>{r.indicators.map((i: any) => <li key={i.label}><span>{i.label}</span><b>{withUnit(i.value, i.unit)}</b></li>)}</ul>{r.note && <p className="note">{r.note}</p>}</div></section>)}</div>}</Query></div></>;
}
