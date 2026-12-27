/** Traduction : le français écrit dans le code sert de clé. Le dictionnaire arabe (public/i18n/ar.json) est partagé avec Android et le service worker. */
export type Lang = 'fr' | 'ar';
const read = (): Lang => { try { const s = localStorage.getItem('langue'); if (s === 'fr' || s === 'ar') return s; } catch { /* stockage indisponible */ } return navigator.language?.startsWith('ar') ? 'ar' : 'fr'; };
export const lang: Lang = read();
export const rtl = lang === 'ar';
export function setLang(l: Lang) { try { localStorage.setItem('langue', l); } catch { /* stockage indisponible */ } location.reload(); }

let dict: Record<string, string> = {}; let rules: [RegExp, string][] = []; const missing = new Set<string>(); const memo = new Map<string, string>();
const norm = (s: string) => s.replace(/’/g, "'").replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
export async function loadLang() {
  document.documentElement.lang = lang; document.documentElement.dir = rtl ? 'rtl' : 'ltr'; if (lang === 'fr') return;
  try { install(await (await fetch('/i18n/ar.json')).json()); } catch { /* sans dictionnaire, le français reste affiché */ }
  if (import.meta.env.DEV || location.hostname === 'localhost') (window as any).manquants = missing;
}
const NUM = '([\\d\\s.,/%–\\u0600-\\u06ff]+?(?: kg)?)';
/** Une clé avec {} accepte n'importe quelle valeur à cet endroit (« Bonjour {} »), et {#} seulement une quantité ou une date. */
export function install(d: Record<string, string>) {
  dict = {}; rules = []; memo.clear();
  for (const [k, v] of Object.entries(d)) { const n = norm(k); if (!/\{#?\}/.test(n)) dict[n] = v; else rules.push([new RegExp('^' + n.split(/(\{#?\})/).map((x) => (x === '{}' ? '(.+?)' : x === '{#}' ? NUM : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$'), v]); }
  rules.sort((a, b) => b[0].source.length - a[0].source.length);
}
export function t(s: string): string {
  if (lang === 'fr' || !/[A-Za-zÀ-ÿ]{2}/.test(s)) return s;
  const hit = memo.get(s); if (hit !== undefined) return hit;
  const n = norm(s); let out = dict[n];
  if (out === undefined) for (const [re, v] of rules) { const m = re.exec(n); if (m) { let i = 1; out = v.replace(/\{(\d?)\}/g, (_, k) => t(m[k ? +k : i++] ?? '')); break; } }
  if (out === undefined && n.includes('\n')) out = n.split('\n').map(t).join('\n');
  if (out === undefined) { missing.add(n); out = s; } else out = (/^\s/.test(s) ? ' ' : '') + out + (/\s$/.test(s) ? ' ' : '');
  memo.set(s, out); return out;
}
/** Texte de plusieurs lignes (articles, consignes). */
export const tLines = (s: string) => s.split('\n').map((l) => (l.startsWith('- ') ? '- ' + t(l.slice(2)) : t(l))).join('\n');
export const locale = rtl ? 'ar-TN' : 'fr-FR';
