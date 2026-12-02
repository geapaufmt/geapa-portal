// Public static UI cache only. Auth, configuration, HTML and private responses are never stored.
const CACHE_PREFIX = 'geapa-';
const CACHE = 'geapa-ds-v2-20261201';
const STATIC = new Set([
  '/assets/act-ui/tokens.css',
  '/assets/act-ui/design-system.css',
  '/assets/act-ui/portal-design.css',
  '/assets/act-ui/member-flows.css',
  '/assets/act-ui/institutional-directory.css',
  '/assets/act-ui/record-actions.css',
  '/style.9ae9da92320b5588.css',
  '/assets/css/public-v2.41010cbf44a8da05.css',
  '/assets/css/public-admin-v2.640e3b814ce59781.css',
  '/assets/fonts/inter-latin-wght-normal.woff2',
  '/assets/fonts/inter-latin-ext-wght-normal.woff2',
  '/assets/img/geapa-loader-brain.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon-maskable-192.png',
  '/assets/icons/icon-maskable-512.png'
]);

self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    u.origin !== self.location.origin ||
    e.request.headers.has('authorization') ||
    !STATIC.has(u.pathname)
  ) {
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (r.ok && r.type === 'basic') {
          const c = await caches.open(CACHE);
          await c.put(e.request, r.clone());
        }
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
