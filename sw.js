const CACHE_NAME = 'pitwall-shell-v280';
const SHELL_FILES = [
  './',
  './index.html',
  './setups.js',
  './trophies.js',
  './vendor/trophy3d.js',
  './login.html',
  './reset-password.html',
  './manifest.json',
  './icons/pitwall-192.png',
  './icons/pitwall-512.png',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/scc-logo-128.webp?v=2'
];

self.addEventListener('install', event => {
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages keeps
  // files up to 10 minutes), so a new version never stores the old page.
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith('pitwall-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  // Cache-first for the app shell. All live data (Schedule, and later the
  // logbook) is fetched directly by the page from Supabase, not through here.
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  );
});
