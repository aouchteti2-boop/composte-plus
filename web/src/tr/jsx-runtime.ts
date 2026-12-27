// Chaque texte affiché passe ici : il est traduit au moment du rendu, sans toucher aux écrans.
import type { JSX as ReactJSX, Key } from 'react';
import { Fragment, jsx as j, jsxs as js } from 'react/jsx-runtime';
import { lang, t } from '../i18n';

export { Fragment };
export type { ReactJSX as JSX };
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const text = (c: any): any => (typeof c === 'string' ? t(c) : Array.isArray(c) ? c.map(text) : c);
function props(type: any, p: any) {
  if (lang === 'fr' || (typeof type !== 'string' && type !== Fragment) || p.translate === 'no') return p;
  const o = { ...p }; if (o.children !== undefined) o.children = text(o.children);
  for (const a of ATTRS) if (typeof o[a] === 'string') o[a] = t(o[a]);
  return o;
}
export const jsx = (type: any, p: any, key?: Key) => j(type, props(type, p), key);
export const jsxs = (type: any, p: any, key?: Key) => js(type, props(type, p), key);
export const jsxDEV = jsx;
