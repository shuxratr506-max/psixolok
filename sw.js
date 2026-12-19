// Service worker: barcha statik fayllarni oldindan keshlaydi, shuning uchun ilova internetsiz ham ochiladi.
// Fayllar o'zgarsa CACHE_VERSION'ni oshiring: eski keshlar activate'da o'chadi.

const CACHE_VERSION = 'psixolok-v1';

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/180.png',
  './icons/192.png',
  './icons/512.png',
  './icons/maskable-512.png',
  './js/app.js',
  './js/router.js',
  './js/util.js',
  './js/store.js',
  './js/db.js',
  './js/schedule.js',
  './js/ics.js',
  './js/backup.js',
  './js/screens/bugun.js',
  './js/screens/sessiya.js',
  './js/screens/ishonch.js',
  './js/screens/pul.js',
  './js/screens/progress.js',
  './js/screens/sozlamalar.js',
  './js/screens/yordam.js',
  './data/exercises.json',
  './data/manbalar.json',
  './data/yordam.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    }),
  );
});
