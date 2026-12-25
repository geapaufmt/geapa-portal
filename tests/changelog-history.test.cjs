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

test('public/changelog.json keeps canonical entries descending without invented history or sensitive data', () => {
  const raw = JSON.parse(read('public/changelog.json'));
  assert.equal(raw.schemaVersion, 1);
  assert.equal(raw.currentEditorialId, '2026.12.25.1');
  assert.equal(raw.updates.length, 18);

  const minutesV2Release = raw.updates[0];
  assert.equal(minutesV2Release.id, '2026.12.25.1');
  assert.equal(minutesV2Release.releaseRef, '2026.12.25.1');
  assert.equal(minutesV2Release.publishedDate, '2026-12-25');
  assert.equal(minutesV2Release.categories.design.items.length, 2);
  assert.equal(minutesV2Release.categories.functional.items.length, 3);
  assert.equal(minutesV2Release.categories.technical.items.length, 1);

  const minutesRelease = raw.updates[1];
  assert.equal(minutesRelease.id, '2026.12.19.1');
  assert.equal(minutesRelease.releaseRef, '2026.12.19.1');
  assert.equal(minutesRelease.publishedDate, '2026-12-19');
  assert.equal(minutesRelease.title, 'Gestão simplificada de atas, anexos e links do Google Drive');
  assert.equal(minutesRelease.categories.design.items.length, 2);
  assert.equal(minutesRelease.categories.functional.items.length, 2);
  assert.equal(minutesRelease.categories.technical.items.length, 1);

  const settingsRelease = raw.updates[2];
  assert.equal(settingsRelease.id, '2026.12.18.1');
  assert.equal(settingsRelease.releaseRef, '2026.12.18.1');
  assert.equal(settingsRelease.publishedDate, '2026-12-18');
  assert.equal(settingsRelease.title, 'Configurações e novo modo escuro no Portal GEAPA');
  assert.equal(settingsRelease.categories.design.items.length, 1);
  assert.equal(settingsRelease.categories.functional.items.length, 1);

  const closure3abRelease = raw.updates[3];
  assert.equal(closure3abRelease.id, '2026.12.15.1');
  assert.equal(closure3abRelease.releaseRef, '2026.12.15.1');
  assert.equal(closure3abRelease.publishedDate, '2026-12-15');

  const closure2bcdRelease = raw.updates[4];
  assert.equal(closure2bcdRelease.id, '2026.12.14.1');
  assert.equal(closure2bcdRelease.releaseRef, '2026.12.14.1');
  assert.equal(closure2bcdRelease.publishedDate, '2026-12-14');

  const dirFixRelease = raw.updates[5];
  assert.equal(dirFixRelease.id, '2026.12.12.1');
  assert.equal(dirFixRelease.releaseRef, '2026.12.12.1');
  assert.equal(dirFixRelease.publishedDate, '2026-12-12');

  const peopleGovRelease = raw.updates[6];
  assert.equal(peopleGovRelease.id, '2026.12.11.1');
  assert.equal(peopleGovRelease.releaseRef, '2026.12.11.1');
  assert.equal(peopleGovRelease.publishedDate, '2026-12-11');

  const estabilizacaoRelease = raw.updates[7];
  assert.equal(estabilizacaoRelease.id, '2026.12.09.2');
  assert.equal(estabilizacaoRelease.releaseRef, '2026.12.09.2');
  assert.equal(estabilizacaoRelease.publishedDate, '2026-12-09');

  const consolidacaoRelease = raw.updates[8];
  assert.equal(consolidacaoRelease.id, '2026.12.09.1');
  assert.equal(consolidacaoRelease.releaseRef, '2026.12.09.1');
  assert.equal(consolidacaoRelease.publishedDate, '2026-12-09');

  const onda1rRelease = raw.updates[9];
  assert.equal(onda1rRelease.id, '2026.12.07.2');
  assert.equal(onda1rRelease.releaseRef, '2026.12.07.2');
  assert.equal(onda1rRelease.publishedDate, '2026-12-07');

  const onda0rRelease = raw.updates[10];
  assert.equal(onda0rRelease.id, '2026.12.07.1');
  assert.equal(onda0rRelease.releaseRef, '2026.12.07.1');
  assert.equal(onda0rRelease.publishedDate, '2026-12-07');

  const regularizeHotfixRelease = raw.updates[11];
  assert.equal(regularizeHotfixRelease.id, '2026.12.06.4');
  assert.equal(regularizeHotfixRelease.releaseRef, '2026.12.06.4');
  assert.equal(regularizeHotfixRelease.publishedDate, '2026-12-06');

  const onda1Release = raw.updates[12];
  assert.equal(onda1Release.id, '2026.12.06.2');
  assert.equal(onda1Release.releaseRef, '2026.12.06.2');
  assert.equal(onda1Release.publishedDate, '2026-12-06');

  const mediaRelease = raw.updates[13];
  assert.equal(mediaRelease.id, '2026.12.06.1');
  assert.equal(mediaRelease.releaseRef, '2026.12.06.1');
  assert.equal(mediaRelease.publishedDate, '2026-12-06');

  const rhRelease = raw.updates[14];
  assert.equal(rhRelease.id, '2026.12.05.1');
  assert.equal(rhRelease.releaseRef, '2026.12.05.1');
  assert.equal(rhRelease.publishedDate, '2026-12-05');

  const actRelease = raw.updates[15];
  assert.equal(actRelease.id, '2026.12.04.1');
  assert.equal(actRelease.releaseRef, '2026.12.04.1');
  assert.equal(actRelease.publishedDate, '2026-12-04');
  assert.equal(actRelease.title, 'Gestão de atividades mais simples e flexível');

  const latest = raw.updates[16];
  assert.equal(latest.id, '2026.12.02.1');
  assert.equal(latest.releaseRef, '2026.12.02.1');
  assert.equal(latest.publishedDate, '2026-12-02');
  assert.equal(latest.title, 'Aprimoramento da gestão e regularização de apresentações');

  const entry = raw.updates[17];
  assert.equal(entry.id, '2026.12.02');
  assert.equal(entry.releaseRef, '2026.12.02');
  assert.equal(entry.publishedDate, '2026-12-02');
  assert.equal(entry.title, 'Modernização do Portal GEAPA');
  assert.equal(entry.categories.design.items.length, 7);
  assert.equal(entry.categories.functional.items.length, 5);
  assert.equal(entry.categories.technical.items.length, 5);

  const rawText = read('public/changelog.json');
  assert(!/apiKey|Bearer|@gmail\.com|@ufmt|geapacommand|firestore/i.test(rawText));
});

test('Build emits /changelog.json, editorialReleaseId metadata and keeps SW static cache HTML/changelog free', () => {
  for (const env of ['dev', 'prod']) {
    const versionMeta = JSON.parse(read(`dist/${env}/release-version.json`));
    assert.equal(versionMeta.editorialReleaseId, '2026.12.25.1');

    const builtChangelog = JSON.parse(read(`dist/${env}/changelog.json`));
    assert.equal(builtChangelog.currentEditorialId, '2026.12.25.1');
    assert(fs.existsSync(path.join(ROOT, 'dist', env, 'assets/act-ui/changelog-viewer.mjs')));

    for (const htmlRel of [`dist/${env}/index.html`, `dist/${env}/membros.html`]) {
      const html = read(htmlRel);
      assert(html.includes('<meta name="geapa-editorial-release" content="2026.12.25.1">'), `${htmlRel} missing editorial meta`);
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
});
