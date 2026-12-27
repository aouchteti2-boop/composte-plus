import { useQuery } from '@tanstack/react-query';
import { Apple, Beef, Check, Coffee, Download, Droplet, Egg, Factory, House, Leaf, Milk, RotateCcw, ShieldCheck, ShoppingBag, Sprout, Truck, UtensilsCrossed, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { get } from '../api';
import { CategoryIcon, Kompi, Flow, type Pose } from '../art';
import type { KompiScene } from '../kompi3d';
import { kg, num } from '../format';
import { rtl, t } from '../i18n';
import { LangSwitch } from '../lang';
import { APK } from '../site';
import '../landing.css';
import { Brand, Footer } from './Legal';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (o: Record<string, string | number>) => o as CSSProperties;

/** Vrai dès que l'élément est entré à l'écran. */
function useSeen<T extends Element>(part = .35): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null); const [on, set] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { set(true); o.disconnect(); } }, { threshold: part }); o.observe(ref.current!); return () => o.disconnect(); }, [part]);
  return [ref, on];
}
/** Nombre qui rejoint sa valeur en douceur. */
function useCount(value: number, on = true, ms = 1300) {
  const [n, set] = useState(0); const from = useRef(0);
  useEffect(() => { if (!on) return; if (calm()) { set(value); return; } const a = from.current, t0 = performance.now(); let id = 0; const f = (t: number) => { const k = Math.min(1, (t - t0) / ms); const v = a + (value - a) * (1 - (1 - k) ** 4); from.current = v; set(v); if (k < 1) id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [value, on, ms]);
  return n;
}
const Count = ({ to, on, digits = 0 }: { to: number; on: boolean; digits?: number }) => { const n = useCount(to, on); const f = 10 ** digits; return <>{num(Math.round(n * f) / f)}</>; };

const Wave = ({ d }: { d: number }) => <svg className="lp-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden><path d={['M0 50C240 0 480 90 760 44S1220 10 1440 56V91H0Z', 'M0 30C300 90 560 0 860 40S1260 84 1440 26V91H0Z', 'M0 56C200 20 520 84 800 34S1200 26 1440 60V91H0Z'][d % 3]} /></svg>;

/** Pierres, racines et ver de terre, dessinés dans chaque couche. */
function Ground({ i }: { i: number }) {
  const rnd = (k: number) => { const x = Math.sin((i + 1) * 91.7 + k * 47.3) * 43758.5; return x - Math.floor(x); };
  return <svg className="ground-art" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
    {i === 0 ? Array.from({ length: 9 }, (_, k) => <path key={k} className="root" style={css({ '--d': `${k * .12}s` })} pathLength={1} d={`M${90 + k * 160 + rnd(k) * 60} -20c${-30 + rnd(k + 9) * 60} ${70 + rnd(k + 2) * 60} ${40 - rnd(k + 3) * 90} ${120 + rnd(k + 4) * 60} ${-20 + rnd(k + 5) * 60} ${200 + rnd(k + 6) * 170}`} />)
      : Array.from({ length: 26 }, (_, k) => <ellipse key={k} cx={rnd(k) * 1440} cy={60 + rnd(k + 30) * 800} rx={5 + rnd(k + 60) * 22} ry={4 + rnd(k + 60) * 14} transform={`rotate(${rnd(k + 90) * 50 - 25} ${rnd(k) * 1440} ${60 + rnd(k + 30) * 800})`} opacity={.25 + rnd(k + 120) * .4} />)}
    {i >= 2 && <g className="worm" style={{ transform: `translate(${i === 2 ? 1050 : 260}px, ${i === 2 ? 760 : 130}px)` }}><path d="M0 0c26-30 52 20 80-6s52 18 82-8"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="M0 0c26-30 52 20 80-6s52 18 82-8;M8 0c22 22 46-28 72 4s50-26 74 6;M0 0c26-30 52 20 80-6s52 18 82-8" /></path></g>}
  </svg>;
}

// ---------- Les quatre étapes, avec un même exemple de 50 kg ----------
function Declare() {
  const [ref, on] = useSeen<HTMLDivElement>(); const n = useCount(50, on);
  return <div className="mini" ref={ref}><div className="chips">{['Fruits et légumes', 'Marc de café', 'Feuilles de jardin'].map((c, i) => <span key={c} className={i === 0 ? 'on' : ''}><CategoryIcon label={c} />{c}</span>)}</div><div className="slide" style={css({ '--v': n / 80 })}><i /><b /></div><div className="mini-n"><strong>{num(Math.round(n))} kg</strong><span>Estimation, non confirmée</span></div></div>;
}
function Weigh() {
  const [ref, on] = useSeen<HTMLDivElement>();
  return <div className="mini weigh" ref={ref}><svg viewBox="0 0 200 118" aria-hidden><path d="M20 104a80 80 0 0 1 160 0" className="dial" />{Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - i / 10); return <line key={i} x1={100 + Math.cos(a) * 66} y1={104 - Math.sin(a) * 66} x2={100 + Math.cos(a) * 74} y2={104 - Math.sin(a) * 74} />; })}<g className="needle" style={{ transform: `rotate(${on ? -90 + 180 * .465 : -90}deg)` }}><path d="M97 104L100 40L103 104Z" /></g><circle cx="100" cy="104" r="8" /></svg><div className="mini-n"><strong><Count to={46.5} on={on} digits={1} /> kg</strong><span>Pesés et confirmés, 3,5 kg de moins que l'estimation</span></div></div>;
}
function Compost() {
  const [ref, on] = useSeen<HTMLDivElement>();
  return <div className={`mini track4 ${on ? 'go' : ''}`} ref={ref}><ol>{['Préparation', 'Compostage', 'Maturation', 'Terminé'].map((x, i) => <li key={x} style={css({ '--i': i })}><i><Check size={15} strokeWidth={3} aria-hidden /></i>{x}</li>)}</ol><p>Air, humidité, équilibre des matières : le gestionnaire note chaque contrôle à la main.</p></div>;
}
function Share() {
  const [ref, on] = useSeen<HTMLDivElement>();
  return <div className="mini share" ref={ref}><div className="mini-n"><strong><Count to={18.6} on={on} digits={1} /> kg</strong><span>de compost produit</span></div><div className="bar" aria-hidden><i style={{ width: on ? '53.8%' : 0 }} /></div><div className="two"><span><b>10 kg</b> remis à un agriculteur</span><span><b>8,6 kg</b> encore en stock</span></div></div>;
}
const STEPS: { pose: Pose; title: string; text: string; card: () => ReactNode; tone: string }[] = [
  { pose: 'dodo', tone: 'l1', title: 'Vous déclarez', text: "Choisissez une catégorie, estimez le poids, demandez la collecte. Kompi dort encore : rien n'est confirmé.", card: Declare },
  { pose: 'eveil', tone: 'l2', title: "L'agent pèse", text: 'Il passe à la date prévue et pèse vos déchets sur place. Kompi se réveille et se remplit d’épluchures.', card: Weigh },
  { pose: 'germe', tone: 'l3', title: 'Le centre composte', text: 'Vos déchets rejoignent un lot. Ils deviennent de la terre, et Kompi germe.', card: Compost },
  { pose: 'sourire', tone: 'l4', title: 'La terre les retrouve', text: 'Le compost est pesé, puis remis aux agriculteurs. Kompi fleurit, et le cycle peut recommencer.', card: Share },
];
//        accueil          1               2              3               4
const PLACE = [[.46, -.1, .84], [-.46, -.06, .82], [.46, -.06, .82], [-.46, -.08, .82], [.46, -.08, .82]];

/** Scène 3D : un seul Kompi accompagne la descente, de l'herbe jusque dans la terre. */
function Story() {
  const wrap = useRef<HTMLDivElement>(null); const canvas = useRef<HTMLCanvasElement>(null); const [state, set] = useState<'' | 'hero' | 'story'>('');
  useEffect(() => {
    if (calm()) return; const wide = matchMedia('(min-width: 901px)'); let scene: KompiScene | undefined; let dead = false; let queued = false;
    const place = () => {
      queued = false; if (!scene || !wrap.current) return;
      if (!wide.matches) { scene.target = { stage: 0, x: 0, y: -.02, size: .84 }; return; }
      const mid = innerHeight / 2; const c = [...wrap.current.querySelectorAll<HTMLElement>('[data-step]')].map((e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; });
      let s = 0; for (let i = 0; i < 4; i++) { const k = Math.min(1, Math.max(0, (mid - c[i]) / (c[i + 1] - c[i]))); const e = Math.min(1, Math.max(0, (k - .22) / .56)); s += e * e * (3 - 2 * e); }
      const i = Math.min(3, Math.floor(s)), k = s - i; const m = (j: 0 | 1 | 2) => PLACE[i][j] + (PLACE[i + 1][j] - PLACE[i][j]) * k;
      scene.target = { stage: s, x: rtl ? -m(0) : m(0), y: m(1), size: m(2) };
    };
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(place); } }; const mode = () => { if (scene) set(wide.matches ? 'story' : 'hero'); ask(); };
    import('../kompi3d').then(({ KompiScene }) => { if (dead) return; try { scene = new KompiScene(canvas.current!, mode); } catch { return; } ask(); if (location.hostname === 'localhost') (window as any).kompi = scene; }).catch(() => {});
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); wide.addEventListener('change', mode);
    return () => { dead = true; scene?.dispose(); removeEventListener('scroll', ask); removeEventListener('resize', ask); wide.removeEventListener('change', mode); };
  }, []);
  return <div className={`story ${state && `is-${state}`}`} ref={wrap}><div className="stage-track"><div className="stage"><canvas ref={canvas} aria-hidden /></div></div>
    <section className="lp-hero" id="haut" data-step><Sky /><div className="lp-in hero-row"><div><h1>Vos déchets d'aujourd'hui, la terre de demain.</h1><p>COMPOSTE PLUS relie ceux qui trient, ceux qui collectent et ceux qui cultivent. Suivez vos épluchures jusqu'au compost.</p><div className="lp-cta"><a className="btn primary" href="#application">Obtenir l'application</a><a className="btn plain" href="#cycle">Descendre avec Kompi</a></div></div><Kompi pose="salut" size={560} className="flat" /></div></section>
    {STEPS.map((s, i) => <section key={s.title} className={`lp-layer ${s.tone}`} data-step id={i ? undefined : 'cycle'}><Wave d={i} /><Ground i={i} /><div className="lp-in lp-row"><Kompi pose={s.pose} size={340} className="flat" /><div className="say">{i === 0 && <p className="ex">Suivons 50 kg d'épluchures.</p>}<h2>{s.title}</h2><p>{s.text}</p><s.card /></div></div></section>)}
  </div>;
}
/** Ciel et collines en plusieurs plans, qui glissent avec la page et la souris. */
function Sky() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (calm()) return; const el = ref.current!; let x = 0, y = 0, tx = 0, id = 0; const f = () => { id = 0; x += (tx - x) * .08; const n = scrollY; el.style.setProperty('--mx', x.toFixed(4)); el.style.setProperty('--sy', String(Math.min(n, innerHeight))); if (Math.abs(tx - x) > .001 || n !== y) { y = n; go(); } }; const go = () => { if (!id) id = requestAnimationFrame(f); }; const m = (e: PointerEvent) => { tx = (e.clientX / innerWidth) * 2 - 1; if (scrollY < innerHeight) go(); }; addEventListener('pointermove', m); addEventListener('scroll', go, { passive: true }); return () => { cancelAnimationFrame(id); removeEventListener('pointermove', m); removeEventListener('scroll', go); }; }, []);
  return <div className="sky" ref={ref} aria-hidden><div className="lp-sun" />{[0, 1, 2].map((i) => <svg key={i} className={`cloud k${i}`} viewBox="0 0 200 70"><path d="M30 62a24 24 0 0 1 4-47 34 34 0 0 1 62-6 28 28 0 0 1 44 14 20 20 0 0 1 26 39Z" /></svg>)}
    <svg className="hill h1" viewBox="0 0 1600 300" preserveAspectRatio="none"><path d="M0 120C260 20 520 90 800 70S1340 0 1600 80V300H0Z" /></svg>
    <svg className="hill h2" viewBox="0 0 1600 300" preserveAspectRatio="none"><path d="M0 150C300 80 600 170 900 120S1380 90 1600 140V300H0Z" /></svg>
    <svg className="trees" viewBox="0 0 1600 200" preserveAspectRatio="xMidYMax slice">{[[90, 1], [170, .7], [610, .62], [690, .85], [1180, .7], [1500, 1.05], [1420, .75]].map(([x, k], i) => <g key={x} transform={`translate(${x} ${140 + (i % 3) * 12}) scale(${k})`}><g className="tree" style={css({ '--d': `${i * -.7}s` })}><path d="M-4 0V-50H4V0Z" fill="#54341b" /><circle cy="-76" r="38" fill="#147a4c" /><circle cx="-20" cy="-58" r="24" fill="#1c8a57" /><circle cx="22" cy="-60" r="22" fill="#0f6a41" /></g></g>)}</svg>
    <svg className="hill h3" viewBox="0 0 1600 300" preserveAspectRatio="none"><path d="M0 200C280 130 620 220 940 170S1380 150 1600 190V300H0Z" /></svg></div>;
}

// ---------- Jeu de tri ----------
const DECK: [LucideIcon, string, boolean, string][] = [
  [Apple, 'Épluchures de fruits', true, 'Elles apportent de l’azote au compost.'], [ShoppingBag, 'Sac « biodégradable »', false, 'Même biodégradable, un sac gâche le compost.'], [Coffee, 'Marc de café', true, 'Avec son filtre en papier, si vous voulez.'], [Beef, 'Reste de viande', false, 'Elle attire les nuisibles et sent mauvais.'],
  [Egg, 'Coquilles d’œufs', true, 'Écrasez-les : elles se décomposent mieux.'], [Droplet, 'Huile de friture', false, 'Les huiles et les sauces sont à écarter.'], [Leaf, 'Feuilles mortes', true, 'Elles apportent du carbone et de l’air.'], [Milk, 'Fromage', false, 'Les produits laitiers sont à écarter.'],
];
function Sort() {
  const [i, setI] = useState(0); const [score, setScore] = useState(0); const [last, setLast] = useState<{ ok: boolean; why: string; n: number } | null>(null); const [dx, setDx] = useState(0); const [out, setOut] = useState(0); const from = useRef<number | null>(null); const done = i >= DECK.length; const card = DECK[i];
  const answer = (yes: boolean) => { if (done || out) return; const ok = card[2] === yes; setLast({ ok, why: card[3], n: i }); if (ok) setScore((s) => s + 1); setOut(yes ? 1 : -1); setTimeout(() => { setOut(0); setDx(0); setI((n) => n + 1); }, calm() ? 0 : 330); };
  const end = () => { if (from.current === null) return; from.current = null; if (Math.abs(dx) > 90) answer(dx > 0); else setDx(0); };
  return <section className="lp-sort" id="tri"><Wave d={0} /><div className="lp-in"><div className="sort-say"><h2>Ça se composte ?</h2><p>Glissez chaque carte vers le bon côté, ou utilisez les boutons.</p><div className="sort-react" aria-live="polite"><Kompi pose={done ? 'saut' : !last ? 'sourire' : last.ok ? 'seau' : 'eveil'} size={170} key={last?.n ?? 'x'} className="pop" /><div className="bubble-lp">{done ? <><b>{score} sur {DECK.length}</b><span>{score === DECK.length ? 'Sans faute ! Votre bac est prêt.' : score >= 6 ? 'Bien joué, presque parfait.' : 'Rejouez : tout s’apprend.'}</span></> : last ? <><b>{last.ok ? 'Oui, bien vu !' : 'Pas tout à fait.'}</b><span>{last.why}</span></> : <><b>À vous de jouer</b><span>Kompi ne mange pas n'importe quoi.</span></>}</div></div></div>
    <div className="sort-game"><div className="deck" style={css({ '--dx': dx })}>{done ? <div className="card end"><b>{score}/{DECK.length}</b><button className="btn primary" onClick={() => { setI(0); setScore(0); setLast(null); }}><RotateCcw size={18} aria-hidden />Rejouer</button></div>
      : DECK.slice(i, i + 3).map(([I, name], k) => <div key={i + k} className={`card ${k === 0 && from.current !== null ? 'held' : ''}`} style={{ zIndex: 3 - k, transform: k ? `translateY(${k * 30}px) scale(${1 - k * .08})` : `translate(${out ? out * 520 : dx}px, ${out ? 60 : Math.abs(dx) * .08}px) rotate(${(out ? out * 520 : dx) * .05}deg)`, opacity: k === 0 && out ? 0 : 1 }}
        {...(k === 0 ? { onPointerDown: (e: React.PointerEvent) => { from.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }, onPointerMove: (e: React.PointerEvent) => { if (from.current !== null) setDx(e.clientX - from.current); }, onPointerUp: end, onPointerCancel: end } : { 'aria-hidden': true })}><I size={92} strokeWidth={1.5} aria-hidden /><b>{name}</b>{k === 0 && <><em className="no" style={{ opacity: Math.max(0, -dx / 110) }}>À écarter</em><em className="yes" style={{ opacity: Math.max(0, dx / 110) }}>Au compost</em></>}</div>)}</div>
      {!done && <div className="sort-btns"><button className="btn no" onClick={() => answer(false)}><X size={20} aria-hidden />À écarter</button><span>{i + 1} sur {DECK.length}</span><button className="btn yes" onClick={() => answer(true)}><Check size={20} aria-hidden />Au compost</button></div>}</div></div></section>;
}

// ---------- Rôles ----------
const ROLES: { icon: LucideIcon; name: string; text: string; img: string; phone?: boolean; alt: string }[] = [
  { icon: House, name: 'Foyers et citoyens', text: 'Déclarez vos épluchures en quelques gestes et suivez votre contribution.', img: 'declaration', phone: true, alt: "Déclaration d'un déchet dans l'application" },
  { icon: UtensilsCrossed, name: 'Restaurants, marchés, écoles', text: 'Demandez une collecte à la date qui vous convient et suivez chaque étape.', img: 'suivi', phone: true, alt: "Suivi d'une demande de collecte dans l'application" },
  { icon: Truck, name: 'Agents de collecte', text: 'Retrouvez vos passages du jour et confirmez les quantités pesées sur place.', img: 'agent', alt: "Liste des collectes confiées à un agent" },
  { icon: Factory, name: 'Centres de compostage', text: 'Suivez chaque lot, ses contrôles, son rendement et votre stock.', img: 'centre', alt: "Suivi d'un lot de compost" },
  { icon: Sprout, name: 'Agriculteurs', text: 'Consultez le compost disponible et ce que vous avez reçu.', img: 'agriculteur', phone: true, alt: "Compost disponible dans l'application" },
  { icon: ShieldCheck, name: 'Administration', text: 'Voyez le travail du jour, affectez les agents et exportez vos rapports.', img: 'admin', alt: "Tableau de bord de l'administration" },
];
function Roles() {
  const [k, set] = useState(0); const r = ROLES[k]; const tabs = useRef<HTMLDivElement>(null);
  const key = (e: React.KeyboardEvent) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = (k + d + ROLES.length) % ROLES.length; set(n); (tabs.current!.children[n] as HTMLElement).focus(); };
  return <section className="lp-roles" id="pour-qui"><div className="lp-in"><h2>Chacun a sa place dans le cycle</h2><div className="roles"><div role="tablist" aria-label="Métiers" ref={tabs} onKeyDown={key}>{ROLES.map((x, i) => <button key={x.name} role="tab" id={`role-${i}`} aria-selected={i === k} aria-controls="role-vue" tabIndex={i === k ? 0 : -1} onClick={() => set(i)}><x.icon size={23} aria-hidden /><span><b>{x.name}</b><span className="more"><span>{x.text}</span></span></span></button>)}</div>
    <div className="show" id="role-vue" role="tabpanel" aria-labelledby={`role-${k}`}><div className={r.phone ? 'phone' : 'screen'} key={k}><img src={`/landing/${r.img}.webp`} alt={r.alt} width={r.phone ? 540 : 1200} height={r.phone ? 1200 : 750} /></div></div></div><small className="note">Écrans réels de l'application, avec des données de démonstration.</small></div></section>;
}

// ---------- Chiffres en direct ----------
function Live() {
  const q = useQuery({ queryKey: ['public'], queryFn: () => get('/public'), refetchInterval: 60_000, retry: 1 }); const d = q.data;
  return d?.declared_kg ? <LiveFlow d={d} /> : null;
}
function LiveFlow({ d }: { d: any }) {
  const [ref, on] = useSeen<HTMLDivElement>(.3);
  const s: [string, string, number][] = [['Déclaré', 'Estimé par les producteurs', d.declared_kg], ['Collecté', 'Pesé par les agents', d.collected_kg], ['Traité', 'Entré en compostage', d.processed_kg], ['Produit', 'Compost obtenu', d.produced_kg], ['Distribué', 'Rendu à la terre', d.distributed_kg]];
  return <section className="lp-live"><Wave d={1} /><div className={`lp-in ${on ? 'go' : ''}`} ref={ref}><h2>La plateforme en direct</h2><p>{d.demo ? 'Ces chiffres viennent de la base de démonstration : les opérations sont fictives.' : 'Ces totaux viennent des opérations enregistrées sur la plateforme.'} Chaque quantité est mesurée séparément.</p><Flow stages={s.map(([label, source, value]) => ({ label, source, value, text: kg(value) }))} /></div></section>;
}

// ---------- Simulateur ----------
const HOMES: [LucideIcon, string, number][] = [[House, 'Un foyer', 4], [Coffee, 'Un café', 25], [UtensilsCrossed, 'Un restaurant', 60]];
function Simulator() {
  const [w, set] = useState(4); const year = w * 52; const compost = year * .4; const a = useCount(year, true, 500), b = useCount(compost, true, 500); const fill = Math.sqrt(w / 100);
  return <section className="lp-sim" id="simulateur"><div className="lp-in"><div><h2>Et vous, combien de compost ?</h2><div className="seg">{HOMES.map(([I, l, v]) => <button key={l} aria-pressed={w === v} onClick={() => set(v)}><I size={19} aria-hidden />{l}</button>)}</div>
    <label className="range" style={css({ '--v': (w - 1) / 99 })}><span>Déchets organiques par semaine</span><output>{w} kg</output><input type="range" min={1} max={100} value={w} onChange={(e) => set(+e.target.value)} /></label>
    <div className="res"><div><b>{kg(Math.round(a))}</b><span>de déchets détournés de la poubelle en un an</span></div><div><b>{kg(Math.round(b))}</b><span>de compost, environ</span></div></div><small className="note">Simulation avec un rendement de 40 %. Le rendement réel change d'un lot à l'autre.</small></div>
    <div className="jar" aria-hidden style={css({ '--f': .14 + fill * .74 })}><svg viewBox="0 0 400 420"><defs><clipPath id="bocal"><path d="M70 60H330V350a40 40 0 0 1-40 40H110a40 40 0 0 1-40-40Z" /></clipPath></defs><path className="glass" d="M70 60H330V350a40 40 0 0 1-40 40H110a40 40 0 0 1-40-40Z" /><g clipPath="url(#bocal)"><g className="fill"><path d="M-100 0C0-18 60 14 150 0S320-14 420 4 520 0 620 0V460H-100Z" fill="#6d4424" />{Array.from({ length: 34 }, (_, i) => <circle key={i} cx={76 + ((i * 83) % 250)} cy={24 + ((i * 61) % 320)} r={3 + (i % 4) * 2} fill={['#8f6235', '#54341b', '#a87b48', '#c9dc6b'][i % 4]} />)}</g></g><path className="rim" d="M58 60H342" /></svg><div className="rider"><Kompi pose={w > 45 ? 'saut' : w > 14 ? 'sourire' : 'germe'} size={190} /></div></div></div></section>;
}

// ---------- Application ----------
function App3() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (calm()) return; let q = false; const f = () => { q = false; const b = ref.current?.getBoundingClientRect(); if (b) ref.current!.style.setProperty('--p', String(Math.min(1, Math.max(0, 1 - (b.top - innerHeight * .15) / (innerHeight * .8))))); }; const on = () => { if (!q) { q = true; requestAnimationFrame(f); } }; f(); addEventListener('scroll', on, { passive: true }); return () => removeEventListener('scroll', on); }, []);
  return <section className="lp-app" id="application"><Wave d={2} /><div className="lp-in"><div><h2>Kompi vous attend dans l'application</h2><p>Il guide vos premiers pas, compte vos jours de suite et fête vos badges. Il n'évolue qu'avec des kilos pesés, jamais avec des estimations.</p><div className="get"><a className="btn lime" href={APK}><Download size={19} aria-hidden />Télécharger pour Android</a><figure className="qr"><img src="/landing/qr.svg" alt="Code QR pour télécharger l'application" width={104} height={104} /><figcaption>Scannez avec votre téléphone</figcaption></figure></div><small>Version d'essai. Android 9 ou plus récent.</small></div>
    <div className="fan" ref={ref}>{[['declaration', 'Déclarer un déchet'], ['application', "Accueil de l'application"], ['badge', 'Badge gagné avec Kompi']].map(([n, alt], i) => <div className="phone" key={n} style={css({ '--i': i - 1 })}><img src={`/landing/${n}.webp`} alt={alt} width={540} height={1200} loading="lazy" /></div>)}</div></div></section>;
}

const FAQ: [string, string][] = [
  ['Pourquoi la quantité collectée diffère-t-elle de ma déclaration ?', "Votre déclaration est une estimation. L'agent pèse vos déchets sur place, et seule cette quantité confirmée compte dans votre contribution."],
  ['Quels déchets sont acceptés ?', "Fruits et légumes, marc de café, thé, coquilles d'œufs, feuilles mortes, tontes séchées et pailles non traitées. La viande, les produits laitiers, les huiles et le plastique sont à écarter."],
  ['Combien de temps dure le compostage ?', 'Plusieurs semaines ou plusieurs mois. Le tas chauffe, puis refroidit et mûrit. Le gestionnaire note chaque étape, et vous êtes informé de la suite.'],
  ['Comment préparer ma collecte ?', "Regroupez vos déchets dans un contenant fermé et facile à soulever, gardez-le à l'ombre et indiquez un accès clair : étage, portail, horaires."],
  ['Puis-je utiliser COMPOSTE PLUS sur ordinateur ?', "Le site est réservé aux équipes : administration, agents et centres. Les producteurs et les agriculteurs utilisent l'application Android, avec le même compte."],
];
const Faq = () => <section className="lp-faq" id="questions"><div className="lp-in"><h2>Questions fréquentes</h2><div>{FAQ.map(([q, a]) => <details key={q} name="faq"><summary>{q}<i aria-hidden /></summary><p>{a}</p></details>)}</div></div></section>;

function Finale() {
  const [ref, on] = useSeen<HTMLElement>(.4);
  return <section className={`lp-end ${on ? 'go' : ''}`} ref={ref}><div className="lp-in"><h2>Commencez avec les épluchures de ce soir.</h2><div className="lp-cta"><a className="btn primary" href={APK}><Download size={19} aria-hidden />Télécharger l'application</a><Link className="btn plain" to="/connexion">Espace professionnel</Link></div></div>
    <svg className="garden" viewBox="0 0 1600 340" preserveAspectRatio="xMidYMax slice" aria-hidden><path d="M0 170C300 110 620 190 900 150S1360 120 1600 160V340H0Z" fill="#9fc56a" /><path d="M0 226C260 176 600 246 920 206S1380 186 1600 216V340H0Z" fill="#3f9a5f" />{Array.from({ length: 15 }, (_, i) => { const x = 40 + i * 108, h = 60 + ((i * 37) % 60), y = 262 + ((i * 23) % 30); return <g key={i} transform={`translate(${x} ${y})`}><g className="plant" style={css({ '--d': `${(i * 7) % 15 * .07}s` })}><path d={`M0 0V-${h}`} stroke="#0e5f3a" strokeWidth="6" strokeLinecap="round" /><path d={`M0-${h * .5}c-34-6-42-30-40-46 26 2 42 20 40 46Z`} fill="#d4e86b" /><path d={`M0-${h * .7}c34-6 42-30 40-46-26 2-42 20-40 46Z`} fill="#8cc63f" />{i % 3 === 0 && <g transform={`translate(0 -${h + 6})`}>{[0, 72, 144, 216, 288].map((a) => <circle key={a} r="9" cx={Math.cos(a / 57.3) * 11} cy={Math.sin(a / 57.3) * 11} fill="#fff" />)}<circle r="7" fill="#f3b52f" /></g>}</g></g>; })}<path d="M0 300C300 270 700 320 1000 288S1420 280 1600 298V340H0Z" fill="#0e2f22" /></svg><Kompi pose="saut" size={300} /></section>;
}

export function Landing() {
  const [solid, setSolid] = useState(false); const { hash } = useLocation();
  useEffect(() => { document.title = `COMPOSTE PLUS | ${t("Vos déchets d'aujourd'hui, la terre de demain.")}`; const f = () => setSolid(scrollY > 30); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useEffect(() => { if (!hash) return; const go = () => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    // Les chiffres en direct arrivent après l'affichage et décalent la page : on se replace, sauf si le visiteur a déjà bougé.
    go(); let moved = false; const stop = () => { moved = true; }; addEventListener('wheel', stop, { passive: true }); addEventListener('touchstart', stop, { passive: true }); const id = setTimeout(() => !moved && go(), 700);
    return () => { clearTimeout(id); removeEventListener('wheel', stop); removeEventListener('touchstart', stop); }; }, [hash]);
  return <div className="lp"><header className={`lp-nav ${solid ? 'solid' : ''}`}><div className="lp-in"><Brand /><nav aria-label="Navigation principale"><a href="#cycle">Le cycle</a><a href="#tri">Trier</a><a href="#pour-qui">Pour qui ?</a><a href="#simulateur">Simulateur</a><a href="#application">L'application</a></nav><LangSwitch /><Link className="btn plain" to="/connexion">Espace pro</Link></div></header>
    <main><Story /><Sort /><Roles /><Live /><Simulator /><App3 /><Faq /><Finale /></main><Footer /></div>;
}
