'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');
const { registerHooks } = require('node:module');

test('AUD-H03: DEV client fails closed without Apps Script ENDPOINT and CSP removes script.google.com', async () => {
  const devClient = fs.readFileSync(path.resolve('config/variants/dev/src/services/act-browser-client.mjs'), 'utf8');
  a(!devClient.includes('script.google.com/macros'), 'DEV act-browser-client must not contain Apps Script URL');
  for (const htmlFile of ['public/index.html', 'config/variants/dev/public/index.html']) {
    const html = fs.readFileSync(path.resolve(htmlFile), 'utf8');
    a(!html.includes('script.google.com') && !html.includes('script.googleusercontent.com'), htmlFile + ' CSP must not allow script.google.com');
  }
});

test('AUD-H01, AUD-M02, AUD-M10, AUD-L05: axis UI explicit rights, decoupled publish, filtered reorder button and dynamic basis minlength', async () => {
  const { renderAxes, renderPublishModal, renderAxisProposal } = await import(pathToFileURL(path.resolve('build/typescript/axis-directory.mjs')).href);
  // Decoupled publish / explicit === true rights checks
  a(!renderAxisProposal({ schemaVersion: 'axis-directory-v1', revision: 1, contentHash: 'a'.repeat(64), items: [], proposal: { id: 'p1', effectiveState: 'APPROVED', contentHash: 'a'.repeat(64), basis: 'B', deadline: Date.now() + 1000, electorate: { people: [{ personId: 'P1', name: 'A' }] }, votes: [] } }).includes('data-axis-enact'));
  a(!renderPublishModal({ schemaVersion: 'axis-directory-v1', revision: 1, contentHash: 'a'.repeat(64), items: [], draft: { id: 'd1', revision: 1, contentHash: 'a'.repeat(64), documentedUpdatedAt: '2026-11-26', items: [], changeType: 'EDITORIAL' } }).includes('<button class="primary-button" type="submit">'));

  // REVIEW_REQUIRED starts without minlength="10" blocking EDITORIAL, and uses geapa-record instead of geapa-record-card
  const modalHtml = renderPublishModal({
    schemaVersion: 'axis-directory-v1', revision: 1, contentHash: 'a'.repeat(64), items: [],
    rights: { canManage: false, canPublish: true, canPropose: true, canVote: false },
    draft: { id: 'd1', revision: 1, contentHash: 'a'.repeat(64), documentedUpdatedAt: '2026-11-26', items: [], changeType: 'REVIEW_REQUIRED' }
  });
  a(!modalHtml.includes('minlength="10"'));

  // Filtered list keeps move-down button enabled if totalCount > filtered length (AUD-L05) & uses geapa-record (AUD-M10)
  const item1 = { code: 'EIXO_01', order: 1, roman: 'I', name: 'Um', shortName: 'Um', formLabel: '1', summary: 'S', active: true, documentedUpdatedAt: '2026-11-26', examples: [], keywords: [], disciplines: [], guide: { scope: 'E', examples: [], keywords: [], disciplines: [] } };
  const axesHtml = renderAxes([item1], true, 3);
  a(axesHtml.includes('geapa-record '));
  a(!axesHtml.includes('geapa-record-card'));
  a(/data-axis-move-down="EIXO_01"[^>]*>↓/.test(axesHtml));
  a(!/data-axis-move-down="EIXO_01"[^>]*disabled/.test(axesHtml));

  // Decoupled [data-axis-publish-open] with canManage=false & canPublish=true + dynamic minlength toggle + aria-busy
  const dom = new JSDOM('<main id="placeholder-content"></main>', { url: 'https://synthetic.invalid', pretendToBeVisual: true }), { window } = dom;
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'HTMLSelectElement', 'FormData', 'CustomEvent', 'MutationObserver', 'requestAnimationFrame']) {
    globalThis[key] = key === 'window' ? window : window[key];
  }
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith('/assets/')) return { url: pathToFileURL(path.resolve('dist/dev', specifier.slice(1))).href, shortCircuit: true };
      return next(specifier, context);
    }
  });
  let route = 'admin-eixos-tematicos';
  let busySeen = false;
  window.PortalGeapaNavigation = { getRotaAtual: () => route };
  window.PortalGeapaApi = {
    apiGet: async () => ({
      ok: true,
      data: {
        schemaVersion: 'axis-directory-v1', revision: 1, contentHash: 'a'.repeat(64), validUntil: Date.now() + 60000, draftRevision: 1,
        rights: { canManage: false, canPublish: true, canPropose: false, canVote: false },
        history: [],
        draft: { changeType: 'EDITORIAL', contentHash: 'b'.repeat(64), items: [item1] },
        items: [item1]
      }
    }),
    apiPost: async () => {
      busySeen = document.querySelector('[data-axis-publish-form]')?.getAttribute('aria-busy') === 'true';
      return { ok: true };
    }
  };
  try {
    await import(pathToFileURL(path.resolve('dist/dev/assets/act-ui/axis-directory.mjs')).href);
    await new Promise(r => setImmediate(r));
    const pubBtn = document.querySelector('[data-axis-publish-open]');
    a.ok(pubBtn, 'canPublish:true without canManage must expose [data-axis-publish-open]');
    a.equal(pubBtn.hasAttribute('disabled'), false);
    pubBtn.click();
    const form = document.querySelector('[data-axis-publish-form]');
    a.ok(form);
    form.querySelector('textarea[name="basis"]').value = 'Ajuste';
    const postPromise = new Promise(r => setImmediate(r));
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await postPromise;
    a.equal(busySeen, true, 'submitAction must set aria-busy="true" while in flight');
    // Reset module state without leaving stale listeners
  } finally {
    route = 'login';
    document.dispatchEvent(new window.Event('portal:navigationchange'));
    hook.deregister();
    window.close();
  }
});

test('AUD-M09 & AUD-M13: public-admin-editor uses correct GEAPA name and publicDocuments.publicUrl allows external https without imageOnly restriction', async () => {
  const { defaultPageDraft } = await import(pathToFileURL(path.resolve('build/typescript/public-admin-editor.mjs')).href);
  const { parsePublicDocument } = await import(pathToFileURL(path.resolve('build/typescript/public-pages.mjs')).href);
  const gstaticHook = registerHooks({
    load(url, context, next) {
      if (url.startsWith('https://www.gstatic.com/')) {
        return { format: 'module', source: 'export class ReCaptchaEnterpriseProvider{};export const getApps=()=>[],initializeApp=()=>({}),initializeFirestore=()=>({}),getFirestore=()=>({}),doc=()=>({}),getDoc=async()=>({}),getDocFromServer=async()=>({}),collection=()=>({}),query=()=>({}),where=()=>({}),limit=()=>({}),getDocs=async()=>({docs:[]}),getDocsFromServer=async()=>({docs:[]}),initializeAppCheck=()=>({}),getToken=async()=>({token:"synthetic"});', shortCircuit: true };
      }
      return next(url, context);
    }
  });
  let normalizePublicDocument;
  try {
    ({ normalizePublicDocument } = await import(pathToFileURL(path.resolve('dist/prod/assets/act-command/public-pages.mjs')).href));
  } finally {
    gstaticHook.deregister();
  }
  a.equal(defaultPageDraft('about').subtitle, 'Grupo de Estudos e Apoio à Produção Agrícola da UFMT.');
  a.equal(defaultPageDraft('home').subtitle, 'Atividades, estudos e projetos em produção agrícola.');
  a(!/Agroecologia/i.test(defaultPageDraft('about').subtitle + defaultPageDraft('home').subtitle));

  const validDoc = {
    id: 'regimento-2026', schemaVersion: 'geapa-public-document-v1', published: true, sanitized: true,
    type: 'REGIMENTO', title: 'Regimento Interno', summary: 'Texto vigente', status: 'VIGENTE',
    year: 2026, publicUrl: 'https://drive.google.com/file/d/SYN_DOC/view', order: 1
  };
  a.equal(parsePublicDocument(validDoc).publicUrl, 'https://drive.google.com/file/d/SYN_DOC/view');
  a.equal(normalizePublicDocument(validDoc).publicUrl, 'https://drive.google.com/file/d/SYN_DOC/view');
  a.equal(parsePublicDocument({ ...validDoc, publicUrl: '#/sobre' }), null);
  a.equal(normalizePublicDocument({ ...validDoc, publicUrl: 'http://insecure.invalid/doc.pdf' }), null);
  a.equal(parsePublicDocument({ ...validDoc, publicUrl: 'javascript:alert(1)' }), null);
});

test('AUD-M03, AUD-M05, AUD-M11, AUD-L04: REVISION_CONFLICT cleanup, DATA_ENVIRONMENT, focus contrast and notification loading state', async () => {
  const actSessionSrc = fs.readFileSync(path.resolve('src/session/act-session.mjs'), 'utf8');
  a(actSessionSrc.includes("REVISION_CONFLICT:'"));
  a(actSessionSrc.includes("PILOT_LIMIT_REACHED:'"));
  a(actSessionSrc.includes("db?.app?.options?.projectId==='portal-geapa'?'PROD':db?.app?.options?.projectId==='geapa-convergencia-dev'?'DEV':'INVALID'"));
  const m = actSessionSrc.match(/DATA_ENVIRONMENT:(db\?\.app\?\.options\?\.projectId===[^,]+),READ_ONLY_MODE/);
  a.ok(m, 'DATA_ENVIRONMENT expression must be present in act-session.mjs');
  const evalDataEnv = new Function('db', 'return (' + m[1] + ');');
  a.equal(evalDataEnv({ app: { options: { projectId: 'portal-geapa' } } }), 'PROD');
  a.equal(evalDataEnv({ app: { options: { projectId: 'geapa-convergencia-dev' } } }), 'DEV');
  a.equal(evalDataEnv({ app: { options: { projectId: 'geapa-dev' } } }), 'INVALID');
  a.equal(evalDataEnv({ app: { options: { projectId: '' } } }), 'INVALID');
  a.equal(evalDataEnv({ app: { options: {} } }), 'INVALID');
  a.equal(evalDataEnv(null), 'INVALID');

  const { createInstitutionalEditor } = await import(pathToFileURL(path.resolve('build/typescript/institutional-editor-client.mjs')).href);
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const client = createInstitutionalEditor({
    storage,
    projectId: 'geapa-convergencia-dev',
    endpoint: 'https://synthetic.invalid',
    config: { projectId: 'geapa-convergencia-dev', endpoint: 'https://synthetic.invalid', siteKey: 'k' },
    mode: 'editorial',
    attest: async () => 'app-check',
    auth: { capture: () => ({ uid: 'U1', generation: 1 }), token: async () => 'id-token', assert() {}, assertIdentity() {} },
    fetchImpl: async (_url, opts) => {
      const { action } = JSON.parse(opts.body);
      if (action === 'editorialPreview') return new Response(JSON.stringify({ result: { request: { operationId: 'a'.repeat(32), digest: 'b'.repeat(64), input: {}, documentHash: 'c'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000 } } }), { status: 200 });
      if (action === 'editorialExecute') return new Response(JSON.stringify({ error: { code: 'REVISION_CONFLICT' } }), { status: 409 });
      if (action === 'editorialStatus') return new Response(JSON.stringify({ result: { state: 'NOT_ADMITTED' } }), { status: 200 });
      throw Error('UNEXPECTED_' + action);
    }
  });
  await a.rejects(client.run('execute', { operationId: 'a'.repeat(32), digest: 'b'.repeat(64), input: {}, documentHash: 'c'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000 }), /REVISION_CONFLICT/);
  a.equal([...store.keys()].filter(k => k.startsWith('geapa.editorial.pending.v1.')).length, 0, 'NOT_ADMITTED after 409 must clear pending storage key');

  const css = fs.readFileSync(path.resolve('src/styles/design-system.css'), 'utf8');
  a(css.includes('.notifications-toggle:hover,') && css.includes('.notifications-toggle:focus-visible') && css.includes('var(--geapa-focus-ring-color)'));
  a(css.includes('#personal-toggle:focus-visible') && css.includes('.portal-sidebar :is(button, a, summary):focus-visible') && css.includes('var(--geapa-focus-ring-on-dark)'));
  a(css.includes('.geapa-axis-admin-toolbar') && css.includes('.geapa-axis-admin-actions') && css.includes('.geapa-axis-card--inactive'));

  // AUD-L04: notifications bell sets aria-busy and loading copy before initial refresh resolves
  const nDom = new JSDOM('<div id="notifications-menu" hidden><button id="notifications-toggle"><span id="notifications-badge" hidden>0</span></button><div id="notifications-panel" hidden><div class="notifications-header"><button id="notifications-mark-all" disabled>Marcar todas</button></div><div id="notifications-list"></div></div></div>', { url: 'http://localhost' });
  const prevWin = globalThis.window, prevDoc = globalThis.document;
  globalThis.window = nDom.window; globalThis.document = nDom.window.document;
  try {
    const { setupNotificationsBell } = await import(pathToFileURL(path.resolve('dist/prod/assets/act-ui/notifications-bell.mjs')).href);
    const ctx = { authenticated: true, accessPending: false, act: { available: true }, identityScope: 'p:U1:1' };
    nDom.window.PortalDevContext = ctx;
    let resolveGet;
    const api = { apiGet: () => new Promise(r => { resolveGet = r; }), apiPost: async () => ({ ok: true }) };
    const bell = setupNotificationsBell({ context: () => ctx, api });
    const list = nDom.window.document.getElementById('notifications-list');
    document.dispatchEvent(new nDom.window.Event('portal:act-context-ready'));
    a.equal(list.getAttribute('aria-busy'), 'true');
    a.match(list.textContent, /Carregando notificações/);
    resolveGet({ ok: true, data: { schemaVersion: 'member-notification-view-v1', revision: 1, unreadCount: 0, items: [] } });
    await new Promise(r => setImmediate(r));
    a.equal(list.hasAttribute('aria-busy'), false);
    a.match(list.textContent, /Nenhuma notificação no momento/);
    void bell;
  } finally {
    globalThis.window = prevWin; globalThis.document = prevDoc; nDom.window.close();
  }
});

test('PILOT_RESOURCE_DENIED preserves its explicit code in sanitized() across PROD/DEV and has clear act-session message', async () => {
  const { sanitized: prodSanitized } = await import(pathToFileURL(path.resolve('dist/prod/assets/act-command/admission-transport.mjs')).href);
  const { sanitized: devSanitized } = await import(pathToFileURL(path.resolve('dist/dev/assets/act-command/admission-transport.mjs')).href);
  for (const fn of [prodSanitized, devSanitized]) {
    a.equal(fn({ code: 'PILOT_RESOURCE_DENIED' }).code, 'PILOT_RESOURCE_DENIED');
    a.equal(fn({ code: 'PILOT_LIMIT_REACHED' }).code, 'PILOT_LIMIT_REACHED');
    a.equal(fn({ code: 'FORBIDDEN' }).code, 'FORBIDDEN');
    a.equal(fn({ code: 'UNKNOWN_X' }).code, 'COMMAND_RECONCILIATION_REQUIRED');
  }
  const actSessionSrc = fs.readFileSync(path.resolve('src/session/act-session.mjs'), 'utf8');
  a(actSessionSrc.includes("PILOT_RESOURCE_DENIED:'"));
});
