/* Unmass service worker: keeps the app and its helpers available offline. */
const V = 'unmass-v7';
const SHELL = ['./', 'index.html', 'app.js', 'proc.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'mas-read.webp', 'mas-calm.webp', 'mas-happy.webp', 'mas-huh.webp'];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // app files: try the network first so updates show up straight away; fall back to the cache offline
    e.respondWith(caches.open(V).then(async c => {
      const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
      const slow = new Promise(r => setTimeout(r, 2500));
      try { const r = await Promise.race([net, slow.then(() => null)]); if (r) return r; } catch (err) {}
      const hit = await c.match(req, { ignoreSearch: true });
      return hit || net;
    }));
  } else if (CDN.includes(url.hostname)) {
    // libraries, fonts, Thai language data: cache once, reuse forever
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
    }));
  }
});
