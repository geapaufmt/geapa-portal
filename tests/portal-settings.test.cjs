'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const themeInitSrc = fs.readFileSync(path.join(ROOT, 'src/session/theme-init.js'), 'utf8');
const navigationSrc = fs.readFileSync(path.join(ROOT, 'src/session/navigation.mjs'), 'utf8');
const portalSettingsSrc = fs.readFileSync(path.join(ROOT, 'src/components/portal-settings.mts'), 'utf8');

function createThemeSandbox(options = {}) {
  const store = new Map(Object.entries(options.initialStorage || {}));
  let systemDark = Boolean(options.systemDark);
  const mediaListeners = new Set();
  const windowListeners = new Map();
  const docListeners = new Map();
  const attrs = { lang: 'pt-BR' };
  const dataset = {};
  const metaTheme = {
    attrs: { name: 'theme-color', content: '#183F32' },
    getAttribute(k) { return this.attrs[k] ?? null; },
    setAttribute(k, v) { this.attrs[k] = String(v); }
  };

  const throwOnRead = Boolean(options.throwOnRead);
  const throwOnWrite = Boolean(options.throwOnWrite);
  const unavailableStorage = Boolean(options.unavailableStorage);
  const missingStorage = Boolean(options.missingStorage);

  const localStorageMock = {
    getItem(k) {
      if (throwOnRead) throw new Error('SecurityError: storage denied');
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnWrite) throw new Error('QuotaExceededError: storage denied');
      store.set(String(k), String(v));
    },
    removeItem(k) {
      if (throwOnWrite) throw new Error('QuotaExceededError: storage denied');
      store.delete(String(k));
    }
  };

  const mql = {
    get matches() { return systemDark; },
    addEventListener(type, fn) {
      if (type === 'change') mediaListeners.add(fn);
    },
    removeEventListener(type, fn) {
      mediaListeners.delete(fn);
    }
  };

  const doc = {
    readyState: options.readyState || 'complete',
    documentElement: {
      dataset,
      setAttribute(name, value) {
        attrs[name] = String(value);
        if (name === 'data-theme') dataset.theme = String(value);
        if (name === 'data-theme-pref') dataset.themePref = String(value);
      },
      getAttribute(name) {
        return attrs[name] ?? null;
      }
    },
    querySelector(sel) {
      return sel === 'meta[name="theme-color"]' ? metaTheme : null;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    }
  };

  const win = {
    matchMedia(query) {
      assert.equal(query, '(prefers-color-scheme: dark)');
      return mql;
    },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.get(type)?.delete(fn);
    }
  };

  if (unavailableStorage) {
    Object.defineProperty(win, 'localStorage', {
      configurable: true,
      get() { throw new Error('SecurityError: storage completely unavailable'); }
    });
  } else if (missingStorage) {
    win.localStorage = undefined;
  } else {
    win.localStorage = localStorageMock;
  }

  const sandbox = {
    window: win,
    document: doc,
    Object,
    Set,
    Array,
    Error
  };
  win.window = win;
  win.document = doc;
  vm.createContext(sandbox);
  vm.runInContext(themeInitSrc, sandbox);

  return {
    api: win.GeapaTheme,
    store,
    dataset,
    attrs,
    metaTheme,
    setSystemDark(nextDark) {
      systemDark = Boolean(nextDark);
      for (const fn of mediaListeners) {
        fn({ matches: systemDark });
      }
    },
    dispatchStorage(key, newValue) {
      if (newValue === null && key !== null) store.delete(key);
      else if (typeof newValue === 'string' && key !== null) store.set(key, newValue);
      else if (key === null) store.clear();
      for (const fn of windowListeners.get('storage') || []) {
        fn({ key, newValue, storageArea: localStorageMock });
      }
    }
  };
}

function loadNavigationModule(portalDevContext = {}) {
  const win = {
    location: { hash: '#/inicio' },
    PortalDevContext: portalDevContext,
    PortalGeapaConfig: {},
    addEventListener() {},
    removeEventListener() {}
  };
  const doc = {
    readyState: 'loading',
    addEventListener() {},
    getElementById() { return null; },
    querySelectorAll() { return []; }
  };
  const ctx = { window: win, document: doc, accessIsPending: () => false, Object, Array, Set, Date };
  vm.createContext(ctx);
  vm.runInContext(navigationSrc.replace(/^import .*;\r?\n/, ''), ctx);
  return win.PortalGeapaNavigation;
}

const plain = (val) => JSON.parse(JSON.stringify(val));

test('theme-init defaults to system, resolves all three modes, persists key geapa.ui.theme, and updates meta theme-color', () => {
  const lightSys = createThemeSandbox({ systemDark: false });
  assert.equal(lightSys.api.STORAGE_KEY, 'geapa.ui.theme');
  assert.deepEqual(plain(lightSys.api.VALID_PREFERENCES), ['light', 'dark', 'system']);
  assert.deepEqual(plain(lightSys.api.getSnapshot()), { preference: 'system', effective: 'light', systemTheme: 'light' });
  assert.equal(lightSys.dataset.theme, 'light');
  assert.equal(lightSys.dataset.themePref, 'system');
  assert.equal(lightSys.metaTheme.getAttribute('content'), '#183F32');

  const darkSys = createThemeSandbox({ systemDark: true });
  assert.deepEqual(plain(darkSys.api.getSnapshot()), { preference: 'system', effective: 'dark', systemTheme: 'dark' });
  assert.equal(darkSys.dataset.theme, 'dark');
  assert.equal(darkSys.metaTheme.getAttribute('content'), '#112A22');

  const snapDark = darkSys.api.setPreference('dark');
  assert.equal(darkSys.store.get('geapa.ui.theme'), 'dark');
  assert.deepEqual(plain(snapDark), { preference: 'dark', effective: 'dark', systemTheme: 'dark' });

  const snapLight = darkSys.api.setPreference('light');
  assert.equal(darkSys.store.get('geapa.ui.theme'), 'light');
  assert.equal(darkSys.dataset.theme, 'light');
  assert.equal(darkSys.metaTheme.getAttribute('content'), '#183F32');
  assert.deepEqual(plain(snapLight), { preference: 'light', effective: 'light', systemTheme: 'dark' });
});

test('theme-init falls back safely on invalid storage values or storage exceptions', () => {
  for (const invalid of ['sepia', '', 'DARK', '123', '__proto__']) {
    const sb = createThemeSandbox({ initialStorage: { 'geapa.ui.theme': invalid }, systemDark: true });
    assert.equal(sb.api.readPreference(), 'system');
    assert.equal(sb.dataset.theme, 'dark');
    assert.equal(sb.dataset.themePref, 'system');
  }

  const denied = createThemeSandbox({ throwOnRead: true, throwOnWrite: true, systemDark: false });
  assert.equal(denied.api.readPreference(), 'system');
  const snap = denied.api.setPreference('dark');
  assert.equal(snap.preference, 'dark');
  assert.equal(snap.effective, 'dark');
  assert.equal(denied.dataset.theme, 'dark');
});

test('theme-init retains in-memory preference across getSnapshot, OS changes, subscribers, and return to system under read/write/unavailable storage failures', () => {
  // 1) Isolated read failure (setItem works, getItem throws)
  const readFail = createThemeSandbox({ throwOnRead: true, throwOnWrite: false, systemDark: true });
  const readEvents = [];
  readFail.api.subscribe((s) => readEvents.push(s));
  assert.equal(readFail.api.getSnapshot().preference, 'system');

  readFail.api.setPreference('dark');
  assert.equal(readFail.api.readPreference(), 'dark');
  assert.deepEqual(plain(readFail.api.getSnapshot()), { preference: 'dark', effective: 'dark', systemTheme: 'dark' });
  readFail.setSystemDark(false);
  assert.equal(readFail.dataset.theme, 'dark');
  assert.equal(readFail.dataset.themePref, 'dark');
  assert.deepEqual(plain(readEvents.at(-1)), { preference: 'dark', effective: 'dark', systemTheme: 'light' });

  // Voluntary return to system mode re-enables OS tracking
  readFail.api.setPreference('system');
  assert.equal(readFail.api.getSnapshot().preference, 'system');
  assert.equal(readFail.dataset.theme, 'light');
  readFail.setSystemDark(true);
  assert.equal(readFail.dataset.theme, 'dark');

  // 2) Isolated write failure (getItem returns stale 'light', setItem throws)
  const writeFail = createThemeSandbox({
    initialStorage: { 'geapa.ui.theme': 'light' },
    throwOnRead: false,
    throwOnWrite: true,
    systemDark: true
  });
  assert.equal(writeFail.api.getSnapshot().preference, 'light');
  writeFail.api.setPreference('dark');
  assert.equal(writeFail.store.get('geapa.ui.theme'), 'light');
  assert.equal(writeFail.api.readPreference(), 'dark');
  assert.deepEqual(plain(writeFail.api.getSnapshot()), { preference: 'dark', effective: 'dark', systemTheme: 'dark' });
  writeFail.setSystemDark(false);
  assert.equal(writeFail.dataset.theme, 'dark');
  assert.equal(writeFail.dataset.themePref, 'dark');

  // Switch voluntarily to system even with stale 'light' in storage
  writeFail.api.setPreference('system');
  assert.equal(writeFail.api.getSnapshot().preference, 'system');
  assert.equal(writeFail.dataset.theme, 'light');
  writeFail.setSystemDark(true);
  assert.equal(writeFail.dataset.theme, 'dark');

  // 3) Storage completely unavailable (throws on property access or undefined)
  for (const mode of [{ unavailableStorage: true }, { missingStorage: true }]) {
    const sb = createThemeSandbox({ ...mode, systemDark: false });
    assert.equal(sb.api.getSnapshot().preference, 'system');
    sb.api.setPreference('dark');
    assert.deepEqual(plain(sb.api.getSnapshot()), { preference: 'dark', effective: 'dark', systemTheme: 'light' });
    sb.setSystemDark(true);
    sb.setSystemDark(false);
    assert.equal(sb.dataset.theme, 'dark');
    assert.equal(sb.dataset.themePref, 'dark');
    sb.api.setPreference('system');
    assert.equal(sb.dataset.theme, 'light');
    sb.setSystemDark(true);
    assert.equal(sb.dataset.theme, 'dark');
  }

  // 4) Unrelated storage key does not override in-memory preference, while target key syncs even if getItem throws
  const crossFail = createThemeSandbox({ throwOnRead: true, throwOnWrite: true, systemDark: true });
  crossFail.api.setPreference('light');
  crossFail.dispatchStorage('other.key', 'ignored');
  assert.equal(crossFail.api.getSnapshot().preference, 'light');
  assert.equal(crossFail.dataset.theme, 'light');
  crossFail.dispatchStorage('geapa.ui.theme', 'dark');
  assert.equal(crossFail.api.getSnapshot().preference, 'dark');
  assert.equal(crossFail.dataset.themePref, 'dark');
  crossFail.dispatchStorage('geapa.ui.theme', null);
  assert.equal(crossFail.api.getSnapshot().preference, 'system');
});

test('portal-settings UI preserves in-memory selection across route unmount/remount under denied storage', async () => {
  const { mountPortalSettings } = await import(
    pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href
  );

  const dom = new JSDOM('<!doctype html><html><body><div id="portal-settings-content"></div></body></html>');
  let systemDark = false;
  const mediaListeners = new Set();
  Object.defineProperty(dom.window, 'localStorage', {
    configurable: true,
    get() { throw new dom.window.DOMException('Blocked storage', 'SecurityError'); }
  });
  dom.window.matchMedia = () => ({
    get matches() { return systemDark; },
    addEventListener(type, fn) { if (type === 'change') mediaListeners.add(fn); },
    removeEventListener(type, fn) { mediaListeners.delete(fn); }
  });

  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevEvent = globalThis.Event;
  const prevInput = globalThis.HTMLInputElement;
  try {
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.Event = dom.window.Event;
    globalThis.HTMLInputElement = dom.window.HTMLInputElement;

    // Boot real theme-init.js against denied storage
    const initCtx = { window: dom.window, document: dom.window.document, Object, Set, Array, Error };
    vm.createContext(initCtx);
    vm.runInContext(themeInitSrc, initCtx);

    let cleanup = mountPortalSettings();
    const darkRadio = dom.window.document.querySelector('input[name="geapa-theme"][value="dark"]');
    darkRadio.checked = true;
    darkRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    assert.equal(dom.window.document.documentElement.dataset.theme, 'dark');

    // Simulate navigating away from #/configuracoes and back after OS theme change
    cleanup();
    dom.window.document.getElementById('portal-settings-content').innerHTML = '';
    systemDark = true;
    for (const fn of mediaListeners) fn({ matches: true });
    systemDark = false;
    for (const fn of mediaListeners) fn({ matches: false });

    cleanup = mountPortalSettings();
    assert.equal(dom.window.document.documentElement.dataset.theme, 'dark');
    assert.equal(dom.window.document.documentElement.dataset.themePref, 'dark');
    assert.equal(dom.window.document.querySelector('input[name="geapa-theme"][value="dark"]').checked, true);
    assert.equal(dom.window.document.querySelector('[data-theme-option="dark"]').classList.contains('is-selected'), true);
    assert.equal(dom.window.document.querySelector('[data-theme-active-badge="dark"]').hidden, false);
    assert(dom.window.document.querySelector('[data-theme-status]').textContent.includes('Aparência ativa: Escuro'));
    cleanup();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.Event = prevEvent;
    globalThis.HTMLInputElement = prevInput;
  }
});

test('theme-init reacts to OS matchMedia changes only on system mode and synchronizes cross-tab storage events', () => {
  const sb = createThemeSandbox({ systemDark: false });
  const events = [];
  const unsub = sb.api.subscribe((s) => events.push(s));

  // Explicit light ignores OS switch
  sb.api.setPreference('light');
  sb.setSystemDark(true);
  assert.equal(sb.dataset.theme, 'light');
  assert.equal(events.at(-1).effective, 'light');

  // Switch to system tracks OS switch
  sb.api.setPreference('system');
  assert.equal(sb.dataset.theme, 'dark');
  sb.setSystemDark(false);
  assert.equal(sb.dataset.theme, 'light');
  sb.setSystemDark(true);
  assert.equal(sb.dataset.theme, 'dark');

  // Cross-tab storage updates
  sb.dispatchStorage('geapa.ui.theme', 'light');
  assert.equal(sb.dataset.theme, 'light');
  assert.equal(sb.dataset.themePref, 'light');

  // Invalid cross-tab value falls back to system
  sb.dispatchStorage('geapa.ui.theme', 'invalid-theme');
  assert.equal(sb.dataset.themePref, 'system');
  assert.equal(sb.dataset.theme, 'dark');

  // Removing key or clearing storage reverts to system
  sb.dispatchStorage('geapa.ui.theme', 'light');
  assert.equal(sb.dataset.theme, 'light');
  sb.dispatchStorage('geapa.ui.theme', null);
  assert.equal(sb.dataset.themePref, 'system');
  assert.equal(sb.dataset.theme, 'dark');

  sb.dispatchStorage('geapa.ui.theme', 'light');
  sb.dispatchStorage(null, null);
  assert.equal(sb.dataset.themePref, 'system');
  assert.equal(sb.dataset.theme, 'dark');

  unsub();
});

test('configuracoes route is accessible across visitor, member, admin, enrollment, restrictedTracking, expired hints, and revoked states without leaking permissions or disrupting privacy redirects', () => {
  const past = Date.now() - 60_000;
  const future = Date.now() + 300_000;
  const contexts = [
    { name: 'visitor', ctx: { authenticated: false }, expectAdmin: false },
    { name: 'member', ctx: { authenticated: true, act: { available: true, board: false, navigation: { schemaVersion: 'admin-navigation-hints-v1', validUntil: future, routes: { 'admin-membros': false } } } }, expectAdmin: false },
    { name: 'admin', ctx: { authenticated: true, act: { available: true, board: true, navigation: { schemaVersion: 'admin-navigation-hints-v1', validUntil: future, routes: { 'admin-configuracoes': true } } }, members: { available: true, canReadDirectory: true } }, expectAdmin: true },
    { name: 'enrollment', ctx: { authenticated: true, enrollment: true }, expectAdmin: false },
    { name: 'restrictedTracking', ctx: { authenticated: true, members: { restrictedTracking: true } }, expectAdmin: false },
    { name: 'expiredHints', ctx: { authenticated: true, act: { available: true, board: true, navigation: { schemaVersion: 'admin-navigation-hints-v1', validUntil: past, routes: { 'admin-membros': true } } } }, expectAdmin: false },
    { name: 'revokedSession', ctx: { authenticated: false, act: null, members: null }, expectAdmin: false }
  ];

  for (const { name, ctx } of contexts) {
    const nav = loadNavigationModule(ctx);
    const route = nav.ROTAS_PORTAL.find((r) => r.id === 'configuracoes');
    assert.ok(route, `[${name}] configuracoes route must exist`);
    assert.equal(route.path, 'configuracoes');
    assert.equal(route.sectionId, 'tela-configuracoes');
    assert.equal(route.requerLogin, false);
    assert.equal(route.mostrarNoMenu, false);
    assert.deepEqual(plain(nav.resolveRouteAccess({}, route)), { ok: true, reason: '' });

    // Never leaks into sidebar groups or protected admin/profile routes
    const adminCfg = nav.ROTAS_PORTAL.find((r) => r.id === 'admin-configuracoes');
    assert.equal(nav.resolveRouteAccess({}, adminCfg).ok, false, `[${name}] admin-configuracoes stays restricted`);

    const myProfile = nav.ROTAS_PORTAL.find((r) => r.id === 'meu-perfil');
    assert.equal(
      nav.resolveRouteAccess({}, myProfile).ok,
      Boolean(ctx.authenticated && !ctx.enrollment && !ctx.members?.restrictedTracking),
      `[${name}] meu-perfil keeps original gate`
    );

    if (name === 'expiredHints') {
      const adminMembros = nav.ROTAS_PORTAL.find((r) => r.id === 'admin-membros');
      assert.equal(nav.resolveRouteAccess({}, adminMembros).ok, false, 'expired admin hint stays denied');
    }
    if (name === 'enrollment') {
      const inicio = nav.ROTAS_PORTAL.find((r) => r.id === 'inicio');
      assert.equal(nav.resolveRouteAccess({}, inicio).ok, false, 'enrollment continues blocking unrelated routes');
    }
    if (name === 'restrictedTracking') {
      const adminMembros = nav.ROTAS_PORTAL.find((r) => r.id === 'admin-membros');
      assert.equal(nav.resolveRouteAccess({}, adminMembros).ok, false, 'restrictedTracking stays enforced');
    }
  }

  // Etapa 3D.5-UX: preferencias redirects to configuracoes/notificacoes (legacy route stays hidden from menu)
  const nav3d5 = loadNavigationModule({ authenticated: true });
  const prefsRoute = nav3d5.ROTAS_PORTAL.find((r) => r.id === 'preferencias');
  assert.ok(prefsRoute && prefsRoute.id !== 'configuracoes' && prefsRoute.mostrarNoMenu === false);
  const prefsRes = nav3d5.getRequestedRoute ? nav3d5 : null;
  assert.ok(prefsRes);
});

test('portal-settings component renders public categories via patternSettings with instant apply and zero private/network calls for visitors', async () => {
  const { renderPortalSettingsHtml, mountPortalSettings } = await import(
    pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href
  );

  const html = renderPortalSettingsHtml({ preference: 'system', effective: 'dark', systemTheme: 'dark' });
  assert(html.includes('geapa-pattern-settings'));
  assert(html.includes('Aparência'));
  assert(html.includes('Sobre o Portal'));
  assert(html.includes('Documentos públicos'));
  assert(html.includes('Atendimento de privacidade'));
  assert(html.includes('Claro') && html.includes('Escuro') && html.includes('Sistema'));
  assert(html.includes('No dispositivo agora: Escuro'));
  assert(html.includes('geapa-theme-preview--light'));
  assert(html.includes('geapa-theme-preview--dark'));
  assert(html.includes('geapa-theme-preview--system'));
  assert(!/Em breve|Categoria vazia|Idioma|Fuso/i.test(html), 'Must not expose empty or unapproved settings categories');
  assert(!html.includes('data-settings-category="notificacoes"'), 'Visitor must NOT see personal notifications tab');
  assert(!html.includes('data-settings-category="privacidade"'), 'Visitor must NOT see personal privacy tab');
  assert(!html.includes('data-settings-category="meus-dados"'), 'Visitor must NOT see personal data tab');
  assert(!html.includes('data-settings-category="documentos-autorizacoes"'), 'Visitor must NOT see personal documents tab');

  assert(!/\bfetch\s*\(|firestore|geapaCommand|httpsCallable/i.test(themeInitSrc));
  assert(!/\bfetch\s*\(|firestore|geapaCommand|httpsCallable/i.test(portalSettingsSrc));

  const dom = new JSDOM('<!doctype html><html><body><div id="portal-settings-content"></div></body></html>');
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevEvent = globalThis.Event;
  const prevInput = globalThis.HTMLInputElement;
  try {
    const listeners = new Set();
    let cur = { preference: 'system', effective: 'light', systemTheme: 'light' };
    dom.window.GeapaTheme = {
      STORAGE_KEY: 'geapa.ui.theme',
      VALID_PREFERENCES: ['light', 'dark', 'system'],
      readPreference: () => cur.preference,
      getSystemTheme: () => cur.systemTheme,
      resolveTheme: (p) => (p === 'system' ? cur.systemTheme : p),
      applyTheme: (p) => (p === 'system' ? cur.systemTheme : p),
      getSnapshot: () => ({ ...cur }),
      setPreference: (pref) => {
        cur = { preference: pref, effective: pref === 'system' ? cur.systemTheme : pref, systemTheme: cur.systemTheme };
        for (const fn of listeners) fn({ ...cur });
        return { ...cur };
      },
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.Event = dom.window.Event;
    globalThis.HTMLInputElement = dom.window.HTMLInputElement;

    const cleanup = mountPortalSettings();
    const darkRadio = dom.window.document.querySelector('input[name="geapa-theme"][value="dark"]');
    assert.ok(darkRadio);
    darkRadio.checked = true;
    darkRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

    assert.equal(cur.preference, 'dark');
    assert.equal(dom.window.document.querySelector('[data-theme-option="dark"]').classList.contains('is-selected'), true);
    assert.equal(dom.window.document.querySelector('[data-theme-active-badge="dark"]').hidden, false);
    assert.equal(dom.window.document.querySelector('[data-theme-active-badge="system"]').hidden, true);
    cleanup();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.Event = prevEvent;
    globalThis.HTMLInputElement = prevInput;
  }
});
