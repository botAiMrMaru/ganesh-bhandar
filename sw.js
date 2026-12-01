/* Ganesh Bhandar service worker: app shell cache-first, data network-first. Never caches Supabase/API calls. */
const V = 'ganesh-bhandar-shop-v11';
const SHELL = ['./', 'index.html', 'style.css', 'listparse.js', 'app.js', 'features.js', 'extras.js', 'kits.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'img/photo/hero-720.webp', 'img/photo/story-720.webp', 'privacy.html', 'terms.html', 'refund.html', 'credits.html', 'policy.js'];
const DATA = /\/(products|shop|backend|kits)\.json$/;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('gb-shop-') || k.startsWith('ganesh-bhandar-shop-')) && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/admin/')) return;
  if (DATA.test(u.pathname)) {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  // stale-while-revalidate: instant from cache, refreshed in the background
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok && /\.(webp|svg|png|css|js|html)$|\/$/.test(u.pathname)) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => caches.match('index.html'));
  }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) { if ('focus' in c) return c.focus(); } return self.clients.openWindow ? self.clients.openWindow('./') : null; })); });
