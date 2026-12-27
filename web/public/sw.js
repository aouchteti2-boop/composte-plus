// Ouvre l'application sans réseau et affiche les notifications quand elle est fermée. Les données de l'API ne passent pas par ce cache.
const CACHE = 'composte-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/logo.png', '/manifest.webmanifest', '/i18n/ar.json', '/kompi/saut.webp']))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.type === 'garder') e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(e.data.urls.filter((u) => new URL(u).origin === location.origin).map(async (u) => { if (!(await c.match(u))) await c.add(u); })))); });
const keep = async (req, res) => { if (res.ok && res.type === 'basic') { const c = await caches.open(CACHE); await c.put(req, res.clone()); const all = await c.keys(); if (all.length > 140) await c.delete(all.find((r) => r.url.includes('/assets/')) ?? all[0]); } return res; };
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(async (r) => { if (r.ok) await (await caches.open(CACHE)).put('/', r.clone()); return r; }).catch(async () => (await caches.match('/')) ?? Response.error()));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request).then((x) => keep(e.request, x))));
  else e.respondWith(fetch(e.request).then((x) => keep(e.request, x)).catch(async () => (await caches.match(e.request)) ?? Response.error()));
});

// ---------- Notifications ----------
const PATHS = { collection: '/collectes/', batch: '/lots/', declaration: '/declarations/' };
self.addEventListener('push', (e) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(d.title ?? 'COMPOSTE PLUS', { body: d.message, icon: '/icons/192.png', badge: '/icons/badge.png', tag: `n${d.id}`, data: d.type && PATHS[d.type] && d.entity ? PATHS[d.type] + d.entity : '/notifications' }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const url = e.notification.data; const [w] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (w) { await w.focus(); return w.navigate(url).catch(() => self.clients.openWindow(url)); } return self.clients.openWindow(url); })()); });
