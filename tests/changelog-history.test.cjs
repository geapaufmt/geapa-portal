'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function withDomGlobals(dom, fn) {
  const keys = ['window', 'document', 'HTMLElement', 'Element', 'HTMLButtonElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'Node', 'MutationObserver', 'Event'];
  const prev = {};
  for (const k of keys) prev[k] = globalThis[k];
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  for (const k of keys.slice(2)) globalThis[k] = dom.window[k];
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const k of keys) {
        if (prev[k] === undefined) delete globalThis[k];
        else globalThis[k] = prev[k];
      }
    });
}

const {
  validateChangelogManifest,
  validatePendingNotes,
  evaluatePrEditorialCompliance,
  evaluatePreProdReadiness
} = require('../scripts/check-editorial-governance.cjs');

const HISTORICAL_BASELINE = [
  ['2026.12.30.2', '2026-12-30'],
  ['2026.12.30.1', '2026-12-30'],
  ['2026.12.29.1', '2026-12-29'],
  ['2026.12.25.2', '2026-12-25'],
  ['2026.12.25.1', '2026-12-25'],
  ['2026.12.19.2', '2026-12-19'],
  ['2026.12.19.1', '2026-12-19'],
  ['2026.12.18.1', '2026-12-18'],
  ['2026.12.15.1', '2026-12-15'],
  ['2026.12.14.1', '2026-12-14'],
  ['2026.12.12.1', '2026-12-12'],
  ['2026.12.11.1', '2026-12-11'],
  ['2026.12.09.2', '2026-12-09'],
  ['2026.12.09.1', '2026-12-09'],
  ['2026.12.07.2', '2026-12-07'],
  ['2026.12.07.1', '2026-12-07'],
  ['2026.12.06.4', '2026-12-06'],
  ['2026.12.06.2', '2026-12-06'],
  ['2026.12.06.1', '2026-12-06'],
  ['2026.12.05.1', '2026-12-05'],
  ['2026.12.04.1', '2026-12-04'],
  ['2026.12.02.1', '2026-12-02'],
  ['2026.12.02', '2026-12-02']
];

test('public/changelog.json passes integrity, ordering, uniqueness, anti-leak and historical baseline checks', () => {
  const raw = JSON.parse(read('public/changelog.json'));
  const result = validateChangelogManifest(raw);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(raw.currentEditorialId, raw.updates[0].id);

  // Protect historical entries from accidental deletion or date mutation without freezing future growth.
  const byId = new Map(raw.updates.map((u) => [u.id, u]));
  for (const [id, publishedDate] of HISTORICAL_BASELINE) {
    const entry = byId.get(id);
    assert(entry, `Historical changelog entry ${id} must be preserved`);
    assert.equal(entry.publishedDate, publishedDate, `Historical entry ${id} publishedDate changed`);
    assert.equal(entry.releaseRef, id, `Historical entry ${id} releaseRef changed`);
  }

  // Ensure pending staged notes exist, pass hygiene checks, and remain outside public/
  const pendingDoc = JSON.parse(read('docs/editorial/pending-release-notes.json'));
  const pendingCheck = validatePendingNotes(pendingDoc);
  assert.equal(pendingCheck.ok, true, pendingCheck.errors.join('\n'));
  assert(pendingDoc.pending.length >= 1);
  assert.equal(fs.existsSync(path.join(ROOT, 'public/pending-release-notes.json')), false);
});

test('editorial governance enforces PR compliance rules and pre-PROD promotion gate', () => {
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['README.md', 'tests/foo.test.cjs'], prBody: '' }).mode, 'NO_USER_FACING_CHANGES');
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts', 'public/changelog.json'], prBody: '' }).mode, 'CHANGELOG_UPDATED');
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Editorial-Impact: none — Ajuste interno de tipagem sem mudança visual.' }).mode, 'NO_IMPACT_JUSTIFIED');
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Impacto-Editorial: nenhum — Refatoração interna de módulo auxiliar.' }).mode, 'NO_IMPACT_JUSTIFIED');
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Editorial-Pending: pending-board-procedures-reform', pendingIds: ['pending-board-procedures-reform'] }).mode, 'PENDING_NOTE_REFERENCED');
  assert.equal(evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts', 'docs/editorial/pending-release-notes.json'], prBody: '' }).mode, 'PENDING_NOTES_UPDATED');

  const rejected = evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Pequena mudança', pendingIds: ['pending-a'] });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.mode, 'MISSING_EDITORIAL_DECLARATION');

  const shortReason = evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Editorial-Impact: none — curto' });
  assert.equal(shortReason.ok, false);

  const multilineEmpty = evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Editorial-Impact: none —\n\n## Verificações\n- ok' });
  assert.equal(multilineEmpty.ok, false);

  const unknownPending = evaluatePrEditorialCompliance({ changedFiles: ['src/components/foo.mts'], prBody: 'Editorial-Pending: nonexistent-id', pendingIds: ['pending-a'] });
  assert.equal(unknownPending.ok, false);

  const badPreProd = evaluatePreProdReadiness({
    schemaVersion: 1,
    pending: [
      { id: 'pending-ready', status: 'READY_FOR_PROD_PROMOTION', originRepos: ['geapa-portal'], activationGate: 'Promover antes de publicar em PROD.', draft: { title: 'Nota pronta', summary: 'Descrição institucional pronta para publicação.', categories: { functional: { label: 'Melhorias funcionais', items: ['Nova funcionalidade pronta.'] } } } }
    ]
  });
  assert.equal(badPreProd.ok, false);
  assert.deepEqual(badPreProd.readyToPromote, ['pending-ready']);

  const okPreProd = evaluatePreProdReadiness({
    schemaVersion: 1,
    pending: [
      { id: 'pending-gated', status: 'GATED_BY_CONTROL', originRepos: ['geapa-core'], activationGate: 'Aguarda habilitação controlada em produção.', draft: { title: 'Nota pendente', summary: 'Descrição institucional aguardando habilitação.', categories: { functional: { label: 'Melhorias funcionais', items: ['Funcionalidade em piloto fechado.'] } } } }
    ]
  });
  assert.equal(okPreProd.ok, true);
  assert.deepEqual(okPreProd.gated, ['pending-gated']);
});

test('Build emits /changelog.json, matches currentEditorialId dynamically, excludes pending notes and keeps SW cache clean', () => {
  const sourceChangelog = JSON.parse(read('public/changelog.json'));
  const expectedEditorialId = sourceChangelog.currentEditorialId;
  assert(expectedEditorialId, 'currentEditorialId must be set');

  for (const env of ['dev', 'prod']) {
    const versionMeta = JSON.parse(read(`dist/${env}/release-version.json`));
    assert.equal(versionMeta.editorialReleaseId, expectedEditorialId);

    const builtChangelog = JSON.parse(read(`dist/${env}/changelog.json`));
    assert.deepEqual(builtChangelog, sourceChangelog);
    assert(fs.existsSync(path.join(ROOT, 'dist', env, 'assets/act-ui/changelog-viewer.mjs')));
    assert.equal(fs.existsSync(path.join(ROOT, 'dist', env, 'pending-release-notes.json')), false);

    for (const htmlRel of [`dist/${env}/index.html`, `dist/${env}/membros.html`]) {
      const html = read(htmlRel);
      assert(html.includes(`<meta name="geapa-editorial-release" content="${expectedEditorialId}">`), `${htmlRel} missing editorial meta ${expectedEditorialId}`);
    }

    const sw = read(`dist/${env}/service-worker.js`);
    assert(!sw.includes('/changelog.json'), `${env} service-worker must not precache or lock changelog.json`);
  }

  for (const htmlRel of ['public/index.html', 'config/variants/dev/public/index.html']) {
    const html = read(htmlRel);
    assert(html.includes('id="historico-atualizacoes"'), `${htmlRel} missing account menu changelog button`);
    assert(html.includes('Histórico de atualizações'));
  }

  const dsCss = read('src/styles/design-system.css');
  assert(dsCss.includes('.geapa-changelog-modal'));
  assert(dsCss.includes('z-index: calc(var(--geapa-z-toast) + 10)'));
  assert(dsCss.includes('.geapa-update-whats-new'));
  assert(dsCss.includes('@media (max-width: 700px)'));
});

test('Changelog dialog displays descending entries, pt-BR dates, installed badge, empty/error states and Escape handling', async () => {
  const dom = new JSDOM(`<!doctype html><html><head>
    <meta name="geapa-release" content="abc123def456">
    <meta name="geapa-editorial-release" content="2026.12.02">
  </head><body><button id="personal-toggle" type="button">Conta</button></body></html>`);

  await withDomGlobals(dom, async () => {
    const viewer = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/changelog-viewer.mjs')).href);
    const trigger = dom.window.document.getElementById('personal-toggle');
    trigger.focus();

    const sample = {
      schemaVersion: 1,
      currentEditorialId: '2026.12.05',
      updates: [
        {
          id: '2026.12.02',
          releaseRef: '2026.12.02',
          publishedDate: '2026-12-02',
          title: 'Modernização do Portal GEAPA',
          summary: 'Primeiro marco.',
          categories: { design: { label: 'Design e experiência', items: ['Item antigo'] } }
        },
        {
          id: '2026.12.05',
          releaseRef: '2026.12.05',
          publishedDate: '2026-12-05',
          title: 'Melhorias de consulta',
          summary: 'Segundo marco.',
          categories: { functional: { label: 'Melhorias funcionais', items: ['Novo filtro'] } }
        }
      ]
    };

    const modal = await viewer.openChangelogDialog({
      documentRef: dom.window.document,
      triggerEl: trigger,
      fetchImpl: async () => ({ ok: true, async json() { return sample; } })
    });

    const panel = modal.querySelector('[role="dialog"]');
    assert(panel);
    assert.equal(panel.getAttribute('aria-modal'), 'true');
    assert.equal(panel.getAttribute('aria-labelledby'), 'geapa-changelog-title');
    assert(modal.textContent.includes('2026.12.02'));
    assert(modal.textContent.includes('abc123def456'));

    const entries = [...modal.querySelectorAll('.geapa-changelog-entry')];
    assert.equal(entries.length, 2);
    assert.equal(entries[0].dataset.changelogId, '2026.12.05');
    assert.equal(entries[1].dataset.changelogId, '2026.12.02');
    assert(entries[0].textContent.includes('05/12/2026'));
    assert(entries[1].textContent.includes('02/12/2026'));
    assert(entries[1].textContent.includes('Versão instalada'));
    assert(!entries[0].textContent.includes('Versão instalada'));

    // Escape closes dialog and restores focus to trigger
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(dom.window.document.getElementById(viewer.CHANGELOG_DIALOG_ID), null);
    assert.equal(dom.window.document.activeElement, trigger);

    // Empty state
    const emptyModal = await viewer.openChangelogDialog({
      documentRef: dom.window.document,
      fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, currentEditorialId: null, updates: [] }; } })
    });
    assert(emptyModal.textContent.includes('Nenhuma atualização registrada'));
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));

    // Fetch error state + retry
    let failOnce = true;
    const errModal = await viewer.openChangelogDialog({
      documentRef: dom.window.document,
      fetchImpl: async () => failOnce
        ? { ok: false }
        : { ok: true, async json() { return sample; } }
    });
    assert(errModal.textContent.includes('Não foi possível carregar o histórico'));
    failOnce = false;
    errModal.querySelector('[data-changelog-retry]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(errModal.querySelectorAll('.geapa-changelog-entry').length, 2);
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));
  });
});

test('PWA updater preserves idle auto-reload with editorial notes, shows "O que ha de novo" when deferred, and hides it when absent', async () => {
  const createMemStorage = () => {
    const map = new Map();
    return {
      get length() { return map.size; },
      key(i) { return [...map.keys()][i] ?? null; },
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); }
    };
  };

  const sampleChangelog = {
    schemaVersion: 1,
    currentEditorialId: '2026.12.10',
    updates: [
      {
        id: '2026.12.10',
        releaseRef: '2026.12.10',
        publishedDate: '2026-12-10',
        title: 'Novos recursos do portal',
        summary: 'Resumo.',
        categories: {
          design: { label: 'Design e experiência', items: ['Layout aprimorado'] },
          functional: { label: 'Melhorias funcionais', items: ['Nova consulta rápida'] }
        }
      }
    ]
  };

  // 1) Idle tab auto-reloads normally without blocking on changelog acknowledgment,
  //    and initial first-time SW claim (controller: null -> active) does NOT reload spuriously.
  {
    const listeners = new Map();
    const dom = new JSDOM(`<!doctype html><html><head>
      <meta name="geapa-release" content="rel000000001">
      <meta name="geapa-editorial-release" content="2026.12.02">
    </head><body data-boot="READY"></body></html>`, { url: 'https://portal-geapa.web.app/' });

    await withDomGlobals(dom, async () => {
      const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);
      let reloads = 0;
      const ctrl = updater.createPwaUpdateController({
        windowRef: dom.window,
        documentRef: dom.window.document,
        navigatorRef: {
          onLine: true,
          serviceWorker: {
            controller: null,
            addEventListener(type, fn) { listeners.set(type, fn); },
            removeEventListener() {},
            async register() { return { addEventListener() {}, async update() {} }; }
          }
        },
        fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000001', editorialReleaseId: '2026.12.02' }; } }),
        localStorageRef: createMemStorage(),
        sessionStorageRef: createMemStorage(),
        periodicIntervalMs: 0,
        onReload: () => { reloads++; }
      });
      try {
        await new Promise((r) => setTimeout(r, 20));
        // Initial SW activation claim must NOT reload an already up-to-date page
        listeners.get('controllerchange')?.();
        assert.equal(reloads, 0);
      } finally {
        ctrl.dispose();
      }
    });
  }

  {
    const dom = new JSDOM(`<!doctype html><html><head>
      <meta name="geapa-release" content="rel000000001">
      <meta name="geapa-editorial-release" content="2026.12.02">
    </head><body data-boot="READY"></body></html>`, { url: 'https://portal-geapa.web.app/' });

    await withDomGlobals(dom, async () => {
      const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);
      let reloads = 0;
      const ctrl = updater.createPwaUpdateController({
        windowRef: dom.window,
        documentRef: dom.window.document,
        navigatorRef: { onLine: true },
        fetchImpl: async (url) => url.includes('release-version')
          ? { ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000002', editorialReleaseId: '2026.12.10' }; } }
          : { ok: true, async json() { return sampleChangelog; } },
        localStorageRef: createMemStorage(),
        sessionStorageRef: createMemStorage(),
        periodicIntervalMs: 0,
        onReload: () => { reloads++; }
      });
      try {
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(reloads, 1);
      } finally {
        ctrl.dispose();
      }
    });
  }

  // 2) Deferred update with dirty form shows "O que há de novo" and opens full changelog dialog
  {
    const dom = new JSDOM(`<!doctype html><html><head>
      <meta name="geapa-release" content="rel000000001">
      <meta name="geapa-editorial-release" content="2026.12.02">
    </head><body data-boot="READY"><form><input id="draft" type="text" value=""></form></body></html>`, { url: 'https://portal-geapa.web.app/' });
    const draft = dom.window.document.getElementById('draft');
    draft.value = 'Rascunho preservado';

    await withDomGlobals(dom, async () => {
      const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);
      const viewer = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/changelog-viewer.mjs')).href);
      let reloads = 0;
      const ctrl = updater.createPwaUpdateController({
        windowRef: dom.window,
        documentRef: dom.window.document,
        navigatorRef: { onLine: true },
        fetchImpl: async (url) => url.includes('release-version')
          ? { ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000003', editorialReleaseId: '2026.12.10' }; } }
          : { ok: true, async json() { return sampleChangelog; } },
        localStorageRef: createMemStorage(),
        sessionStorageRef: createMemStorage(),
        periodicIntervalMs: 0,
        onReload: () => { reloads++; }
      });
      try {
        await new Promise((r) => setTimeout(r, 40));
        assert.equal(reloads, 0);
        assert.equal(draft.value, 'Rascunho preservado');
        const banner = dom.window.document.getElementById(updater.UPDATE_BANNER_ID);
        assert.equal(banner.hidden, false);
        assert(banner.querySelector('[data-pwa-whats-new]'));
        assert(banner.textContent.includes('O que há de novo'));
        assert(banner.textContent.includes('Novos recursos do portal'));
        assert(banner.textContent.includes('Layout aprimorado'));

        banner.querySelector('[data-pwa-open-changelog]').click();
        await new Promise((r) => setTimeout(r, 30));
        const dialog = dom.window.document.getElementById(viewer.CHANGELOG_DIALOG_ID);
        assert(dialog && !dialog.hidden);
        assert(dialog.textContent.includes('Nova consulta rápida'));
        dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await new Promise((r) => setTimeout(r, 15));
      } finally {
        ctrl.dispose();
      }
    });
  }

  // 3) Technical patch without new editorial notes omits "O que há de novo" cleanly
  {
    const dom = new JSDOM(`<!doctype html><html><head>
      <meta name="geapa-release" content="rel000000001">
      <meta name="geapa-editorial-release" content="2026.12.02">
    </head><body data-boot="READY"><form><input id="draft" type="text" value=""></form></body></html>`, { url: 'https://portal-geapa.web.app/' });
    dom.window.document.getElementById('draft').value = 'Texto ativo';

    await withDomGlobals(dom, async () => {
      const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);
      const ctrl = updater.createPwaUpdateController({
        windowRef: dom.window,
        documentRef: dom.window.document,
        navigatorRef: { onLine: true },
        fetchImpl: async (url) => url.includes('release-version')
          ? { ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel000000004', editorialReleaseId: '2026.12.02' }; } }
          : { ok: true, async json() { return sampleChangelog; } },
        localStorageRef: createMemStorage(),
        sessionStorageRef: createMemStorage(),
        periodicIntervalMs: 0,
        onReload: () => {}
      });
      try {
        await new Promise((r) => setTimeout(r, 35));
        const banner = dom.window.document.getElementById(updater.UPDATE_BANNER_ID);
        assert.equal(banner.hidden, false);
        assert.equal(banner.querySelector('[data-pwa-whats-new]'), null);
      } finally {
        ctrl.dispose();
      }
    });
  }

  // 4) Real transition 2026.12.25.1 -> current public/changelog.json shows "O que há de novo" and full history
  {
    const realChangelog = JSON.parse(read('public/changelog.json'));
    const latestEntry = realChangelog.updates[0];
    const dom = new JSDOM(`<!doctype html><html><head>
      <meta name="geapa-release" content="rel20261225">
      <meta name="geapa-editorial-release" content="2026.12.25.1">
    </head><body data-boot="READY"><form><input id="draft" type="text" value=""></form></body></html>`, { url: 'https://portal-geapa.web.app/' });
    dom.window.document.getElementById('draft').value = 'Edição protegida';

    await withDomGlobals(dom, async () => {
      const updater = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/pwa-updater.mjs')).href);
      const viewer = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/changelog-viewer.mjs')).href);
      const ctrl = updater.createPwaUpdateController({
        windowRef: dom.window,
        documentRef: dom.window.document,
        navigatorRef: { onLine: true },
        fetchImpl: async (url) => url.includes('release-version')
          ? { ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel20261229', editorialReleaseId: realChangelog.currentEditorialId }; } }
          : { ok: true, async json() { return realChangelog; } },
        localStorageRef: createMemStorage(),
        sessionStorageRef: createMemStorage(),
        periodicIntervalMs: 0,
        onReload: () => {}
      });
      try {
        await new Promise((r) => setTimeout(r, 40));
        const banner = dom.window.document.getElementById(updater.UPDATE_BANNER_ID);
        assert.equal(banner.hidden, false);
        assert(banner.textContent.includes('O que há de novo'));
        assert(banner.textContent.includes(latestEntry.title));

        banner.querySelector('[data-pwa-open-changelog]').click();
        await new Promise((r) => setTimeout(r, 30));
        const dialog = dom.window.document.getElementById(viewer.CHANGELOG_DIALOG_ID);
        assert(dialog && !dialog.hidden);
        const entries = [...dialog.querySelectorAll('.geapa-changelog-entry')];
        assert.equal(entries.length, realChangelog.updates.length);
        assert.equal(entries[0].dataset.changelogId, latestEntry.id);
        const installedCard = entries.find((e) => e.dataset.changelogId === '2026.12.25.1');
        assert(installedCard && installedCard.textContent.includes('Versão instalada'));
        dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await new Promise((r) => setTimeout(r, 15));
      } finally {
        ctrl.dispose();
      }
    });
  }
});
