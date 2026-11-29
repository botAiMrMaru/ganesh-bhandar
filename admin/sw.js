/* Ganesh Bhandar Back Office service worker: caches the back-office shell. Never caches Supabase or API calls. */
const V = 'ganesh-bhandar-admin-v2';
const SHELL = [
  './',
  'index.html',
  'admin.css',
  'boot.js',
  'core.js',
  'db.js',
  'mod-sales.js',
  'mod-stock.js',
  'mod-money.js',
  'mod-admin.js',
  'mod-extra.js',
  'mod-plus.js',
  'pwa.js',
  'tally.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(
    ks.filter(k => k.startsWith('ganesh-bhandar-admin-') && k !== V).map(k => caches.delete(k))
  )).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin !== location.origin) return;
  if (u.hostname.endsWith('supabase.co')) return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(r => {
        if (r.ok && (u.pathname.endsWith('/') || /\.(css|js|png|webmanifest|html)$/.test(u.pathname))) {
          const c = r.clone();
          caches.open(V).then(x => x.put(e.request, c));
        }
        return r;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => hit || caches.match('index.html'));
    })
  );
});
