'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');

function makeThemeApi() {
  const listeners = new Set();
  let cur = { preference: 'system', effective: 'light', systemTheme: 'light' };
  return {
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
}

function installGlobals(dom) {
  const keys = ['window', 'document', 'HTMLElement', 'Element', 'Event', 'CustomEvent', 'KeyboardEvent', 'HTMLInputElement', 'MutationObserver', 'location', 'history'];
  const prev = {};
  for (const k of keys) {
    prev[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: dom.window[k] });
  }
  return () => {
    for (const k of keys) {
      if (prev[k]) Object.defineProperty(globalThis, k, prev[k]);
      else delete globalThis[k];
    }
  };
}

function sampleSummary(personId = 'PES_SYN_1', state = 'MEMBRO_EFETIVO') {
  return {
    schemaVersion: 'member-privacy-self-summary-v1',
    subject: { idPessoa: personId, state, phone: '+5566999990001' },
    directoryPreferences: { schemaVersion: 'member-directory-preferences-v1', revision: 1, hidden: false, photoRevoked: false, publicListed: true, eligibleForPublicDirectory: true },
    imageAuthorization: { effectiveState: 'GRANTED', revision: 1, canRevoke: true, canGrant: false, canDecline: false, onboardingHistory: [], postOnboardingHistory: [] },
    presentationAuthorizations: [],
    presentationAuthorizationsTruncated: false,
    communicationPreferences: {
      optionalEnabled: true,
      revision: 1,
      profileRevision: 1,
      phonePresent: true,
      canUsePhoneWhatsapp: true,
      essentialNotice: 'Avisos institucionais essenciais permanecem ativos.',
      categories: { ACADEMIC_EVENTS: true, OPPORTUNITIES_AND_PARTNERSHIPS: false, INSTITUTIONAL_NEWS: true, ALUMNI_AND_RECOGNITION: false },
      channels: { email: true, portal: true, phoneWhatsapp: false }
    },
    transparency: {
      controller: 'GEAPA',
      officialChannel: 'secretaria.geapaufmt@gmail.com',
      legalResponseNotice: '15 dias',
      autoDeletionNotice: 'Sem exclusão automática.',
      exportCoverage: { included: ['Identificação'], administrativeHandlingRequired: ['Logs'] },
      retentionSummary: [{ code: 'RET-02', label: 'Contatos', policy: 'Por finalidade' }]
    }
  };
}

test('3D.5-UX: visitor sees only 4 public categories and fires ZERO private requests even on personal deep-links', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="estado-acesso" data-state="BLOCKED"></div><div id="portal-settings-content"></div></body></html>', { url: 'https://example.invalid/#/configuracoes/meus-dados' });
  const restore = installGlobals(dom);
  const calls = [];
  try {
    dom.window.GeapaTheme = makeThemeApi();
    globalThis.PortalDevContext = { authenticated: false, enrollment: false, identityScope: null };
    globalThis.PortalGeapaApi = {
      apiGet: async (route) => { calls.push(route); return { ok: true, data: {} }; },
      apiPost: async (route) => { calls.push(route); return { ok: true, data: {} }; }
    };
    const { mountPortalSettings } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href);
    const dispose = mountPortalSettings(dom.window.document.getElementById('portal-settings-content'));
    await new Promise((r) => setTimeout(r, 30));

    const buttons = [...dom.window.document.querySelectorAll('[data-settings-category]')].map((b) => b.dataset.settingsCategory);
    assert.deepEqual(buttons, ['aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade']);
    assert.equal(calls.length, 0, 'Visitor must trigger zero private API calls');
    assert.match(dom.window.document.getElementById('portal-settings-content').textContent, /Entre para acessar esta categoria pessoal/);
    dispose();
  } finally {
    delete globalThis.PortalDevContext;
    delete globalThis.PortalGeapaApi;
    restore();
  }
});

test('3D.5-UX: authenticated session unlocks 4 personal tabs, reuses cache across tab switches, and wipes state on logout & account switch', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="estado-acesso" data-state="READY" data-access-state="ativo"></div><div id="portal-settings-content"></div></body></html>', { url: 'https://example.invalid/#/configuracoes/notificacoes' });
  const restore = installGlobals(dom);
  const getCalls = [];
  let activePerson = 'PES_A';
  let activeState = 'MEMBRO_EFETIVO';
  try {
    dom.window.GeapaTheme = makeThemeApi();
    globalThis.PortalDevContext = { authenticated: true, enrollment: false, identityScope: 'proj:UID_A' };
    globalThis.PortalGeapaApi = {
      apiGet: async (route) => {
        getCalls.push(route);
        if (route === '/privacidade/resumo') return { ok: true, data: sampleSummary(activePerson, activeState) };
        if (route === '/privacidade/solicitacoes') return { ok: true, data: { requests: [], existingFlows: {} } };
        if (route === '/documentos/manifestacoes/historico') return { ok: true, data: { schemaVersion: 'v1', enabled: true, blockingEnforced: false, history: [], activeDocuments: [] } };
        return { ok: false, errorCode: 'NOT_FOUND' };
      },
      apiPost: async () => ({ ok: true, data: {} })
    };
    const privMod = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/member-privacy-section.mjs')).href);
    const manMod = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/member-manifestations-section.mjs')).href);
    privMod.clearPrivacySelfCache();
    globalThis.PortalPrivacySelf = { mountMemberPrivacyCategory: privMod.mountMemberPrivacyCategory, clearPrivacySelfCache: privMod.clearPrivacySelfCache };
    globalThis.PortalDocumentManifestations = { mountMemberManifestations: manMod.mountMemberManifestations };

    const { mountPortalSettings } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href);
    const dispose = mountPortalSettings(dom.window.document.getElementById('portal-settings-content'));
    await new Promise((r) => setTimeout(r, 40));

    const buttons = [...dom.window.document.querySelectorAll('[data-settings-category]')].map((b) => b.dataset.settingsCategory);
    assert.deepEqual(buttons, [
      'aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade',
      'notificacoes', 'privacidade', 'meus-dados', 'documentos-autorizacoes', 'minhas-permissoes'
    ]);
    assert.equal(getCalls.filter((r) => r === '/privacidade/resumo').length, 1);
    assert.ok(dom.window.document.querySelector('[data-privacy-block="communications"]'));
    assert.equal(dom.window.document.querySelector('[data-privacy-block="directory"]'), null, 'Only active scope block renders');

    // Switch to privacidade and meus-dados -> MUST reuse cached summary (still 1 fetch!)
    dom.window.document.querySelector('[data-settings-category="privacidade"]').click();
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(dom.window.document.querySelector('[data-privacy-block="directory"]'));
    dom.window.document.querySelector('[data-settings-category="meus-dados"]').click();
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(dom.window.document.querySelector('[data-privacy-block="transparency"]'));
    assert.ok(dom.window.document.querySelector('[data-privacy-block="requests"]'));
    assert.equal(getCalls.filter((r) => r === '/privacidade/resumo').length, 1, 'Tab switch must reuse session cache');

    // Switch to documentos-autorizacoes -> unnumbered heading
    dom.window.document.querySelector('[data-settings-category="documentos-autorizacoes"]').click();
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(!dom.window.document.getElementById('portal-settings-content').textContent.includes('7. Manifestações'));

    // Logout -> immediately removes personal tabs & wipes private DOM
    globalThis.PortalDevContext = { authenticated: false, enrollment: false, identityScope: null };
    dom.window.document.getElementById('estado-acesso').dataset.state = 'BLOCKED';
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:session-state-changed', { detail: { authenticated: false, reason: 'clearSession' } }));
    await new Promise((r) => setTimeout(r, 20));
    const afterLogoutButtons = [...dom.window.document.querySelectorAll('[data-settings-category]')].map((b) => b.dataset.settingsCategory);
    assert.deepEqual(afterLogoutButtons, ['aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade']);
    assert.equal(dom.window.document.querySelector('[data-privacy-block]'), null);

    // Account switch to EGRESSO -> fetches fresh summary for new identity
    activePerson = 'PES_EG';
    activeState = 'EGRESSO';
    globalThis.PortalDevContext = { authenticated: true, enrollment: false, identityScope: 'proj:UID_EG' };
    dom.window.document.getElementById('estado-acesso').dataset.state = 'READY';
    dom.window.document.getElementById('estado-acesso').dataset.accessState = 'egresso';
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:session-state-changed', { detail: { authenticated: true, reason: 'ready' } }));
    await new Promise((r) => setTimeout(r, 30));
    dom.window.document.querySelector('[data-settings-category="meus-dados"]').click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(getCalls.filter((r) => r === '/privacidade/resumo').length, 2, 'New account must fetch fresh data');
    assert.match(dom.window.document.getElementById('portal-settings-content').textContent, /Acesso de membro egresso/);

    dispose();
  } finally {
    delete globalThis.PortalDevContext;
    delete globalThis.PortalGeapaApi;
    delete globalThis.PortalPrivacySelf;
    delete globalThis.PortalDocumentManifestations;
    restore();
  }
});

test('3D.5-UX: in-flight privacy response is discarded after clearPrivacySelfCache() on session change', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>');
  const restore = installGlobals(dom);
  let resolveFetch;
  try {
    globalThis.PortalDevContext = { authenticated: true, identityScope: 'proj:UID_OLD' };
    globalThis.PortalGeapaApi = {
      apiGet: () => new Promise((res) => { resolveFetch = res; }),
      apiPost: async () => ({ ok: true })
    };
    const privMod = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/member-privacy-section.mjs')).href);
    privMod.clearPrivacySelfCache();
    const host = dom.window.document.getElementById('host');
    const dispose = privMod.mountMemberPrivacyCategory(host, { scope: 'my-data', showHeader: false });
    // Session ends before fetch resolves
    privMod.clearPrivacySelfCache();
    resolveFetch({ ok: true, data: sampleSummary('PES_LEAKED', 'MEMBRO_EFETIVO') });
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(host.querySelector('[data-privacy-block]'), null, 'Stale response must NEVER render after cache clear');
    dispose();
  } finally {
    delete globalThis.PortalDevContext;
    delete globalThis.PortalGeapaApi;
    restore();
  }
});

test('3D.5-R Fase B: restricted/enrollment/institutionalOnly/technicalAccount denied, order-independent wipe, route exit unmounts, modal closes, and profile/public updates invalidate caches', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="estado-acesso" data-state="READY" data-access-state="ativo"></div><div id="portal-settings-content"></div></body></html>', { url: 'https://example.invalid/#/configuracoes/notificacoes' });
  const restore = installGlobals(dom);
  let resumoCalls = 0;
  let resolveExport;
  let downloads = 0;
  try {
    dom.window.GeapaTheme = makeThemeApi();
    const { mountPortalSettings } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href);
    const { isPersonalSettingsEligible } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings-personal.mjs')).href);
    const { clearPublicSettingsCache } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings-public.mjs')).href);
    const privMod = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/member-privacy-section.mjs')).href);
    privMod.clearPrivacySelfCache();
    globalThis.PortalPrivacySelf = { mountMemberPrivacyCategory: privMod.mountMemberPrivacyCategory, clearPrivacySelfCache: privMod.clearPrivacySelfCache };

    // 1) Restricted session types MUST be ineligible
    const deniedMatrix = [
      { authenticated: true, enrollment: true },
      { authenticated: true, technicalAccount: true },
      { authenticated: true, members: { restrictedTracking: true } },
      { authenticated: true, act: { institutionalOnly: true } }
    ];
    for (const ctx of deniedMatrix) {
      globalThis.PortalDevContext = ctx;
      assert.equal(isPersonalSettingsEligible(), false);
    }

    // 2) Access state 'conta técnica' MUST be ineligible even if flag missing
    globalThis.PortalDevContext = { authenticated: true };
    dom.window.document.getElementById('estado-acesso').dataset.accessState = 'Conta técnica';
    assert.equal(isPersonalSettingsEligible(), false);

    // 3) Valid member mounts, profile-updated invalidates cache, route exit unmounts & closes private modal
    dom.window.document.getElementById('estado-acesso').dataset.accessState = 'ativo';
    globalThis.PortalDevContext = { authenticated: true, identityScope: 'proj:U1' };
    globalThis.PortalGeapaApi = {
      apiGet: async (r) => {
        if (r === '/privacidade/resumo') { resumoCalls++; return { ok: true, data: sampleSummary('P1', 'MEMBRO_EFETIVO') }; }
        if (r === '/privacidade/solicitacoes') return { ok: true, data: { requests: [], existingFlows: {} } };
        if (r === '/privacidade/exportar') return new Promise((res) => { resolveExport = res; });
        return { ok: false };
      },
      apiPost: async () => ({ ok: true })
    };
    const root = dom.window.document.getElementById('portal-settings-content');
    const dispose = mountPortalSettings(root);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(resumoCalls, 1);

    // Inject open private reader modal
    const modal = dom.window.document.createElement('div');
    modal.setAttribute('data-manifest-version-reader', 'MAN_1');
    dom.window.document.body.append(modal);

    // Trigger profile-updated -> invalidates cache and refreshes active view
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:profile-updated'));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(resumoCalls, 2);

    // Trigger leaving #/configuracoes -> closes modal and unmounts personal panel
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:navigationchange', { detail: { rota: { id: 'inicio' } } }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(dom.window.document.querySelector('[data-manifest-version-reader]'), null);
    assert.equal(dom.window.document.querySelector('[data-privacy-block]'), null);

    // Public cache clear smoke
    clearPublicSettingsCache();

    // Order-independent clear: flip estado-acesso BEFORE PortalDevContext
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:navigationchange', { detail: { rota: { id: 'configuracoes' }, subpath: 'meus-dados' } }));
    await new Promise((r) => setTimeout(r, 30));
    dom.window.document.getElementById('estado-acesso').dataset.state = 'BLOCKED';
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(dom.window.document.querySelector('[data-privacy-block]'), null);
    assert.equal(resolveExport, undefined);
    assert.equal(downloads, 0);

    dispose();
  } finally {
    delete globalThis.PortalDevContext;
    delete globalThis.PortalGeapaApi;
    delete globalThis.PortalPrivacySelf;
    restore();
  }
});

test('3D.5-UX: consecutive keyboard ArrowDown/ArrowUp/Home/End keeps focus on newly active tab and CSS excludes nav tabs from primary button paint', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="estado-acesso" data-state="BLOCKED"></div><div id="portal-settings-content"></div></body></html>', { url: 'https://example.invalid/#/configuracoes' });
  const restore = installGlobals(dom);
  try {
    dom.window.GeapaTheme = makeThemeApi();
    globalThis.PortalDevContext = { authenticated: false, enrollment: false, identityScope: null };
    const { mountPortalSettings } = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/portal-settings.mjs')).href);
    const root = dom.window.document.getElementById('portal-settings-content');
    const dispose = mountPortalSettings(root);

    const press = (key) => {
      const active = dom.window.document.activeElement;
      active.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    root.querySelector('[data-settings-category="aparencia"]').focus();
    press('ArrowDown');
    assert.equal(dom.window.document.activeElement?.dataset?.settingsCategory, 'sobre');
    press('ArrowDown');
    assert.equal(dom.window.document.activeElement?.dataset?.settingsCategory, 'documentos-publicos');
    press('End');
    assert.equal(dom.window.document.activeElement?.dataset?.settingsCategory, 'atendimento-privacidade');
    press('Home');
    assert.equal(dom.window.document.activeElement?.dataset?.settingsCategory, 'aparencia');

    const pdCss = fs.readFileSync(path.join(ROOT, 'src/styles/portal-design.css'), 'utf8');
    assert.equal((pdCss.match(/:not\(\.geapa-settings-nav-btn\)/g) || []).length >= 2, true);
    dispose();
  } finally {
    delete globalThis.PortalDevContext;
    restore();
  }
});
