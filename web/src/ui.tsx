import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from './api';
import { num } from './format';

// ---------- Messages de confirmation ----------
const ToastCtx = createContext<(m: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ m: string; bad?: boolean; k: number } | null>(null);
  const show = useCallback((m: string, bad?: boolean) => setT({ m, bad, k: Date.now() }), []);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), t.bad ? 7000 : 4000); return () => clearTimeout(h); }, [t]);
  return <ToastCtx.Provider value={show}>{children}<div className="toasts" role="status" aria-live="polite">{t && <div key={t.k} className={`toast ${t.bad ? 'bad' : ''}`}>{t.m}</div>}</div></ToastCtx.Provider>;
}

/** Action serveur : message, erreurs par champ et rafraîchissement des données affichées. */
export function useAction<T = any>(o: { done?: string | ((r: T) => string); after?: (r: T) => void }) {
  const qc = useQueryClient(); const toast = useToast();
  const m = useMutation<T, ApiError, { method: string; path: string; body?: unknown }>({
    mutationFn: (a) => api<T>(a.method, a.path, a.body),
    onSuccess: async (r) => { await qc.invalidateQueries(); if (o.done) toast(typeof o.done === 'function' ? o.done(r) : o.done); o.after?.(r); },
  });
  return { run: (method: string, path: string, body?: unknown) => m.mutate({ method, path, body }), busy: m.isPending, error: m.error, reset: m.reset };
}

// ---------- Éléments simples ----------
export function Button({ kind = 'primary', busy, children, ...p }: { kind?: 'primary' | 'plain' | 'danger' | 'ghost'; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`btn ${kind} ${p.className ?? ''}`} disabled={p.disabled || busy} aria-busy={busy}>{children}</button>;
}
const TONE: Record<string, string> = {
  SOUMISE: 'wait', EN_ATTENTE: 'wait', CREE: 'wait', VALIDEE: 'info', ACCEPTEE: 'info', PLANIFIEE: 'info', EN_PREPARATION: 'info', EN_COURS: 'active', EN_COLLECTE: 'active', EN_COMPOSTAGE: 'active', EN_MATURATION: 'humus',
  COLLECTEE: 'good', TERMINE: 'good', ACTIF: 'good', oui: 'good', REJETEE: 'bad', REFUSEE: 'bad', ANNULEE: 'off', ARCHIVE: 'off', FERME: 'off', non: 'off', MAINTENANCE: 'wait',
};
export const Status = ({ value, labels }: { value: string; labels: Record<string, string> }) => <span className={`status ${TONE[value] ?? 'off'}`}>{labels[value] ?? value}</span>;
export const Active = ({ on }: { on: boolean }) => <Status value={on ? 'oui' : 'non'} labels={{ oui: 'Actif', non: 'Désactivé' }} />;

export const Loading = () => <div className="loading" role="status"><span className="spinner" />Chargement…</div>;
export const ErrorBox = ({ error, retry }: { error: Error; retry?: () => void }) => <div className="notice bad" role="alert"><span>{error.message}</span>{retry && <Button kind="plain" onClick={retry}>Réessayer</Button>}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} | COMPOSTE PLUS`; }, [title]);
  return <header className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</header>;
}
export const Facts = ({ items }: { items: [string, ReactNode][] }) => <dl className="facts">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '–'}</dd></div>)}</dl>;
/** Affiche le résultat d'une requête, ou son chargement ou son erreur. */
export function Query<T>({ q, children }: { q: { data?: T; error: Error | null; refetch: () => void }; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  return q.error ? <ErrorBox error={q.error} retry={q.refetch} /> : <Loading />;
}

// ---------- Tableau ----------
export type Col<T> = { h: string; c: (r: T) => ReactNode; num?: boolean; main?: boolean };
export function Table<T extends { id?: number }>({ cols, rows, onRow, empty = 'Aucun résultat', hint, rowKey }: { cols: Col<T>[]; rows: T[]; onRow?: (r: T) => void; empty?: string; hint?: string; rowKey?: (r: T) => string | number }) {
  if (!rows.length) return <Empty title={empty}>{hint}</Empty>;
  return <div className="table-wrap"><table><thead><tr>{cols.map((c) => <th key={c.h} className={c.num ? 'num' : ''}>{c.h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={rowKey?.(r) ?? r.id ?? i} className={onRow ? 'link' : ''} onClick={onRow && ((e) => { if (!(e.target as HTMLElement).closest('button,a')) onRow(r); })}>
      {cols.map((c, j) => <td key={c.h} data-h={c.h} className={`${c.num ? 'num' : ''} ${j === 0 ? 'first' : ''}`}>{j === 0 && onRow ? <button className="cell-link" onClick={() => onRow(r)}>{c.c(r)}</button> : c.c(r)}</td>)}</tr>)}</tbody></table></div>;
}
export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / size));
  if (!total) return null;
  return <nav className="pager" aria-label="Pagination"><span>{num((page - 1) * size + 1)} à {num(Math.min(total, page * size))} sur {num(total)}</span>{last > 1 && <><Button kind="plain" aria-label="Page précédente" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></Button><Button kind="plain" aria-label="Page suivante" disabled={page >= last} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></Button></>}</nav>;
}

// ---------- Filtres conservés dans l'adresse de la page ----------
export function useFilters() {
  const [sp, setSp] = useSearchParams();
  const values = Object.fromEntries(sp) as Record<string, string>;
  const set = useCallback((k: string, v: string) => setSp((prev) => { const n = new URLSearchParams(prev); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); return n; }, { replace: true }), [setSp]);
  return { values, set, page: Number(values.page ?? 1), clear: () => setSp(values.onglet ? { onglet: values.onglet } : {}, { replace: true }), only: (v: Record<string, string>) => setSp(v, { replace: true }) };
}
export type FilterSet = ReturnType<typeof useFilters>;
export function SearchBox({ f, label = 'Rechercher' }: { f: FilterSet; label?: string }) {
  const [v, setV] = useState(f.values.q ?? ''); const first = useRef(true); const { set } = f;
  useEffect(() => { if (first.current) { first.current = false; return; } const h = setTimeout(() => set('q', v.trim()), 300); return () => clearTimeout(h); }, [v, set]);
  return <label className="search"><Search size={17} aria-hidden /><input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={label} aria-label={label} /></label>;
}
export function FilterSelect({ f, k, label, options }: { f: FilterSet; k: string; label: string; options: [string | number, string][] }) {
  return <label className="filter"><span>{label}</span><select value={f.values[k] ?? ''} onChange={(e) => f.set(k, e.target.value)}><option value="">Tous</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}
export function FilterDates({ f }: { f: FilterSet }) {
  return <><label className="filter"><span>Du</span><input type="date" value={f.values.from ?? ''} max={f.values.to} onChange={(e) => f.set('from', e.target.value)} /></label><label className="filter"><span>Au</span><input type="date" value={f.values.to ?? ''} min={f.values.from} onChange={(e) => f.set('to', e.target.value)} /></label></>;
}
export function Filters({ f, children }: { f: FilterSet; children: ReactNode }) {
  const active = Object.keys(f.values).some((k) => k !== 'page' && k !== 'onglet');
  return <div className="filters">{children}{active && <Button kind="ghost" onClick={f.clear}>Effacer les filtres</Button>}</div>;
}

// ---------- Fenêtre et formulaires ----------
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : ''} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={title}><header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Fermer"><X size={20} /></button></header><div className="dialog-body">{children}</div></dialog>;
}
export type Opt = [string | number, string];
export type FieldDef = { k: string; label: string; type?: 'text' | 'email' | 'tel' | 'password' | 'number' | 'date' | 'textarea' | 'select' | 'check'; options?: Opt[]; required?: boolean; hint?: string; full?: boolean; min?: string | number; max?: string | number; rows?: number; autoComplete?: string; show?: (v: Values) => boolean };
export type Values = Record<string, any>;

export function Field({ d, value, onChange, error }: { d: FieldDef; value: any; onChange: (v: any) => void; error?: string }) {
  const id = useId(); const described = [error && `${id}-e`, d.hint && `${id}-h`].filter(Boolean).join(' ') || undefined;
  const p = { id, 'aria-invalid': !!error, 'aria-describedby': described, required: d.required, autoComplete: d.autoComplete };
  if (d.type === 'check') return <label className="check full"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{d.label}</label>;
  return <div className={`field ${d.full || d.type === 'textarea' ? 'full' : ''}`}><label htmlFor={id}>{d.label}{!d.required && <small> (facultatif)</small>}</label>
    {d.type === 'textarea' ? <textarea {...p} rows={d.rows ?? 3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      : d.type === 'select' ? <select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value)}><option value="">Choisir…</option>{d.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      : <input {...p} type={d.type ?? 'text'} step={d.type === 'number' ? '0.01' : undefined} min={d.min} max={d.max} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />}
    {d.hint && <p className="hint" id={`${id}-h`}>{d.hint}</p>}{error && <p className="field-error" id={`${id}-e`}>{error}</p>}</div>;
}
/** Formulaire générique : les erreurs renvoyées par le serveur s'affichent sous le champ concerné. */
export function Form({ fields, initial = {}, submit, onSubmit, busy, error, onCancel, children }: { fields: FieldDef[]; initial?: Values; submit: string; onSubmit: (v: Values) => void; busy?: boolean; error?: ApiError | null; onCancel?: () => void; children?: ReactNode }) {
  const [v, setV] = useState<Values>(initial); const shown = fields.filter((f) => !f.show || f.show(v));
  const handle = (e: FormEvent) => {
    e.preventDefault(); const out: Values = {};
    for (const f of shown) { const x = v[f.k]; out[f.k] = f.type === 'check' ? !!x : (f.type === 'number' || f.type === 'date' || f.type === 'select') && (x === '' || x === undefined) ? null : typeof x === 'string' ? x : x ?? ''; }
    onSubmit(out);
  };
  const orphan = error && !shown.some((f) => error.fields[f.k]);
  return <form className="form" onSubmit={handle}>{shown.map((f) => <Field key={f.k} d={f} value={v[f.k]} error={error?.fields[f.k]} onChange={(x) => setV((o) => ({ ...o, [f.k]: x }))} />)}{children && <div className="full">{children}</div>}
    {orphan && <div className="notice bad full" role="alert">{error.message}</div>}
    <footer className="full">{onCancel && <Button kind="plain" onClick={onCancel}>Fermer</Button>}<Button type="submit" busy={busy}>{submit}</Button></footer></form>;
}
export function Confirm({ title, children, confirm, danger, busy, error, onConfirm, onClose }: { title: string; children: ReactNode; confirm: string; danger?: boolean; busy?: boolean; error?: Error | null; onConfirm: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose}><p>{children}</p>{error && <ErrorBox error={error} />}<footer className="dialog-foot"><Button kind="plain" onClick={onClose}>Fermer</Button><Button kind={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirm}</Button></footer></Modal>;
}
export function Tabs({ f, tabs }: { f: FilterSet; tabs: [string, string][] }) {
  const cur = f.values.onglet ?? tabs[0][0];
  return <nav className="tabs" aria-label="Sections">{tabs.map(([k, l]) => <button key={k} aria-current={cur === k ? 'page' : undefined} onClick={() => f.only(k === tabs[0][0] ? {} : { onglet: k })}>{l}</button>)}</nav>;
}
