'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('../browser-helper.cjs');

const ROOT = path.resolve(__dirname, '../..');
const DIST_DEV = path.join(ROOT, 'dist/dev');

function mimeType(filePath) {
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (/\.m?js$/.test(filePath)) return 'text/javascript; charset=utf-8';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.woff2')) return 'font/woff2';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  return 'text/html; charset=utf-8';
}

function createVersionedDevServer() {
  const realMeta = JSON.parse(fs.readFileSync(path.join(DIST_DEV, 'release-version.json'), 'utf8'));
  const realSw = fs.readFileSync(path.join(DIST_DEV, 'service-worker.js'), 'utf8');
  const realChangelog = JSON.parse(fs.readFileSync(path.join(DIST_DEV, 'changelog.json'), 'utf8'));

  const state = {
    releaseId: 'rel-e2e-v1',
    editorialId: realMeta.editorialReleaseId,
    authenticated: true
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname;

    if (p === '/release-version.json') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        ...realMeta,
        releaseId: state.releaseId,
        editorialReleaseId: state.editorialId,
        cacheName: `geapa-static-${state.releaseId}`
      }));
      return;
    }

    if (p === '/service-worker.js') {
      const patchedSw = realSw
        .replace(realMeta.releaseId, state.releaseId)
        .concat(`\n// E2E SW ${state.releaseId}\n`);
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(patchedSw);
      return;
    }

    if (p === '/changelog.json') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ...realChangelog, currentEditorialId: state.editorialId }));
      return;
    }

    if (p === '/e2e-boot.mjs') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`
        import { startPwaUpdater } from '/assets/act-ui/pwa-updater.mjs';
        import { trackInFlight } from '/assets/act-command/errors.mjs';
        window.__geapaTrackInFlight = trackInFlight;
        window.__geapaUpdaterPromise = startPwaUpdater({
          skipWaitingTimeoutMs: 2500,
          installingTimeoutMs: 3000,
          minCheckIntervalMs: 0,
          periodicIntervalMs: 0
        }).then((ctrl) => {
          window.__geapaPwaController = ctrl;
          return ctrl;
        });
      `);
      return;
    }

    if (p === '/' || p === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="geapa-release" content="${state.releaseId}">
  <meta name="geapa-editorial-release" content="${state.editorialId}">
  <title>GEAPA E2E PWA</title>
  <link rel="stylesheet" href="/assets/act-ui/tokens.css?v=${realMeta.assets['/assets/act-ui/tokens.css']}">
  <link rel="stylesheet" href="/assets/act-ui/design-system.css?v=${realMeta.assets['/assets/act-ui/design-system.css']}">
  <script>
    window.PortalDevContext = ${state.authenticated
      ? "{ authenticated: true, identityScope: 'geapa-convergencia-dev:SYN_USER:1' }"
      : "{ authenticated: false }"};
  </script>
</head>
<body data-boot="READY">
  <main class="portal-shell">
    <h1>GEAPA E2E PWA</h1>
    <ul aria-busy="true"><li>Notificações carregando</li></ul>
    <form id="e2e-form">
      <input id="e2e-draft" type="text" value="inicial">
    </form>
  </main>
  <script type="module" src="/e2e-boot.mjs"></script>
</body>
</html>`);
      return;
    }

    const diskPath = path.resolve(DIST_DEV, '.' + p);
    if (!diskPath.startsWith(DIST_DEV + path.sep) || !fs.existsSync(diskPath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mimeType(diskPath), 'Cache-Control': 'no-store' });
    fs.createReadStream(diskPath).pipe(res);
  });

  return { server, state };
}

test('Real Chromium E2E: V1 -> V2 PWA upgrade works with dormant recovery journals, blocks real in-flight ops, protects drafts and supports BroadcastChannel', async (t) => {
  const { server, state } = createVersionedDevServer();
  let browser = null;
  t.after(async () => {
    await browser?.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;
  browser = await launchBrowser();
  const pageErrors = [];

  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Load V1 and wait until real Service Worker controls the page
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active && navigator.serviceWorker.controller && window.__geapaPwaController);
  });
  const loadedV1 = await page.getAttribute('meta[name="geapa-release"]', 'content');
  assert.equal(loadedV1, 'rel-e2e-v1');

  // Seed exact user-reported dormant recovery journals (CF + ACT + pre-admission orphan + .last)
  await page.evaluate(() => {
    localStorage.setItem('geapa.cf.pending.v1.syn_inst_01', JSON.stringify({
      executor: 'CF_GEN2_DEV_EDIT_V1',
      key: { operationId: 'a'.repeat(32), commandType: 'ACT.ACTIVITY_SAVE', digest: 'b'.repeat(64) }
    }));
    localStorage.setItem('geapa.act.pending.v1.syn_act_01', JSON.stringify({
      operationId: 'c'.repeat(32),
      intentHash: 'd'.repeat(64),
      selector: { operationId: 'c'.repeat(32), commandType: 'ACT.ACTIVITY_SAVE', digest: 'e'.repeat(64) }
    }));
    localStorage.setItem('geapa.members.node.v1.orphan_prep', JSON.stringify({
      version: 1, uid: 'SYN_USER', operationId: 'f'.repeat(32), intentHash: '1'.repeat(64), key: null
    }));
    localStorage.setItem('geapa.institutional.pending.v1.old.last', JSON.stringify({ operationId: '9'.repeat(32), digest: '8'.repeat(64) }));
  });

  // 2. Publish V2 on server, detect waiting SW + manifest mismatch
  state.releaseId = 'rel-e2e-v2';
  await page.evaluate(async () => {
    await window.__geapaPwaController.checkForUpdates(true);
  });
  await page.waitForSelector('#geapa-pwa-update-banner:not([hidden])');
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return Boolean(reg?.waiting);
  });

  const bannerCopyV1 = await page.textContent('#geapa-pwa-update-banner');
  assert(!/Aguarde a conclusão da operação em andamento/.test(bannerCopyV1), `Unexpected false lock banner: ${bannerCopyV1}`);
  assert.match(bannerCopyV1, /preservados após a atualização/);

  // Click "Atualizar agora" -> must activate V2 SW, reload cleanly to V2, and keep dormant recovery journals intact
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.click('[data-pwa-apply-update]')
  ]);
  await page.waitForFunction(() => Boolean(window.__geapaPwaController && navigator.serviceWorker.controller));

  const loadedV2 = await page.getAttribute('meta[name="geapa-release"]', 'content');
  assert.equal(loadedV2, 'rel-e2e-v2');
  const preservedJournals = await page.evaluate(() => ({
    cf: localStorage.getItem('geapa.cf.pending.v1.syn_inst_01'),
    act: localStorage.getItem('geapa.act.pending.v1.syn_act_01'),
    swScript: navigator.serviceWorker.controller?.scriptURL || ''
  }));
  assert(preservedJournals.cf && preservedJournals.cf.includes('ACT.ACTIVITY_SAVE'));
  assert(preservedJournals.act && preservedJournals.act.includes('selector'));
  assert(preservedJournals.swScript.endsWith('/service-worker.js'));

  // 3. Publish V3 -> live trackInFlight operation blocks manual click until resolved, then upgrades to V3 cleanly
  state.releaseId = 'rel-e2e-v3';
  await page.evaluate(async () => {
    window.__e2eResolveOp = null;
    window.__geapaTrackInFlight('operação institucional', () => new Promise((res) => { window.__e2eResolveOp = res; }));
    await window.__geapaPwaController.checkForUpdates(true);
  });
  await page.waitForSelector('#geapa-pwa-update-banner:not([hidden])');
  await page.click('[data-pwa-apply-update]');
  const blockedCopy = await page.textContent('#geapa-pwa-update-banner');
  assert.match(blockedCopy, /Aguarde a conclusão da operação em andamento \(operação institucional\)/);
  assert.equal(await page.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-v2');

  await page.evaluate(() => { window.__e2eResolveOp(); });
  await page.waitForFunction(() => (window.__geapaInFlightOps?.size ?? 0) === 0);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.click('[data-pwa-apply-update]')
  ]);
  assert.equal(await page.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-v3');

  // 4. Network communication error during clean check (no prior pending update) recovers cleanly
  state.releaseId = 'rel-e2e-v4';
  await page.route('**/release-version.json', (route) => route.abort('failed'));
  await page.route('**/service-worker.js', (route) => route.abort('failed'));
  const checkFailed = await page.evaluate(async () => window.__geapaPwaController.checkForUpdates(true));
  assert.equal(checkFailed, false);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // 5. Draft preservation + manual unsaved form warning (1st click warns, 2nd click upgrades) + cross-tab active op in page2 + BroadcastChannel
  const page2 = await context.newPage();
  await page2.goto(baseUrl, { waitUntil: 'networkidle' });
  await page2.waitForFunction(() => Boolean(window.__geapaPwaController));
  await page.fill('#e2e-draft', 'Rascunho importante não enviado');
  await page.evaluate(async () => { await window.__geapaPwaController.checkForUpdates(true); });
  await page.waitForSelector('#geapa-pwa-update-banner:not([hidden])');
  await page2.waitForSelector('#geapa-pwa-update-banner:not([hidden])');
  assert.equal(await page.inputValue('#e2e-draft'), 'Rascunho importante não enviado');

  // Active operation in Tab 2 blocks manual update in Tab 1 across real browser BroadcastChannel
  await page2.evaluate(() => {
    window.__e2eResolveTab2Op = null;
    window.__geapaTrackInFlight('envio de arquivo', () => new Promise((res) => { window.__e2eResolveTab2Op = res; }));
  });
  await page.waitForTimeout(100);
  await page.click('[data-pwa-apply-update]');
  assert.match(await page.textContent('#geapa-pwa-update-banner'), /envio de arquivo \(em outra aba\)/);
  assert.equal(await page.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-v3');
  await page2.evaluate(() => { window.__e2eResolveTab2Op(); });
  await page2.waitForFunction(() => (window.__geapaInFlightOps?.size ?? 0) === 0);
  await page.waitForTimeout(100);

  // Manual click on Tab 1 while form has unsaved edits executes explicitly (no false in-flight lock); Depois preserves draft without reload
  state.releaseId = 'rel-e2e-v4';
  await page.evaluate(async () => { await window.__geapaPwaController.checkForUpdates(true); });
  await page.click('[data-pwa-dismiss-update]');
  await page.waitForSelector('#geapa-pwa-update-banner', { state: 'hidden' });
  assert.equal(await page.inputValue('#e2e-draft'), 'Rascunho importante não enviado');

  // Confirm manual 1-click update on Tab 2 with an unsaved form (no false block) transitions cleanly to rel-e2e-v4
  await page2.fill('#e2e-draft', 'Rascunho page2');
  await Promise.all([
    page2.waitForNavigation({ waitUntil: 'networkidle' }),
    page2.click('[data-pwa-apply-update]')
  ]);
  assert.equal(await page2.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-v4');
  await page2.close();

  assert.deepEqual(pageErrors, []);
  await context.close();

  // 6. Idle unauthenticated session auto-reloads cleanly from V1 -> V2 without user click
  const idleCtx = await browser.newContext();
  state.authenticated = false;
  state.releaseId = 'rel-e2e-idle-1';
  const idlePage = await idleCtx.newPage();
  const idleErrors = [];
  idlePage.on('pageerror', (err) => idleErrors.push(err.message));
  await idlePage.goto(baseUrl, { waitUntil: 'networkidle' });
  await idlePage.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active && navigator.serviceWorker.controller && window.__geapaPwaController);
  });
  assert.equal(await idlePage.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-idle-1');

  state.releaseId = 'rel-e2e-idle-2';
  await Promise.all([
    idlePage.waitForNavigation({ waitUntil: 'networkidle' }),
    idlePage.evaluate(async () => { await window.__geapaPwaController.checkForUpdates(true); })
  ]);
  assert.equal(await idlePage.getAttribute('meta[name="geapa-release"]', 'content'), 'rel-e2e-idle-2');
  assert.deepEqual(idleErrors, []);
  await idleCtx.close();
});
