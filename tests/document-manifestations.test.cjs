'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('Portal assets register 3C modules in dev and prod and mirror DEV/PROD adapters + profile.mjs', () => {
  const assets = JSON.parse(fs.readFileSync(path.join(root, 'config/assets.json'), 'utf8')).assets;
  for (const url of [
    '/assets/act-ui/document-manifestations-client.mjs',
    '/assets/act-ui/document-manifestations-dialog.mjs',
    '/assets/act-ui/member-manifestations-section.mjs'
  ]) {
    const entry = assets.find(a => a.url === url);
    assert.ok(entry, `Missing asset entry for ${url}`);
    assert.ok(entry.environments.includes('dev') && entry.environments.includes('prod'), `${url} must target dev and prod`);
  }

  const prodProf = fs.readFileSync(path.join(root, 'src/session/profile.mjs'), 'utf8');
  const devProf = fs.readFileSync(path.join(root, 'config/variants/dev/src/session/profile.mjs'), 'utf8');
  assert.equal(prodProf, devProf, 'PROD and DEV profile.mjs must remain byte-identical');

  for (const rel of ['src/services/act-browser-client.mjs', 'config/variants/dev/src/services/act-browser-client.mjs']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /document-manifestations-client\.mjs/);
    assert.match(src, /\/documentos\/manifestacoes\/status/);
    assert.match(src, /\/documentos\/manifestacoes\/historico/);
    assert.match(src, /\/documentos\/manifestacoes\/registrar/);
    assert.match(src, /\/documentos\/manifestacoes\/arquivo/);
    assert.match(src, /\/admin\/gestao-institucional\/manifestacoes\/resumo/);
  }
});

test('3C Dialog renders unchecked choices by default, distinguishes modes, collects batch selection and handles history + summary without PII', async () => {
  const dialogMod = await import('../build/typescript/document-manifestations-dialog.mjs');
  const sectionMod = await import('../build/typescript/member-manifestations-section.mjs');
  const wsMod = await import('../build/typescript/institutional-documents-workspace.mjs');

  const statusFixture = {
    schemaVersion: 'document-manifestation-status-v1',
    enabled: true,
    blockingEnforced: true,
    pending: [
      {
        instrumentId: 'DOC_TERMOS',
        versionId: 'V1_T',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'a'.repeat(64),
        title: 'Termos de Uso do Portal GEAPA',
        category: 'POLICY',
        subtype: 'TERMOS_DE_USO',
        effectiveFrom: '2026-12-16',
        mode: 'ACCEPTANCE',
        blocking: true,
        status: 'PENDING',
        revocable: false,
        structuredContent: { preamble: 'Preâmbulo termos.', sections: [{ heading: '1. Objeto', body: 'Regras de uso.' }] },
        publicUrl: 'https://portal-geapa.web.app/#/documentos/termos'
      },
      {
        instrumentId: 'DOC_PRIV',
        versionId: 'V1_P',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'b'.repeat(64),
        title: 'Política de Privacidade',
        category: 'POLICY',
        subtype: 'POLITICA_PRIVACIDADE',
        effectiveFrom: '2026-12-16',
        mode: 'ACKNOWLEDGMENT',
        blocking: false,
        status: 'PENDING',
        revocable: false,
        hasOfficialPdf: true,
        officialFileId: 'F_PRIV_01',
        structuredContent: { sections: [{ heading: '1. Dados', body: 'Tratamento proporcional.' }] }
      },
      {
        instrumentId: 'DOC_CONS',
        versionId: 'V1_C',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'c'.repeat(64),
        title: 'Termo de Consentimento para Eventos',
        category: 'POLICY',
        subtype: 'POLITICA_GESTAO_DADOS',
        effectiveFrom: '2026-12-16',
        mode: 'SPECIFIC_CONSENT',
        purposeId: 'COMUNICACAO_EVENTOS',
        purposeSummary: 'Enviar convites opcionais sobre eventos.',
        blocking: false,
        status: 'PENDING',
        revocable: false,
        structuredContent: { sections: [{ heading: '1. Finalidade', body: 'Finalidade específica.' }] }
      }
    ],
    activeDocuments: [],
    restrictions: { active: true, blocked: true, pendingBlockingCount: 1, blockingDocumentIds: ['DOC_TERMOS'], message: 'Aceite dos Termos pendente.' }
  };

  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://geapa-convergencia-dev.web.app/' });
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.Element = dom.window.Element;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement;
  globalThis.CustomEvent = dom.window.CustomEvent;

  const html = dialogMod.buildPendingDialogHtml(statusFixture);
  dom.window.document.body.innerHTML = html;
  const modal = dom.window.document.body.firstElementChild;

  const checkboxes = [...modal.querySelectorAll('input[type="checkbox"][data-manifest-decision]')];
  assert.equal(checkboxes.length, 4);
  assert.equal(checkboxes.every(cb => cb.checked === false), true, 'Zero checkboxes may be pre-checked');
  assert.match(html, /Aceite de uso necessário/);
  assert.match(html, /Ciência informativa/);
  assert.match(html, /Consentimento específico \(opcional\)/);
  assert.match(html, /Enviar convites opcionais sobre eventos/);
  assert.match(html, /Regras de uso\./);
  assert.match(html, /data-manifest-attachment-download="DOC_PRIV"/);

  checkboxes[0].checked = true;
  checkboxes[1].checked = true;
  checkboxes[3].checked = true; // DECLINE on DOC_CONS
  const collected = dialogMod.collectSelectedItems(modal, statusFixture.pending);
  assert.equal(collected.length, 3);
  assert.deepEqual(collected.map(x => [x.instrumentId, x.decision]), [
    ['DOC_TERMOS', 'CONFIRM'],
    ['DOC_PRIV', 'CONFIRM'],
    ['DOC_CONS', 'DECLINE']
  ]);

  const histHtml = sectionMod.renderMemberManifestationsHtml({
    schemaVersion: 'document-manifestation-history-v1',
    enabled: true,
    blockingEnforced: false,
    pending: [],
    activeDocuments: [
      { ...statusFixture.pending[0], status: 'CONFIRMED', revocable: false, latestRecord: { id: 'REC_T', decision: 'CONFIRM', meaning: 'Aceite registrado', at: 1797400000000, versionId: 'V1_T', versionBindingKey: 'a'.repeat(64) } },
      { ...statusFixture.pending[2], status: 'CONFIRMED', revocable: true, latestRecord: { id: 'REC_C', decision: 'CONFIRM', meaning: 'Consentimento específico concedido', at: 1797400100000, versionId: 'V1_C', versionBindingKey: 'c'.repeat(64) } }
    ],
    history: [
      { id: 'REC_T', instrumentId: 'DOC_TERMOS', versionId: 'V1_T', versionLabel: 'V1', versionNumber: '1.0', versionBindingKey: 'a'.repeat(64), documentTitle: 'Termos', documentCategory: 'POLICY', mode: 'ACCEPTANCE', decision: 'CONFIRM', meaning: 'TERMS_OF_USE_ACCEPTANCE', at: 1797400000000, operationId: '1'.repeat(32), lifecycleStatus: 'ACTIVE' },
      { id: 'REC_C', instrumentId: 'DOC_CONS', versionId: 'V1_C', versionLabel: 'V1', versionNumber: '1.0', versionBindingKey: 'c'.repeat(64), documentTitle: 'Consentimento Eventos', documentCategory: 'POLICY', mode: 'SPECIFIC_CONSENT', decision: 'CONFIRM', meaning: 'SPECIFIC_CONSENT_GRANTED', purposeId: 'COMUNICACAO_EVENTOS', purposeSummary: 'Enviar convites opcionais sobre eventos.', at: 1797400100000, operationId: '2'.repeat(32), lifecycleStatus: 'ACTIVE' }
    ]
  });
  assert.match(histHtml, /Aceite registrado dos Termos de Uso/);
  assert.doesNotMatch(histHtml, /TERMS_OF_USE_ACCEPTANCE/);
  assert.match(histHtml, /data-manifest-revoke="DOC_CONS"/);
  assert.doesNotMatch(histHtml, /data-manifest-revoke="DOC_TERMOS"/);

  const sumHtml = wsMod.renderManifestationSummaryPanel({
    enabled: true,
    blockingEnforced: false,
    itemsByInstrument: {
      DOC_TERMOS: { instrumentId: 'DOC_TERMOS', versionId: 'V1_T', versionNumber: '1.0', mode: 'ACCEPTANCE', coveredCount: 12, confirmedCount: 9, declinedCount: 0, revokedCount: 0, pendingCount: 3 }
    }
  });
  assert.match(sumHtml, /totais agregados sem dados pessoais/);
  assert.match(sumHtml, /DOC_TERMOS/);
  assert.doesNotMatch(sumHtml, /PES-|UID_|@/);

  // Controller regression: (P1) partial submit preserves exact registered .modal-panel node and focus;
  // (P2) unchanged background refresh preserves open dialog checkboxes and reading state.
  let currentStatus = structuredClone(statusFixture);
  const ctrl = dialogMod.createDocumentManifestationController({
    apiGet: async route => (route === '/documentos/manifestacoes/status' ? { ok: true, data: structuredClone(currentStatus) } : { ok: false }),
    apiPost: async () => {
      currentStatus = { ...currentStatus, pending: [currentStatus.pending[1]] };
      return {
        ok: true,
        data: { operationId: '9'.repeat(32), recorded: [{ instrumentId: 'DOC_TERMOS' }], status: structuredClone(currentStatus) }
      };
    },
    getScopeKey: () => 'proj:uid1:1'
  });
  await ctrl.refreshStatus({ forceOpen: true });
  const backdrop = dom.window.document.querySelector('[data-manifestation-dialog]');
  assert.ok(backdrop);
  const originalPanel = backdrop.querySelector('.modal-panel');
  assert.ok(originalPanel);
  const firstCheckbox = backdrop.querySelector('input[data-manifest-decision="CONFIRM"][data-instrument-id="DOC_TERMOS"]');
  const privDetails = backdrop.querySelector('[data-manifest-card="DOC_PRIV"] details');
  firstCheckbox.checked = true;
  if (privDetails) privDetails.open = true;

  // Background refresh with identical pending signature must NOT re-render or uncheck user input
  await ctrl.refreshStatus({ forceOpen: false });
  assert.equal(firstCheckbox.checked, true);
  assert.equal(privDetails?.open, true);
  assert.equal(backdrop.querySelector('.modal-panel'), originalPanel);

  // Partial submit leaves DOC_PRIV pending and updates existing originalPanel in place
  backdrop.querySelector('[data-manifest-submit]').click();
  await new Promise(r => setTimeout(r, 15));
  assert.equal(backdrop.querySelector('.modal-panel'), originalPanel, 'Registered .modal-panel reference must remain intact for focus trap');
  assert.match(originalPanel.innerHTML, /Manifestação registrada/);
  assert.equal(originalPanel.querySelectorAll('[data-manifest-card]').length, 1);
  ctrl.clearSessionState();
});

test('Paired Core-Portal contract roundtrip (skipped when sibling geapa-core repo is absent)', async t => {
  const coreManifestPath = path.resolve(root, '../geapa-core/backend/functions-node/src/document-manifestations.cjs');
  if (!fs.existsSync(coreManifestPath)) {
    t.skip('Sibling geapa-core repo not present in CI workspace');
    return;
  }
  const saved = {
    GEAPA_RUNTIME: process.env.GEAPA_RUNTIME,
    GEAPA_PILOT_MODE: process.env.GEAPA_PILOT_MODE,
    GCLOUD_PROJECT: process.env.GCLOUD_PROJECT,
    FUNCTIONS_EMULATOR: process.env.FUNCTIONS_EMULATOR,
    FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST,
    FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST
  };
  Object.assign(process.env, {
    GEAPA_RUNTIME: 'EMULATOR',
    GEAPA_PILOT_MODE: 'SHARED_DEV',
    GCLOUD_PROJECT: 'demo-geapa-functions-local',
    FUNCTIONS_EMULATOR: 'true',
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:8187',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9197'
  });
  try {
    const { handleManifestations } = require(coreManifestPath);
    const { DEMO } = require(path.resolve(root, '../geapa-core/backend/functions-node/src/environment.cjs'));
    const dialogMod = await import('../build/typescript/document-manifestations-dialog.mjs');

    const inertDb = {
      projectId: DEMO,
      doc: docPath => ({ path: docPath, async get() { return { exists: false, ref: { path: docPath }, data: () => undefined }; } }),
      async getAll(...refs) { return refs.map(r => ({ exists: false, ref: r, data: () => undefined })); },
      async runTransaction(fn) {
        return fn({ get: async ref => ({ exists: false, ref, data: () => undefined }), getAll: async (...refs) => refs.map(r => ({ exists: false, ref: r, data: () => undefined })) });
      }
    };
    const nowSec = Math.floor(Date.now() / 1000);
    const auth = { verifyIdToken: async () => ({ uid: 'UID_PAIR', sub: 'UID_PAIR', aud: DEMO, iss: 'https://securetoken.google.com/' + DEMO, exp: nowSec + 3600, iat: nowSec - 5, auth_time: nowSec - 5 }) };
    const appCheck = { verifyToken: async () => ({ appId: 'SYN_APP' }) };
    const res = await handleManifestations({
      db: inertDb, auth, appCheck, token: 'syn', appCheckToken: 'syn', origin: 'https://geapa-convergencia-dev.web.app',
      body: { action: 'documentManifestationStatus', request: {} }
    });
    assert.equal(res.result.enabled, false);
    const html = dialogMod.buildPendingDialogHtml(res.result);
    assert.match(html, /Manifestações institucionais \(0\)/);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
