'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const loadNorms = () => import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-norms.mjs')).href);
const loadWorkspace = () => import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-documents-workspace.mjs')).href);
const loadPublic = () => import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/public-pages.mjs')).href);

function sampleMixedManagement(canInitiate = true) {
  return {
    schemaVersion: 'institutional-norm-management-view-v1',
    todayCuiaba: '2026-12-15',
    conferenceBusinessDays: 3,
    timezone: 'America/Cuiaba',
    boardId: 'DIR_SYN_2026',
    personId: 'PES_ADMIN',
    canInitiateUpdate: canInitiate,
    canContestUpdate: canInitiate,
    actingAsPresident: false,
    competentRoleKey: canInitiate ? 'PRESIDENTE' : null,
    documentFilesEnabled: true,
    availableMinutes: [],
    instruments: [
      {
        id: 'REGIMENTO_GEAPA',
        revision: 2,
        documentCategory: 'NORMATIVE',
        documentSubtype: 'REGIMENTO',
        kind: 'REGIMENTO',
        code: 'REGIMENTO',
        title: 'Regimento Interno do GEAPA',
        description: 'Regimento principal.',
        publicAccess: 'PUBLIC',
        lifecycleState: 'ACTIVE',
        currentVersionId: 'REG_V1',
        latestPublishedVersionId: 'REG_V1',
        activeUpdateId: null,
        replacedByInstrumentId: null,
        revocation: null,
        pendingAlreadyEffective: false,
        versions: [
          {
            id: 'REG_V1',
            instrumentId: 'REGIMENTO_GEAPA',
            version: 'V1',
            officialDenomination: 'Regimento vigente',
            editorialRevision: 1,
            status: 'CURRENT',
            validityState: 'VIGENTE',
            supersededPendingPublication: false,
            approvedOn: '2026-11-26',
            effectiveFrom: '2026-11-26',
            submittedAt: 1796000000000,
            publishedAt: 1796050000000,
            coreIntegratedAt: null,
            operationalIntegration: { integrated: false, integratedAt: null, policyRefs: [], note: 'Manual.' },
            summary: 'Vigência oficial.',
            authorPersonId: 'PES_ADMIN',
            authorRoleKey: 'PRESIDENTE',
            officialFile: null,
            publicUrl: 'https://example.org/regimento.pdf',
            minutesEvidence: null,
            conferenceOutcome: 'NO_CONTESTATION_DEADLINE_ELAPSED',
            contestationsSummary: [],
            editorialRevisions: [],
            publicationOperationId: 'a'.repeat(32)
          }
        ],
        updates: []
      },
      {
        id: 'POL_TERMOS_SYN',
        revision: 3,
        documentCategory: 'POLICY',
        documentSubtype: 'TERMOS_DE_USO',
        kind: 'OUTRO',
        code: 'TERMOS-USO',
        title: 'Termos de Uso do Portal GEAPA',
        description: 'Regras sintéticas para teste de políticas institucionais.',
        publicAccess: 'PUBLIC',
        publicOrder: 10,
        publicSlug: 'termos-de-uso',
        canonicalFormat: 'STRUCTURED_TEXT',
        versionNumber: '1.0',
        manifestationConfig: { mode: 'ACCEPTANCE', targetAudiences: ['ACTIVE_MEMBER'], blockingEnforced: false, note: 'Reserva 3C' },
        activeDraft: {
          draftRevision: 2,
          title: 'Termos de Uso do Portal GEAPA',
          description: 'Rascunho em preparação para v1.1.',
          accessLevel: 'PUBLIC',
          canonicalFormat: 'STRUCTURED_TEXT',
          changeNature: 'EDITORIAL',
          summary: 'Ajuste editorial em rascunho.',
          effectiveFrom: '2026-12-20',
          structuredContent: {
            schemaVersion: 'institutional-doc-content-v1',
            format: 'SECTIONS_V1',
            sections: [{ id: 'sec_1', heading: 'Objeto', body: 'Texto de rascunho.' }]
          }
        },
        lifecycleState: 'ACTIVE',
        currentVersionId: 'POL_V1',
        latestPublishedVersionId: 'POL_V1',
        activeUpdateId: null,
        replacedByInstrumentId: null,
        revocation: null,
        pendingAlreadyEffective: false,
        versions: [
          {
            id: 'POL_V1',
            instrumentId: 'POL_TERMOS_SYN',
            documentCategory: 'POLICY',
            documentSubtype: 'TERMOS_DE_USO',
            version: 'v1.0',
            versionNumber: '1.0',
            changeNature: 'MATERIAL',
            canonicalFormat: 'STRUCTURED_TEXT',
            structuredContent: {
              schemaVersion: 'institutional-doc-content-v1',
              format: 'SECTIONS_V1',
              sections: [{ id: 'sec_1', heading: 'Objeto', body: 'Texto publicado.' }]
            },
            approvalReference: 'Ata Diretoria 01/2026',
            officialDenomination: 'Termos v1.0',
            editorialRevision: 1,
            status: 'CURRENT',
            validityState: 'VIGENTE',
            supersededPendingPublication: false,
            approvedOn: '2026-12-15',
            effectiveFrom: '2026-12-15',
            submittedAt: 1797300000000,
            publishedAt: 1797300100000,
            coreIntegratedAt: null,
            operationalIntegration: { integrated: false, integratedAt: null, policyRefs: [], note: 'Doc v2.' },
            summary: 'Versão publicada inicial.',
            authorPersonId: 'PES_ADMIN',
            authorRoleKey: 'PRESIDENTE',
            officialFile: null,
            publicUrl: '',
            minutesEvidence: null,
            conferenceOutcome: 'PROPORTIONAL_DIRECT_PUBLICATION',
            contestationsSummary: [],
            editorialRevisions: [],
            publicationOperationId: 'b'.repeat(32)
          }
        ],
        updates: []
      }
    ]
  };
}

test('Admin Normas e documentos renders 4 subtabs without global history tab and isolates per-document history and capability gating', async () => {
  const norms = await loadNorms();
  const baseView = {
    section: 'norms',
    items: [],
    index: { instruments: [], versions: [] },
    instrument: '',
    hiddenCount: 0,
    total: 0,
    page: 1,
    pages: 1,
    unavailableSections: [],
    normManagement: sampleMixedManagement(true)
  };

  const tab1 = norms.renderNormView(baseView, '', 'VISIBLE', false, 'NORMATIVE');
  assert(tab1.includes('data-doc-tab="NORMATIVE"'));
  assert(tab1.includes('data-doc-tab="POLICY"'));
  assert(tab1.includes('data-doc-tab="GUIDANCE"'));
  assert(tab1.includes('data-doc-tab="REFERENCE"'));
  assert(!tab1.includes('Histórico de versões</button>'));

  const tab2Detail = norms.renderNormView({ ...baseView, instrument: 'POL_TERMOS_SYN' }, '', 'VISIBLE', false, 'POLICY');
  assert(tab2Detail.includes('Histórico de versões deste documento'));
  assert(tab2Detail.includes('blockingEnforced: false'));
  assert(tab2Detail.includes('Rascunho em elaboração (rev. 2)'));
  assert(tab2Detail.includes('Publicar rascunho'));

  const readOnlyTab2 = norms.renderNormView(
    { ...baseView, instrument: 'POL_TERMOS_SYN', normManagement: sampleMixedManagement(false) },
    '', 'VISIBLE', false, 'POLICY'
  );
  assert(readOnlyTab2.includes('Consulta autorizada em modo leitura'));
  assert(!readOnlyTab2.includes('data-doc-action="publish"'));
  assert(!readOnlyTab2.includes('data-doc-register-form'));
});

test('buildDocPayload builds valid structured payload with blockingEnforced strictly false', async () => {
  const ws = await loadWorkspace();
  const dom = new JSDOM(`<!doctype html><html><body>
    <form data-doc-register-form data-doc-category="GUIDANCE">
      <input name="instrumentId" value="GUI_SYN_1">
      <select name="documentSubtype"><option value="MANUAL" selected>Manual</option></select>
      <input name="code" value="MAN-01">
      <input name="title" value="Manual sintético do portal">
      <textarea name="description">Descrição sintética de orientação.</textarea>
      <select name="accessLevel"><option value="PUBLIC" selected>Pública</option></select>
      <select name="canonicalFormat"><option value="STRUCTURED_TEXT" selected>Texto</option></select>
      <input name="publicSlug" value="manual-portal">
      <input name="publicOrder" value="15">
      <input name="summary" value="Versão inicial de manual.">
      <input name="effectiveFrom" value="2026-12-15">
      <textarea name="preamble">Preâmbulo curto</textarea>
      <div data-doc-sections-container>
        <fieldset data-doc-section-row>
          <input name="secId" value="sec_1">
          <input name="secHeading" value="Seção 1">
          <textarea name="secBody">Corpo da seção.</textarea>
          <textarea name="secItems">Item A&#10;Item B</textarea>
          <textarea name="secLinks">Eixos | #/eixos-tematicos</textarea>
        </fieldset>
      </div>
      <select name="manifestationMode"><option value="ACKNOWLEDGMENT" selected>Ciência</option></select>
      <input type="checkbox" name="manifestAudience" value="ACTIVE_MEMBER" checked>
    </form>
  </body></html>`);
  const prevNode = globalThis.Node;
  const prevFormData = globalThis.FormData;
  globalThis.Node = dom.window.Node;
  globalThis.FormData = dom.window.FormData;
  try {
    const form = dom.window.document.querySelector('form');
    const payload = ws.buildDocPayload(form, 'DIR_SYN_2026', null);
    assert.equal(payload.action, 'DOC_REGISTER');
    assert.equal(payload.documentCategory, 'GUIDANCE');
    assert.equal(payload.manifestationConfig.blockingEnforced, false);
    assert.deepEqual(payload.manifestationConfig.targetAudiences, ['ACTIVE_MEMBER']);
    assert.equal(payload.initialDraft.structuredContent.sections.length, 1);
    assert.deepEqual(payload.initialDraft.structuredContent.sections[0].items, ['Item A', 'Item B']);
    assert.deepEqual(payload.initialDraft.structuredContent.sections[0].links, [{ label: 'Eixos', href: '#/eixos-tematicos' }]);
  } finally {
    globalThis.Node = prevNode;
    globalThis.FormData = prevFormData;
    dom.window.close();
  }
});

test('Public Documentos e normas renders categories, Guia de Eixos ref, structured detail route, XSS stripping, and honest unpublished slug fallback', async () => {
  const pub = await loadPublic();
  const docs = [
    pub.parsePublicDocument({
      id: 'POL_TERMOS_SYN',
      schemaVersion: 'geapa-public-document-v1',
      published: true,
      sanitized: true,
      type: 'Política Institucional',
      documentCategory: 'POLICY',
      documentSubtype: 'TERMOS_DE_USO',
      publicSlug: 'termos-de-uso',
      canonicalFormat: 'STRUCTURED_TEXT',
      versionNumber: '1.0',
      title: 'Termos de Uso <script>alert(1)</script>',
      summary: 'Condições gerais de uso do Portal.',
      status: 'VIGENTE',
      year: 2026,
      publicUrl: null,
      order: 10,
      effectiveFrom: '2026-12-15',
      structuredContent: {
        schemaVersion: 'institutional-doc-content-v1',
        format: 'SECTIONS_V1',
        sections: [{
          id: 's1',
          heading: 'Regras gerais',
          body: 'Uso institucional.',
          links: [{ label: 'Guia', href: 'javascript:alert(1)' }, { label: 'Eixos', href: '#/eixos-tematicos' }]
        }]
      }
    })
  ].filter(Boolean);

  assert.equal(docs.length, 1);
  assert(!docs[0].title.includes('<script>'));
  assert.equal(docs[0].structuredContent.sections[0].links.length, 1);

  const listHtml = pub.renderPublicDocumentsHtml(docs, { category: 'ALL' });
  assert(listHtml.includes('#/eixos-tematicos'));
  assert(listHtml.includes('#/documentos/termos-de-uso'));

  const detailHtml = pub.renderPublicDocumentsHtml(docs, { slug: 'termos-de-uso' });
  assert(detailHtml.includes('data-public-doc-detail="POL_TERMOS_SYN"'));
  assert(detailHtml.includes('Uso institucional.'));

  const pendingDoc = pub.parsePublicDocument({
    id: 'POL_PENDING_SYN',
    schemaVersion: 'geapa-public-document-v1',
    published: true,
    sanitized: true,
    type: 'Política Institucional',
    documentCategory: 'POLICY',
    publicSlug: 'politica-pendente',
    versionNumber: '1.0',
    title: 'Política Anterior',
    summary: 'Edição em atualização.',
    status: 'VIGENTE',
    year: 2026,
    publicUrl: 'https://example.org/pol.pdf',
    order: 11,
    effectiveFrom: '2026-12-10',
    pendingEffectiveUpdate: {
      operationKind: 'DOC_PUBLISH',
      effectiveFrom: '2026-12-15',
      officialDenomination: 'Política v2.0',
      notice: 'Nova edição em publicação.'
    }
  });
  const pendingDetailHtml = pub.renderPublicDocumentsHtml([pendingDoc], { slug: 'politica-pendente' });
  assert(pendingDetailHtml.includes('Edição anterior · Atualização já vigente em publicação'));
  assert(pendingDetailHtml.includes('data-document-pending-effective'));
  assert(pendingDetailHtml.includes('Nova edição em publicação.'));

  const missingHtml = pub.renderPublicDocumentsHtml(docs, { slug: 'politica-de-privacidade' });
  assert(missingHtml.includes('data-public-doc-missing="politica-de-privacidade"'));
  assert(missingHtml.includes('ainda não foi publicado oficialmente'));
  assert.equal(pub.resolvePublicDocumentSlug('#/documentos/termos-de-uso'), 'termos-de-uso');
  assert.equal(pub.resolvePublicDocumentSlug('#/documentos/gui_doc_01'), 'gui_doc_01');
  assert.equal(pub.resolvePublicDocumentSlug('#/politica-de-privacidade'), 'politica-de-privacidade');
});

test('syncDocFormatRequirements disables required section inputs for OFFICIAL_PDF and re-enables for STRUCTURED_TEXT', async () => {
  const ws = await loadWorkspace();
  const dom = new JSDOM(`<!doctype html><html><body>
    <form>
      <select name="canonicalFormat"><option value="OFFICIAL_PDF" selected>PDF</option><option value="STRUCTURED_TEXT">Texto</option></select>
      ${ws.renderSectionEditorRow(0, {}, true)}
    </form>
  </body></html>`);
  const form = dom.window.document.querySelector('form');
  ws.syncDocFormatRequirements(form);
  assert.equal(form.querySelector('[name="secHeading"]').required, false);
  form.querySelector('[name="canonicalFormat"]').value = 'STRUCTURED_TEXT';
  ws.syncDocFormatRequirements(form);
  assert.equal(form.querySelector('[name="secHeading"]').required, true);
  dom.window.close();
});
