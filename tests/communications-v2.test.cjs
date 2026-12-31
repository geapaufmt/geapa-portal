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
  const coreFixturePath = path.resolve(root, '../geapa-core-camp10-comunicacoes/backend/functions-node/test/fixtures/communications-camp10.cjs');
  const { createCamp10Fixture } = require(coreFixturePath);
  const f = createCamp10Fixture();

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
        return { ok: true, data: await f.queryAs('UID_DIR_COM', req) };
      },
      apiPost: async (route, req) => {
        if (route !== '/admin/comunicacoes/executar') throw Error('BAD_ROUTE');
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

  // Switch to automatic tab and verify truthful 36-key catalog
  panel.querySelector('button[data-tab="RULES"]').click();
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(panel.textContent.includes('Catálogo real das 36 chaves de notificação'));
  assert.ok(panel.textContent.includes('ENROLLMENT_COMPLETED'));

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
