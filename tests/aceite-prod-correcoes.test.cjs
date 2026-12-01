'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('record-actions accepts presentation-regularize and rejects unknown actions', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Element = dom.window.Element;
  globalThis.HTMLDialogElement = dom.window.HTMLDialogElement || dom.window.HTMLElement;
  try {
    const mod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/record-actions.mjs')));
    const parsed = mod.parseActions({
      schemaVersion: 'activity-actions-v1',
      activityId: 'ATV-2026-2-0017',
      revision: 3,
      title: 'Seminário Técnico',
      validUntil: Date.now() + 30000,
      actions: [
        { id: 'detail', label: 'Ver detalhes', enabled: true, reason: '' },
        { id: 'presentation-regularize', label: 'Registro administrativo extraordinário', enabled: true, reason: '' }
      ],
      extraordinary: null
    });
    a.equal(parsed.actions[1].id, 'presentation-regularize');
    a.throws(() => mod.parseActions({ ...parsed, actions: [{ id: 'unknown-action', label: 'X', enabled: true, reason: '' }] }));
    a(ds.esc('<x>').includes('&lt;x&gt;'));
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.HTMLElement;
    delete globalThis.Element;
    delete globalThis.HTMLDialogElement;
  }
});

test('portal-v2-readonly handles portal:open-presentation-regularize for APR-* historical presentations without clobbering admin-atividades', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/portal-v2-readonly.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><main id="placeholder-content"></main></body></html>');
  const calls = [];
  const doc = dom.window.document;
  const api = {
    async apiGet(route, params) {
      calls.push(['GET', route, params]);
      if (route === '/v2/atividades/relacoes') {
        return {
          ok: true,
          data: {
            apresentacoes: [{
              idApresentacao: 'APR-2026-2-0017',
              idAtividade: 'ATV-2026-2-0017',
              recordMode: 'HISTORICAL_PARTIAL',
              tema: 'Fomesafen em feijão-caupi',
              resumoTema: '',
              eixoTematicoPrincipal: '',
              eixoTematicoSecundario: '',
              eixoPrincipalObrigatorio: true,
              eixoSecundarioPermitido: true,
              statusApresentacao: 'REALIZADA',
              statusTituloEixo: 'PENDENTE',
              statusMaterial: 'PENDENTE',
              statusFotoReuniao: 'NAO_SE_APLICA',
              canonicalBasis: { unitRevision: 1, thematicRevision: 0 },
              canonicalMaterialBasis: { unitRevision: 1, requirementRevision: 0 },
              canonicalPhotoRevision: 0,
              regularizacaoDocumental: { tema: true, material: true, foto: false },
              acoesGestao: { podeRegistrarRegularizacaoTema: true },
              acoesMembro: {}
            }]
          }
        };
      }
      if (route === '/v2/apresentacoes/eixos') {
        return { ok: true, data: { eixos: [{ valor: 'EIXO_FITOTECNIA', rotuloFormulario: 'Fitotecnia', descricaoResumida: '' }] } };
      }
      return { ok: false, message: 'unexpected ' + route };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };
  const ui = {
    escaparHtml: ds.esc,
    mostrarToast() {},
    atualizarToast() {},
    ocultarLoading() {},
    obterMensagemErroAmigavel: (_e, fallback) => fallback
  };
  const sandboxWindow = {
    PortalDesign: {
      openDetailDialog(el) { el.hidden = false; },
      closeDetailDialog(el) { el?.remove(); }
    },
    PortalGeapaUi: ui,
    PortalGeapaApi: api,
    PortalGeapaNavigation: { getRotaAtual: () => 'admin-atividades' },
    document: doc,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    FormData: dom.window.FormData,
    navigator: dom.window.navigator
  };
  const themeExtra = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/theme-extraordinary.mjs')));
  globalThis.window = sandboxWindow;
  globalThis.document = doc;
  try {
    const testSrc = src.replaceAll("import('/assets/act-ui/theme-extraordinary.mjs')", 'Promise.resolve(__themeExtra)');
    new vm.Script(testSrc).runInNewContext({
      window: sandboxWindow,
      document: doc,
      __themeExtra: themeExtra,
      console,
      Date,
      Intl,
      setTimeout,
      clearTimeout,
      FormData: dom.window.FormData,
      CustomEvent: dom.window.CustomEvent
    });
    doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    doc.dispatchEvent(new dom.window.CustomEvent('portal:open-presentation-regularize', { detail: { idAtividade: 'ATV-2026-2-0017' } }));
    await new Promise(r => setTimeout(r, 80));
    a(calls.some(([m, r, p]) => m === 'GET' && r === '/v2/atividades/relacoes' && p.idAtividade === 'ATV-2026-2-0017'));
    a(calls.some(([m, r, p]) => m === 'GET' && r === '/v2/apresentacoes/eixos' && p.idApresentacao === 'APR-2026-2-0017'));
    const form = doc.querySelector('[data-administrative-registration]');
    a(form, 'extraordinary modal form should open for APR-2026-2-0017');
    a.equal(form.querySelector('input[name="idApresentacao"]').value, 'APR-2026-2-0017');
    a.equal(doc.getElementById('placeholder-content').textContent, '');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('Norms UI unifies cards in priority pattern, adds metadata modal, and isolates legacy proposals/minutas in archive details', async () => {
  const norms = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-norms.mjs')));
  const updates = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-norm-updates.mjs')));
  const mgmt = {
    schemaVersion: 'institutional-norm-management-view-v1',
    todayCuiaba: '2026-12-01',
    conferenceBusinessDays: 3,
    timezone: 'America/Cuiaba',
    boardId: 'DIR_SYN',
    personId: 'PES_ADMIN',
    canInitiateUpdate: true,
    canContestUpdate: true,
    actingAsPresident: false,
    competentRoleKey: 'DIRETOR_ADMINISTRATIVO',
    documentFilesEnabled: true,
    availableMinutes: [],
    instruments: [
      {
        id: 'REGIMENTO_GEAPA',
        revision: 1,
        kind: 'REGIMENTO',
        code: 'REGIMENTO',
        number: null,
        year: null,
        officialDenomination: 'Regimento Interno',
        title: 'Regimento Interno do GEAPA',
        shortName: 'Regimento Interno',
        displayLabel: 'Regimento Interno',
        description: 'Regimento Interno institucional.',
        publicAccess: 'PUBLIC',
        publicOrder: 1,
        lifecycleState: 'ACTIVE',
        currentVersionId: 'REGIMENTO_2026_OFICIAL_20260514',
        latestPublishedVersionId: 'REGIMENTO_2026_OFICIAL_20260514',
        activeUpdateId: null,
        replacedByInstrumentId: null,
        revocation: null,
        canEditMetadata: true,
        pendingAlreadyEffective: false,
        versions: [{
          id: 'REGIMENTO_2026_OFICIAL_20260514',
          instrumentId: 'REGIMENTO_GEAPA',
          version: '2026',
          officialDenomination: '2ª Versão Promulgada em: 14/05/2026',
          editorialRevision: 1,
          status: 'CURRENT',
          validityState: 'VIGENTE',
          supersededPendingPublication: false,
          approvedOn: '2026-05-14',
          effectiveFrom: '2026-05-14',
          submittedAt: null,
          publishedAt: null,
          coreIntegratedAt: null,
          operationalIntegration: { integrated: false, integratedAt: null, policyRefs: [], note: 'Manual.' },
          summary: '',
          authorPersonId: null,
          authorRoleKey: null,
          officialFile: null,
          publicUrl: 'https://drive.google.com/file/d/SYN/view',
          minutesEvidence: null,
          conferenceOutcome: null,
          contestationsSummary: [],
          editorialRevisions: [],
          sourceUpdateId: null,
          publicationOperationId: null
        }],
        updates: []
      },
      {
        id: 'NC01_2025',
        revision: 1,
        kind: 'NORMA_COMPLEMENTAR',
        code: 'NC-01/2025',
        number: '01',
        year: 2025,
        officialDenomination: 'Norma Complementar nº 01/2025',
        title: 'Norma Complementar nº 01/2025 — Frequência e vínculo',
        shortName: 'Norma Complementar nº 01/2025 — Frequência e vínculo',
        displayLabel: 'Norma Complementar nº 01/2025 — Frequência e vínculo',
        description: 'Disciplina frequência e vínculo.',
        publicAccess: 'PUBLIC',
        publicOrder: 2,
        lifecycleState: 'ACTIVE',
        currentVersionId: 'NC01_2025_OFICIAL_20251002',
        latestPublishedVersionId: 'NC01_2025_OFICIAL_20251002',
        activeUpdateId: null,
        replacedByInstrumentId: null,
        revocation: null,
        canEditMetadata: true,
        pendingAlreadyEffective: false,
        versions: [{
          id: 'NC01_2025_OFICIAL_20251002',
          instrumentId: 'NC01_2025',
          version: '01/2025',
          officialDenomination: 'Norma Complementar nº 01/2025',
          editorialRevision: 1,
          status: 'CURRENT',
          validityState: 'VIGENTE',
          supersededPendingPublication: false,
          approvedOn: '2025-10-02',
          effectiveFrom: '2025-10-02',
          submittedAt: null,
          publishedAt: null,
          coreIntegratedAt: null,
          operationalIntegration: { integrated: false, integratedAt: null, policyRefs: [], note: 'Manual.' },
          summary: '',
          authorPersonId: null,
          authorRoleKey: null,
          officialFile: null,
          publicUrl: 'https://drive.google.com/file/d/SYN2/view',
          minutesEvidence: null,
          conferenceOutcome: null,
          contestationsSummary: [],
          editorialRevisions: [],
          sourceUpdateId: null,
          publicationOperationId: null
        }],
        updates: []
      }
    ]
  };
  const html = norms.renderNormView({
    section: 'norms',
    items: [],
    index: { instruments: [{ id: 'REGIMENTO_GEAPA', title: 'Regimento', description: 'D', versionIds: [], currentVersionIds: [] }], versions: [] },
    instrument: '',
    hiddenCount: 0,
    total: 0,
    page: 1,
    pages: 1,
    unavailableSections: [],
    normManagement: mgmt
  });
  a(html.includes('<h3>Regimento Interno</h3>'));
  a(html.includes('<h3>Norma Complementar nº 01/2025 — Frequência e vínculo</h3>'));
  a(html.includes('data-norm-action="update" data-norm-instrument="REGIMENTO_GEAPA"'));
  a(html.includes('data-norm-action="update" data-norm-instrument="NC01_2025"'));
  a(html.includes('data-norm-action="metadata"'));
  a(html.includes('class="norm-archive-section"'));
  const modal = updates.renderMetadataModal(mgmt.instruments[1]);
  a(modal.includes('data-norm-metadata-form'));
  a(modal.includes('Não inicia conferência normativa'));
  a(modal.includes('NC01_2025'));
});
