// Public static UI cache only. Auth, configuration, HTML and private responses are never stored.
const CACHE_PREFIX = 'geapa-';
const BUILD_RELEASE_ID = '@@BUILD_RELEASE_ID@@';
const CACHE = CACHE_PREFIX + 'static-' + BUILD_RELEASE_ID;
const STATIC = new Set([
  '/assets/act-ui/tokens.css',
  '/assets/act-ui/theme-init.js',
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
const STATIC_VERSIONS = /*@@STATIC_VERSIONS_JSON@@*/ {};

function versionedStaticUrls() {
  const urls = [];
  for (const path of STATIC) {
    const ver = STATIC_VERSIONS[path];
    urls.push(ver ? `${path}?v=${ver}` : path);
  }
  return urls;
}

async function precacheStaticAssets() {
  const cache = await caches.open(CACHE);
  await Promise.allSettled(
    versionedStaticUrls().map(async (url) => {
      const res = await fetch(new Request(url, { cache: 'no-cache' }));
      if (res.ok && res.type === 'basic') {
        await cache.put(url, res.clone());
      }
    })
  );
}

async function shouldSkipWaitingOnInstall() {
  if (!self.registration?.active) return true;
  const keys = await caches.keys();
  const hasLegacyCache = keys.some((key) => key.startsWith('geapa-ds-v2-'));
  const hasStaticCache = keys.some((key) => key.startsWith('geapa-static-'));
  return hasLegacyCache && !hasStaticCache;
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const shouldSkip = await shouldSkipWaitingOnInstall();
    await precacheStaticAssets();
    if (shouldSkip) {
      await self.skipWaiting();
    }
  })());
});

self.addEventListener('message', (e) => {
  if (e?.data?.type === 'SKIP_WAITING') {
    e.waitUntil?.(self.skipWaiting());
    if (!e.waitUntil) void self.skipWaiting();
  }
});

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

  const expectedVersion = STATIC_VERSIONS[u.pathname];
  const reqVersion = u.searchParams.get('v');
  if (expectedVersion && reqVersion === expectedVersion) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(e.request);
      if (cached) return cached;
      const fresh = await fetch(new Request(e.request, { cache: 'no-cache' }));
      if (fresh.ok && fresh.type === 'basic') {
        await cache.put(e.request, fresh.clone());
      }
      return fresh;
    })());
    return;
  }

  e.respondWith(
    fetch(new Request(e.request, { cache: 'no-cache' }))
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
