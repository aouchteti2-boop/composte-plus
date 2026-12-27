import { recall, remember, setOnline } from './offline';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) { super(message); }
}
export type Page<T> = { items: T[]; total: number; page: number; size: number };

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'X-Client': 'web', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    setOnline(true);
  } catch { setOnline(false); throw new ApiError(0, 'RESEAU', 'Connexion au serveur impossible. Vérifiez votre réseau puis réessayez.'); }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expiree'));
    throw new ApiError(res.status, data?.code ?? 'ERREUR', data?.message ?? 'Le serveur ne répond pas correctement. Réessayez dans un instant.', data?.fields);
  }
  return data;
}
/** Sans réseau, renvoie la dernière réponse gardée sur l'appareil quand elle existe. */
export async function get<T = any>(p: string): Promise<T> {
  try { const d = await api<T>('GET', p); remember(p, d); return d; }
  catch (e) { if (e instanceof ApiError && e.status === 0) { const old = await recall(p); if (old !== undefined) return old as T; } throw e; }
}

export function qs(o: Record<string, string | number | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const t = s.toString();
  return t ? '?' + t : '';
}
