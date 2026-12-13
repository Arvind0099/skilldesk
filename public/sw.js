// Offline support: the whole app is static, so cache it and serve cache-first.
// The API is always fetched from the network.
const CACHE = 'skilldesk-v2';
const ASSETS = [
  '/', '/index.html', '/css/app.css', '/manifest.webmanifest', '/icon.svg',
  '/js/boot.js', '/js/main.js', '/js/theme.js', '/js/ui.js', '/js/store.js', '/js/engine.js', '/js/exams.js', '/js/passages.js',
  '/js/charts.js', '/js/keyboard.js', '/js/words.js', '/js/runner.js', '/js/result.js', '/js/flow.js',
  '/js/testopts.js', '/js/live.js', '/js/clock.js', '/js/views/options.js',
  '/js/views/common.js', '/js/views/home.js', '/js/views/test.js', '/js/views/steno.js', '/js/views/drills.js',
  '/js/views/daily.js', '/js/views/stats.js', '/js/views/rules.js', '/js/views/settings.js', '/js/views/result.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Network first (fresh after deploys), cache as fallback for offline use.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/index.html'))),
  );
});
