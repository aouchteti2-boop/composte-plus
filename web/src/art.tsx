import { Apple, Coffee, CookingPot, Egg, Leaf, Recycle, Sprout, Wheat, type LucideIcon } from 'lucide-react';
import { useId } from 'react';

// ---------- Icônes de catégorie ----------
const RULES: [RegExp, LucideIcon, string][] = [
  [/fruit|légume/i, Apple, 'c1'], [/café|thé/i, Coffee, 'c2'], [/œuf|oeuf|coquille/i, Egg, 'c3'], [/feuille/i, Leaf, 'c4'], [/agricole|paille/i, Wheat, 'c5'], [/herbe|plante/i, Sprout, 'c6'], [/aliment|cuisine|préparation/i, CookingPot, 'c7'],
];
export function CategoryIcon({ label }: { label: string }) {
  const [, Icon, tone] = RULES.find(([r]) => r.test(label)) ?? [null, Recycle, 'c4'];
  return <span className={`cat ${tone}`} aria-hidden><Icon size={17} /></span>;
}
export const Category = ({ label, small }: { label: string; small?: string }) => <span className="with-icon"><CategoryIcon label={label} /><span>{label}{small && <small>{small}</small>}</span></span>;

const initials = (n: string) => n.replace(/\(.*\)/, '').trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('');
/** Couleur stable pour une même personne. */
export function Avatar({ name, big }: { name: string; big?: boolean }) {
  const tone = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 5;
  return <span className={`avatar a${tone} ${big ? 'big' : ''}`} aria-hidden>{initials(name)}</span>;
}
export const Person = ({ name, small }: { name: string; small?: React.ReactNode }) => <span className="with-icon"><Avatar name={name} /><span>{name}{small && <small>{small}</small>}</span></span>;

// ---------- Flux de matière ----------
export type Stage = { label: string; source: string; value: number; text: string };
/** Ruban dont l'épaisseur suit chaque quantité mesurée, de la déclaration à la distribution. */
function ribbon(values: number[], length: number, thickness: number, vertical: boolean) {
  const max = Math.max(...values, 1); const seg = length / values.length; const mid = thickness / 2; const h = values.map((v) => (v > 0 ? Math.max(5, (v / max) * thickness) : 1.5) / 2);
  const pt = (a: number, b: number) => (vertical ? `${b.toFixed(1)} ${a.toFixed(1)}` : `${a.toFixed(1)} ${b.toFixed(1)}`); const flat = 0.42;
  let top = `M${pt(0, mid - h[0])}`; let bottom = '';
  values.forEach((_, i) => {
    const end = i * seg + seg * flat; top += ` L${pt(end, mid - h[i])}`;
    if (i < values.length - 1) { const n = (i + 1) * seg; const c = (end + n) / 2; top += ` C${pt(c, mid - h[i])} ${pt(c, mid - h[i + 1])} ${pt(n, mid - h[i + 1])}`; bottom = ` C${pt(c, mid + h[i + 1])} ${pt(c, mid + h[i])} ${pt(end, mid + h[i])} L${pt(i * seg, mid + h[i])}` + bottom; }
    else { top += ` L${pt(length, mid - h[i])}`; bottom = ` L${pt(length, mid + h[i])} L${pt(i * seg, mid + h[i])}` + bottom; }
  });
  return `${top}${bottom} Z`;
}
const TONES = ['#d4e86b', '#4fb56f', '#a08a3f', '#b5703a', '#e8a765'];
export function Flow({ stages }: { stages: Stage[] }) {
  const id = useId().replace(/:/g, ''); const values = stages.map((s) => s.value);
  const svg = (vertical: boolean) => { const [w, h] = vertical ? [90, 430] : [1000, 170]; return <svg className={vertical ? 'flow-v' : 'flow-h'} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden><defs><linearGradient id={id + (vertical ? 'v' : 'h')} x1="0" y1="0" x2={vertical ? 0 : 1} y2={vertical ? 1 : 0}>{TONES.map((c, i) => <stop key={c} offset={i / 5 + 0.12} stopColor={c} />)}</linearGradient></defs><path d={ribbon(values, vertical ? h : w, vertical ? w : h, vertical)} fill={`url(#${id + (vertical ? 'v' : 'h')})`} /></svg>; };
  return <div className="flow">{svg(false)}{svg(true)}<ol>{stages.map((s, i) => <li key={s.label} style={{ '--t': TONES[i] } as React.CSSProperties}><span>{s.label}</span><b>{s.text}</b><small>{s.source}</small></li>)}</ol></div>;
}

/** Anneau de proportion, avec la valeur au centre. */
export function Ring({ value, text, tone = 'var(--feuille)' }: { value: number | null; text: string; tone?: string }) {
  const c = 2 * Math.PI * 26; const v = Math.min(100, Math.max(0, value ?? 0));
  return <span className="ring"><svg viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="32" r="26" /><circle cx="32" cy="32" r="26" style={{ stroke: tone, strokeDasharray: `${(v / 100) * c} ${c}`, opacity: v ? 1 : 0 }} /></svg><b>{text}</b></span>;
}

/** Coupe de sol illustrée : une pousse, ses racines, et les déchets qui deviennent terre. */
export function Soil() {
  return <svg className="soil-art" viewBox="0 0 800 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
    <rect width="800" height="900" fill="#dcebb0" /><circle cx="610" cy="170" r="84" fill="#f6f2b8" />
    <path d="M0 330C150 250 300 290 430 320S700 270 800 300V520H0Z" fill="#9fc56a" /><path d="M0 390C160 340 330 400 480 375S720 350 800 385V560H0Z" fill="#3f9a5f" />
    <path d="M0 440C130 420 260 455 400 440S660 425 800 445V900H0Z" fill="#147a4c" />
    <path d="M0 500C140 480 270 520 410 500S670 485 800 510V900H0Z" fill="#a58545" /><path d="M0 600C120 580 290 625 430 600S690 590 800 615V900H0Z" fill="#7d5330" /><path d="M0 720C160 700 300 745 450 715S700 710 800 735V900H0Z" fill="#54341b" /><path d="M0 830C150 812 320 850 470 828S700 822 800 842V900H0Z" fill="#33200f" />
    <g fill="none" stroke="#f1e3c2" strokeLinecap="round" opacity=".75"><path d="M400 440C398 520 410 600 396 700S404 790 398 815" strokeWidth="7" /><path d="M401 510C360 540 330 545 296 590M402 560C450 590 470 600 512 655M399 640C360 670 340 690 318 742M400 690C430 720 452 730 470 775" strokeWidth="4" /><path d="M330 556C312 552 296 556 276 566M480 612C500 606 520 612 540 610M345 686C330 682 312 688 300 696" strokeWidth="2.500" /></g>
    <path d="M400 442C398 380 402 320 396 250" stroke="#0e4a30" strokeWidth="10" fill="none" strokeLinecap="round" />
    <path d="M397 300C330 300 270 262 252 190C330 186 390 226 397 300Z" fill="#147a4c" /><path d="M398 262C404 180 462 130 548 128C550 206 486 262 398 262Z" fill="#0e4a30" /><path d="M398 262C440 220 484 176 548 128M397 300C350 262 304 226 252 190" stroke="#d4e86b" strokeWidth="3" fill="none" opacity=".7" />
    <g><circle cx="150" cy="545" r="21" fill="#e2574c" /><path d="M150 525q3-12 13-14" stroke="#3b2413" strokeWidth="4" fill="none" /><path d="M620 530q34-26 60 4q-30 12-60-4Z" fill="#e8a33a" /><path d="M210 640a24 30 0 0 1 44 6l-10-5-7 8-9-8-9 8Z" fill="#f7efdc" /><path d="M640 640c22-18 46-12 52 10-24 8-42 4-52-10Z" fill="#c9dc6b" /><circle cx="560" cy="548" r="7" fill="#f7efdc" /><circle cx="90" cy="640" r="8" fill="#a58545" /><circle cx="720" cy="690" r="10" fill="#a58545" /><circle cx="180" cy="770" r="7" fill="#7d5330" /><circle cx="600" cy="790" r="9" fill="#7d5330" /><circle cx="300" cy="860" r="6" fill="#54341b" /></g>
    <path d="M560 712c18-20 36 14 54-4s34 12 50-6" stroke="#e59a86" strokeWidth="13" fill="none" strokeLinecap="round" />
  </svg>;
}
