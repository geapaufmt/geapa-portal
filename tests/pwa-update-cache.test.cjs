'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const sha12 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);

test('PROD Hosting headers prevent stale root/HTML/SW/CSS HTTP cache and keep long cache for versioned fonts/icons', () => {
  const prodCfg = JSON.parse(read('config/prod.firebase.json'));
  const headersBySource = new Map(
    prodCfg.hosting.headers.map((entry) => [
      entry.source,
      Object.fromEntries(entry.headers.map((h) => [h.key.toLowerCase(), h.value]))
    ])
  );

  assert.equal(headersBySource.get('/**')?.['cache-control'], 'no-cache');
  assert.equal(headersBySource.get('/**')?.['x-content-type-options'], 'nosniff');
  assert.equal(headersBySource.get('/**')?.['referrer-policy'], 'same-origin');
  assert.equal(headersBySource.get('/firebase-config.json')?.['cache-control'], 'no-store');
  assert.equal(headersBySource.get('/release-version.json')?.['cache-control'], 'no-store');
  assert.match(headersBySource.get('/assets/fonts/**')?.['cache-control'] || '', /max-age=31536000.*immutable/);
  assert.match(headersBySource.get('/assets/icons/**')?.['cache-control'] || '', /max-age=604800/);
  assert.match(headersBySource.get('/assets/img/**')?.['cache-control'] || '', /max-age=604800/);
});

test('Build generates deterministic releaseId, ?v=<sha12> static links and non-manual SW cache across dev and prod', () => {
  for (const env of ['dev', 'prod']) {
    const versionMeta = JSON.parse(read(`dist/${env}/release-version.json`));
    assert.equal(versionMeta.schemaVersion, 1);
    assert.equal(versionMeta.environment, env);
    assert.match(versionMeta.releaseId, /^[a-f0-9]{12}$/);
    assert.equal(versionMeta.cacheName, `geapa-static-${versionMeta.releaseId}`);

    const sw = read(`dist/${env}/service-worker.js`);
    assert(!sw.includes('@@BUILD_RELEASE_ID@@'));
    assert(!sw.includes('@@STATIC_VERSIONS_JSON@@'));
    assert(sw.includes(`const BUILD_RELEASE_ID = '${versionMeta.releaseId}';`));
    assert(!sw.includes('geapa-ds-v2-20261201'));

    // Every static asset in release-version.json matches its actual emitted SHA-256 slice
    for (const [assetPath, expectedHash] of Object.entries(versionMeta.assets)) {
      const diskPath = path.join(ROOT, 'dist', env, assetPath);
      assert(fs.existsSync(diskPath), `${env}: missing static asset ${assetPath}`);
      assert.equal(expectedHash, sha12(fs.readFileSync(diskPath)), `${env}: hash mismatch for ${assetPath}`);
    }

    // Both HTML entrypoints carry <meta name="geapa-release"> and exact ?v=<sha12> asset queries
    for (const htmlRel of [`dist/${env}/index.html`, `dist/${env}/membros.html`]) {
      const html = read(htmlRel);
      assert(html.includes(`<meta name="geapa-release" content="${versionMeta.releaseId}">`), `${htmlRel} missing release meta`);
      for (const m of html.matchAll(/<(?:link|script|img)\b[^>]*?\b(?:href|src)=["']([^"']+)["']/gi)) {
        const ref = m[1];
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) continue;
        const [pathname, query] = ref.split('?');
        const canonical = pathname.startsWith('/') ? pathname : '/' + pathname;
        const diskPath = path.join(ROOT, 'dist', env, canonical);
        if (!fs.existsSync(diskPath)) continue;
        assert.equal(query, `v=${sha12(fs.readFileSync(diskPath))}`, `${htmlRel}: ${ref} must carry current ?v=<sha12>`);
      }
    }

    // Font URLs inside tokens.css carry exact font SHA-12 query
    const tokensCss = read(`dist/${env}/assets/act-ui/tokens.css`);
    for (const m of tokensCss.matchAll(/url\(['"]?(\/assets\/fonts\/[^'"?)]+)(\?v=[a-f0-9]+)?['"]?\)/g)) {
      const fontDisk = path.join(ROOT, 'dist', env, m[1]);
      assert.equal(m[2], `?v=${sha12(fs.readFileSync(fontDisk))}`, `${env} tokens.css font hash mismatch for ${m[1]}`);
    }
  }
});

test('Service Worker sandbox enforces allowlist, cache-busting fetch, cleanup of legacy caches and controlled SKIP_WAITING', async () => {
  const swCode = read('dist/prod/service-worker.js');
  const versionMeta = JSON.parse(read('dist/prod/release-version.json'));

  const createEnv = ({ active = null, initialCaches = {} } = {}) => {
    const listeners = new Map();
    const cacheStore = new Map();
    for (const [k, entries] of Object.entries(initialCaches)) {
      cacheStore.set(k, new Map(Object.entries(entries)));
    }
    const fetchCalls = [];
    let skipWaitingCalls = 0;
    let claimCalls = 0;

    class MockRequest {
      constructor(input, init = {}) {
        this.url = typeof input === 'string' ? input : input.url;
        this.method = init.method || input?.method || 'GET';
        this.cache = init.cache || 'default';
        this.headers = new Map(Object.entries(init.headers || {}));
      }
    }

    const normKey = (req) => new URL(typeof req === 'string' ? req : req.url, 'https://portal-geapa.web.app').href;
    const caches = {
      async keys() { return [...cacheStore.keys()]; },
      async delete(name) { return cacheStore.delete(name); },
      async open(name) {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        const store = cacheStore.get(name);
        return {
          async put(req, res) { store.set(normKey(req), res); },
          async match(req) { return store.get(normKey(req)); }
        };
      },
      async match(req) {
        const key = normKey(req);
        for (const store of cacheStore.values()) {
          if (store.has(key)) return store.get(key);
        }
        return undefined;
      }
    };

    const selfObj = {
      location: { origin: 'https://portal-geapa.web.app' },
      registration: { active },
      clients: { async claim() { claimCalls++; } },
      async skipWaiting() { skipWaitingCalls++; },
      addEventListener(type, fn) { listeners.set(type, fn); }
    };

    const sandbox = {
      self: selfObj,
      caches,
      Request: MockRequest,
      URL,
      Promise,
      Set,
      fetch: async (req) => {
        fetchCalls.push({ url: req.url, cache: req.cache });
        return { ok: true, type: 'basic', status: 200, url: req.url, clone() { return { ...this }; } };
      }
    };
    new vm.Script(swCode).runInNewContext(sandbox);

    const emitWait = async (name, extra = {}) => {
      const pending = [];
      listeners.get(name)?.({ ...extra, waitUntil(p) { pending.push(p); } });
      await Promise.all(pending);
    };

    return {
      cacheStore,
      fetchCalls,
      getSkipWaitingCalls: () => skipWaitingCalls,
      getClaimCalls: () => claimCalls,
      dispatchInstall: () => emitWait('install'),
      dispatchActivate: () => emitWait('activate'),
      dispatchMessage: (data) => emitWait('message', { data }),
      dispatchFetch: async (url, { method = 'GET', headers = {} } = {}) => {
        let responded = null;
        const req = new MockRequest(url, { method, headers });
        listeners.get('fetch')?.({
          request: req,
          respondWith(p) { responded = p; }
        });
        return responded ? await responded : undefined;
      }
    };
  };

  // 1) Legacy upgrade over geapa-ds-v2-20261201 skips waiting cleanly & deletes legacy cache on activate
  const legacyEnv = createEnv({
    active: { scriptURL: 'https://portal-geapa.web.app/service-worker.js' },
    initialCaches: { 'geapa-ds-v2-20261201': { 'https://portal-geapa.web.app/style.css': 'stale' }, 'unrelated-cache': { a: 1 } }
  });
  await legacyEnv.dispatchInstall();
  assert.equal(legacyEnv.getSkipWaitingCalls(), 1);
  assert(legacyEnv.fetchCalls.every((c) => c.cache === 'no-cache'));
  await legacyEnv.dispatchActivate();
  assert(!legacyEnv.cacheStore.has('geapa-ds-v2-20261201'));
  assert(legacyEnv.cacheStore.has(versionMeta.cacheName));
  assert(legacyEnv.cacheStore.has('unrelated-cache'));
  assert.equal(legacyEnv.getClaimCalls(), 1);

  // 2) Normal static->static upgrade waits for SKIP_WAITING message
  const normalEnv = createEnv({
    active: { scriptURL: 'https://portal-geapa.web.app/service-worker.js' },
    initialCaches: { 'geapa-static-previous123': {} }
  });
  await normalEnv.dispatchInstall();
  assert.equal(normalEnv.getSkipWaitingCalls(), 0);
  await normalEnv.dispatchMessage({ type: 'SKIP_WAITING' });
  assert.equal(normalEnv.getSkipWaitingCalls(), 1);

  // 3) Forbidden URLs never intercepted/cached by SW
  for (const forbiddenUrl of [
    'https://portal-geapa.web.app/',
    'https://portal-geapa.web.app/index.html',
    'https://portal-geapa.web.app/membros.html',
    'https://portal-geapa.web.app/firebase-config.json',
    'https://portal-geapa.web.app/release-version.json',
    'https://portal-geapa.web.app/assets/act-command/app.mjs',
    'https://southamerica-east1-portal-geapa.cloudfunctions.net/geapaCommand'
  ]) {
    assert.equal(await normalEnv.dispatchFetch(forbiddenUrl), undefined, `SW must not intercept ${forbiddenUrl}`);
  }
  assert.equal(
    await normalEnv.dispatchFetch('https://portal-geapa.web.app/assets/act-ui/tokens.css', { headers: { authorization: 'Bearer x' } }),
    undefined
  );

  // 4) Version-matched static asset hits immutable SW cache on 2nd fetch without extra network roundtrip
  const cssVerUrl = `https://portal-geapa.web.app/assets/act-ui/tokens.css?v=${versionMeta.assets['/assets/act-ui/tokens.css']}`;
  const beforeFetches = normalEnv.fetchCalls.length;
  const hit1 = await normalEnv.dispatchFetch(cssVerUrl);
  assert.equal(hit1.status, 200);
  const hit2 = await normalEnv.dispatchFetch(cssVerUrl);
  assert.equal(hit2.status, 200);
  assert.equal(normalEnv.fetchCalls.length, beforeFetches, 'Precached versioned CSS must serve cache-first');
});

test('PWA updater auto-reloads when idle, defers with DS V2 banner on dirty form/modal/operation and prevents reload loops', async () => {
  const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);

  const createMemStorage = (seed = {}) => {
    const map = new Map(Object.entries(seed));
    return {
      get length() { return map.size; },
      key(i) { return [...map.keys()][i] ?? null; },
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); }
    };
  };

  // A) canSafelyAutoReload safety conditions
  {
    const dom = new JSDOM(`<!doctype html><html><body data-boot="READY">
      <meta name="geapa-release" content="oldrel000001">
      <div id="portal-global-loading" aria-busy="true" hidden></div>
      <form id="f"><input id="email" type="text" value=""><input id="nome" type="text" value="Ana"></form>
      <div id="m" role="dialog" hidden></div>
    </body></html>`);
    const doc = dom.window.document;
    globalThis.HTMLElement = dom.window.HTMLElement;
    try {
      assert.deepEqual(updater.canSafelyAutoReload(doc, createMemStorage()), { safe: true, reasons: [] });

      // Dirty input blocks auto-reload
      const nome = doc.getElementById('nome');
      nome.value = 'Ana Maria';
      assert.equal(updater.canSafelyAutoReload(doc, createMemStorage()).safe, false);
      assert(updater.canSafelyAutoReload(doc, createMemStorage()).reasons.includes('dirty_form'));
      nome.value = 'Ana';

      // Open modal blocks auto-reload
      doc.getElementById('m').hidden = false;
      assert(updater.canSafelyAutoReload(doc, createMemStorage()).reasons.includes('open_dialog'));
      doc.getElementById('m').hidden = true;

      // Active pending journal blocks auto-reload
      assert(updater.canSafelyAutoReload(doc, createMemStorage({ 'geapa.cf.pending.v1.tx1': '{}' })).reasons.includes('active_operation'));

      // Visible busy loading blocks auto-reload
      doc.getElementById('portal-global-loading').hidden = false;
      assert(updater.canSafelyAutoReload(doc, createMemStorage()).reasons.includes('active_operation'));
    } finally {
      delete globalThis.HTMLElement;
    }
  }

  // B) Idle controller triggers SKIP_WAITING and single auto-reload + loop guard
  {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"></body></html>`, { url: 'https://portal-geapa.web.app/' });
    const doc = dom.window.document;
    const session = createMemStorage();
    let reloads = 0;
    let skipWaitMsgs = 0;
    const waitingWorker = { postMessage(msg) { if (msg?.type === 'SKIP_WAITING') skipWaitMsgs++; } };
    const reg = { waiting: waitingWorker, installing: null, addEventListener() {}, async update() {} };

    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: doc,
      navigatorRef: {
        onLine: true,
        serviceWorker: {
          controller: {},
          addEventListener() {},
          removeEventListener() {},
          async register() { return reg; }
        }
      },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000002' }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: session,
      periodicIntervalMs: 0,
      onReload: () => { reloads++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 1250));
      assert.equal(reloads, 1);
      assert.equal(skipWaitMsgs, 1);
      assert.equal(session.getItem(updater.RELOAD_GUARD_KEY), 'rel000000002');
    } finally {
      ctrl.dispose();
    }

    // Second boot with same release still stuck behind guard does NOT infinite-reload; shows banner instead
    let reloadsSecond = 0;
    const ctrl2 = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: doc,
      navigatorRef: { onLine: true },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000002' }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: session,
      periodicIntervalMs: 0,
      onReload: () => { reloadsSecond++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(reloadsSecond, 0);
      assert.equal(ctrl2.isBannerVisible(), true);
    } finally {
      ctrl2.dispose();
    }
  }

  // C) Dirty form defers reload, preserves field value, renders discreet DS V2 banner, and applies on button click
  {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"><form><input id="campo" type="text" value=""></form></body></html>`, { url: 'https://portal-geapa.web.app/' });
    const doc = dom.window.document;
    const campo = doc.getElementById('campo');
    campo.value = 'Texto digitado pelo membro';
    let reloads = 0;
    let skipWaitMsgs = 0;
    const reg = { waiting: { postMessage(msg) { if (msg?.type === 'SKIP_WAITING') skipWaitMsgs++; } }, addEventListener() {}, async update() {} };

    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: doc,
      navigatorRef: {
        onLine: true,
        serviceWorker: {
          controller: {},
          addEventListener() {},
          removeEventListener() {},
          async register() { return reg; }
        }
      },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000003' }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: createMemStorage(),
      periodicIntervalMs: 0,
      onReload: () => { reloads++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(reloads, 0, 'Must defer auto-reload while form has unsaved text');
      assert.equal(campo.value, 'Texto digitado pelo membro');
      assert.equal(ctrl.isBannerVisible(), true);

      const banner = doc.getElementById(updater.UPDATE_BANNER_ID);
      assert(banner.querySelector('svg[aria-hidden="true"]'));
      doc.querySelector('[data-pwa-dismiss-update]').click();
      assert.equal(ctrl.isBannerVisible(), false);

      // With dismissedForSession kept across navigation, hashchange must not re-open banner;
      // clicking "Atualizar agora" waits asynchronously for controllerchange/timeout before reloading.
      campo.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      dom.window.dispatchEvent(new dom.window.Event('hashchange'));
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(ctrl.isBannerVisible(), false);
      doc.querySelector('[data-pwa-apply-update]').click();
      assert.equal(skipWaitMsgs, 1);
      await new Promise((r) => setTimeout(r, 1250));
      assert.equal(reloads, 1);
    } finally {
      ctrl.dispose();
    }
  }

  // D) Multi-tab BroadcastChannel propagation triggers update evaluation in sibling tab
  if (typeof globalThis.BroadcastChannel === 'function') {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"><form><input id="tabField" type="text" value="A"></form></body></html>`, { url: 'https://portal-geapa.web.app/' });
    const doc = dom.window.document;
    doc.getElementById('tabField').value = 'Editado em outra aba';
    let tabReloads = 0;
    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: doc,
      navigatorRef: { onLine: true },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000001' }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: createMemStorage(),
      periodicIntervalMs: 0,
      onReload: () => { tabReloads++; }
    });
    const peerChannel = new globalThis.BroadcastChannel(updater.UPDATE_CHANNEL_NAME);
    peerChannel.unref?.();
    try {
      await new Promise((r) => setTimeout(r, 20));
      peerChannel.postMessage({ type: 'UPDATE_AVAILABLE', releaseId: 'rel000000004' });
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(ctrl.getPendingRelease(), 'rel000000004');
      assert.equal(tabReloads, 0);
      assert.equal(ctrl.isBannerVisible(), true);
    } finally {
      peerChannel.close();
      ctrl.dispose();
    }
  }
});

test('prefers-reduced-motion never hides or translates desktop sidebar out of viewport', () => {
  const stylesDir = path.join(ROOT, 'src/styles');
  for (const file of fs.readdirSync(stylesDir).filter((f) => f.endsWith('.css'))) {
    const css = read(`src/styles/${file}`);
    for (const block of css.matchAll(/@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce[^)]*\)\s*\{([\s\S]*?\})\s*\}/gi)) {
      const inner = block[1];
      assert(!/\.portal-sidebar[\s\S]*?translateX\s*\(/i.test(inner), `${file}: prefers-reduced-motion must not translateX .portal-sidebar`);
      assert(!/\.portal-sidebar[\s\S]*?visibility\s*:\s*hidden/i.test(inner), `${file}: prefers-reduced-motion must not hide .portal-sidebar`);
      assert(!/\.portal-sidebar[\s\S]*?display\s*:\s*none/i.test(inner), `${file}: prefers-reduced-motion must not display:none .portal-sidebar`);
    }
  }

  const dsCss = read('src/styles/design-system.css');
  const desktopIdx = dsCss.indexOf('@media(min-width:900px)');
  const mobileIdx = dsCss.indexOf('@media(max-width:899px)');
  assert(desktopIdx !== -1 && mobileIdx !== -1 && desktopIdx < mobileIdx);

  const desktopBlock = dsCss.slice(desktopIdx, mobileIdx);
  assert(desktopBlock.includes('.portal-header .menu-toggle { display: none; }'));
  assert(/\.portal-sidebar\s*\{[\s\S]*?transform:\s*none;[\s\S]*?visibility:\s*visible;[\s\S]*?pointer-events:\s*auto;/.test(desktopBlock));
  assert(desktopBlock.includes('margin-left: var(--portal-sidebar-width);'));
  assert(desktopBlock.includes('.portal-frame.sidebar-collapsed .portal-sidebar'));
  assert(desktopBlock.includes('margin-left: var(--geapa-sidebar-collapsed);'));

  const mobileBlock = dsCss.slice(mobileIdx, dsCss.indexOf('@media(max-width:599px)', mobileIdx));
  assert(/\.portal-frame\.sidebar-open\s+\.portal-sidebar\s*\{[\s\S]*?visibility:\s*visible;[\s\S]*?pointer-events:\s*auto;/.test(mobileBlock));
});
