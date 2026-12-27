import { useQuery } from '@tanstack/react-query';
import { Camera, MapPinOff, Navigation, Printer, Search } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, qs } from '../api';
import { useCan, useMe } from '../App';
import { Kompi } from '../art';
import { COLLECTION, date, kg, num, plural, today } from '../format';
import type { Pin } from '../map';
import { Button, Empty, Loading, Modal, PageHead, Query, useAction } from '../ui';

const MapView = lazy(() => import('../map').then((m) => ({ default: m.MapView }))); const MapPicker = lazy(() => import('../map').then((m) => ({ default: m.MapPicker })));
const KIND: Record<string, Pin['kind']> = { EN_ATTENTE: 'wait', ACCEPTEE: 'wait', PLANIFIEE: 'plan', EN_COURS: 'now' };
type P = { latitude: number; longitude: number };
const far = (a: P, b: P) => { const r = Math.PI / 180, x = (b.longitude - a.longitude) * r * Math.cos(((a.latitude + b.latitude) / 2) * r), y = (b.latitude - a.latitude) * r; return Math.hypot(x, y) * 6371; };
/** Ordre de passage : toujours vers la collecte la plus proche, en partant du centre et en y revenant. */
function order<T extends P>(start: P, list: T[]) { const left = [...list], out: T[] = []; let at: P = start, total = 0; while (left.length) { const i = left.reduce((b, x, k) => (far(at, x) < far(at, left[b]) ? k : b), 0); const [n] = left.splice(i, 1); total += far(at, n); at = n; out.push(n); } if (out.length) total += far(at, start); return { out, total }; }
const maps = (pts: P[]) => { const s = pts.map((p) => `${p.latitude},${p.longitude}`); return 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', travelmode: 'driving', destination: s[s.length - 1], ...(s.length > 1 ? { origin: s[0] } : {}), ...(s.length > 2 ? { waypoints: s.slice(1, -1).slice(0, 9).join('|') } : {}) }); };

export function MapPage() {
  const me = useMe(); const can = useCan(); const admin = can('collections.manage'); const nav = useNavigate(); const q = useQuery({ queryKey: ['map'], queryFn: () => get('/map'), refetchInterval: 60_000 });
  const [agent, setAgent] = useState(''); const [day, setDay] = useState(''); const [place, setPlace] = useState<any>(null);
  return <><PageHead title="Carte" sub={admin ? 'Les demandes ouvertes, les tournées des agents et les centres de compostage.' : 'Vos collectes et vos centres de compostage.'} /><Query q={q}>{(d: any) => {
    const agents = [...new Map(d.requests.filter((r: any) => r.collector_id).map((r: any) => [r.collector_id, r.collector_name])).entries()] as [number, string][]; const who = admin ? Number(agent) || null : can('collections.perform') ? me.id : null;
    const days = [...new Set(d.requests.filter((r: any) => r.scheduled_on && (!who || r.collector_id === who)).map((r: any) => r.scheduled_on))].sort() as string[]; const on = day || (who ? days.find((x) => x >= today()) ?? days[0] ?? '' : '');
    const stops = who ? d.requests.filter((r: any) => r.collector_id === who && r.scheduled_on === on && ['PLANIFIEE', 'EN_COURS'].includes(r.status)) : []; const base = stops.length ? d.centres.find((c: any) => c.id === stops[0].centre_id) ?? stops[0] : null; const tour = base ? order(base, stops) : { out: [] as any[], total: 0 };
    const shown = who ? d.requests.filter((r: any) => r.collector_id === who && (!on || r.scheduled_on === on)) : d.requests; const path: P[] = base ? [base, ...tour.out, base] : [];
    const pins: Pin[] = [...d.centres.map((c: any) => ({ id: `c${c.id}`, lat: c.latitude, lng: c.longitude, kind: 'centre', title: c.name, lines: [c.address, c.phone].filter(Boolean) })), ...shown.map((r: any) => { const i = tour.out.indexOf(r); return { id: `r${r.id}`, lat: r.latitude, lng: r.longitude, kind: KIND[r.status], n: i >= 0 ? i + 1 : undefined, title: r.requester_name, lines: [r.address, `${kg(r.estimated_kg)} estimés`, COLLECTION[r.status]], to: `/collectes/${r.id}` }; })];
    return <>{(agents.length > 0 || days.length > 0) && <div className="filters">{admin && <label className="filter"><span>Tournée de</span><select value={agent} onChange={(e) => { setAgent(e.target.value); setDay(''); }}><option value="">Toutes les demandes</option>{agents.map(([i, n]) => <option key={i} value={i}>{n}</option>)}</select></label>}{who && days.length > 0 && <label className="filter"><span>Jour</span><select value={on} onChange={(e) => setDay(e.target.value)}>{days.map((x) => <option key={x} value={x}>{x === today() ? "Aujourd'hui" : date(x)}</option>)}</select></label>}</div>}
      <div className="map-page"><Suspense fallback={<Loading />}><MapView pins={pins} route={path.map((p) => [p.latitude, p.longitude])} open={nav} height="100%" /></Suspense>
        <aside className="panel">{tour.out.length ? <><h2>Ordre de passage</h2><p className="lead" style={{ margin: '-8px 0 6px' }}>{plural(tour.out.length, 'collecte')}, environ {num(Math.round(tour.total))} km à vol d'oiseau.</p><ol className="tour">{tour.out.map((r: any, i) => <li key={r.id}><i>{i + 1}</i><span><Link to={`/collectes/${r.id}`}><b>{r.requester_name}</b></Link><small>{r.address}</small><small>{kg(r.estimated_kg)} estimés</small></span></li>)}</ol><a className="btn primary" href={maps(path)} target="_blank" rel="noreferrer"><Navigation size={18} aria-hidden />Ouvrir l'itinéraire</a></>
          : <><h2>Légende</h2><ul className="keys"><li className="wait">En attente d'un agent</li><li className="plan">Planifiée</li><li className="now">En cours</li><li className="centre">Centre de compostage</li></ul><p className="lead" style={{ margin: '14px 0 0' }}>{plural(shown.length, 'demande ouverte', 'demandes ouvertes')} sur la carte.</p>{admin && agents.length > 0 && <p className="hint">Choisissez un agent pour voir sa tournée et l'ordre de passage.</p>}</>}
          {d.missing.length > 0 && <div className="missing"><h3><MapPinOff size={18} aria-hidden />{plural(d.missing.length, 'demande sans position', 'demandes sans position')}</h3><ul>{d.missing.slice(0, 8).map((r: any) => <li key={r.id}><span><b>{r.requester_name}</b><small>{r.address}</small></span>{(admin || r.collector_id === me.id) && <Button kind="plain" onClick={() => setPlace(r)}>Placer</Button>}</li>)}</ul></div>}</aside></div>
      {place && <PlaceRequest r={place} onClose={() => setPlace(null)} />}</>; }}</Query></>;
}
export function PlaceRequest({ r, onClose }: { r: any; onClose: () => void }) {
  const [v, setV] = useState<[number, number] | null>(r.latitude != null ? [r.latitude, r.longitude] : null); const act = useAction({ done: 'Position enregistrée.', after: onClose });
  return <Modal wide title="Placer sur la carte" onClose={onClose}><p style={{ marginBottom: 8 }}><strong>{r.address}</strong></p><Suspense fallback={<Loading />}><MapPicker value={v} onChange={setV} /></Suspense>{act.error && <p className="field-error">{act.error.message}</p>}<footer className="dialog-foot"><Button kind="plain" onClick={onClose}>Fermer</Button><Button disabled={!v} busy={act.busy} onClick={() => act.run('POST', `/collections/${r.id}/position`, { latitude: v![0], longitude: v![1] })}>Enregistrer la position</Button></footer></Modal>;
}
export function PlaceCentre({ c, onClose }: { c: any; onClose: () => void }) {
  const [v, setV] = useState<[number, number] | null>(c.latitude != null ? [c.latitude, c.longitude] : null); const act = useAction({ done: 'Position enregistrée.', after: onClose });
  return <Modal wide title="Placer sur la carte" onClose={onClose}><p style={{ marginBottom: 8 }}><strong>{c.name}</strong>, {c.address}</p><Suspense fallback={<Loading />}><MapPicker value={v} onChange={setV} /></Suspense>{act.error && <p className="field-error">{act.error.message}</p>}<footer className="dialog-foot"><Button kind="plain" onClick={onClose}>Fermer</Button><Button disabled={!v} busy={act.busy} onClick={() => act.run('PUT', `/centres/${c.id}`, { ...c, latitude: v![0], longitude: v![1] })}>Enregistrer la position</Button></footer></Modal>;
}
export function MiniMap({ r }: { r: any }) {
  return <><Suspense fallback={<Loading />}><MapView height={230} pins={[{ id: 'r', lat: r.latitude, lng: r.longitude, kind: KIND[r.status] ?? 'plan', title: r.requester_name, lines: [r.address] }]} /></Suspense><p style={{ marginTop: 10 }}><a href={maps([r])} target="_blank" rel="noreferrer">Ouvrir l'itinéraire</a></p></>;
}

// ---------- Codes QR ----------
export function Qr({ text, size = 200 }: { text: string; size?: number }) {
  const d = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let p = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x} ${y}h1v1h-1z`; return { n, p }; }, [text]);
  return <svg viewBox={`-2 -2 ${d.n + 4} ${d.n + 4}`} width={size} height={size} shapeRendering="crispEdges" role="img" aria-label="Code QR"><rect x="-2" y="-2" width={d.n + 4} height={d.n + 4} fill="#fff" /><path d={d.p} fill="#0e2f22" /></svg>;
}
export function Label({ code, path, lines, onClose }: { code: string; path: string; lines: string[]; onClose: () => void }) {
  return <Modal title="Étiquette à coller" onClose={onClose}><p className="lead" style={{ marginBottom: 14 }}>Imprimez l'étiquette et collez-la sur le bac. Un scan ouvre directement la fiche.</p><div className="label"><Qr text={location.origin + path} size={190} /><div><strong translate="no">{code}</strong>{lines.filter(Boolean).map((l) => <span key={l}>{l}</span>)}<em>COMPOSTE PLUS</em></div></div><footer className="dialog-foot"><Button kind="plain" onClick={onClose}>Fermer</Button><Button onClick={() => window.print()}><Printer size={18} aria-hidden />Imprimer</Button></footer></Modal>;
}
/** Lit une adresse de fiche, ou une référence comme COL-00016. */
function target(text: string): string | null {
  const s = text.trim(); const c = /^COL-?0*(\d+)$/i.exec(s); if (c) return `/collectes/${c[1]}`; if (/^LOT-/i.test(s)) return `/lots?q=${encodeURIComponent(s.toUpperCase())}`;
  try { const u = new URL(s); const m = /^\/(collectes|lots)\/\d+$/.exec(u.pathname); return m && u.host === location.host ? u.pathname : null; } catch { return null; }
}
export function Scanner() {
  const nav = useNavigate(); const video = useRef<HTMLVideoElement>(null); const [state, setState] = useState<'off' | 'on' | 'refused'>('off'); const [bad, setBad] = useState(''); const [code, setCode] = useState(''); const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const found = (s: string) => { const p = target(s); if (p) { stop.current(); navigator.vibrate?.(60); nav(p); return true; } setBad("Ce code n'appartient pas à COMPOSTE PLUS."); return false; };
  const start = async () => {
    setBad('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); let live = true; stop.current = () => { live = false; stream.getTracks().forEach((x) => x.stop()); };
      const v = video.current!; v.srcObject = stream; await v.play(); setState('on'); const { default: jsqr } = await import('jsqr'); const c = document.createElement('canvas'); const g = c.getContext('2d', { willReadFrequently: true })!;
      const look = () => { if (!live) return; if (v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); const r = jsqr(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); if (r?.data && found(r.data)) return; } setTimeout(look, 180); }; look();
    } catch { setState('refused'); }
  };
  return <><PageHead title="Scanner un code" sub="Visez l'étiquette d'une collecte ou d'un lot pour ouvrir sa fiche." /><div className="scan"><div className={`viewer ${state}`}><video ref={video} muted playsInline />{state === 'on' ? <i aria-hidden /> : <div><Kompi pose="seau" size={170} />{state === 'refused' && <p>L'appareil photo est bloqué ou absent. Autorisez-le, ou saisissez la référence.</p>}<Button onClick={start}><Camera size={19} aria-hidden />Ouvrir l'appareil photo</Button></div>}</div>
    <form className="panel" onSubmit={(e) => { e.preventDefault(); found(code); }}><label className="field"><span style={{ fontWeight: 600 }}>Référence</span><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="COL-00016" autoCapitalize="characters" dir="ltr" /></label><Button type="submit" kind="plain" disabled={!code.trim()}><Search size={18} aria-hidden />Ouvrir la fiche</Button>{bad && <p className="field-error" role="alert">{bad}</p>}</form></div></>;
}

// ---------- Classement ----------
export function Ranking() {
  const [by, setBy] = useState('quartier'); const [period, setPeriod] = useState('mois'); const q = useQuery({ queryKey: ['ranking', by, period], queryFn: () => get('/ranking' + qs({ by, period })) });
  return <><PageHead title="Classement" sub="Seuls les kilos pesés et confirmés par un agent comptent." /><div className="filters"><div className="segments" role="group" aria-label="Classement">{[['quartier', 'Quartiers'], ['ecole', 'Écoles']].map(([k, l]) => <button key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{l}</button>)}</div><div className="segments" role="group" aria-label="Période">{[['mois', 'Ce mois'], ['tout', 'Depuis le début']].map(([k, l]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}</div></div>
    <Query q={q}>{(d: any) => d.items.length ? <><section className="podium">{[1, 0, 2].map((i) => d.items[i] && <div key={i} className={`p${i + 1}`}>{i === 0 && <Kompi pose="saut" size={150} />}<b>{d.items[i].name}</b><strong>{kg(d.items[i].kg)}</strong><i>{i + 1}</i></div>)}</section>
      <section className="panel"><ol className="ranks">{d.items.map((r: any) => <li key={r.name} className={r.mine ? 'mine' : ''}><i>{r.rank}</i><span><b>{r.name}</b><small>{plural(r.people, 'participant')}</small><span className="track"><em style={{ width: `${(r.kg / d.items[0].kg) * 100}%` }} /></span></span><strong>{kg(r.kg)}</strong></li>)}</ol>{by === 'quartier' && <p className="hint" style={{ marginTop: 14 }}>Un quartier apparaît à partir de deux participants.</p>}</section></> : <section className="panel"><Empty title="Pas encore de classement">{by === 'quartier' ? 'Un quartier apparaît quand au moins deux participants ont une collecte confirmée.' : 'Une école apparaît après sa première collecte confirmée.'}</Empty></section>}</Query></>;
}
