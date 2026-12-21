// Offline support: cache the app shell on install, serve cache-first, refresh in the background.
const CACHE = 'loopline-v1.1'; // match APP_VERSION in js/constants.js
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', 'icons/maskable-512.png', 'icons/favicon-32.png',
  'data/levels.json', 'data/precision.json',
  ...['main', 'constants', 'rng', 'board', 'path', 'resolve', 'scoring', 'objectives', 'generator', 'calibrate', 'solver', 'game', 'storage', 'achievements', 'render', 'input', 'audio'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
