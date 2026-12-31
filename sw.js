/* Service Worker: legt alle Dateien der Version beim Installieren ab und liefert sie danach ohne Netz.
   __FILES__ und __REV__ setzt der Build ein (vite.config.ts). */
const CACHE = 'dart-counter-d233c91a1905';
const FILES = ["./","./assets/index-acSfNfDq.js","./assets/archivo-latin-BiZWqQLQ.woff2","./assets/archivo-latin-ext-DuKOGBle.woff2","./assets/index-hBsQm8wA.css","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./manifest.webmanifest"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dart-counter-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true, ignoreVary: true });
      return hit ?? fetch(request);
    }),
  );
});
