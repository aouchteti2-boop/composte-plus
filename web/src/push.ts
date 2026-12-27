import { api, get } from './api';

export async function startWorker() {
  try {
    await navigator.serviceWorker.register('/sw.js'); const reg = await navigator.serviceWorker.ready;
    // Les fichiers chargés avant la première installation sont confiés au service worker, pour que la page s'ouvre ensuite sans réseau.
    setTimeout(() => reg.active?.postMessage({ type: 'garder', urls: performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && !u.includes('/api/')) }), 2500);
  } catch { /* navigation privée ou navigateur ancien : le site marche sans */ }
}
export const pushSupported = () => import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushEnabled = async () => pushSupported() && Notification.permission === 'granted' && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription());
const bytes = (s: string) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Les notifications sont bloquées. Autorisez-les dans les réglages de votre navigateur.');
  const reg = await navigator.serviceWorker.ready; const { key } = await get('/push/key');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  await api('POST', '/push/subscribe', { endpoint: sub.endpoint, keys: sub.toJSON().keys });
}
export async function disablePush() {
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (!sub) return;
  await api('POST', '/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe();
}
