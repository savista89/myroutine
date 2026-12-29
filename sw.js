// Bump VERSION whenever any app file changes so phones pick up the new files.
const VERSION = 'v7';
const CACHE = `myroutine-${VERSION}`;
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/dates.js', './js/logic.js', './js/store.js', './js/backup.js', './js/validate.js', './js/ics.js', './js/drive.js', './js/google-auth.js', './js/config.js',
  './js/ui/dom.js', './js/ui/today.js', './js/ui/habit-form.js', './js/ui/stats.js', './js/ui/settings.js',
  './icons/icon-180.png', './icons/icon-512.png', './fonts/PretendardVariable.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
