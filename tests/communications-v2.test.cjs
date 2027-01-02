'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('CAMP-10 Portal: both DEV and PROD builds include communications assets and keep changelog.json clean', () => {
  for (const env of ['dev', 'prod']) {
    const html = fs.readFileSync(path.join(root, 'dist', env, 'index.html'), 'utf8');
    assert.ok(html.includes('/assets/act-ui/communications.mjs'), `${env} index.html must load communications.mjs`);
    assert.ok(html.includes('/assets/act-ui/communications.css'), `${env} index.html must load communications.css`);
    assert.ok(fs.existsSync(path.join(root, 'dist', env, 'assets/act-ui/communications-client.mjs')));
  }
  const pending = JSON.parse(fs.readFileSync(path.join(root, 'docs/editorial/pending-release-notes.json'), 'utf8'));
  const note = pending.pending.find((x) => x.id === 'pending-central-comunicacoes-v2');
  assert.ok(note, 'pending-central-comunicacoes-v2 must exist');
  assert.equal(note.status, 'GATED_BY_CONTROL');
  const changelog = JSON.parse(fs.readFileSync(path.join(root, 'public/changelog.json'), 'utf8'));
  assert.ok(!JSON.stringify(changelog).includes('Central de Comunicações Institucionais'), 'public/changelog.json must not announce gated feature');
});

test('CAMP-10 Portal: navigation route admin-comunicacoes honors Core hint and alias admin/comunicacao', () => {
  const src = fs.readFileSync(path.join(root, 'src/session/navigation.mjs'), 'utf8');
  assert.ok(src.includes("rota('admin-comunicacoes', 'Comunicações', 'admin/comunicacoes'"));
  assert.ok(src.includes("'admin/comunicacao': 'admin-comunicacoes'"));
  assert.ok(src.includes("hints.routes?.['admin-comunicacoes']===true"));
});

test('CAMP-10 Portal: email preview iframe uses strict sandbox & CSP with zero external requests', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>');
  global.document = dom.window.document;
  global.window = dom.window;
  global.HTMLElement = dom.window.HTMLElement;
  const mod = await import('file://' + path.join(root, 'build/typescript/communications.mjs').replace(/\\/g, '/'));
  const host = dom.window.document.getElementById('host');
  mod.renderEmailPreviewIframe(host, '<p>Teste seguro</p>');
  const iframe = host.querySelector('iframe');
  assert.ok(iframe);
  assert.equal(iframe.getAttribute('sandbox'), '');
  assert.equal(iframe.getAttribute('referrerpolicy'), 'no-referrer');
  assert.ok(iframe.getAttribute('srcdoc').includes("default-src 'none'"));
});

test('CAMP-10 Portal cross-repo: Diretor de Comunicação end-to-end composer -> preview -> dialog -> send -> Core DRY_RUN receipt', { skip: process.env.GEAPA_COMMUNICATIONS_CROSS_TEST !== '1' }, async () => {
  process.env.GEAPA_RUNTIME ||= 'EMULATOR';
  process.env.GEAPA_PILOT_MODE ||= 'SHARED_DEV';
  process.env.GCLOUD_PROJECT ||= 'demo-geapa-functions-local';
  process.env.FUNCTIONS_EMULATOR ||= 'true';
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8187';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9197';
  const coreFixturePath = process.env.GEAPA_CORE_DIR
    ? path.join(path.resolve(process.env.GEAPA_CORE_DIR), 'test/fixtures/communications-camp10.cjs')
    : path.resolve(root, '../geapa-core-camp10-integrado/backend/functions-node/test/fixtures/communications-camp10.cjs');
  const { createCamp10Fixture } = require(coreFixturePath);
  const f = createCamp10Fixture();
  const capturedWelcomePayloads = [];

  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1:4288/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.Element = dom.window.Element;
  global.HTMLButtonElement = dom.window.HTMLButtonElement;
  global.HTMLInputElement = dom.window.HTMLInputElement;
  global.HTMLSelectElement = dom.window.HTMLSelectElement;
  global.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
  global.HTMLFormElement = dom.window.HTMLFormElement;
  global.Event = dom.window.Event;
  global.CustomEvent = dom.window.CustomEvent;

  const { installDialogRuntime } = await import('file://' + path.join(root, 'build/typescript/ds-dialogs.mjs').replace(/\\/g, '/'));
  installDialogRuntime();

  const mod = await import('file://' + path.join(root, 'build/typescript/communications.mjs').replace(/\\/g, '/'));
  const host = Object.assign(dom.window, {
    PortalGeapaApi: {
      apiGet: async (route, req) => {
        if (route !== '/admin/comunicacoes') throw Error('BAD_ROUTE');
        if (req.action === 'RULE_PREVIEW' && req.id === 'ENROLLMENT_COMPLETED') capturedWelcomePayloads.push(req.input);
        return { ok: true, data: await f.queryAs('UID_DIR_COM', req) };
      },
      apiPost: async (route, req) => {
        if (route !== '/admin/comunicacoes/executar') throw Error('BAD_ROUTE');
        if (req.action === 'SAVE_RULE' && req.id === 'ENROLLMENT_COMPLETED') capturedWelcomePayloads.push(req.input);
        return { ok: true, data: await f.cmdAs('UID_DIR_COM', req) };
      }
    }
  });

  const panel = dom.window.document.getElementById('root');
  const dispose = mod.mountCommunications(panel, host);
  await new Promise((r) => setTimeout(r, 120));

  assert.ok(panel.textContent.includes('Comunicados'));
  assert.ok(panel.textContent.includes('Comunicações automáticas'));

  // Fill title & body, click preview
  panel.querySelector('input[name="title"]').value = 'Dia de Campo Integrado';
  panel.querySelector('textarea[name="body"]').value = 'Convite sintético de integração Core-Portal.';
  panel.querySelector('button[data-action="preview"]').click();
  await new Promise((r) => setTimeout(r, 150));

  assert.ok(panel.textContent.includes('Prévia dupla'));
  assert.ok(panel.querySelector('iframe[sandbox=""]'));

  // Switch to automatic tab and verify truthful 36-key catalog + locked ENROLLMENT_COMPLETED template
  panel.querySelector('button[data-tab="RULES"]').click();
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(panel.textContent.includes('Catálogo real das 36 chaves de notificação'));
  assert.ok(panel.textContent.includes('ENROLLMENT_COMPLETED'));
  assert.equal(panel.querySelector('[data-welcome-form] select[name="template"]'), null, 'ENROLLMENT_COMPLETED template must be locked read-only');
  assert.ok(panel.querySelector('[data-welcome-form] input[readonly]'), 'ENROLLMENT_COMPLETED template must render read-only');
  panel.querySelector('button[data-action="previewWelcome"]').click();
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(capturedWelcomePayloads.length, 1);
  assert.deepEqual(Object.keys(capturedWelcomePayloads[0]).sort(), ['complementaryGuidance', 'greeting'], 'Welcome payload must omit template');

  // Switch back, preview & test accessible Escape dismissal on confirmation dialog
  panel.querySelector('button[data-tab="ANNOUNCE"]').click();
  await new Promise((r) => setTimeout(r, 50));
  panel.querySelector('button[data-action="preview"]').click();
  await new Promise((r) => setTimeout(r, 120));
  panel.querySelector('button[data-action="sendNow"]').click();
  await new Promise((r) => setTimeout(r, 100));
  const dlg = dom.window.document.querySelector('[role="alertdialog"]');
  assert.ok(dlg, 'Accessible DS V2 alertdialog must open instead of window.confirm');
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(dom.window.document.querySelector('[role="alertdialog"]'), null, 'Escape must dismiss dialog');

  // Dispose wipes sensitive DOM
  dispose();
  assert.equal(panel.innerHTML, '');
});

test('CAMP-10 Portal: COM_NEWS_PREP maps to COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED keeping COM_PUBLIC_DRAFT separate', () => {
  for (const rel of ['src/components/board-procedures.mts', 'src/components/board-competencies.mts']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /id:'COM_NEWS_PREP'[^}]*capability:'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'/);
    assert.match(src, /id:'COM_PUBLIC_DRAFT'[^}]*capability:'PUBLIC_CONTENT_DRAFT_EDIT'/);
    assert.match(src, /EXPLICIT_RESOURCE_CAPS=new Set\(\[[^\]]*'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'/);
  }
});

test('CAMP-10 Portal Codex fixes: confirmAdministrative fires inside onClick without aria-busy block, and dirty advisor edits save before return', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/communications.mts'), 'utf8');
  assert.match(src, /async function confirmWithDialog\([\s\S]*root\.removeAttribute\('aria-busy'\);[\s\S]*await confirmAdministrative\(opts\);[\s\S]*if \(busy\) root\.setAttribute\('aria-busy', 'true'\);/, 'confirmWithDialog must clear aria-busy before opening alertdialog');
  assert.equal((src.match(/await confirmWithDialog\(/g) || []).length, 2, 'sendNow/schedule and cancel must use confirmWithDialog');
  assert.equal(src.includes('await confirmAdministrative('), true);
  assert.equal((src.match(/await confirmAdministrative\(/g) || []).length, 1, 'Only confirmWithDialog should call confirmAdministrative directly');
  assert.match(src, /const isDirty =[\s\S]*action: 'EDIT_ASSIGNED_DRAFT'[\s\S]*expectedRevision = saved\.revision;[\s\S]*action: 'RETURN_ASSIGNED_DRAFT', id: active\.id, expectedRevision/, 'returnAdvisorDraft must save dirty form edits and pass resulting revision to RETURN_ASSIGNED_DRAFT');
});

test('CAMP-10 Portal cross-repo Codex fix: clicking Confirmar envio inside real ds-dialogs alertdialog completes SEND', { skip: process.env.GEAPA_COMMUNICATIONS_CROSS_TEST !== '1' }, async () => {
  process.env.GEAPA_RUNTIME ||= 'EMULATOR';
  process.env.GEAPA_PILOT_MODE ||= 'SHARED_DEV';
  process.env.GCLOUD_PROJECT ||= 'demo-geapa-functions-local';
  process.env.FUNCTIONS_EMULATOR ||= 'true';
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8187';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9197';
  const coreFixturePath = process.env.GEAPA_CORE_DIR
    ? path.join(path.resolve(process.env.GEAPA_CORE_DIR), 'test/fixtures/communications-camp10.cjs')
    : path.resolve(root, '../geapa-core-camp10-integrado/backend/functions-node/test/fixtures/communications-camp10.cjs');
  const { createCamp10Fixture } = require(coreFixturePath);
  const f = createCamp10Fixture();
  const sentActions = [];

  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1:4289/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.Element = dom.window.Element;
  global.HTMLButtonElement = dom.window.HTMLButtonElement;
  global.HTMLInputElement = dom.window.HTMLInputElement;
  global.HTMLSelectElement = dom.window.HTMLSelectElement;
  global.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
  global.HTMLFormElement = dom.window.HTMLFormElement;
  global.Event = dom.window.Event;
  global.CustomEvent = dom.window.CustomEvent;

  const { installDialogRuntime } = await import('file://' + path.join(root, 'build/typescript/ds-dialogs.mjs').replace(/\\/g, '/'));
  installDialogRuntime();
  const mod = await import('file://' + path.join(root, 'build/typescript/communications.mjs').replace(/\\/g, '/'));
  const host = Object.assign(dom.window, {
    PortalGeapaApi: {
      apiGet: async (_route, req) => ({ ok: true, data: await f.queryAs('UID_DIR_COM', req) }),
      apiPost: async (_route, req) => {
        sentActions.push(req.action);
        return { ok: true, data: await f.cmdAs('UID_DIR_COM', req) };
      }
    }
  });
  const panel = dom.window.document.getElementById('root');
  const dispose = mod.mountCommunications(panel, host);
  await new Promise((r) => setTimeout(r, 120));
  panel.querySelector('input[name="title"]').value = 'Envio Real Confirmado';
  panel.querySelector('textarea[name="body"]').value = 'Confirmacao atraves do dialogo DS V2 sem bloqueio de aria-busy.';
  panel.querySelector('button[data-action="preview"]').click();
  await new Promise((r) => setTimeout(r, 150));
  panel.querySelector('button[data-action="sendNow"]').click();
  await new Promise((r) => setTimeout(r, 120));
  const dlg = dom.window.document.querySelector('[role="alertdialog"]');
  assert.ok(dlg, 'Confirmation dialog must open');
  assert.notEqual(panel.getAttribute('aria-busy'), 'true', 'Parent aria-busy must be cleared while dialog awaits confirmation');
  const confirmBtn = [...dlg.querySelectorAll('button')].find((b) => b.textContent.includes('Confirmar envio'));
  assert.ok(confirmBtn, 'Confirm button must exist');
  confirmBtn.click();
  await new Promise((r) => setTimeout(r, 250));
  assert.deepEqual(sentActions, ['SEND'], 'Clicking Confirmar envio must actually execute SEND');
  dispose();
});

test('CAMP-10 Portal: director delegation panel supports ASSIGN_DRAFT, UNASSIGN_DRAFT, human names, and return context from Perfis e permissoes', () => {
  const commSrc = fs.readFileSync(path.join(root, 'src/components/communications.mts'), 'utf8');
  const accessSrc = fs.readFileSync(path.join(root, 'src/components/access-catalog.mts'), 'utf8');
  assert.match(commSrc, /data-comm-delegation-panel/);
  assert.match(commSrc, /data-action="assignDraft"/);
  assert.match(commSrc, /data-action="unassignDraft"/);
  assert.match(commSrc, /data-action="grantDraftPermission"/);
  assert.match(commSrc, /data-action="manageDraftPermissions"/);
  assert.match(commSrc, /action: 'DRAFT_DELEGATES'/);
  assert.match(commSrc, /const orig = active\.content \|\| active\.input\?\.content;/, 'Dirty advisor comparison must check sanitized active.content first');
  assert.match(commSrc, /returnHash: '\/admin\/comunicacoes'/);
  assert.match(accessSrc, /data-access-return=/);
  assert.match(accessSrc, /opts\.selectedResourcePath && r\.resource === opts\.selectedResourcePath/);
});

test('CAMP-10 Portal: proactive OPEN session renewal guards clock skew, preserves composer draft, and fails closed on revocation', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>');
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.Element = dom.window.Element;
  global.HTMLButtonElement = dom.window.HTMLButtonElement;
  global.HTMLInputElement = dom.window.HTMLInputElement;
  global.HTMLSelectElement = dom.window.HTMLSelectElement;
  global.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
  global.HTMLFormElement = dom.window.HTMLFormElement;
  global.Event = dom.window.Event;
  global.CustomEvent = dom.window.CustomEvent;

  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  let nextId = 1;
  globalThis.setTimeout = (fn, ms) => {
    const id = nextId++;
    scheduled.push({ id, fn, ms, cleared: false });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    const hit = scheduled.find((t) => t.id === id);
    if (hit) hit.cleared = true;
  };

  try {
    const mod = await import('file://' + path.join(root, 'build/typescript/communications.mjs').replace(/\\/g, '/'));
    let openCalls = 0;
    let revokeNext = false;
    const makeOpen = (validUntil) => ({
      roles: ['COMUNICACAO_DIRETOR'],
      capabilities: { canManage: true, canTechRead: false, canInstRead: false, canDelegatedDraft: false },
      categories: [{ key: 'ACADEMIC_EVENTS', label: 'Eventos acadêmicos' }],
      audiences: [{ key: 'ALL_ACTIVE_MEMBERS', label: 'Todos os membros ativos' }],
      templates: ['GEAPA_CLASSICO'],
      channelCatalog: [],
      semanticTokens: [],
      identityProvider: { source: 'institutionalIdentity/current', revision: 1, contract: 'institutional-identity-v1' },
      rulesCatalog: [],
      mode: 'DRY_RUN',
      delegatedGrantsEnabled: false,
      controlRevision: 1,
      validUntil
    });
    const host = Object.assign(dom.window, {
      PortalGeapaApi: {
        apiGet: async (_route, req) => {
          if (req.action === 'OPEN') {
            openCalls++;
            if (revokeNext) return { ok: false, errorCode: 'ACCESS_REVOKED', message: 'Revogado.' };
            // Simulate slight client clock skew on first OPEN (only 2s ahead) and normal 60s thereafter.
            return { ok: true, data: makeOpen(openCalls === 1 ? Date.now() + 2000 : Date.now() + 60000) };
          }
          return { ok: true, data: { items: [], next: null } };
        },
        apiPost: async () => ({ ok: true, data: {} })
      }
    });
    const panel = dom.window.document.getElementById('root');
    const dispose = mod.mountCommunications(panel, host);
    // Flush microtasks for initial refreshAll
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(openCalls, 1);

    const activeTimers = () => scheduled.filter((t) => !t.cleared);
    const firstRenew = activeTimers().find((t) => t.ms >= 5000 && t.ms <= 30000);
    const firstExpiry = activeTimers().find((t) => t.ms >= 40000 && t.ms <= 60000);
    assert.ok(firstRenew, 'Clock-skewed OPEN must schedule bounded proactive renewal');
    assert.ok(firstExpiry, 'Clock-skewed OPEN must guard against immediate teardown with bounded expiry');

    // Type draft into composer and trigger proactive renewal
    const titleInput = panel.querySelector('input[name="title"]');
    assert.ok(titleInput, 'Composer must stay mounted');
    titleInput.value = 'Rascunho preservado';
    firstRenew.fn();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(openCalls, 2);
    assert.equal(panel.querySelector('input[name="title"]').value, 'Rascunho preservado', 'Silent renewal must preserve composer draft');

    // Trigger revocation on next renewal -> must fail closed immediately
    revokeNext = true;
    const secondRenew = activeTimers().find((t) => t.id !== firstRenew.id && t.ms >= 5000 && t.ms <= 30000);
    assert.ok(secondRenew, 'Renewed OPEN must reschedule next renewal');
    secondRenew.fn();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(openCalls, 3);
    assert.ok(panel.textContent.includes('encerrado ou revogado'), 'Revoked renewal must dispose UI immediately');
    assert.equal(panel.querySelector('input[name="title"]'), null, 'Sensitive composer DOM must be cleared on revocation');
    dispose();
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }
});
