'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function makeDom() {
  const dom = new JSDOM('<!doctype html><html><body><main id="public-admin-content"></main></body></html>', {
    url: 'https://geapa-convergencia-dev.web.app/'
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    HTMLButtonElement: dom.window.HTMLButtonElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    localStorage: dom.window.localStorage,
    CustomEvent: dom.window.CustomEvent,
    Event: dom.window.Event
  });
  dom.window.PortalGeapaNavigation = { getRotaAtual: () => 'admin-conteudo-publico' };
  dom.window.PortalDevContext = {
    authenticated: true,
    identityScope: 'UID_ASS_COM',
    act: { available: true, navigation: { validUntil: Date.now() + 60000, routes: { 'admin-conteudo-publico': true } } }
  };
  return dom;
}

test('delegated advisor with assignedPageIds=["about"] auto-selects about, hides home/timeline/publish, and filters history', async () => {
  makeDom();
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../build/typescript/public-admin-editor.mjs')).href);
  mod.resetEditorialStateForTest();
  mod.acceptEditorialViewForTest({
    schemaVersion: 'editorial-admin-view-v1',
    controlRevision: 1,
    epoch: 1,
    canManagePages: true,
    canManageTimeline: false,
    canPublishPages: false,
    canApproveDrafts: false,
    delegatedAdvisorOnly: true,
    requireDraftApprovalForDelegated: true,
    assignedPageIds: ['about'],
    pages: {
      about: {
        schemaVersion: 'canonical-editorial-page-v1',
        id: 'about',
        revision: 2,
        draftRevision: 2,
        publishedRevision: 1,
        hasDraft: true,
        published: true,
        draft: { title: 'Sobre atribuído', subtitle: 'Subtítulo', sections: [{ id: 's1', type: 'TEXT', title: 'B1', subtitle: '', text: 'Texto', imageUrl: '', buttonText: '', buttonUrl: '', order: 1, published: true }] },
        publishedSnapshot: null,
        updatedAt: Date.now(),
        updatedByPersonId: 'PES_ASS'
      }
    },
    timeline: { revision: 0, items: [] },
    history: {
      home: [{ operationId: 'a'.repeat(32), action: 'PAGE_SAVE_DRAFT', targetId: 'home', revisionBefore: 0, revisionAfter: 1, actorPersonId: 'PES_DIR', actorUid: 'UID_DIR', at: Date.now(), summary: 'Home', snapshotHash: 'a'.repeat(64) }],
      about: [{ operationId: 'b'.repeat(32), action: 'PAGE_SAVE_DRAFT', targetId: 'about', revisionBefore: 1, revisionAfter: 2, actorPersonId: 'PES_ASS', actorUid: 'UID_ASS', at: Date.now(), summary: 'About', snapshotHash: 'b'.repeat(64) }],
      timeline: []
    },
    validUntil: Date.now() + 60000
  });

  const snap = mod.getEditorialDraftSnapshotForTest();
  a.equal(snap.tab, 'about');
  a.equal(snap.pageDraft?.title, 'Sobre atribuído');

  const html = mod.renderEditorialShell();
  a.match(html, /data-editor-tab="about"[^>]*aria-current="page"/);
  a.equal(html.includes('data-editor-tab="home"'), false);
  a.equal(html.includes('data-editor-tab="timeline"'), false);
  a.equal(html.includes('data-editor-action="publish"'), false);
  a.equal(html.includes('data-editor-action="unpublish"'), false);
  a.equal(html.includes('data-editor-action="approve-draft"'), false);

  mod.setEditorialTabForTest('history');
  const histHtml = mod.renderEditorialShell();
  a.equal(histHtml.includes('Página Sobre o GEAPA'), true);
  a.equal(histHtml.includes('Página Início'), false);
  a.equal(histHtml.includes('Linha do Tempo (História)'), false);
});

test('director with assignedPageIds=["home","about"] and timeline preserves all tabs and publish actions', async () => {
  makeDom();
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../build/typescript/public-admin-editor.mjs')).href);
  mod.resetEditorialStateForTest();
  mod.acceptEditorialViewForTest({
    schemaVersion: 'editorial-admin-view-v1',
    controlRevision: 1,
    epoch: 1,
    canManagePages: true,
    canManageTimeline: true,
    canPublishPages: true,
    canApproveDrafts: true,
    delegatedAdvisorOnly: false,
    assignedPageIds: ['home', 'about'],
    pages: {
      home: {
        schemaVersion: 'canonical-editorial-page-v1',
        id: 'home', revision: 1, draftRevision: 1, publishedRevision: 0, hasDraft: true, published: false,
        draft: { title: 'Início', subtitle: '', sections: [] }, publishedSnapshot: null, updatedAt: Date.now(), updatedByPersonId: 'PES_DIR'
      },
      about: {
        schemaVersion: 'canonical-editorial-page-v1',
        id: 'about', revision: 1, draftRevision: 1, publishedRevision: 0, hasDraft: true, published: false,
        draft: { title: 'Sobre', subtitle: '', sections: [] }, publishedSnapshot: null, updatedAt: Date.now(), updatedByPersonId: 'PES_DIR'
      }
    },
    timeline: { revision: 1, items: [] },
    history: { home: [], about: [], timeline: [] },
    validUntil: Date.now() + 60000
  });

  const html = mod.renderEditorialShell();
  a.equal(html.includes('data-editor-tab="home"'), true);
  a.equal(html.includes('data-editor-tab="about"'), true);
  a.equal(html.includes('data-editor-tab="timeline"'), true);
  a.equal(html.includes('data-editor-action="publish"'), true);
});
