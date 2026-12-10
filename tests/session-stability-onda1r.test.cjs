'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const DIST_PROD = path.join(ROOT, 'dist/prod');
const PHYS_DIR = path.join(DIST_PROD, 'assets/physical-560120e5c1fbb33e');
const UI_DIR = path.join(DIST_PROD, 'assets/act-ui');

const read = (absPath) => fs.readFileSync(absPath, 'utf8');
const flush = async (turns = 4) => {
  for (let i = 0; i < turns; i++) {
    await Promise.resolve();
  }
};

function createMemStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    keys() { return [...map.keys()]; }
  };
}

function createNavigationDomHarness({
  authenticated = true,
  accessPending = false,
  identityScope = 'DEV:uid-a:1',
  board = true,
  director = true,
  canConfigureActivity = true,
  routes = {
    'admin-atividades': true,
    'admin-apresentacoes': true,
    'admin-frequencia-rh': true,
    'admin-ciclos-semestres': true,
    'admin-membros': true
  },
  members = { available: true, canRegister: true, canReview: true, canReadDirectory: true, canReviewCorrections: true },
  validUntil = Date.now() + 600_000
} = {}) {
  const dom = new JSDOM(`<!doctype html><html><body data-boot="READY">
    <div class="portal-frame">
      <button id="menu-toggle" type="button" aria-expanded="false"></button>
      <div data-close-sidebar hidden></div>
      <div class="header-session"></div>
      <nav class="portal-nav" data-portal-nav></nav>
      <button id="sair" type="button">Sair</button>
      <main id="portal-app">
        <section id="tela-inicio"></section>
        <section id="tela-acesso" hidden></section>
        <section id="tela-placeholder" hidden><div id="placeholder-content"></div></section>
        <section id="tela-acesso-negado" hidden><div id="access-denied-content"></div></section>
        <section id="tela-admin-membros" hidden></section>
        <section id="tela-atividades" hidden></section>
        <section id="tela-ciclos-semestres" hidden></section>
      </main>
    </div>
  </body></html>`, { url: 'https://geapa-convergencia-dev.web.app/#/admin/atividades' });

  const win = dom.window;
  const doc = win.document;

  win.PortalDevContext = {
    authenticated,
    accessPending,
    identityScope,
    act: authenticated ? {
      available: true,
      board,
      materialOnly: false,
      institutionalOnly: false,
      validUntil,
      navigation: {
        schemaVersion: 'admin-navigation-hints-v1',
        director,
        validUntil,
        routes: { ...routes }
      }
    } : null,
    members: authenticated ? (members ? { ...members } : null) : null
  };

  win.PortalGeapaConfig = {
    READ_ONLY_MODE: false,
    ENABLE_ACTIVITY_MANAGEMENT: true,
    ENABLE_JUSTIFICATIVAS: true,
    ENABLE_PROFILE_UPDATES: true,
    ENABLE_VINCULO_REQUESTS: true
  };

  win.PortalGeapaAuth = {
    canConfigureActivity: () => Boolean(win.PortalDevContext?.act?.available && canConfigureActivity)
  };

  const trackedTimers = new Set();
  const navSource = read(path.join(ROOT, 'src/session/navigation.mjs'))
    .replace(/^import\s+.*?;[\r\n]+/, '');
  const navCtx = {
    window: win,
    document: doc,
    CustomEvent: win.CustomEvent,
    Event: win.Event,
    Date,
    Object,
    Array,
    Boolean,
    String,
    Number,
    JSON,
    accessIsPending: (ctx) => ctx?.accessPending === true
  };
  vm.createContext(navCtx);
  vm.runInContext(navSource, navCtx);

  const adminNavSource = read(path.join(UI_DIR, 'admin-navigation.mjs'))
    .replace(/^import\s+.*?;$/mg, '')
    .replace(/export\s+(function|const)\s+/g, '$1 ');
  const adminCtx = {
    window: win,
    document: doc,
    Element: win.Element,
    HTMLElement: win.HTMLElement,
    CustomEvent: win.CustomEvent,
    Event: win.Event,
    esc: (v) => String(v ?? ''),
    openDetailDialog: () => {},
    closeDetailDialog: () => {},
    setTimeout: (fn, ms, ...args) => {
      const id = globalThis.setTimeout(fn, ms, ...args);
      id?.unref?.();
      trackedTimers.add(id);
      return id;
    },
    clearTimeout: (id) => {
      trackedTimers.delete(id);
      return globalThis.clearTimeout(id);
    },
    Date,
    Object,
    Array,
    Set,
    Boolean,
    String,
    Number,
    Math
  };
  vm.createContext(adminCtx);
  vm.runInContext(adminNavSource, adminCtx);

  win.PortalGeapaNavigation.iniciar();
  win.PortalAdminNavigation.mount();

  return {
    dom,
    win,
    doc,
    nav: win.PortalGeapaNavigation,
    adminNav: win.PortalAdminNavigation,
    dispose: () => {
      for (const id of trackedTimers) globalThis.clearTimeout(id);
      trackedTimers.clear();
      dom.window.close();
    }
  };
}

function createActSessionHarness({ nowFn = () => Date.now() } = {}) {
  const source = read(path.join(PHYS_DIR, 'act-session.mjs'))
    .replace(/^import .*;\r?\n/gm, '')
    .replace('export async function attachActivities', 'async function attachActivities')
    .replace(/await import\('[^']+'\);/g, '');

  const state = {
    uid: 'UID_A',
    generation: 0,
    memberError: false,
    atualizarMenuCalls: 0,
    irParaCalls: [],
    route: 'admin-apresentacoes',
    clientClearCalls: 0
  };

  let currentContext = {
    schemaVersion: 'act-portal-context-v1',
    board: true,
    materialOnly: false,
    institutionalOnly: false,
    validUntil: nowFn() + 60_000,
    idPessoa: 'P_A',
    nome: 'Diretora A',
    accessProfile: 'DIRETORIA',
    canCreateActivity: true,
    canRegisterAttendance: true,
    canManageActivity: true,
    canRealizeActivity: true,
    canConfigureActivity: true,
    navigation: {
      schemaVersion: 'admin-navigation-hints-v1',
      director: true,
      validUntil: nowFn() + 60_000,
      routes: { 'admin-atividades': true, 'admin-apresentacoes': true }
    }
  };

  const events = [];
  const auth = {
    auth: { app: { options: { projectId: 'geapa-convergencia-dev' } } },
    get uid() { return state.uid; },
    get generation() { return state.generation; },
    capture: () => ({ uid: state.uid, generation: state.generation }),
    assert: (t) => {
      if (t.uid !== state.uid || t.generation !== state.generation) {
        throw Object.assign(new Error('STALE_AUTHORIZATION'), { code: 'STALE_AUTHORIZATION' });
      }
    },
    assertIdentity: (t) => {
      if (t.uid !== state.uid || t.generation !== state.generation) {
        throw Object.assign(new Error('STALE_AUTHORIZATION'), { code: 'STALE_AUTHORIZATION' });
      }
    },
    clear() { state.generation++; },
    requestTokenRefresh() {}
  };

  const client = {
    context: async () => ({
      ...currentContext,
      validUntil: nowFn() + 60_000,
      navigation: { ...currentContext.navigation, validUntil: nowFn() + 60_000, routes: { ...currentContext.navigation.routes } }
    }),
    apiGet: async () => {
      if (state.memberError) throw Object.assign(new Error('SERVICE_UNAVAILABLE'), { code: 'SERVICE_UNAVAILABLE' });
      return { ok: true, data: { canRegister: true, canReview: true, canReadDirectory: true, canReviewCorrections: true } };
    },
    apiPost: async () => ({ ok: true, data: { state: 'COMPLETED' } }),
    isBlockedReadRoute: () => false,
    clear() { state.clientClearCalls++; },
    dispose() {},
    enrollment: {},
    memberOwn: async () => ({ data: { schemaVersion: 'safe-status-v11' } })
  };

  const windowObj = {
    PortalDevContext: { authenticated: true, act: null, members: null, identityScope: null },
    PortalGeapaNavigation: {
      atualizarMenu() { state.atualizarMenuCalls++; },
      getRotaAtual: () => state.route,
      irPara(route, opts) { state.irParaCalls.push({ route, opts }); },
      restoreCurrentRoute() {}
    }
  };

  const badgeEl = { after() {}, remove() {}, textContent: '' };
  const bodyEl = { dataset: {} };
  const docObj = {
    body: bodyEl,
    hidden: false,
    getElementById: () => badgeEl,
    createElement: () => ({ ...badgeEl }),
    querySelector: () => null,
    dispatchEvent: (ev) => events.push(ev),
    addEventListener() {},
    removeEventListener() {}
  };

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  let renewalOpts = null;
  let renewalCanceled = 0;
  let facade = null;

  const attach = new Function(
    'createContextRefresh', 'createMemberTracking', 'createActBrowserClient',
    'actFlowContracts', 'memberReadRoutes', 'memberWriteRoutes',
    'ACT_ENABLED', 'actUid', 'installActFacade', 'journalStorage',
    'window', 'document', 'CustomEvent', 'setTimeout', 'clearTimeout', 'Date', 'fetch',
    source + ';return attachActivities;'
  )(
    (options) => {
      renewalOpts = options;
      return {
        schedule() {},
        cancel() { renewalCanceled++; },
        dispose() {}
      };
    },
    () => ({ clear() {}, current: () => false, dispose() {} }),
    () => client,
    { routes: [] },
    [],
    [],
    true,
    (u) => Boolean(u),
    (value) => { facade = value; },
    () => createMemStorage(),
    windowObj,
    docObj,
    MockCustomEvent,
    (...args) => globalThis.setTimeout(...args),
    (...args) => globalThis.clearTimeout(...args),
    Date,
    undefined
  );

  return {
    state,
    get currentContext() { return currentContext; },
    set currentContext(v) { currentContext = v; },
    events,
    auth,
    client,
    window: windowObj,
    document: docObj,
    get facade() { return facade; },
    get renewal() { return renewalOpts; },
    get renewalCanceled() { return renewalCanceled; },
    attach: () => attach({ auth }, { app: { options: { projectId: 'geapa-convergencia-dev' } } }, {})
  };
}

function createReadonlyHarness(apiGetImpl) {
  const dom = new JSDOM(`<!doctype html><html><body data-boot="READY">
    <div id="placeholder-content"></div>
  </body></html>`, { url: 'https://geapa-convergencia-dev.web.app/#/admin/apresentacoes' });

  const win = dom.window;
  const doc = win.document;
  const calls = [];
  let currentRoute = 'admin-apresentacoes';

  win.PortalGeapaConfig = { ENVIRONMENT: 'TEST' };
  win.PortalGeapaUi = {
    escaparHtml: (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    mostrarLoading() {},
    ocultarLoading() {},
    mostrarToast() {},
    mostrarMensagemPersistente() {},
    hidratarLoadersLocais() {}
  };
  win.PortalDesign = {
    header: (title, intro, actions, _x, eyebrow) => `<header><p>${eyebrow}</p><h2>${title}</h2><p>${intro}</p>${actions || ''}</header>`,
    metrics: (pairs) => `<div class="metrics">${pairs.map(([k, v]) => `<span>${k}:${v}</span>`).join('')}</div>`,
    collectionSearch: (_ph, body) => `<div class="collection">${body}</div>`,
    mountCollectionSearch() {},
    statusBadge: (label) => `<span class="badge">${label}</span>`,
    statusToneFor: () => 'neutral',
    formatDatePtBr: (v) => String(v || '-'),
    formatDateTimePtBr: (v) => String(v || ''),
    academicSemesterLabel: (v) => String(v || ''),
    fact: (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`,
    actionDisclosure: (label, body) => `<details><summary>${label}</summary>${body || ''}</details>`,
    skeleton: () => '<div class="skeleton"></div>',
    openDetailDialog() {},
    closeDetailDialog() {},
    cursorPagination: ({ page, hasPrev, hasMore, attr, prevValue, nextValue, resetValue, resetLabel }) =>
      `<nav><button type="button" ${attr}="${prevValue}" ${!hasPrev ? 'disabled' : ''}>Anterior</button><span data-page-num="${page}">Página ${page}</span><button type="button" ${attr}="${nextValue}" ${!hasMore ? 'disabled' : ''}>Próxima</button><button type="button" ${attr}="${resetValue}">${resetLabel}</button></nav>`
  };
  win.PortalGeapaNavigation = {
    getRotaAtual: () => currentRoute,
    setRotaAtual: (r) => { currentRoute = r; }
  };
  win.PortalGeapaApi = {
    apiGet: async (endpoint, params) => {
      calls.push({ endpoint, params: { ...(params || {}) } });
      return apiGetImpl(endpoint, params || {});
    },
    apiPost: async () => ({ ok: true, data: {} }),
    isReadRouteBlocked: () => false,
    isWriteRouteAvailable: () => true
  };

  const src = read(path.join(UI_DIR, 'portal-v2-readonly.js'));
  const ctx = {
    window: win,
    document: doc,
    CustomEvent: win.CustomEvent,
    Event: win.Event,
    HTMLElement: win.HTMLElement,
    Element: win.Element,
    FormData: win.FormData,
    URL: win.URL,
    Blob: win.Blob,
    Uint8Array,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    console,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    JSON,
    Promise,
    Error,
    RegExp,
    setTimeout: (fn, ms, ...args) => {
      const id = globalThis.setTimeout(fn, ms, ...args);
      id?.unref?.();
      return id;
    },
    clearTimeout: (...args) => globalThis.clearTimeout(...args)
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  doc.dispatchEvent(new win.Event('DOMContentLoaded'));

  return { dom, win, doc, calls, setRoute: (r) => { currentRoute = r; } };
}

// ============================================================================
// 1. Menu expanded > 3 minutes (fake clock > 180_000 ms)
// ============================================================================
test('[1] Menu Gestao stays open for > 3 minutes across periodic refreshes without rebuilding DOM or losing focus', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_700_000_000_000 });
  const h = createNavigationDomHarness({ validUntil: Date.now() + 600_000 });
  const gestao = h.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  assert.ok(gestao, 'Gestao group must be rendered for director');
  gestao.open = true;
  const firstBtn = gestao.querySelector('button[data-route-target]');
  assert.ok(firstBtn);
  firstBtn.focus();
  assert.equal(h.doc.activeElement, firstBtn);

  let menuUpdatedEvents = 0;
  h.doc.addEventListener('portal:menuupdated', () => { menuUpdatedEvents++; });

  for (let i = 1; i <= 7; i++) {
    t.mock.timers.tick(30_000);
    h.win.PortalDevContext.act.validUntil = Date.now() + 600_000;
    h.win.PortalDevContext.act.navigation.validUntil = Date.now() + 600_000;
    h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-ready'));
    h.nav.atualizarMenu();
  }

  const gestaoAfter = h.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  assert.equal(gestaoAfter, gestao, 'details[data-nav-group] DOM node must not be replaced when signature is unchanged');
  assert.equal(gestaoAfter.open, true, 'Menu Gestao must remain expanded after > 3 minutes');
  assert.equal(h.doc.activeElement, firstBtn, 'Focus inside menu must be preserved');
  assert.equal(menuUpdatedEvents, 0, 'Unchanged refresh must not emit spurious portal:menuupdated');
});

// ============================================================================
// 2. Refresh with unchanged navigation signature (admin-navigation + app.mjs)
// ============================================================================
test('[2] Unchanged navigation signature avoids redundant atualizarMenu calls from admin-navigation and app background refresh', async () => {
  const h = createNavigationDomHarness();
  let menuCalls = 0;
  const origAtualizar = h.nav.atualizarMenu;
  h.nav.atualizarMenu = () => { menuCalls++; origAtualizar(); };

  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-ready'));
  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-ready'));
  assert.equal(menuCalls, 0, 'admin-navigation must not call atualizarMenu redundantly when nav state did not change');

  const appSrc = read(path.join(PHYS_DIR, 'app.mjs'));
  const start = appSrc.indexOf('async function performRefresh(');
  const end = appSrc.indexOf('function scheduleExpiry(', start);
  const fnSource = appSrc.slice(start, end);
  let appMenuCalls = 0;
  const fakeEl = () => ({ dataset: { state: 'READY' }, setAttribute() {}, textContent: '', hidden: false });
  const appCtx = {
    enrollmentReadPaused: false,
    contextReadPaused: false,
    portal: {
      members: { portalUser: async () => ({ data: { uid: 'U1', idPessoa: 'P1', technicalAccount: false } }) },
      repositories: { accessStatus: async () => ({ data: { status: 'ACTIVE', validUntil: new Date(Date.now() + 600_000).toISOString() } }) },
      act: {
        refresh: async () => true,
        refreshMembers: async () => true,
        memberOwn: async () => ({ data: { schemaVersion: 'safe-status-v11' } }),
        clear() {}
      }
    },
    uid: 'U1',
    busy: null,
    epoch: 1,
    enrollment: null,
    routeMap: {},
    messages: {},
    window: {
      PortalDevContext: { authenticated: true, accessPending: false, act: { available: true }, members: { available: true } },
      PortalGeapaNavigation: {
        getRotaAtual: () => 'admin-atividades',
        getRequestedRoute: () => 'admin-atividades',
        isAccessGateVisible: () => false,
        atualizarMenu: () => { appMenuCalls++; }
      }
    },
    document: { hidden: false, querySelector: () => null },
    navigator: { onLine: true },
    $: fakeEl,
    current: () => true,
    deadline: (p) => p,
    phase: () => {},
    scheduleExpiry: () => {},
    recoverContextRead: async ({ read }) => read(),
    loadRoute: async () => {},
    observe: async () => {},
    safeCode: (e) => e?.code || 'SERVICE_UNAVAILABLE',
    clearViews: () => {},
    failure: async () => {},
    restoreEnrollment: async () => false,
    restoreInstitutionalAccess: async () => false,
    restoreMaterialAccess: async () => false,
    restoreMemberTracking: async () => false,
    actUid: () => true
  };
  vm.createContext(appCtx);
  vm.runInContext(fnSource + '; this.run = performRefresh;', appCtx);
  await appCtx.run({ background: true });
  assert.equal(appMenuCalls, 0, 'Background performRefresh must not call atualizarMenu unconditionally when accessPending was already false');
});

// ============================================================================
// 3. Effective permission change updates menu immediately & preserves open state
// ============================================================================
test('[3] Effective permission change updates menu immediately, removes unauthorized admin items, and preserves open group for same identity', () => {
  const h = createNavigationDomHarness();
  const gestao = h.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  gestao.open = true;
  assert.ok(h.doc.querySelector('[data-route-target="admin-membros"]'), 'Pessoas must be visible initially');

  h.win.PortalDevContext.members = { available: true, canRegister: false, canReview: false, canReadDirectory: false, canReviewCorrections: false };
  h.win.PortalDevContext.act.navigation.director = false;
  h.win.PortalDevContext.act.navigation.routes['admin-membros'] = false;

  h.nav.atualizarMenu();

  assert.equal(h.doc.querySelector('[data-route-target="admin-membros"]'), null, 'Revoked admin route must be removed immediately');
  const gestaoAfter = h.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  assert.ok(gestaoAfter, 'Remaining authorized Gestao group still rendered');
  assert.equal(gestaoAfter.open, true, 'Same-identity legitimate menu update must preserve open state of remaining groups');
});

// ============================================================================
// 4. Tab hidden for 1, 3, and 10 minutes (visible-recovery.mjs)
// ============================================================================
test('[4] Hiding tab for 1, 3, and 10 minutes never calls clear() and revalidates in background on return', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_700_000_000_000 });
  const { createVisibleRecovery } = await import(pathToFileURL(path.join(PHYS_DIR, 'visible-recovery.mjs')).href);

  let isVisible = true;
  let clearCalls = 0;
  const refreshCalls = [];
  let readCalls = 0;
  const viewState = { route: 'admin-apresentacoes', cycle: '2026-2', page: 2, draft: 'texto em edicao' };

  const recover = createVisibleRecovery({
    visible: () => isVisible,
    clear: () => {
      clearCalls++;
      viewState.draft = '';
    },
    refresh: async (opts) => { refreshCalls.push(opts); },
    isReady: () => true,
    read: async () => { readCalls++; }
  });

  for (const durationMs of [60_000, 180_000, 600_000]) {
    isVisible = false;
    await recover();
    t.mock.timers.tick(durationMs);
    assert.equal(clearCalls, 0, `Hide for ${durationMs}ms must not call clear()`);
    assert.equal(viewState.draft, 'texto em edicao');

    isVisible = true;
    await recover();
  }

  assert.equal(clearCalls, 0);
  assert.equal(refreshCalls.length, 3);
  for (const call of refreshCalls) {
    assert.deepEqual(call, { background: true }, 'Return to visibility must trigger non-destructive background revalidation');
  }
  assert.equal(readCalls, 3);
  assert.deepEqual(viewState, { route: 'admin-apresentacoes', cycle: '2026-2', page: 2, draft: 'texto em edicao' });
});

// ============================================================================
// 5. Focus return & concurrent visibility/focus deduplication
// ============================================================================
test('[5] Focus return triggers single-flight background revalidation without duplicate requests or view reset', async () => {
  const { createVisibleRecovery } = await import(pathToFileURL(path.join(PHYS_DIR, 'visible-recovery.mjs')).href);

  let release;
  const refreshCalls = [];
  const recover = createVisibleRecovery({
    visible: () => true,
    clear: () => assert.fail('clear must not be called on focus'),
    refresh: (opts) => {
      refreshCalls.push(opts);
      return new Promise((r) => { release = r; });
    },
    isReady: () => true,
    read: async () => {}
  });

  const p1 = recover();
  const p2 = recover();
  assert.equal(p1, p2, 'Concurrent visibilitychange and focus must share one in-flight promise');
  assert.equal(refreshCalls.length, 1);
  assert.deepEqual(refreshCalls[0], { background: true });
  release();
  await p1;

  const appSrc = read(path.join(PHYS_DIR, 'app.mjs'));
  const bootBody = appSrc.slice(appSrc.indexOf('let shellReady='));
  const windowListeners = {};
  const docListeners = {};
  const refreshArgs = [];
  const elements = new Map();
  const $ = (name) => {
    if (!elements.has(name)) {
      elements.set(name, {
        dataset: { state: 'READY' },
        value: '',
        hidden: true,
        disabled: false,
        addEventListener() {},
        removeEventListener() {}
      });
    }
    return elements.get(name);
  };
  let resolvePortal;
  const portal = {
    auth: { uid: 'U1', clear() {}, setOnline() {}, auth: { currentUser: { uid: 'U1' } } },
    act: { enrollment: {}, memberOwn: async () => {}, tracking: {} },
    onDeadline() {},
    onAccount: () => () => {}
  };
  let bootDone = false;
  let clearViewsAfterBoot = 0;
  const ctx = {
    document: { body: { dataset: {} }, hidden: false, addEventListener: (n, f) => { docListeners[n] = f; } },
    window: {
      PortalDevContext: {},
      PortalGeapaNavigation: { restoreCurrentRoute() {}, atualizarMenu() {}, getRotaAtual: () => 'admin-atividades' },
      addEventListener: (n, f) => { windowListeners[n] = f; }
    },
    navigator: { onLine: true },
    console,
    authLoading: { begin() {}, account() {}, finish() {}, reset() {}, ticket: 0 },
    loginPending: false,
    $,
    uid: 'U1',
    portal: null,
    epoch: 1,
    closed: false,
    enrollment: null,
    recoverSelfProjection: null,
    stopAccount: null,
    consumedDeadlines: new Set(),
    messages: { AUTH_REQUIRED: 'login', OFFLINE_NOT_ALLOWED: 'offline' },
    routeMap: {},
    clearPrivateStorage() {},
    clearViews() { if (bootDone) clearViewsAfterBoot++; },
    clearSession() {},
    configureShell() {},
    phase() {},
    createBrowserPortal: () => new Promise((r) => { resolvePortal = r; }),
    createEnrollmentView: () => ({}),
    scheduleExpiry() {},
    createSelfProjectionRecovery: () => () => {},
    createVisibleRecovery,
    refresh: async (opts) => { refreshArgs.push(opts); },
    loadRoute: async () => {},
    startMonitor() {},
    startPublicPwa: async () => {},
    setTimeout: (fn, ms, ...args) => {
      const id = globalThis.setTimeout(fn, ms, ...args);
      id?.unref?.();
      return id;
    },
    clearTimeout: (...args) => globalThis.clearTimeout(...args)
  };
  vm.createContext(ctx);
  vm.runInContext(bootBody, ctx);
  resolvePortal(portal);
  await flush(6);
  bootDone = true;

  windowListeners.focus();
  await flush(4);
  assert.equal(clearViewsAfterBoot, 0, 'focus must not call clearViews');
  assert.equal(refreshArgs.length, 1);
  assert.equal(refreshArgs[0]?.background, true, 'window.focus must trigger refresh with background: true');
});

// ============================================================================
// 6. Transient failures in CONTEXT_READ preserve work state & suspend actions
// ============================================================================
for (const transientCode of [
  'REQUEST_TIMEOUT',
  'SERVICE_UNAVAILABLE',
  'RECONCILIATION_REQUIRED',
  'APP_CHECK_UNAVAILABLE',
  'OFFLINE'
]) {
  test(`[6] Transient CONTEXT_READ failure (${transientCode}) suspends actions cleanly without clearing identity or rebuilding screens on recovery`, async () => {
    const h = createActSessionHarness();
    const app = await h.attach();
    assert.equal(await app.refresh(), true);
    const scopeBefore = h.window.PortalDevContext.identityScope;
    const menuBefore = h.state.atualizarMenuCalls;
    h.state.irParaCalls.length = 0;
    h.events.length = 0;

    const err = Object.assign(new Error(transientCode), { code: transientCode });
    h.client.context = async () => { throw err; };
    await assert.rejects(app.refresh(true), (e) => e === err);

    const suspended = h.events.find((e) => e.type === 'portal:act-session-suspended');
    const cleared = h.events.find((e) => e.type === 'portal:act-session-cleared');
    assert.ok(suspended, `${transientCode} must dispatch portal:act-session-suspended`);
    assert.equal(cleared, undefined, `${transientCode} must NOT dispatch portal:act-session-cleared`);
    assert.equal(suspended.detail?.transient, true, `${transientCode} must carry transient: true`);

    assert.equal(h.window.PortalDevContext.act, null, 'Protected act proof must be paused during transient failure');
    assert.equal(h.window.PortalDevContext.members, null);
    assert.equal(h.window.PortalGeapaAuth.getUsuarioAtual(), null);
    assert.equal(h.window.PortalGeapaAuth.canCreateActivity(), false);

    assert.equal(h.window.PortalDevContext.identityScope, scopeBefore, 'identityScope must be preserved on transient outage');
    assert.equal(h.state.atualizarMenuCalls, menuBefore, 'atualizarMenu must not be called destructively on transient outage');

    h.client.context = async () => ({ ...h.currentContext, validUntil: Date.now() + 60_000, navigation: { ...h.currentContext.navigation, validUntil: Date.now() + 60_000 } });
    h.events.length = 0;
    assert.equal(await app.refresh(true), true);
    const restored = h.events.find((e) => e.type === 'portal:act-context-restored');
    assert.ok(restored, 'Recovery must emit portal:act-context-restored');
    assert.equal(restored.detail?.changed, false, 'Unchanged context recovery must report changed: false');
    assert.equal(h.state.irParaCalls.length, 0, 'Unchanged recovery must NOT call navigation.irPara() to rebuild active screen');
    app.dispose();
  });
}

// ============================================================================
// 7. Preservation of route, filters, pagination, and forms in portal-v2-readonly
// ============================================================================
test('[7] portal-v2-readonly preserves filters, pagination cursors, DOM, and dirty forms across transient suspension and recovery', async () => {
  const h = createReadonlyHarness(async (endpoint, params) => {
    if (endpoint === '/v2/apresentacoes/pendencias') {
      return {
        ok: true,
        data: {
          cycleId: params.cycleId || 'C-2026-2',
          cycles: [{ id: 'C-2026-2', label: 'Ciclo 2026/2', isCurrent: true }, { id: 'C-2026-1', label: 'Ciclo 2026/1' }],
          pendencias: [{ idApresentacao: 'APR-2026-2-0001', tema: 'Solo', titulo: 'Solo', statusApresentacao: 'PENDENTE' }],
          pagination: { nextCursor: params.cursor ? 'CUR-3' : 'CUR-2' },
          resumo: { total: 1 }
        }
      };
    }
    if (endpoint === '/v2/justificativas/pendencias') {
      return {
        ok: true,
        data: {
          cycleId: params.cycleId || 'C-2026-2',
          queue: params.queue || 'ALL',
          cycles: [{ id: 'C-2026-2', label: 'Ciclo 2026/2' }],
          justificativas: [{ idJustificativa: 'J-1', status: 'PENDENTE' }],
          pagination: { nextCursor: params.cursor ? 'JCUR-3' : 'JCUR-2' },
          resumo: { total: 1 }
        }
      };
    }
    return {
      ok: true,
      data: {
        apresentacoes: [{ idApresentacao: 'APR-SELF-1', tema: 'Clima', statusApresentacao: 'REALIZADA' }],
        pagination: { nextCursor: params.cursor ? 'SCUR-3' : 'SCUR-2' },
        resumo: { total: 1 }
      }
    };
  });

  await flush(6);
  const cycleSel = h.doc.querySelector('[data-apresentacoes-scope="cycleId"]');
  assert.ok(cycleSel);
  cycleSel.value = 'C-2026-1';
  cycleSel.dispatchEvent(new h.win.Event('change', { bubbles: true }));
  await flush(6);

  const nextBtn = h.doc.querySelector('[data-portal-v2-action="apresentacoes-admin-proxima"]');
  assert.ok(nextBtn);
  nextBtn.click();
  await flush(6);
  assert.equal(h.doc.querySelector('[data-page-num]')?.getAttribute('data-page-num'), '2');

  const dirtyInput = h.doc.createElement('input');
  dirtyInput.id = 'draft-note';
  dirtyInput.setAttribute('data-geapa-dirty', 'true');
  dirtyInput.value = 'Observacao nao salva';
  h.doc.getElementById('placeholder-content').appendChild(dirtyInput);

  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-session-suspended', {
    detail: { reason: 'CONTEXT_READ:REQUEST_TIMEOUT', transient: true }
  }));
  await flush(4);
  assert.equal(h.doc.getElementById('draft-note')?.value, 'Observacao nao salva', 'Transient suspend must keep rendered screen and form');
  assert.equal(h.doc.querySelector('[data-page-num]')?.getAttribute('data-page-num'), '2');

  const callsBeforeRestore = h.calls.length;
  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-restored', { detail: { changed: false } }));
  await flush(4);
  assert.equal(h.calls.length, callsBeforeRestore, 'Context restore must not reload over an active dirty form');
  assert.equal(h.doc.getElementById('draft-note')?.value, 'Observacao nao salva');

  dirtyInput.remove();
  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-restored', { detail: { changed: false } }));
  await flush(6);
  const lastCall = h.calls.at(-1);
  assert.equal(lastCall.endpoint, '/v2/apresentacoes/pendencias');
  assert.equal(lastCall.params.cycleId, 'C-2026-1', 'Cycle filter must survive transient suspension');
  assert.equal(lastCall.params.cursor, 'CUR-2', 'Pagination cursor must survive transient suspension');

  h.setRoute('admin-justificativas');
  h.doc.dispatchEvent(new h.win.CustomEvent('portal:navigationchange', { detail: { rota: { id: 'admin-justificativas' } } }));
  await flush(6);
  const queueSel = h.doc.querySelector('[data-justification-scope="queue"]');
  queueSel.value = 'ANALYSIS';
  queueSel.dispatchEvent(new h.win.Event('change', { bubbles: true }));
  await flush(6);
  h.doc.querySelector('[data-portal-v2-action="justificativas-proxima"]').click();
  await flush(6);

  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-session-suspended', {
    detail: { reason: 'CONTEXT_READ:SERVICE_UNAVAILABLE', transient: true }
  }));
  h.doc.dispatchEvent(new h.win.CustomEvent('portal:act-context-restored', { detail: { changed: false } }));
  await flush(6);
  const lastJustCall = h.calls.at(-1);
  assert.equal(lastJustCall.endpoint, '/v2/justificativas/pendencias');
  assert.equal(lastJustCall.params.queue, 'ANALYSIS', 'Justificativas queue filter must survive transient suspension');
  assert.equal(lastJustCall.params.cursor, 'JCUR-2', 'Justificativas pagination cursor must survive transient suspension');
});

// ============================================================================
// 8. PWA update during authenticated session & editing
// ============================================================================
test('[8] Authenticated PWA never auto-reloads (even without dirty form), respects dirty/modals/journals, and preserves critical updates', async () => {
  const updater = await import(pathToFileURL(path.join(UI_DIR, 'pwa-updater.mjs')).href);

  {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"><button id="sair" type="button">Sair</button></body></html>`, { url: 'https://geapa-convergencia-dev.web.app/' });
    dom.window.PortalDevContext = { authenticated: true };
    let reloads = 0;
    const reg = { waiting: { postMessage() {} }, addEventListener() {}, async update() {} };
    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: dom.window.document,
      navigatorRef: {
        onLine: true,
        serviceWorker: { controller: {}, addEventListener() {}, removeEventListener() {}, async register() { return reg; } }
      },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000002' }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: createMemStorage(),
      periodicIntervalMs: 0,
      skipWaitingTimeoutMs: 0,
      onReload: () => { reloads++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(reloads, 0, 'Authenticated session must NEVER auto-reload on ordinary PWA update');
      assert.equal(ctrl.isBannerVisible(), true, 'Discreet update banner must be shown to authenticated user');

      dom.window.document.querySelector('[data-pwa-dismiss-update]').click();
      assert.equal(ctrl.isBannerVisible(), false);
      dom.window.dispatchEvent(new dom.window.Event('focus'));
      dom.window.dispatchEvent(new dom.window.Event('hashchange'));
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(ctrl.isBannerVisible(), false, 'Dismissed banner must not reappear repetitively');

      dom.window.document.querySelector('[data-pwa-apply-update]').click();
      assert.equal(reloads, 1, 'Explicit user confirmation must apply the update');
    } finally {
      ctrl.dispose();
    }
  }

  {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"><form data-geapa-dirty="true"><input id="obs" value="Rascunho"></form></body></html>`, { url: 'https://geapa-convergencia-dev.web.app/' });
    dom.window.PortalDevContext = { authenticated: true };
    const localStore = createMemStorage({ 'geapa.act.pending.v1.abc123': '{"operationId":"op1"}' });
    let reloads = 0;
    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: dom.window.document,
      navigatorRef: { onLine: true },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000003' }; } }),
      localStorageRef: localStore,
      sessionStorageRef: createMemStorage(),
      periodicIntervalMs: 0,
      skipWaitingTimeoutMs: 0,
      onReload: () => { reloads++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(reloads, 0);
      assert.equal(ctrl.isBannerVisible(), true);
      assert.equal(dom.window.document.getElementById('obs').value, 'Rascunho');
      assert.match(dom.window.document.getElementById(updater.UPDATE_BANNER_ID).textContent, /preservados após a atualização/);

      // A truly in-flight operation (form submitting or in-memory tracker) blocks manual click until settled
      const form = dom.window.document.querySelector('form');
      form.setAttribute('data-submitting', 'true');
      dom.window.document.querySelector('[data-pwa-apply-update]').click();
      assert.equal(reloads, 0, 'Live in-flight operation must defer reload even on manual click until settled');
      assert.match(dom.window.document.getElementById(updater.UPDATE_BANNER_ID).textContent, /Aguarde a conclusão da operação em andamento/);

      // Once in-flight work stops, dormant localStorage recovery journal allows manual click AND survives intact
      form.removeAttribute('data-submitting');
      dom.window.document.querySelector('[data-pwa-apply-update]').click();
      assert.equal(reloads, 1);
      assert.equal(localStore.getItem('geapa.act.pending.v1.abc123'), '{"operationId":"op1"}');
    } finally {
      ctrl.dispose();
    }
  }

  {
    const dom = new JSDOM(`<!doctype html><html><head><meta name="geapa-release" content="rel000000001"></head><body data-boot="READY"></body></html>`, { url: 'https://geapa-convergencia-dev.web.app/' });
    dom.window.PortalDevContext = { authenticated: true };
    let reloads = 0;
    const ctrl = updater.createPwaUpdateController({
      windowRef: dom.window,
      documentRef: dom.window.document,
      navigatorRef: { onLine: true },
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000099', critical: true }; } }),
      localStorageRef: createMemStorage(),
      sessionStorageRef: createMemStorage(),
      periodicIntervalMs: 0,
      skipWaitingTimeoutMs: 0,
      onReload: () => { reloads++; }
    });
    try {
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(reloads, 1, 'Mandatory critical security update must still reload when safe');
    } finally {
      ctrl.dispose();
    }
  }
});

// ============================================================================
// 9. Explicit logout clears context, menu, and readonly views immediately
// ============================================================================
test('[9] Explicit logout immediately clears session context, admin menu, and readonly state', async () => {
  const h = createActSessionHarness();
  const app = await h.attach();
  assert.equal(await app.refresh(), true);
  h.events.length = 0;

  app.clear('EXPLICIT');
  assert.ok(h.events.some((e) => e.type === 'portal:act-session-cleared'), 'EXPLICIT logout must emit portal:act-session-cleared');
  assert.equal(h.window.PortalDevContext.act, null);
  assert.equal(h.window.PortalDevContext.members, null);
  assert.equal(h.window.PortalDevContext.identityScope, null);
  assert.equal(h.window.PortalGeapaAuth.getUsuarioAtual(), null);
  assert.ok(h.renewalCanceled >= 1, 'Logout must cancel renewal timers');

  const navH = createNavigationDomHarness();
  assert.ok(navH.doc.querySelector('details[data-nav-group="gestao-geapa"]'));
  navH.win.PortalDevContext.authenticated = false;
  navH.win.PortalDevContext.act = null;
  navH.win.PortalDevContext.members = null;
  navH.win.PortalDevContext.identityScope = null;
  navH.nav.atualizarMenu();
  assert.equal(navH.doc.querySelector('details[data-nav-group="gestao-geapa"]'), null, 'Logout must immediately remove Gestao menu');

  const ro = createReadonlyHarness(async () => ({
    ok: true,
    data: {
      cycleId: 'C-2026-2',
      cycles: [{ id: 'C-2026-2', label: 'Ciclo 2026/2', isCurrent: true }],
      pendencias: [{ idApresentacao: 'APR-1', tema: 'Privado', statusApresentacao: 'PENDENTE' }],
      resumo: { total: 1 }
    }
  }));
  await flush(6);
  assert.match(ro.doc.getElementById('placeholder-content').textContent, /Privado/);
  ro.doc.dispatchEvent(new ro.win.CustomEvent('portal:act-session-cleared', { detail: { reason: 'EXPLICIT', transient: false } }));
  assert.equal(ro.doc.getElementById('placeholder-content').textContent, '', 'Logout must clear private readonly DOM immediately');
  app.dispose();
});

// ============================================================================
// 10. Access revocation & authorization errors are NEVER treated as transient
// ============================================================================
for (const revokeCode of ['ACCESS_REVOKED', 'AUTH_REQUIRED', 'FORBIDDEN', 'AUTHORIZATION_DENIED']) {
  test(`[10] Access denial/revocation (${revokeCode}) is never treated as transient and immediately clears authorization`, async () => {
    const h = createActSessionHarness();
    const app = await h.attach();
    assert.equal(await app.refresh(), true);
    h.events.length = 0;

    const err = Object.assign(new Error(revokeCode), { code: revokeCode });
    h.client.context = async () => { throw err; };
    await assert.rejects(app.refresh(true), (e) => e === err);

    const lastEv = h.events.at(-1);
    assert.ok(lastEv);
    assert.notEqual(lastEv.detail?.transient, true, `${revokeCode} must NEVER be marked transient`);
    if (revokeCode === 'ACCESS_REVOKED' || revokeCode === 'AUTH_REQUIRED') {
      assert.equal(lastEv.type, 'portal:act-session-cleared', `${revokeCode} must emit portal:act-session-cleared`);
      assert.equal(h.window.PortalDevContext.identityScope, null);
    }
    assert.equal(h.window.PortalDevContext.act, null);
    assert.equal(h.window.PortalDevContext.members, null);
    assert.equal(h.window.PortalGeapaAuth.getUsuarioAtual(), null);
    app.dispose();
  });
}

// ============================================================================
// 11. Identity & UID change clears everything and does not leak menu open state
// ============================================================================
test('[11] Identity and UID change performs hard clear and resets open-group menu state between users', async () => {
  const h = createActSessionHarness();
  const app = await h.attach();
  assert.equal(await app.refresh(), true);
  h.events.length = 0;

  h.state.uid = 'UID_B';
  h.auth.clear('IDENTITY_CHANGED');
  const clearedEv = h.events.find((e) => e.type === 'portal:act-session-cleared');
  assert.ok(clearedEv, 'IDENTITY_CHANGED must emit portal:act-session-cleared');
  assert.equal(clearedEv.detail?.transient, false);
  assert.equal(h.window.PortalDevContext.identityScope, null);
  assert.equal(h.window.PortalDevContext.act, null);

  const navH = createNavigationDomHarness({ identityScope: 'DEV:UID_A:1' });
  const gestaoA = navH.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  gestaoA.open = true;
  navH.win.PortalDevContext.identityScope = 'DEV:UID_B:2';
  navH.nav.atualizarMenu();
  const gestaoB = navH.doc.querySelector('details[data-nav-group="gestao-geapa"]');
  assert.ok(gestaoB);
  assert.notEqual(gestaoB, gestaoA, 'Identity change must rebuild menu DOM cleanly');
  assert.equal(gestaoB.open, false, 'User A open menu group state must NOT leak to User B');
  app.dispose();
});

// ============================================================================
// 12. Late async responses from previous session are discarded
// ============================================================================
test('[12] Late async context and readonly responses from a previous session cannot restore private data', async () => {
  const h = createActSessionHarness();
  let releaseCtx;
  h.client.context = () => new Promise((r) => { releaseCtx = r; });
  const app = await h.attach();
  const pendingCtx = app.refresh();

  h.state.uid = 'UID_B';
  h.auth.clear('AUTH_REQUIRED');
  releaseCtx({ ...h.currentContext, idPessoa: 'P_OLD_A' });
  await pendingCtx;
  assert.equal(h.window.PortalDevContext.act, null, 'Late context response from old UID must be discarded');
  assert.equal(h.window.PortalGeapaAuth.getUsuarioAtual(), null);
  app.dispose();

  let releaseRo;
  const ro = createReadonlyHarness(() => new Promise((r) => { releaseRo = r; }));
  await flush(4);
  ro.doc.dispatchEvent(new ro.win.CustomEvent('portal:act-session-cleared', { detail: { reason: 'EXPLICIT' } }));
  releaseRo({
    ok: true,
    data: {
      cycleId: 'C-2026-2',
      cycles: [{ id: 'C-2026-2', label: 'Ciclo 2026/2', isCurrent: true }],
      pendencias: [{ idApresentacao: 'APR-LEAK', tema: 'SEGREDO_USUARIO_A', statusApresentacao: 'PENDENTE' }],
      resumo: { total: 1 }
    }
  });
  await flush(6);
  assert.equal(ro.doc.getElementById('placeholder-content').textContent.includes('SEGREDO_USUARIO_A'), false, 'Late readonly response after clear must never render');
});

// ============================================================================
// 13. Pending operations & recovery journals are preserved and respected
// ============================================================================
test('[13] Recovery journals survive transient suspension and clearPrivateStorage, and block unsafe PWA auto-reload', async () => {
  const updater = await import(pathToFileURL(path.join(UI_DIR, 'pwa-updater.mjs')).href);
  const { clearPrivateStorage } = await import(pathToFileURL(path.join(PHYS_DIR, 'cache-policy.mjs')).href);

  const journalKeys = [
    'geapa.cf.pending.v1.tx1',
    'geapa.act.pending.v1.act1',
    'geapa.members.node.v1.mem1',
    'geapa.institutional.governance.pending.v1.gov1',
    'geapa.storage.flow.v1.sto1'
  ];

  const dom = new JSDOM('<!doctype html><html><body data-boot="READY"></body></html>');
  for (const key of journalKeys) {
    const store = createMemStorage({ [key]: '{"operationId":"op1"}' });
    const safety = updater.canSafelyAutoReload(dom.window.document, store);
    assert.equal(safety.safe, false, `Journal ${key} must block auto-reload`);
    assert.ok(safety.reasons.includes('active_operation'), `Journal ${key} must report active_operation`);
  }

  const completedStore = createMemStorage({ 'geapa.institutional.governance.pending.v1.gov1.last': '{"operationId":"done"}' });
  assert.equal(updater.canSafelyAutoReload(dom.window.document, completedStore).safe, true);

  const origLocal = globalThis.localStorage;
  const origSession = globalThis.sessionStorage;
  const localMap = {
    'geapaPortal.sessionToken': 'legacy-token',
    'geapaPortal.atividadesLeitura.v17.abc': 'cached',
    'geapa.act.pending.v1.act1': '{"operationId":"op1"}'
  };
  const makeObjStorage = (obj) => Object.assign(obj, {
    removeItem(k) { delete obj[k]; }
  });
  globalThis.localStorage = makeObjStorage(localMap);
  globalThis.sessionStorage = makeObjStorage({ 'geapaPortal.safeUserSummary': 'legacy' });
  try {
    clearPrivateStorage();
    assert.equal(localMap['geapaPortal.sessionToken'], undefined);
    assert.equal(localMap['geapaPortal.atividadesLeitura.v17.abc'], undefined);
    assert.equal(localMap['geapa.act.pending.v1.act1'], '{"operationId":"op1"}', 'Recovery journal must survive clearPrivateStorage');
  } finally {
    if (origLocal === undefined) delete globalThis.localStorage; else globalThis.localStorage = origLocal;
    if (origSession === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = origSession;
  }
});

// ============================================================================
// 14. Zero cross-user data leakage
// ============================================================================
test('[14] Zero cross-user data, filter, or cursor leakage when switching from User A to User B', async () => {
  let activeUser = 'USER_A';
  const ro = createReadonlyHarness(async (_endpoint, params) => {
    if (activeUser === 'USER_A') {
      return {
        ok: true,
        data: {
          cycleId: params.cycleId || 'C-A-2026',
          cycles: [{ id: 'C-A-2026', label: 'Ciclo A', isCurrent: true }, { id: 'C-A-OLD', label: 'Ciclo A Antigo' }],
          pendencias: [{ idApresentacao: 'APR-A', tema: 'DADO_PRIVADO_USER_A', statusApresentacao: 'PENDENTE' }],
          pagination: { nextCursor: 'CUR-USER-A-2' },
          resumo: { total: 1 }
        }
      };
    }
    return {
      ok: true,
      data: {
        cycleId: params.cycleId || 'C-B-2026',
        cycles: [{ id: 'C-B-2026', label: 'Ciclo B', isCurrent: true }],
        pendencias: [{ idApresentacao: 'APR-B', tema: 'DADO_USER_B', statusApresentacao: 'PENDENTE' }],
        pagination: { nextCursor: null },
        resumo: { total: 1 }
      }
    };
  });

  await flush(6);
  const selA = ro.doc.querySelector('[data-apresentacoes-scope="cycleId"]');
  selA.value = 'C-A-OLD';
  selA.dispatchEvent(new ro.win.Event('change', { bubbles: true }));
  await flush(6);
  ro.doc.querySelector('[data-portal-v2-action="apresentacoes-admin-proxima"]').click();
  await flush(6);
  assert.match(ro.doc.getElementById('placeholder-content').textContent, /DADO_PRIVADO_USER_A/);

  ro.doc.dispatchEvent(new ro.win.CustomEvent('portal:act-session-cleared', { detail: { reason: 'AUTH_CLEAR:IDENTITY_CHANGED', transient: false } }));
  assert.equal(ro.doc.getElementById('placeholder-content').textContent, '');

  activeUser = 'USER_B';
  ro.doc.dispatchEvent(new ro.win.CustomEvent('portal:navigationchange', { detail: { rota: { id: 'admin-apresentacoes' } } }));
  await flush(6);

  const userBCall = ro.calls.at(-1);
  assert.equal(userBCall.params.cycleId, undefined, 'User A cycleId filter must not leak to User B request');
  assert.equal(userBCall.params.cursor, undefined, 'User A pagination cursor must not leak to User B request');
  const htmlB = ro.doc.getElementById('placeholder-content').textContent;
  assert.equal(htmlB.includes('DADO_PRIVADO_USER_A'), false, 'User A data must not appear for User B');
  assert.equal(htmlB.includes('DADO_USER_B'), true, 'User B data must render cleanly');
});
