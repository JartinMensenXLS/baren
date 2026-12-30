// Service worker: gemmer alle appens filer, så den virker uden net.
// HÆV VERSION ved hver ændring, der udgives – ellers viser iPad'en den gamle.
const VERSION = 5;
const CACHE = 'baren-v' + VERSION;
const FILER = [
  './', './index.html', './styles.css', './app.js', './logic.js', './store.js',
  './manifest.webmanifest',
  './data/ingredients.json', './data/recipes.json', './data/indgange.json',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];
// På PC'en (localhost) hentes nyeste filer først, så rettelser ses med det samme.
const UDVIKLING = location.hostname === 'localhost';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILER.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((navne) => Promise.all(navne.filter((n) => n.startsWith('baren-') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.cache === 'no-store') return;
  const fraCache = () => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(UDVIKLING
    ? fetch(e.request).catch(async () => (await fraCache()) || Response.error())
    : fraCache().then((svar) => svar || fetch(e.request)));
});

// Admin spørger, om alt er gemt.
self.addEventListener('message', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const fundet = await Promise.all(FILER.map((f) => c.match(f)));
    e.ports[0].postMessage({ version: VERSION, klar: fundet.every(Boolean) });
  }));
});
