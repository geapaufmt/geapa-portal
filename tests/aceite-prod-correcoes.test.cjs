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

test('Complemento Aceite PROD: saneamento editorial dos 8 eixos, chips de palavras-chave, datas pt-BR, PDF e remoção de informações complementares', async () => {
  const { JSDOM } = require('jsdom');
  const { registerHooks } = require('node:module');
  const m = await import(pathToFileURL(path.resolve('build/typescript/axis-directory.mjs')).href);

  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const baseItems = romans.map((roman, i) => ({
    code: 'EIXO_0' + (i + 1),
    order: i + 1,
    roman,
    name: 'Eixo Canônico ' + (i + 1),
    shortName: 'Eixo ' + (i + 1),
    formLabel: roman + ' - Eixo ' + (i + 1),
    summary: 'Resumo do eixo ' + (i + 1),
    active: true,
    documentedUpdatedAt: '2026-04-12T13:08:04-04:00',
    examples: ['Exemplo planilha legado ' + (i + 1)],
    keywords: ['kw_planilha_' + (i + 1)],
    disciplines: ['Disc_planilha_' + (i + 1)],
    complementaryInfo: i === 0 ? 'Nota orientativa complementar inicial.' : '',
    guide: {
      scope: 'Abrangência do eixo ' + (i + 1),
      examples: ['Exemplo canônico ' + (i + 1)],
      keywords: ['tag1_' + (i + 1), 'tag2_' + (i + 1)],
      disciplines: ['Disciplina ' + (i + 1)]
    },
    administrativeNotes: i === 0 ? 'Nota interna Diretoria' : ''
  }));

  // 1) Consulta pública e administrativa sem seções de planilha e sem textos fixos legados
  for (const ax of baseItems) {
    for (const isAdmin of [false, true]) {
      const detail = m.renderAxisDetail(ax, 2, isAdmin);
      a(!detail.includes('Exemplos da planilha oficial'));
      a(!detail.includes('Classificação da planilha'));
      a(!detail.includes('planilha institucional'));
      a(!detail.includes('Regimento Interno do GEAPA (2026)'));
      a(!detail.includes('Esta transcrição não declara vigência normativa'));
      a(detail.includes('class="geapa-axis-tags"'));
      a(detail.includes('12/04/2026'));
      a(detail.includes('Versão publicada'));
      if (ax.order === 1) {
        a(detail.includes('Informações complementares'));
        a(detail.includes('Nota orientativa complementar inicial.'));
      } else {
        a(!detail.includes('Informações complementares'));
      }
      if (isAdmin) {
        a(detail.includes('data-axis-history-open'));
      } else {
        a(!detail.includes('Nota interna Diretoria'));
      }
    }
  }

  // 2) Documento oficial JSON e PDF sem conteúdo legado de planilha e com Informações complementares apenas quando preenchido
  const dir = {
    schemaVersion: 'axis-directory-v1',
    revision: 2,
    contentHash: 'e'.repeat(64),
    items: baseItems
  };
  const doc = m.buildOfficialAxisGuideDocument(dir);
  a.equal(doc.nature, 'ORIENTATIVE');
  a(!('regimentReference' in doc));
  a.equal(doc.sections[0].complementaryInfo, 'Nota orientativa complementar inicial.');
  a(!('complementaryInfo' in doc.sections[1]));
  a(!JSON.stringify(doc).includes('Exemplo planilha legado'));
  a(!JSON.stringify(doc).includes('Disc_planilha_'));

  const pdfTexts = [];
  class FakePdf {
    setProperties() {}
    splitTextToSize(text) { return [String(text)]; }
    addPage() {}
    text(t) { pdfTexts.push(String(t)); }
    getNumberOfPages() { return 1; }
    setPage() {}
    setFontSize() {}
  }
  m.renderOfficialAxisGuidePdf(dir, FakePdf);
  const pdfJoined = pdfTexts.join('\n');
  a(!pdfJoined.includes('Exemplo planilha legado'));
  a(!pdfJoined.includes('Disc_planilha_'));
  a(pdfJoined.includes('Nota orientativa complementar inicial.'));
  a(pdfJoined.includes('12/04/2026'));

  // 3) Compatibilidade de parsePublicAxes com formato limpo (5/6 seções) e legado (9 seções)
  const mkBase = { schemaVersion: 'geapa-public-v2.1', published: true, sanitized: true, revision: 2, sourceHash: 'f'.repeat(64), title: 'T', subtitle: 'S' };
  const idxSections = baseItems.map(ax => ({ id: 'EIXOS_2_' + ax.code, subtitle: ax.code, order: ax.order }));
  const cleanPages = baseItems.map((ax, i) => ({
    ...mkBase,
    id: idxSections[i].id,
    title: ax.name,
    subtitle: ax.summary,
    sections: [
      { id: 'identity', title: 'Identificação', subtitle: '', text: [ax.code, ax.roman, ax.shortName, ax.formLabel, 'Ativo', '2026-12-01'].join('\n'), order: 0 },
      { id: 'scope', title: 'O que abrange', subtitle: '', text: ax.guide.scope, order: 1 },
      { id: 'guide-examples', title: 'Exemplos de temas', subtitle: '', text: ax.guide.examples.join('\n'), order: 2 },
      { id: 'guide-keywords', title: 'Palavras-chave', subtitle: '', text: ax.guide.keywords.join('\n'), order: 3 },
      { id: 'guide-disciplines', title: 'Disciplinas relacionadas', subtitle: '', text: ax.guide.disciplines.join('\n'), order: 4 },
      ...(ax.complementaryInfo ? [{ id: 'complementary-info', title: 'Informações complementares', subtitle: '', text: ax.complementaryInfo, order: 5 }] : [])
    ]
  }));
  const parsedClean = m.parsePublicAxes({ index: { ...mkBase, id: 'eixos-tematicos', sections: idxSections }, pages: cleanPages });
  a.equal(parsedClean.items.length, 8);
  a.equal(parsedClean.items[0].complementaryInfo, 'Nota orientativa complementar inicial.');
  a.equal(parsedClean.items[1].complementaryInfo, '');

  // 4) Edição e remoção completa via DOM do modal administrativo (JSDOM)
  const dom = new JSDOM('<main id="placeholder-content"></main>', { url: 'https://synthetic.invalid', pretendToBeVisual: true });
  const { window } = dom;
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'HTMLSelectElement', 'FormData', 'CustomEvent', 'MutationObserver', 'requestAnimationFrame']) {
    globalThis[key] = key === 'window' ? window : window[key];
  }
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith('/assets/')) return { url: pathToFileURL(path.resolve('dist/dev', specifier.slice(1))).href, shortCircuit: true };
      return next(specifier, context);
    }
  });
  let savedPayload = null;
  let route = 'admin-eixos-tematicos';
  window.PortalGeapaNavigation = { getRotaAtual: () => route };
  window.PortalGeapaApi = {
    apiGet: async () => ({
      ok: true,
      data: {
        schemaVersion: 'axis-directory-v1',
        revision: 2,
        contentHash: 'e'.repeat(64),
        validUntil: Date.now() + 60000,
        draftRevision: 0,
        rights: { canManage: true, canPublish: true, canPropose: true, canVote: false },
        history: [{ revision: 2, contentId: 'EIXOS_2', publishedAt: '2026-12-01T14:00:00Z', itemCount: 8, reason: 'Base' }],
        items: baseItems
      }
    }),
    apiPost: async (_route, body) => {
      savedPayload = JSON.parse(body.payload);
      return { ok: true };
    }
  };
  try {
    await import(pathToFileURL(path.resolve('dist/dev/assets/act-ui/axis-directory.mjs')).href);
    await new Promise(r => setImmediate(r));
    document.querySelector('[data-axis-edit="EIXO_01"]').click();
    const form = document.querySelector('[data-axis-edit-form]');
    a.ok(form);
    const compField = form.querySelector('textarea[name="complementaryInfo"]');
    a.equal(compField.value, 'Nota orientativa complementar inicial.');
    compField.value = '';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    // Open detail after local draft edit to confirm empty section stays hidden immediately
    document.querySelector('[data-axis-detail="EIXO_01"]').click();
    const dialogHtml = document.querySelector('.geapa-axis-dialog').outerHTML;
    a(!dialogHtml.includes('Informações complementares'));
    a(!dialogHtml.includes('Nota orientativa complementar inicial.'));
    document.querySelector('[data-admin-modal-close]').click();
    // Save draft and verify payload carries empty complementaryInfo string
    document.querySelector('[data-axis-save-draft]').click();
    await new Promise(r => setImmediate(r));
    a.equal(savedPayload.action, 'DRAFT_SAVE');
    a.equal(savedPayload.items[0].complementaryInfo, '');
  } finally {
    route = 'login';
    document.dispatchEvent(new window.Event('portal:navigationchange'));
    hook.deregister();
    window.close();
  }
});

test('Complemento Aceite PROD: pendingDocumentUpdate exibe atualizacao pendente sem simulacao de conferencia e sem falsa custodia v1', async () => {
  const updates = await import(pathToFileURL(path.resolve('build/typescript/institutional-norm-updates.mjs')).href);
  const pub = await import(pathToFileURL(path.resolve('build/typescript/public-pages.mjs')).href);

  const mgmt = {
    schemaVersion: 'institutional-norm-management-view-v1',
    todayCuiaba: '2026-12-01',
    conferenceBusinessDays: 3,
    timezone: 'America/Cuiaba',
    canInitiateUpdate: true,
    canContestUpdate: false,
    actingAsPresident: false,
    competentRoleKey: 'DIRETOR_ADMINISTRATIVO',
    boardId: '2026-2027',
    availableMinutes: [],
    instruments: [{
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
      description: 'Estatuto organizacional.',
      publicAccess: 'PUBLIC',
      publicOrder: 1,
      lifecycleState: 'ACTIVE',
      currentVersionId: 'REGIMENTO_2026_OFICIAL_20260514',
      latestPublishedVersionId: 'REGIMENTO_2026_OFICIAL_20260514',
      activeUpdateId: null,
      replacedByInstrumentId: null,
      revocation: null,
      canEditMetadata: true,
      pendingAlreadyEffective: true,
      pendingDocumentUpdate: {
        operationKind: 'NORMATIVE_UPDATE',
        effectiveFrom: '2026-11-26',
        approvedOn: '2026-11-26',
        officialDenomination: 'Atualização regimental de 26/11/2026',
        notice: 'Atualização de 26/11/2026 já vigente aguardando cadastro.'
      },
      versions: [{
        id: 'REGIMENTO_2026_OFICIAL_20260514',
        instrumentId: 'REGIMENTO_GEAPA',
        version: 'OFICIAL_20260514',
        officialDenomination: 'Regimento Interno',
        editorialRevision: 1,
        status: 'CURRENT',
        validityState: 'VIGENTE',
        supersededPendingPublication: true,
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
    }]
  };

  const listHtml = updates.renderNormManagementOverview(mgmt, '');
  a(listHtml.includes('aguardando registro documental'));
  a(!listHtml.includes('já vigente em conferência'));
  const detailHtml = updates.renderInstrumentWorkspace(mgmt, mgmt.instruments[0]);
  a(detailHtml.includes('Situação normativa comprovada e atualização documental pendente'));
  a(detailHtml.includes('Edição anterior · Atualização já vigente'));

  const docParsed = pub.parsePublicDocument({
    id: 'REGIMENTO_GEAPA',
    schemaVersion: 'geapa-public-document-v1',
    published: true,
    sanitized: true,
    type: 'Regimento Interno',
    title: 'Regimento Interno do GEAPA',
    summary: 'Estatuto.',
    status: 'VIGENTE',
    year: 2026,
    publicUrl: 'https://drive.google.com/file/d/SYN/view',
    order: 1,
    officialSha256: null,
    officialFileIntegrity: { officialSha256: null, custodyVerifiedByCore: false, externalUrlBytesVerified: false, correspondenceStatus: 'EXTERNAL_URL_DECLARED_UNVERIFIED_BYTES', note: 'Sem custódia Core.' },
    pendingEffectiveUpdate: {
      operationKind: 'NORMATIVE_UPDATE',
      effectiveFrom: '2026-11-26',
      approvedOn: '2026-11-26',
      officialDenomination: 'Atualização regimental de 26/11/2026',
      notice: 'Atualização vigente aguardando cadastro.'
    }
  });
  const pubHtml = pub.renderPublicDocumentsHtml([docParsed]);
  a(pubHtml.includes('data-document-pending-effective'));
  a(!pubHtml.includes('SHA-256 do PDF oficial custodiado pelo Core'));
});
