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

test('3C-R05 & 3C-R06: Transport/service layers preserve DOCUMENT_MANIFESTATION_REQUIRED (PROD & DEV) and UI restores cleanly', async () => {
  const errProd = await import('../dist/prod/assets/act-command/errors.mjs');
  for (const code of ['DOCUMENT_MANIFESTATION_REQUIRED', 'MANIFESTATION_VERSION_CONFLICT', 'MANIFESTATION_NOT_REVOCABLE']) {
    assert.equal(errProd.CODES.includes(code), true, `CODES must include ${code}`);
  }
  for (const variantPath of [
    '../dist/prod/assets/act-command/admission-transport.mjs',
    '../dist/dev/assets/act-command/admission-transport.mjs'
  ]) {
    const mod = await import(variantPath);
    for (const code of ['DOCUMENT_MANIFESTATION_REQUIRED', 'MANIFESTATION_VERSION_CONFLICT', 'MANIFESTATION_NOT_REVOCABLE']) {
      assert.equal(mod.sanitized({ code }).code, code, `${variantPath} must preserve ${code}`);
    }
  }
  for (const variantPath of [
    '../dist/prod/assets/act-command/act-browser-client.mjs',
    '../dist/dev/assets/act-command/act-browser-client.mjs'
  ]) {
    const mod = await import(variantPath);
    const blocked = mod.actDomainFailure({ code: 'DOCUMENT_MANIFESTATION_REQUIRED' });
    assert.equal(blocked.errorCode, 'DOCUMENT_MANIFESTATION_REQUIRED');
    assert.match(blocked.message, /Termos de Uso/i);
    assert.equal(mod.actDomainFailure({ code: 'MANIFESTATION_VERSION_CONFLICT' }).errorCode, 'MANIFESTATION_VERSION_CONFLICT');
    assert.equal(mod.actDomainFailure({ code: 'MANIFESTATION_NOT_REVOCABLE' }).errorCode, 'MANIFESTATION_NOT_REVOCABLE');
  }

  for (const prPath of [
    path.resolve(root, 'src/services/projection-recovery.mjs'),
    path.resolve(root, 'config/variants/dev/src/services/projection-recovery.mjs')
  ]) {
    const src = fs.readFileSync(prPath, 'utf8');
    assert.match(src, /'DOCUMENT_MANIFESTATION_REQUIRED'/);
  }

  const dialogMod = await import('../build/typescript/document-manifestations-dialog.mjs');
  const dom = new JSDOM('<!doctype html><html><body><main id="placeholder-content"></main></body></html>', {
    url: 'https://geapa-convergencia-dev.web.app/'
  });
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.Element = dom.window.Element;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.CustomEvent = dom.window.CustomEvent;

  assert.equal(dialogMod.isManifestationBlockedResult({ errorCode: 'DOCUMENT_MANIFESTATION_REQUIRED' }), true);
  assert.equal(dialogMod.isManifestationBlockedResult({ code: 'DOCUMENT_MANIFESTATION_REQUIRED' }), true);
  assert.equal(dialogMod.isManifestationBlockedResult({ code: 'PROJECTION_UNAVAILABLE' }), false);

  const container = dom.window.document.getElementById('placeholder-content');
  container.innerHTML = dialogMod.renderManifestationRestrictionNotice();
  assert.ok(container.querySelector('[data-manifestation-blocked-notice="true"]'));
  assert.ok(container.querySelector('[data-open-pending-manifestations]'));

  let restored = 0;
  const stop = dialogMod.watchManifestationRestoration({
    container,
    isCurrent: () => true,
    onRestore: () => { restored++; }
  });

  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:document-manifestations-updated', {
    detail: { blocked: true }
  }));
  assert.equal(restored, 0, 'Must not restore while still blocked');

  container.setAttribute('data-geapa-dirty', 'true');
  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:document-manifestations-updated', {
    detail: { blocked: false }
  }));
  assert.equal(restored, 0, 'Must not discard dirty form on restoration');
  container.removeAttribute('data-geapa-dirty');

  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:document-manifestations-updated', {
    detail: { blocked: false }
  }));
  assert.equal(restored, 1, 'Should restore blocked screen in place once unblocked');
  stop();
});

test('3C-R02, 3C-R03 & 3C-R04: Disabled history/reader, separated summary counters, and non-preselected publicAvailability', async () => {
  const sectionMod = await import('../build/typescript/member-manifestations-section.mjs');
  const wsMod = await import('../build/typescript/institutional-documents-workspace.mjs');
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;

  const disabledHtml = sectionMod.renderMemberManifestationsHtml({
    schemaVersion: 'document-manifestation-history-v1',
    enabled: false,
    blockingEnforced: false,
    pending: [
      { instrumentId: 'DOC_T', title: 'Termos', mode: 'ACCEPTANCE', decision: 'CONFIRM', canDecline: false, mandatoryForAccess: true }
    ],
    activeDocuments: [
      {
        instrumentId: 'DOC_T',
        title: 'Termos de Uso',
        documentCategory: 'POLICY',
        versionId: 'V1_T',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'a'.repeat(64),
        effectiveFrom: '2026-12-16',
        mode: 'ACCEPTANCE',
        blockingOnPending: true,
        mandatoryForAccess: true,
        canDecline: false,
        revocable: true,
        canRevoke: false,
        status: 'CONFIRMED',
        latestRecord: { id: 'REC_T', decision: 'CONFIRM', meaning: 'Aceite registrado', at: 1797400000000, versionId: 'V1_T', versionBindingKey: 'a'.repeat(64) }
      },
      {
        instrumentId: 'DOC_B',
        title: 'Política Restrita',
        documentCategory: 'POLICY',
        versionId: 'V1_B',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'b'.repeat(64),
        effectiveFrom: '2026-12-16',
        mode: 'ACKNOWLEDGMENT',
        blockingOnPending: false,
        mandatoryForAccess: false,
        canDecline: false,
        revocable: false,
        canRevoke: false,
        status: 'CONFIRMED',
        latestRecord: { id: 'REC_B', decision: 'CONFIRM', meaning: 'Ciência registrada', at: 1797400000000, versionId: 'V1_B', versionBindingKey: 'b'.repeat(64) }
      }
    ],
    history: [
      {
        id: 'REC_T',
        instrumentId: 'DOC_T',
        versionId: 'V1_T',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'a'.repeat(64),
        documentTitle: 'Termos de Uso',
        documentCategory: 'POLICY',
        mode: 'ACCEPTANCE',
        decision: 'CONFIRM',
        meaning: 'Aceite registrado dos Termos de Uso',
        at: 1797400000000,
        operationId: '1'.repeat(32),
        lifecycleStatus: 'ACTIVE',
        versionReadable: true,
        summary: 'Texto vigente resumido.',
        structuredContent: { schemaVersion: 'norm-structured-content-v1', format: 'STRUCTURED', sections: [{ id: 's1', heading: 'Objeto', body: 'Regras gerais.' }] }
      },
      {
        id: 'REC_B',
        instrumentId: 'DOC_B',
        versionId: 'V1_B',
        versionLabel: 'V1',
        versionNumber: '1.0',
        versionBindingKey: 'b'.repeat(64),
        documentTitle: 'Política Restrita',
        documentCategory: 'POLICY',
        mode: 'ACKNOWLEDGMENT',
        decision: 'CONFIRM',
        meaning: 'PRIVACY_POLICY_ACKNOWLEDGMENT_NOT_CONSENT_OR_WAIVER',
        at: 1797400100000,
        operationId: '2'.repeat(32),
        lifecycleStatus: 'ACTIVE',
        versionReadable: false
      }
    ]
  });
  assert.doesNotMatch(disabledHtml, /data-open-pending-manifestations/, 'Disabled control must hide pending banner');
  assert.doesNotMatch(disabledHtml, /data-manifest-revoke=/, 'Disabled control / canRevoke=false must hide revoke button');
  assert.match(disabledHtml, /data-manifest-read-version="REC_T"/, 'Readable manifested version keeps reader button');
  assert.match(disabledHtml, /Conteúdo desta versão protegido por restrição de acesso atual\./, 'Unreadable version renders redaction notice');

  const summaryHtml = wsMod.renderManifestationSummaryPanel({
    enabled: true,
    blockingEnforced: false,
    denominatorScope: 'BOUND_IDENTITIES_AND_ACTIVE_ENROLLMENTS',
    unenumerableAudiences: ['CANDIDATO_PUBLICO'],
    itemsByInstrument: {
      DOC_TERMOS: {
        instrumentId: 'DOC_TERMOS',
        versionId: 'V1',
        coveredCount: 10,
        confirmedCount: 6,
        declinedCount: 1,
        revokedCount: 2,
        pendingCount: 1,
        formerlyCoveredCount: 3,
        completionRate: 0.6
      }
    }
  }, { DOC_TERMOS: 'Termos de Uso do Portal GEAPA' });
  assert.match(summaryHtml, /Termos de Uso do Portal GEAPA/);
  assert.match(summaryHtml, /<dt>Abrangidos atualmente<\/dt><dd>10<\/dd>/);
  assert.match(summaryHtml, /<dt>Confirmados<\/dt><dd>6<\/dd>/);
  assert.match(summaryHtml, /<dt>Pendentes<\/dt><dd>1<\/dd>/);
  assert.match(summaryHtml, /<dt>Recusados<\/dt><dd>1<\/dd>/);
  assert.match(summaryHtml, /<dt>Revogados<\/dt><dd>2<\/dd>/);
  assert.match(summaryHtml, /<dt>Respondentes anteriores \(fora do público atual\)<\/dt><dd>3<\/dd>/);
  assert.match(summaryHtml, /vínculos autenticados e sessões ativas de ingresso/);
  assert.doesNotMatch(summaryHtml, /PES-|UID_|@/);

  const roSrc = fs.readFileSync(path.resolve(root, 'src/modules/portal-v2-readonly.js'), 'utf8');
  assert.match(roSrc, /name="disponibilizacaoPublica" value="SIM" required>/);
  assert.match(roSrc, /name="disponibilizacaoPublica" value="NAO" required>/);
  assert.doesNotMatch(roSrc, /name="disponibilizacaoPublica"[^>]*checked/);
});

test('Portal Codex fixes: modal closes before unblock restoration, 3 codes in projection-recovery, catalogos bypass & modal transition', async () => {
  const dialogMod = await import('../build/typescript/document-manifestations-dialog.mjs');
  const prProdMod = await import('../dist/prod/assets/act-command/projection-recovery.mjs');
  const prDevMod = await import('../dist/dev/assets/act-command/projection-recovery.mjs');

  // 1) Portal #4: projection-recovery preserves all 3 manifestation error codes in PROD & DEV
  const prodProfile = (await import('../dist/prod/assets/deployment-profile.mjs')).deploymentProfile;
  for (const [label, mod, cfg] of [
    ['PROD', prProdMod, { enabled: true, projectId: prodProfile.projectId, endpoint: prodProfile.endpoint, siteKey: 'site' }],
    ['DEV', prDevMod, { enabled: true, projectId: 'geapa-convergencia-dev', endpoint: 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app', siteKey: 'site' }]
  ]) {
    for (const errCode of ['DOCUMENT_MANIFESTATION_REQUIRED', 'MANIFESTATION_VERSION_CONFLICT', 'MANIFESTATION_NOT_REVOCABLE']) {
      const store = new Map();
      const rec = mod.createProjectionRecovery({
        auth: { uid: 'U1', generation: 1, capture: () => ({ uid: 'U1', generation: 1 }), assert() {}, token: async () => 'tok', pending: new Set() },
        db: { app: { options: { projectId: cfg.projectId } } },
        storage: { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
        config: cfg,
        fetchImpl: async () => new Response(JSON.stringify({ error: { code: errCode } }), { status: 403, headers: { 'content-type': 'application/json' } }),
        attest: async () => 'appcheck'
      });
      let caught = null;
      try {
        await rec.recover('activities');
      } catch (e) {
        caught = e;
      }
      assert.ok(caught, `${label} ${errCode} must throw`);
      assert.equal(caught.code, errCode, `${label} must preserve ${errCode} without downgrading to PROJECTION_UNAVAILABLE`);
      const formatted = rec.failure(caught);
      assert.equal(formatted.ok, false);
      assert.equal(formatted.errorCode, errCode);
    }
  }

  // 2) Portal #1 & #5: Acceptance closes modal BEFORE unblock dispatch so watchManifestationRestoration fires in place;
  //    clicking [data-open-pending-manifestations] inside a non-dirty host modal closes it cleanly and opens Terms
  const dom = new JSDOM('<!doctype html><html><body><main id="placeholder-content"></main></body></html>', {
    url: 'https://geapa-convergencia-dev.web.app/'
  });
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.Element = dom.window.Element;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement;
  globalThis.CustomEvent = dom.window.CustomEvent;

  let currentStatus = {
    schemaVersion: 'document-manifestation-status-v1',
    enabled: true,
    blockingEnforced: true,
    evaluatedAt: Date.now(),
    timezone: 'America/Cuiaba',
    pending: [
      {
        instrumentId: 'DOC_T1', title: 'Termos de Uso', documentCategory: 'POLICY',
        versionId: 'V1', versionLabel: 'V1', versionNumber: '1.0', versionBindingKey: 'a'.repeat(64),
        effectiveFrom: '2026-12-16', mode: 'ACCEPTANCE', blockingOnPending: true,
        mandatoryForAccess: true, canDecline: false, revocable: false, status: 'PENDING'
      }
    ],
    activeDocuments: [],
    restrictions: { active: true, blocked: true, pendingBlockingCount: 1, blockingDocumentIds: ['DOC_T1'], message: 'Pendente.' }
  };

  let restored = 0;
  const container = dom.window.document.getElementById('placeholder-content');
  container.innerHTML = dialogMod.renderManifestationRestrictionNotice();
  const stop = dialogMod.watchManifestationRestoration({
    container,
    isCurrent: () => true,
    onRestore: () => { restored++; }
  });

  const ctrl = dialogMod.createDocumentManifestationController({
    apiGet: async () => ({ ok: true, data: structuredClone(currentStatus) }),
    apiPost: async () => {
      currentStatus = {
        ...currentStatus,
        pending: [],
        restrictions: { active: true, blocked: false, pendingBlockingCount: 0, blockingDocumentIds: [], message: '' }
      };
      return { ok: true, data: { operationId: '9'.repeat(32), recorded: [{ instrumentId: 'DOC_T1' }], status: structuredClone(currentStatus) } };
    }
  });

  await ctrl.refreshStatus({ forceOpen: true });
  const cb = dom.window.document.querySelector('input[type="checkbox"][data-manifest-decision="CONFIRM"]');
  assert.ok(cb);
  cb.checked = true;
  dom.window.document.querySelector('[data-manifest-submit]').click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(restored, 1, 'Acceptance must close modal before dispatching unblock so screen restores automatically');
  assert.equal(ctrl.isBlocked(), false);
  stop();
  ctrl.clearSessionState();

  // Dismissal via Escape/backdrop/X after partial acceptance (blocking accepted, optional left) still emits unblock once
  const optDoc = {
    instrumentId: 'DOC_OPT', title: 'Consentimento Opcional', documentCategory: 'POLICY',
    versionId: 'V1_OPT', versionLabel: 'V1', versionNumber: '1.0', versionBindingKey: 'b'.repeat(64),
    effectiveFrom: '2026-12-16', mode: 'SPECIFIC_CONSENT', blockingOnPending: false,
    mandatoryForAccess: false, canDecline: true, revocable: true, status: 'PENDING', purposeSummary: 'Opcional.'
  };
  let partialStatus = {
    schemaVersion: 'document-manifestation-status-v1',
    enabled: true,
    blockingEnforced: true,
    evaluatedAt: Date.now(),
    timezone: 'America/Cuiaba',
    pending: [structuredClone(currentStatus.pending[0] || {
      instrumentId: 'DOC_T1', title: 'Termos de Uso', documentCategory: 'POLICY',
      versionId: 'V1', versionLabel: 'V1', versionNumber: '1.0', versionBindingKey: 'a'.repeat(64),
      effectiveFrom: '2026-12-16', mode: 'ACCEPTANCE', blockingOnPending: true,
      mandatoryForAccess: true, canDecline: false, revocable: false, status: 'PENDING'
    }), optDoc],
    activeDocuments: [],
    restrictions: { active: true, blocked: true, pendingBlockingCount: 1, blockingDocumentIds: ['DOC_T1'], message: 'Pendente.' }
  };
  partialStatus.pending[0].status = 'PENDING';
  let partialRestored = 0;
  let partialEvents = 0;
  container.innerHTML = dialogMod.renderManifestationRestrictionNotice();
  const stop2 = dialogMod.watchManifestationRestoration({ container, isCurrent: () => true, onRestore: () => { partialRestored++; } });
  const countEv = () => { partialEvents++; };
  dom.window.document.addEventListener('portal:document-manifestations-updated', countEv);
  const ctrlPartial = dialogMod.createDocumentManifestationController({
    apiGet: async () => ({ ok: true, data: structuredClone(partialStatus) }),
    apiPost: async () => {
      partialStatus = {
        ...partialStatus,
        pending: [optDoc],
        restrictions: { active: true, blocked: false, pendingBlockingCount: 0, blockingDocumentIds: [], message: '' }
      };
      return { ok: true, data: { operationId: 'a'.repeat(32), recorded: [{ instrumentId: 'DOC_T1' }], status: structuredClone(partialStatus) } };
    }
  });
  await ctrlPartial.refreshStatus({ forceOpen: true });
  const cbPartial = dom.window.document.querySelector('input[type="checkbox"][data-instrument-id="DOC_T1"][data-manifest-decision="CONFIRM"]');
  assert.ok(cbPartial);
  cbPartial.checked = true;
  dom.window.document.querySelector('[data-manifest-submit]').click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(partialRestored, 0, 'Optional dialog remains open so restoration waits for dismissal');
  // Dismiss via Escape key (handled by openDetailDialog -> closeCallback)
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await new Promise(r => setTimeout(r, 20));
  assert.equal(partialEvents, 1, 'Escape/X dismissal must emit unblock exactly once');
  assert.equal(partialRestored, 1, 'Escape/X dismissal must restore blocked screen automatically');
  dom.window.document.removeEventListener('portal:document-manifestations-updated', countEv);
  stop2();
  ctrlPartial.clearSessionState();

  // Portal #2 & #3 parity assertions
  for (const rel of ['src/services/act-browser-client.mjs', 'config/variants/dev/src/services/act-browser-client.mjs']) {
    const clientSrc = fs.readFileSync(path.resolve(root, rel), 'utf8');
    assert.match(clientSrc, /\/admin\/ingressos-membros\/catalogos/, `${rel} must bypass directReaders when blocked`);
  }
  const roSrc = fs.readFileSync(path.resolve(root, 'src/modules/portal-v2-readonly.js'), 'utf8');
  const blockedIdx = roSrc.indexOf('isManifestationBlockedResult?.(erro)');
  const bgIdx = roSrc.indexOf("if (emSegundoPlano&&!['admin-justificativas','minhas-apresentacoes'].includes(definicao.idRota))");
  assert.ok(blockedIdx > 0 && bgIdx > 0 && blockedIdx < bgIdx, 'portal-v2-readonly must handle blocked errors before background suppression');

  const dmSrc = fs.readFileSync(path.resolve(root, 'src/components/document-manifestations-dialog.mts'), 'utf8');
  assert.match(dmSrc, /closeDetailDialog\(hostModal, true\)/);

  // Mobile 390px horizontal containment + in-place member session refresh on unblock
  const actSessionSrc = fs.readFileSync(path.resolve(root, 'src/session/act-session.mjs'), 'utf8');
  assert.match(actSessionSrc, /portal:document-manifestations-updated/);
  assert.match(actSessionSrc, /e\?\.detail\?\.blocked===false&&\(!membersReady\|\|!window\.PortalDevContext\?\.members\)&&current\(\)\)void refreshMembers\(\)/);
  assert.match(actSessionSrc, /getRequestedRoute\?\.\(\).*navigation\?\.isAccessGateVisible\?\.\(\)\).*restoreCurrentRoute/s);

  const dsCss = fs.readFileSync(path.resolve(root, 'src/styles/design-system.css'), 'utf8');
  const opens = (dsCss.match(/\{/g) || []).length, closes = (dsCss.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'design-system.css braces must stay balanced');
  assert.match(dsCss, /\.geapa-manifestation-history-item[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(dsCss, /\.geapa-callout\s*\{[\s\S]*flex-wrap:\s*wrap/);
});
