// Travail sans réseau : dernières données consultées, et pesées en attente d'envoi.
import { useSyncExternalStore } from 'react';

export type Pending = { id: string; user: number; request: number; body: any; kg: number; at: string; error?: string };
let handle: Promise<IDBDatabase> | undefined;
const open = () => handle ??= new Promise((ok, ko) => { const r = indexedDB.open('composte-plus', 1); r.onupgradeneeded = () => { r.result.createObjectStore('cache'); r.result.createObjectStore('pesees', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { handle = undefined; ko(r.error); }; });
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); return new Promise((ok, ko) => { const tx = db.transaction(store, mode); const r = f(tx.objectStore(store)); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => ko(tx.error); }); }

/** Seules les données utiles à une tournée sont gardées sur l'appareil. Elles sont effacées à la déconnexion. */
const KEEP = /^\/(auth\/me|meta|collections|centres|map|notifications\?size=1)/;
export const remember = (path: string, data: unknown) => { if (KEEP.test(path)) run('cache', 'readwrite', (s) => s.put(data, path)).catch(() => {}); };
export const recall = async (path: string) => (KEEP.test(path) ? run('cache', 'readonly', (s) => s.get(path)).catch(() => undefined) : undefined);
export const forget = () => run('cache', 'readwrite', (s) => s.clear()).catch(() => {});

let state: { online: boolean; list: Pending[] } = { online: navigator.onLine, list: [] }; const subs = new Set<() => void>();
const set = (p: Partial<typeof state>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const setOnline = (online: boolean) => { if (state.online !== online) set({ online }); };
const refresh = async () => set({ list: await run('pesees', 'readonly', (s) => s.getAll() as IDBRequest<Pending[]>).catch(() => []) });
addEventListener('online', () => setOnline(true)); addEventListener('offline', () => setOnline(false)); refresh();
export const useOffline = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

export async function enqueue(p: Pending) { await run('pesees', 'readwrite', (s) => s.put(p)); await refresh(); }
export async function discard(id: string) { await run('pesees', 'readwrite', (s) => s.delete(id)); await refresh(); }
let busy = false;
/** Envoie les pesées gardées. Le même identifiant est réutilisé : une pesée déjà reçue n'est pas comptée deux fois. */
export async function flush(user: number, send: (p: Pending) => Promise<void>): Promise<number> {
  if (busy) return 0; busy = true; let n = 0;
  try {
    await refresh();
    for (const p of state.list.filter((x) => x.user === user)) {
      try { await send(p); await run('pesees', 'readwrite', (s) => s.delete(p.id)); n++; }
      catch (e: any) { if (e.status === 0 || e.status === 401 || e.status >= 500) break; await run('pesees', 'readwrite', (s) => s.put({ ...p, error: e.message })); }
    }
  } finally { busy = false; await refresh(); }
  return n;
}
