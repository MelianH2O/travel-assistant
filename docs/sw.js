// Service worker: tiene in cache l'intera app per l'uso offline.
// Non tocca mai IndexedDB: aggiornare l'app non cancella archivio né spese.
const CACHE = 'ta-shell-v0.10.0';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/db.js', './js/model.js', './js/icons.js', './js/sync.js', './js/media.js',
  './icons/altrove-180.png', './icons/altrove-192.png', './icons/altrove-512.png',
  './demo/viaggio-demo.json', './demo/immagini-demo.json',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('ta-shell-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// Cache-first per i file dell'app; la navigazione ricade sempre su index.html.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      return (await cache.match('./index.html')) || fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch { return new Response('', { status: 504, statusText: 'Offline' }); }
  })());
});
