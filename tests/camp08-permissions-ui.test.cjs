'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const loadMod = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

test('CAMP-08 Portal: access-catalog renders 4 accessible DS V2 tabs, CATALOG governance, OPTIONS-driven selectors (zero manual IDs / DIR-001), and cursor-paginated HISTORY', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div></body></html>');
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  try {
    const mod = await loadMod('build/typescript/access-catalog.mjs');
    const sampleCatalog = {
      schemaVersion: 'people-access-catalog-v1',
      validUntil: Date.now() + 60000,
      notice: 'Catálogo sintético de teste.',
      relations: [{ id: 'REL1', label: 'Membro efetivo', condition: 'Vínculo ativo' }],
      roles: [{ roleKey: 'DIRETOR_COMUNICACAO', name: 'Gestão 2026', startDate: '2026-06-01', endDate: '2027-05-31', duties: { summary: 'Comunicação institucional', source: 'Estatuto' } }],
      profiles: [{
        id: 'PROF1', label: 'Diretor Comunicacao', status: 'RESOLVED_ROLE', source: 'Core', condition: 'Vigente',
        permissions: [{ label: 'Editar página', module: 'Editorial', action: 'PAGE_SAVE_DRAFT', status: 'CONDITIONAL', reason: 'Escopo Comunicação', limits: { cycleIds: [], policyValidUntil: '2027-05-31' } }]
      }],
      otherFunctions: { groups: ['Assessorias'], condition: 'Apenas por delegação' }
    };

    const legacyHtml = mod.renderAccessCatalog(sampleCatalog);
    assert(legacyHtml.includes('Perfis e permissões'));
    assert(legacyHtml.includes('Catálogo sintético de teste.'));

    const catalogData = {
      schemaVersion: 'member-permissions-catalog-read-v1',
      view: 'CATALOG',
      effectiveVersionId: 'CAT_V2',
      versions: [
        {
          versionId: 'CAT_V1', revision: 1, active: true,
          issuedAt: Date.parse('2026-06-01T00:00:00-04:00'), expiresAt: Date.parse('2028-05-31T23:59:59-04:00'),
          approvalRef: 'ATA_040', normativeRef: 'STATUTE_V1', roleCount: 1,
          roles: { DIRETOR_ADMINISTRATIVO: { group: 'DIRETORIA', scopes: ['ADMINISTRACAO'] } },
          isEffectiveNow: false
        },
        {
          versionId: 'CAT_V2', revision: 2, active: true,
          issuedAt: Date.parse('2026-06-01T00:00:00-04:00'), expiresAt: Date.parse('2028-05-31T23:59:59-04:00'),
          approvalRef: 'ATA_050', normativeRef: 'NORM_V2', roleCount: 2,
          roles: {
            DIRETOR_ADMINISTRATIVO: { group: 'DIRETORIA', scopes: ['ADMINISTRACAO'] },
            DIRETOR_COMUNICACAO: { group: 'DIRETORIA', scopes: ['COMUNICACAO'] }
          },
          isEffectiveNow: true
        }
      ],
      proposals: [{
        proposalId: 'PROP_V3', revision: 1, status: 'PROPOSED', targetVersionId: 'CAT_V3',
        normativeBasis: 'Estatuto vigente', effectiveFrom: '2027-01-01', expiresAt: Date.parse('2028-05-31T23:59:59-04:00'),
        reason: 'Atualização colegiada de teste', boardDecisionRef: null, verifiedDecisionKind: null,
        diff: { addedRoles: [], removedRoles: [], changedRoles: ['DIRETOR_COMUNICACAO'] }
      }],
      canonicalDecisions: [{ recordId: 'ATA_051', kind: 'ARCHIVED_MINUTE', title: 'Ata de aprovação CAT_V3', date: '2026-12-22', number: '051/2026' }],
      allowedActions: { canPropose: true, canEnact: true, canRollback: true }
    };

    const wsHtml = mod.renderPermissionsWorkspace({
      activeTab: 'perfis',
      panelHtml: mod.renderCatalogProfilesPanel(sampleCatalog, catalogData)
    });
    dom.window.document.body.innerHTML = wsHtml;
    const tabs = [...dom.window.document.querySelectorAll('[role="tab"]')];
    assert.equal(tabs.length, 4);
    assert.deepEqual(tabs.map((t) => t.dataset.permTab), ['perfis', 'individuais', 'assessorias', 'historico']);
    assert(wsHtml.includes('Versão em vigor: CAT_V2'));
    assert(wsHtml.includes('Adicionado:'));
    assert(wsHtml.includes('data-catalog-propose-form'));
    assert(wsHtml.includes('data-catalog-enact-form'));
    assert(wsHtml.includes('data-catalog-rollback-form'));
    assert(wsHtml.includes('ATA_051'));

    const options = {
      schemaVersion: 'member-permissions-options-v1',
      view: 'OPTIONS',
      selectedBoardId: 'GESTAO_2026_2027',
      boards: [{ id: 'GESTAO_2026_2027', name: 'Gestão 2026/2027', startDate: '2026-06-01', endDate: '2027-05-31' }],
      areas: ['COMUNICACAO', 'FINANCAS'],
      recipients: [{ personId: 'PES_ADV_COM', displayName: 'Ana Exemplo', institutionalCode: 'GEAPA-014', functionId: 'FN_ADV_COM', roleKey: 'ASSESSOR_COMUNICACAO', group: 'ASSESSORIA', scopeKey: 'COMUNICACAO', boardId: 'GESTAO_2026_2027', endDate: '2027-05-31' }],
      resources: [{ resource: 'canonicalEditorial/home', title: 'Página Inicial (Área Pública)', kind: 'EDITORIAL', date: null, areaScopeKey: 'COMUNICACAO', capability: 'PUBLIC_CONTENT_DRAFT_EDIT' }],
      capabilities: [
        { code: 'PUBLIC_CONTENT_DRAFT_EDIT', label: 'Editar rascunho de conteúdo público atribuído', areaScopeKey: 'COMUNICACAO', operationalTargetAvailable: true },
        { code: 'FINANCE_OPERATIONAL_PREP', label: 'Preparar registros financeiros', areaScopeKey: 'FINANCAS', operationalTargetAvailable: false, unavailableReason: 'Módulo financeiro ainda não integrado.' }
      ],
      institutionalActs: [{ recordId: 'ATA_051', kind: 'ARCHIVED_MINUTE', title: 'Ata de delegação', date: '2026-12-22', number: '051/2026' }],
      availableModes: [
        { code: 'DATE', label: 'Data de vencimento', requiresScopeRef: false, requiresResource: false },
        { code: 'DOCUMENT', label: 'Documento / página específica', requiresScopeRef: false, requiresResource: true }
      ]
    };

    const indHtml = mod.renderIndividualPermissionsPanel({
      personId: 'PES_ADV_COM',
      opFilter: '',
      available: true,
      options,
      selectedArea: 'COMUNICACAO',
      selectedCapability: 'PUBLIC_CONTENT_DRAFT_EDIT',
      selectedMode: 'DOCUMENT',
      grants: [{
        id: 'GR_1', schemaVersion: 'member-explicit-grant-v14', revision: 1, grantKind: 'ADVISOR_DELEGATION',
        origin: 'ADVISOR_DELEGATION', active: true, suspended: false, revokedAt: null, revokedReason: null,
        capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], scopeKeys: ['COMUNICACAO'], targets: null,
        grantScopeMode: 'DOCUMENT', singleUse: false, singleUseConsumedAt: null,
        grantorPersonId: 'PES_DIR', grantorFunctionId: 'FN_DIR', granteePersonId: 'PES_ADV_COM', granteeFunctionId: 'FN_ADV',
        sourceGrantId: null, expiresAt: Date.now() + 86400000, effectiveAuthorized: true, effectiveReason: null, effectiveExpiresAt: Date.now() + 86400000
      }]
    });
    assert(indHtml.includes('Ana Exemplo · GEAPA-014'));
    assert(indHtml.includes('Página Inicial (Área Pública)'));
    assert(indHtml.includes('data-perm-grant-issue-form'));
    assert(!indHtml.includes('name="granteeUid"'), 'UI must never ask manually for Firebase UID');
    assert(!indHtml.includes('value="DIR-001"'), 'UI must not hardcode DIR-001');
    assert(!indHtml.includes('name="granteeFunctionId"'), 'UI must derive functionId from recipient selector');

    // Unavailable module notice (PERM-08 Finance) disables submit button
    const finHtml = mod.renderIndividualPermissionsPanel({
      personId: '', opFilter: '', available: true, options,
      selectedArea: 'FINANCAS', selectedCapability: 'FINANCE_OPERATIONAL_PREP', selectedMode: 'DATE', grants: null
    });
    assert(finHtml.includes('Módulo de destino indisponível'));
    assert(finHtml.includes('disabled'));

    // Rich impact preview shows effectiveExpiresAt cap notice + internal op ID note
    const requestedExp = Date.now() + 86400000 * 30;
    const cappedExp = Date.now() + 86400000 * 7;
    const previewHtml = mod.renderImpactPreviewBox({
      preview: {
        action: 'GRANT_ISSUE',
        impact: { effect: 'GRANT_ISSUE', capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], effectiveExpiresAt: cappedExp, dependentGrantsAffected: ['GR_CHILD_1'], selfAccessPreserved: true },
        documentHash: 'a'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000
      },
      request: { operationId: 'b'.repeat(32), input: {}, documentHash: 'a'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000, digest: 'c'.repeat(64) }
    }, 'Resumo de concessão', requestedExp);
    assert(previewHtml.includes('limitado abaixo do prazo solicitado'));
    assert(previewHtml.includes('Delegações dependentes afetadas: 1'));
    assert(previewHtml.includes('ID interno gerado:'));

    // Advisories tab explicitly states 0 restored permissions
    const advHtml = mod.renderAdvisoriesPanel({
      available: true,
      transitions: [{
        transitionId: 'TR_1', revision: 1, boardId: 'GESTAO_2026_2027', scopeKey: 'COMUNICACAO',
        personId: 'PES_ADV_COM', functionId: 'FN_ADV', state: 'CONFIRMATION_PENDING',
        linkPreserved: true, successorDirectorPersonId: 'PES_DIR', outgoingDirectorPersonId: 'PES_OUT',
        windowStartDate: '2026-12-20', windowEndDateExclusive: '2027-01-04', windowEndsAtExclusive: Date.now() + 86400000,
        restoredPermissions: []
      }]
    });
    assert(advHtml.includes('Confirmar o vínculo não restaura permissões anteriores'));

    // History tab uses server-side cursor pagination controls
    const histHtml = mod.renderHistoryPanel({
      available: true, filter: '', areaFilter: 'COMUNICACAO', page: 1, hasMore: true,
      events: [{ operationId: 'a'.repeat(32), action: 'GRANT_ISSUE', targetId: 'GR_1', areaScopeKey: 'COMUNICACAO', actorPersonId: 'PES_DIR', reason: 'Apoio editorial', at: Date.now() }]
    });
    assert(histHtml.includes('data-hist-next'));
    assert(histHtml.includes('data-hist-reset'));
    assert(histHtml.includes('O histórico cadastral de ex-membros permanece restrito ao Diretório.'));
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});

test('CAMP-08 Portal: minhas-permissoes stays strictly personal and queue exposes full/narrow/reject/cancel diff forms', async () => {
  const settings = await loadMod('build/typescript/portal-settings.mjs');
  const publicIds = settings.SETTINGS_CATEGORIES.filter((c) => c.group === 'public').map((c) => c.id);
  assert.deepEqual(publicIds, ['aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade']);
  const unauthHtml = settings.renderPortalSettingsHtml({ preference: 'light', effective: 'light', systemTheme: 'light' }, { activeCategory: 'minhas-permissoes', eligiblePersonal: false });
  assert(!unauthHtml.includes('data-settings-category="minhas-permissoes"'));
  const authHtml = settings.renderPortalSettingsHtml({ preference: 'light', effective: 'light', systemTheme: 'light' }, { activeCategory: 'minhas-permissoes', eligiblePersonal: true });
  assert(authHtml.includes('data-settings-category="minhas-permissoes"'));

  const mod = await loadMod('build/typescript/member-permissions-section.mjs');
  const reqItem = {
    requestId: 'REQ_1', revision: 1, status: 'PENDING', grantKind: 'ADVISOR_DELEGATION',
    requesterPersonId: 'PES_ADV', requesterDisplayName: 'Beatriz Teste', requesterInstitutionalCode: 'GEAPA-021',
    requesterFunctionId: 'FN_1', requesterRoleKey: 'ASSESSOR_COMUNICACAO',
    boardId: 'GESTAO_2026_2027', targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'],
    capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], grantScopeMode: 'DOCUMENT', scopeRef: null,
    targets: { allowedResources: ['canonicalEditorial/home'], allowedPersons: [], allowedBoards: ['GESTAO_2026_2027'], targetScopeKeys: ['COMUNICACAO'] },
    resourceLabels: ['Página Inicial (Área Pública)'],
    allowedActions: ['SAVE_DRAFT'], fieldMasks: null, singleUse: false,
    requestedExpiresAt: Date.now() + 86400000 * 10, justification: 'Apoio na revisao', createdAt: Date.now(),
    decidedAt: null, decidedByPersonId: null, decision: null, decisionReason: null, resultingGrantId: null
  };
  const selfHtml = mod.renderMemberPermissionsHtml({
    schemaVersion: 'member-permissions-read-v1', view: 'SELF', personId: 'PES_DIR', state: 'MEMBRO_EFETIVO',
    selfAccess: { origin: 'SELF_ACCESS', active: true }, automaticFunctions: [], grants: [],
    requests: [reqItem], eligibleCapabilities: []
  }, { schemaVersion: 'member-permissions-read-v1', view: 'QUEUE', statusFilter: 'PENDING', items: [reqItem] });

  assert(selfHtml.includes('data-perm-cancel-form'));
  assert(selfHtml.includes('data-perm-decide-form'));
  assert(selfHtml.includes('APPROVE_NARROW'));
  assert(selfHtml.includes('Beatriz Teste · GEAPA-021'));
  assert(selfHtml.includes('Página Inicial (Área Pública)'));
  assert(selfHtml.includes('Referência a ato institucional (opcional)'));

  // DS V2 check: zero hex colors and zero --geapa-p-* in modified TS files
  for (const rel of ['src/components/permissions-client.mts', 'src/components/member-permissions-section.mts', 'src/components/access-catalog.mts', 'src/components/public-admin-editor.mts']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.deepEqual(src.match(/#[0-9a-fA-F]{3,8}\b/g) || [], [], `${rel} must not contain raw hex color literals`);
    assert(!src.includes('--geapa-p-'), `${rel} must not reference primitive --geapa-p-* tokens`);
  }
});

test('CAMP-08 Portal: public-admin-editor supports PAGE_APPROVE_DRAFT and delegated draft-only mode without leaking publish controls', async () => {
  const editorSrc = fs.readFileSync(path.join(ROOT, 'src/components/public-admin-editor.mts'), 'utf8');
  assert(editorSrc.includes('PAGE_APPROVE_DRAFT'));
  assert(editorSrc.includes('data-editor-action="approve-draft"'));
  assert(editorSrc.includes('data-draft-approval-state="approved"'));
  assert(editorSrc.includes('isDelegatedOnly'));
  assert(editorSrc.includes('GRANT_REVOKED'));
  assert(editorSrc.includes('RESOURCE_NOT_ASSIGNED'));

  const minutesSrc = fs.readFileSync(path.join(ROOT, 'src/components/institutional-minutes.mts'), 'utf8');
  assert(minutesSrc.includes("r.actions.map(a=>`<button"));
  assert(minutesSrc.includes("A permissão de edição não foi confirmada nesta atualização."));
});
