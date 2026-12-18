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

function createDistDevServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const relPath = url.pathname === '/' ? '/index.html' : url.pathname;
    requests.push(relPath);
    const diskPath = path.resolve(DIST_DEV, '.' + relPath);
    if (!diskPath.startsWith(DIST_DEV + path.sep) || !fs.existsSync(diskPath) || fs.statSync(diskPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mimeType(diskPath), 'Cache-Control': 'no-store' });
    fs.createReadStream(diskPath).pipe(res);
  });
  return { server, requests };
}

const FIREBASE_STUBS = {
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js':
    'export function initializeApp(cfg) { return { name: cfg?.projectId || "E2E" }; }\nexport async function deleteApp() {}\n',
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js': [
    'const noopUnsub = () => {};',
    'export const browserLocalPersistence = {};',
    'export const browserSessionPersistence = {};',
    'export const inMemoryPersistence = {};',
    'export const browserPopupRedirectResolver = {};',
    'export function GoogleAuthProvider() {}',
    'export function initializeAuth() { return { currentUser: null, authStateReady: () => Promise.resolve() }; }',
    'export async function setPersistence() {}',
    'export function onIdTokenChanged(_a, cb) { queueMicrotask(() => cb(null)); return noopUnsub; }',
    'export function onAuthStateChanged(_a, cb) { queueMicrotask(() => cb(null)); return noopUnsub; }',
    'export async function signOut() {}',
    'export async function signInWithEmailAndPassword() { throw Error("E2E_STUB"); }',
    'export async function signInWithPopup() { throw Error("E2E_STUB"); }'
  ].join('\n'),
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js': [
    'export class Timestamp {}',
    'export function initializeFirestore() { return {}; }',
    'export function doc() { return {}; }',
    'export function collection() { return {}; }',
    'export function query() { return {}; }',
    'export function where() { return {}; }',
    'export function orderBy() { return {}; }',
    'export function documentId() { return {}; }',
    'export function limit() { return {}; }',
    'export function startAfter() { return {}; }',
    'export function serverTimestamp() { return null; }',
    'export function writeBatch() { return { set() {}, update() {}, delete() {}, async commit() {} }; }',
    'export function onSnapshot(_ref, _opts, onNext) { queueMicrotask(() => onNext?.({ exists: () => false, data: () => undefined })); return () => {}; }',
    'export async function getDocFromServer() { return { exists: () => false, data: () => undefined }; }',
    'export async function getDocsFromServer() { return { docs: [], empty: true }; }',
    'export async function terminate() {}'
  ].join('\n')
};

async function setupIsolatedContext(browser, baseOrigin, opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    colorScheme: opts.colorScheme || 'light'
  });
  await context.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (FIREBASE_STUBS[reqUrl]) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: FIREBASE_STUBS[reqUrl] });
    }
    if (!reqUrl.startsWith(baseOrigin) && !reqUrl.startsWith('data:') && !reqUrl.startsWith('blob:')) {
      return route.abort();
    }
    return route.continue();
  });
  return context;
}

test('Real Chromium E2E: Configurações & global theme lifecycle (early init, visitor access, cross-tab, OS matchMedia, collapsed tooltip, mobile drawer, zero network calls)', async (t) => {
  const { server, requests } = createDistDevServer();
  let browser = null;
  t.after(async () => {
    await browser?.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  browser = await launchBrowser();

  // 1. Visitor navigation, default system, instant switching, zero network calls, reload persistence, CSP
  const context = await setupIsolatedContext(browser, baseUrl, { colorScheme: 'light' });
  try {
    const page = await context.newPage();
    const cspViolations = [];
    await page.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        window.__cspViolations.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
    });

    await page.goto(`${baseUrl}/index.html#/inicio`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#sidebar-settings-btn');
    await page.waitForSelector('#portal-settings-content .geapa-theme-fieldset', { state: 'attached' });

    // Default initial state should be 'system' -> effective 'light' under light colorScheme
    const initialState = await page.evaluate(() => ({
      pref: document.documentElement.dataset.themePref,
      theme: document.documentElement.dataset.theme,
      meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      inFooter: Boolean(document.querySelector('.portal-sidebar .sidebar-footer #sidebar-settings-btn')),
      inNav: Boolean(document.querySelector('.portal-nav #sidebar-settings-btn')),
      inHeader: Boolean(document.querySelector('.portal-header [data-route-target="configuracoes"]'))
    }));
    assert.equal(initialState.pref, 'system');
    assert.equal(initialState.theme, 'light');
    assert.equal(initialState.meta, '#183F32');
    assert.equal(initialState.inFooter, true);
    assert.equal(initialState.inNav, false);
    assert.equal(initialState.inHeader, false);

    // Click bottom sidebar Configurações button as visitor
    await page.click('#sidebar-settings-btn');
    await page.waitForSelector('#tela-configuracoes:not([hidden])');
    assert.match(page.url(), /#\/configuracoes$/);
    assert.equal(await page.getAttribute('#sidebar-settings-btn', 'aria-current'), 'page');

    // Measure network count before switching themes
    const reqCountBefore = requests.length;

    // Switch to Escuro -> immediate application without save button or network calls
    await page.click('[data-theme-option="dark"]');
    const afterDark = await page.evaluate(() => ({
      pref: localStorage.getItem('geapa.ui.theme'),
      theme: document.documentElement.dataset.theme,
      scheme: getComputedStyle(document.documentElement).colorScheme,
      meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
    }));
    assert.equal(afterDark.pref, 'dark');
    assert.equal(afterDark.theme, 'dark');
    assert.equal(afterDark.scheme, 'dark');
    assert.equal(afterDark.meta, '#112A22');
    assert.equal(requests.length, reqCountBefore, 'Theme change must trigger zero HTTP requests');

    // Cross-tab sync: open second tab on same origin, verify initial dark theme, switch to light, verify tab 1 updates
    const page2 = await context.newPage();
    await page2.goto(`${baseUrl}/index.html#/configuracoes`, { waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('#tela-configuracoes:not([hidden])');
    assert.equal(await page2.evaluate(() => document.documentElement.dataset.theme), 'dark');

    await page2.click('[data-theme-option="light"]');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    assert.equal(await page.evaluate(() => document.querySelector('[data-theme-option="light"]').classList.contains('is-selected')), true);

    // Switch to Sistema & test OS media preference tracking
    await page.click('[data-theme-option="system"]');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');

    // Persist Escuro across reload and ensure early init sets theme before stylesheets/body parse
    await page.click('[data-theme-option="dark"]');
    await page.addInitScript(() => {
      window.__earlyThemeObserved = null;
      const obs = new MutationObserver(() => {
        if (!window.__earlyThemeObserved && document.documentElement && document.documentElement.dataset && document.documentElement.dataset.theme) {
          window.__earlyThemeObserved = {
            theme: document.documentElement.dataset.theme,
            readyState: document.readyState,
            hasBody: Boolean(document.body)
          };
          obs.disconnect();
        }
      });
      obs.observe(document, { childList: true, subtree: true, attributes: true });
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const early = await page.evaluate(() => window.__earlyThemeObserved);
    assert.ok(early, 'theme-init.js must mutate data-theme on reload');
    assert.equal(early.theme, 'dark');
    assert.equal(early.readyState, 'loading');
    assert.equal(early.hasBody, false, 'theme-init.js must apply data-theme before <body> exists');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');

    // Simulate logout/session storage cleanup without touching geapa.ui.theme -> preference preserved
    await page.evaluate(() => {
      localStorage.removeItem('geapa.session');
      sessionStorage.clear();
    });
    assert.equal(await page.evaluate(() => localStorage.getItem('geapa.ui.theme')), 'dark');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');

    // Collapsed sidebar rail (68px): label hidden, tooltip on focus
    await page.click('#sidebar-collapse-toggle');
    await page.waitForFunction(() => Math.round(document.getElementById('portal-sidebar').getBoundingClientRect().width) === 68);
    await page.focus('#sidebar-settings-btn');
    const railState = await page.evaluate(() => ({
      collapsed: document.querySelector('.portal-frame')?.classList.contains('sidebar-collapsed'),
      sidebarWidth: Math.round(document.getElementById('portal-sidebar').getBoundingClientRect().width),
      labelDisplay: getComputedStyle(document.querySelector('#sidebar-settings-btn span')).display,
      tooltipHidden: document.getElementById('sidebar-rail-tooltip')?.hidden,
      tooltipText: document.getElementById('sidebar-rail-tooltip')?.textContent
    }));
    assert.equal(railState.collapsed, true);
    assert.equal(railState.sidebarWidth, 68);
    assert.equal(railState.labelDisplay, 'none');
    assert.equal(railState.tooltipHidden, false);
    assert.equal(railState.tooltipText, 'Configurações');

    const cspList = await page.evaluate(() => [...(window.__cspViolations || [])]);
    assert.deepEqual(cspList, [], 'Zero CSP violations allowed');
    await page2.close();
  } finally {
    await context.close();
  }

  // 2. Mobile drawer navigation (390x844)
  const mobileCtx = await setupIsolatedContext(browser, baseUrl, {
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark'
  });
  try {
    const mPage = await mobileCtx.newPage();
    await mPage.goto(`${baseUrl}/index.html#/inicio`, { waitUntil: 'domcontentloaded' });
    await mPage.waitForSelector('#menu-toggle');
    // Under OS dark + default system, mobile opens in dark theme immediately
    assert.equal(await mPage.evaluate(() => document.documentElement.dataset.theme), 'dark');

    await mPage.click('#menu-toggle');
    await mPage.waitForSelector('.portal-frame.sidebar-open #sidebar-settings-btn');
    const btnBox = await mPage.locator('#sidebar-settings-btn').boundingBox();
    assert.ok(btnBox && btnBox.height >= 44 && btnBox.y + btnBox.height <= 844, 'Mobile settings button must stay within viewport >=44px tall');

    await mPage.click('#sidebar-settings-btn');
    await mPage.waitForSelector('#tela-configuracoes:not([hidden])');
    const drawerClosed = await mPage.evaluate(() => !document.querySelector('.portal-frame')?.classList.contains('sidebar-open'));
    assert.equal(drawerClosed, true, 'Drawer must close after navigating to Configurações on mobile');
  } finally {
    await mobileCtx.close();
  }

  // 3. Storage-denied context: in-memory preference survives OS change & route transitions, and returning to Sistema restores OS tracking
  const deniedCtx = await setupIsolatedContext(browser, baseUrl, { colorScheme: 'dark' });
  try {
    const dPage = await deniedCtx.newPage();
    await dPage.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        window.__cspViolations.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage disabled for E2E verification', 'SecurityError');
        }
      });
    });

    await dPage.goto(`${baseUrl}/index.html#/configuracoes`, { waitUntil: 'domcontentloaded' });
    await dPage.waitForSelector('#tela-configuracoes:not([hidden]) [data-theme-option="dark"]');
    assert.equal(await dPage.evaluate(() => document.documentElement.dataset.themePref), 'system');
    assert.equal(await dPage.evaluate(() => document.documentElement.dataset.theme), 'dark');

    // Select Escuro explicitly, switch OS to light, navigate away and return to Configurações
    await dPage.click('[data-theme-option="dark"]');
    await dPage.emulateMedia({ colorScheme: 'light' });
    await dPage.waitForTimeout(100);
    const afterOsChange = await dPage.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      pref: document.documentElement.dataset.themePref,
      snap: window.GeapaTheme.getSnapshot()
    }));
    assert.equal(afterOsChange.theme, 'dark');
    assert.equal(afterOsChange.pref, 'dark');
    assert.equal(afterOsChange.snap.preference, 'dark');
    assert.equal(afterOsChange.snap.systemTheme, 'light');

    await dPage.click('.header-session [data-route-target="login"]');
    await dPage.waitForSelector('#tela-acesso:not([hidden])');
    await dPage.click('#sidebar-settings-btn');
    await dPage.waitForSelector('#tela-configuracoes:not([hidden])');
    const returnedState = await dPage.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      pref: document.documentElement.dataset.themePref,
      darkChecked: document.querySelector('input[name="geapa-theme"][value="dark"]')?.checked,
      darkSelected: document.querySelector('[data-theme-option="dark"]')?.classList.contains('is-selected')
    }));
    assert.equal(returnedState.theme, 'dark');
    assert.equal(returnedState.pref, 'dark');
    assert.equal(returnedState.darkChecked, true);
    assert.equal(returnedState.darkSelected, true);

    // Voluntary return to Sistema re-enables OS tracking
    await dPage.click('[data-theme-option="system"]');
    await dPage.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    await dPage.emulateMedia({ colorScheme: 'dark' });
    await dPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark');

    assert.deepEqual(await dPage.evaluate(() => [...(window.__cspViolations || [])]), []);
  } finally {
    await deniedCtx.close();
  }
});
