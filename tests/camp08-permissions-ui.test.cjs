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
            DIRETOR_ADMINISTRATIVO: { group: 'DIRETORIA', scopes: ['ADMINISTRACAO'], directoryActiveMask: ['idPessoa', 'displayLabel', 'name', 'institutionalCode'] },
            DIRETOR_COMUNICACAO: { group: 'DIRETORIA', scopes: ['COMUNICACAO'], directoryActiveMask: ['idPessoa', 'displayLabel', 'name', 'history'] }
          },
          isEffectiveNow: true
        }
      ],
      proposals: [
        {
          proposalId: 'PROP_V3', revision: 1, status: 'PROPOSED', sourceVersionId: 'CAT_V2', targetVersionId: 'CAT_V3',
          normativeBasis: 'Estatuto vigente', effectiveFrom: '2027-01-01', expiresAt: Date.parse('2028-05-31T23:59:59-04:00'),
          reason: 'Atualização colegiada de teste', approvedContentHash: 'h'.repeat(64),
          changeKind: 'COMPETENCY_CHANGE', hasMatchingApproval: true, matchingDecisionRecordId: 'ATA_051',
          affectedHolders: [{ roleKey: 'DIRETOR_COMUNICACAO', personId: 'PES_DIR_COM', displayName: 'Carlos Exemplo', scopeKey: 'COMUNICACAO', boardId: 'DIR-001' }],
          boardDecisionRef: null, verifiedDecisionKind: null,
          diff: { hasChanges: true, addedRoles: [], removedRoles: [], changedRoles: [{ roleKey: 'DIRETOR_COMUNICACAO' }] }
        },
        {
          proposalId: 'PROP_UNAPPROVED', revision: 1, status: 'PROPOSED', sourceVersionId: 'CAT_V2', targetVersionId: 'CAT_V3_PEND',
          normativeBasis: 'Estatuto vigente', effectiveFrom: '2027-01-01', expiresAt: Date.parse('2028-05-31T23:59:59-04:00'),
          reason: 'Proposta sem aprovação estruturada', approvedContentHash: 'u'.repeat(64),
          changeKind: 'VALIDITY_RENEWAL_NO_CONTENT_CHANGE', hasMatchingApproval: false, matchingDecisionRecordId: null,
          affectedHolders: [], boardDecisionRef: null, verifiedDecisionKind: null,
          diff: { hasChanges: false, addedRoles: [], removedRoles: [], changedRoles: [] }
        }
      ],
      canonicalDecisions: [
        {
          recordId: 'ATA_051', kind: 'ARCHIVED_MINUTE', title: 'Ata de aprovação CAT_V3', date: '2026-12-22', number: '051/2026',
          decision: {
            schemaVersion: 'catalog-collegial-decision-v1', action: 'CATALOG_ENACT', outcome: 'APPROVED',
            proposalId: 'PROP_V3', proposalRevision: 1, sourceVersionId: 'CAT_V2', targetVersionId: 'CAT_V3',
            approvedContentHash: 'h'.repeat(64), effectiveFrom: '2027-01-01', expiresAt: Date.parse('2028-05-31T23:59:59-04:00')
          }
        },
        {
          recordId: 'PROC_RB_01', kind: 'BOARD_PROCEDURE', title: 'Deliberação de reversão', date: '2026-12-27', number: null,
          decision: {
            schemaVersion: 'catalog-collegial-decision-v1', action: 'CATALOG_ROLLBACK', outcome: 'APPROVED',
            sourceVersionId: 'CAT_V2', rollbackToVersionId: 'CAT_V1', targetVersionId: 'CAT_V2_RB', approvedContentHash: 'r'.repeat(64)
          }
        }
      ],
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
    assert(wsHtml.includes('data-cat-role-select'));
    assert(wsHtml.includes('data-cat-mask-check'));
    assert(wsHtml.includes('data-cat-live-diff'));
    assert(wsHtml.includes('Alteração de competência'));
    assert(wsHtml.includes('Carlos Exemplo'));
    assert(wsHtml.includes('Renovação de vigência sem alteração de conteúdo'));
    assert(wsHtml.includes('Promulgação indisponível — falta prova colegiada estruturada'));
    assert(wsHtml.includes('data-catalog-enact-form'));
    assert(wsHtml.includes('data-catalog-rollback-form'));
    assert(wsHtml.includes('ATA_051'));
    assert(wsHtml.includes('PROC_RB_01'));
    // Unapproved proposal must NOT expose an enact button
    const unappCard = dom.window.document.querySelector('[data-catalog-proposal="PROP_UNAPPROVED"]');
    assert(unappCard && !unappCard.querySelector('[data-catalog-enact-form]'));
    // When rollback decision is missing, rollback form must stay unavailable
    const noRbHtml = mod.renderCatalogGovernanceSection({ ...catalogData, canonicalDecisions: [catalogData.canonicalDecisions[0]] });
    assert(noRbHtml.includes('Reversão indisponível sem deliberação própria'));
    assert(!noRbHtml.includes('data-catalog-rollback-form'));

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
      ],
      hasMoreRecipients: true,
      nextRecipientCursor: 'FN_20',
      hasMoreActivities: true,
      nextActivityCursor: 'ACT_20'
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
    assert(indHtml.includes('data-perm-recipient-search-input'));
    assert(indHtml.includes('data-perm-recipient-more'));
    assert(indHtml.includes('data-perm-activity-search-input'));
    assert(indHtml.includes('data-perm-activity-more'));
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

    // History tab uses server-side cursor pagination controls, action filter, and continuation notice
    const histHtml = mod.renderHistoryPanel({
      available: true, filter: '', areaFilter: 'COMUNICACAO', actionFilter: 'GRANT_REVOKE', page: 1, hasMore: true,
      events: [{ operationId: 'a'.repeat(32), action: 'GRANT_ISSUE', targetId: 'GR_1', areaScopeKey: 'COMUNICACAO', actorPersonId: 'PES_DIR', reason: 'Apoio editorial', at: Date.now() }]
    });
    assert(histHtml.includes('data-hist-next'));
    assert(histHtml.includes('data-hist-reset'));
    assert(histHtml.includes('id="perm-hist-action"'));
    assert(histHtml.includes('O histórico cadastral de ex-membros permanece restrito ao Diretório.'));
    const histContinueHtml = mod.renderHistoryPanel({
      available: true, filter: 'GR_DEEP', areaFilter: 'ADMINISTRACAO', actionFilter: 'GRANT_REVOKE', page: 1, hasMore: true,
      events: []
    });
    assert(histContinueHtml.includes('Existem mais registros adiante'));
    assert(histContinueHtml.includes('Continuar busca'));
    assert(!histContinueHtml.includes('Nenhum evento encontrado'));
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
    requests: [reqItem],
    eligibleCapabilities: [{
      capability: 'PUBLIC_CONTENT_DRAFT_EDIT', permId: 'PERM-01', areaScopeKey: 'COMUNICACAO',
      grantKind: 'ADVISOR_DELEGATION', boardId: 'GESTAO_2026_2027', functionId: 'FN_1', roleKey: 'ASSESSOR_COMUNICACAO',
      allowedActions: ['SAVE_DRAFT'], allowedFields: ['pages'], requiresExplicitResource: true,
      eligibleResources: [{ resource: 'canonicalEditorial/home', title: 'Página Inicial (Área Pública)', kind: 'EDITORIAL', date: null }]
    }]
  }, { schemaVersion: 'member-permissions-read-v1', view: 'QUEUE', statusFilter: 'PENDING', items: [reqItem] });

  assert(selfHtml.includes('data-perm-cancel-form'));
  assert(selfHtml.includes('data-perm-decide-form'));
  assert(selfHtml.includes('APPROVE_NARROW'));
  assert(selfHtml.includes('Beatriz Teste · GEAPA-021'));
  assert(selfHtml.includes('Página Inicial (Área Pública)'));
  assert(selfHtml.includes('Referência a ato institucional (opcional)'));
  assert(selfHtml.includes('<select id="perm-req-resource" name="resource"'));
  assert(!selfHtml.includes('<input id="perm-req-resource"'));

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
  assert(minutesSrc.includes('data-minute-catalog-decision'));
  assert(minutesSrc.includes('GRANT_REVOKED'));
  assert(minutesSrc.includes('MINUTE_RESTRICTED_FOR_ADVISOR'));

  const dirSrc = fs.readFileSync(path.join(ROOT, 'src/components/institutional-directory.mts'), 'utf8');
  assert(dirSrc.includes('delegatedMinuteOnly===true'));
  assert(dirSrc.includes('Minutas atribuídas à minha assessoria'));
});

test('CAMP-08 Round 4 UI: Layer 1 disclosure, subdelegable default false, sourceGrantId, formal Presidential Intervention, PERM-09 task ack, and PERM-07/19 prereg UI', async () => {
  const accessMod = await loadMod('build/typescript/access-catalog.mjs');
  const accessSrc = fs.readFileSync(path.join(ROOT, 'src/components/access-catalog.mts'), 'utf8');
  assert(accessSrc.includes('exatamente 5 campos do Diretório'));
  assert(accessSrc.includes('PEOPLE_CADASTRAL_READ'));
  assert(accessSrc.includes('THEME_REGULARIZE_ADMIN'));

  const panelHtml = accessMod.renderIndividualPermissionsPanel({
    personId: '', opFilter: '', grants: [], available: true,
    options: {
      schemaVersion: 'member-permissions-options-v1', view: 'OPTIONS', selectedBoardId: 'DIR-001',
      boards: [{ id: 'DIR-001', name: 'Gestão 2026', startDate: '2026-06-01', endDate: '2027-05-31' }],
      areas: ['ADMINISTRACAO'],
      recipients: [{ personId: 'PES_A', displayName: 'Assessor Sintético', institutionalCode: 'GEAPA-010', functionId: 'FN_A', roleKey: 'ASSESSOR_ADMINISTRATIVO', group: 'ASSESSORIA', scopeKey: 'ADMINISTRACAO', boardId: 'DIR-001', endDate: '2027-05-31' }],
      resources: [],
      capabilities: [{ code: 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED', label: 'Minuta atribuída', areaScopeKey: 'ADMINISTRACAO', operationalTargetAvailable: true }],
      institutionalActs: [],
      availableModes: [{ code: 'DATE', label: 'Por prazo', requiresScopeRef: false, requiresResource: false }],
      canIntervene: true,
      canAssignPresidencyTask: true,
      subdelegableGrants: [{ id: 'GR_ORIGIN_1', grantorPersonId: 'PES_PRES', capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], scopeKeys: ['ADMINISTRACAO'], expiresAt: Date.now() + 86400000, targets: null, suspended: false }]
    }
  });
  assert(panelHtml.includes('name="subdelegable"'));
  assert(!panelHtml.includes('name="subdelegable" value="true" checked'), 'subdelegable must default to unchecked (false)');
  assert(panelHtml.includes('name="sourceGrantId"'));
  assert(panelHtml.includes('GR_ORIGIN_1'));
  assert(panelHtml.includes('data-presidential-intervention-box'));
  assert(panelHtml.includes('name="formalPresidentialIntervention"'));
  assert(panelHtml.includes('name="interventionJustification"'));

  const taskPanel = accessMod.renderPresidencyTasksAndPreregPanel({
    canAssign: true,
    options: {
      schemaVersion: 'member-permissions-options-v1', view: 'OPTIONS', selectedBoardId: 'DIR-001',
      boards: [], areas: ['PRESIDENCIA'],
      recipients: [{ personId: 'PES_ADV', displayName: 'Assessor Pres', institutionalCode: 'GEAPA-014', functionId: 'FN_ADV', roleKey: 'ASSESSOR_PRESIDENCIA', group: 'ASSESSORIA', scopeKey: 'PRESIDENCIA', boardId: 'DIR-001', endDate: '2027-05-31' }],
      resources: [], capabilities: [], institutionalActs: [], availableModes: []
    },
    tasks: [],
    drafts: [
      { draftId: 'DR_A1', revision: 1, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV_RH', candidateDisplayName: 'Cand A', candidateEmail: 'a@example.invalid', courseCode: 'AGRO', notes: 'Pendente RH', status: 'DRAFT_READY_FOR_RH', createsMemberLink: false, sendsInvitation: false, allowedActions: ['CONFIRM_FOR_ADMISSION', 'RETURN_FOR_REVISION', 'REJECT'], createdAt: Date.now() },
      { draftId: 'DR_A2', revision: 2, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV_RH', candidateDisplayName: 'Cand B', candidateEmail: 'b@example.invalid', courseCode: 'AGRO', notes: 'Ajustar curso', status: 'RETURNED_FOR_REVISION', createsMemberLink: false, sendsInvitation: false, allowedActions: ['UPDATE'], createdAt: Date.now() },
      { draftId: 'DR_OLD', revision: 2, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV_RH', candidateDisplayName: 'Legado', candidateEmail: 'old@example.invalid', courseCode: 'AGRO', notes: 'Histórico', status: 'CONFIRMED_AWAITING_PRESIDENCY', legacyStatusIncompatible: true, createsMemberLink: false, sendsInvitation: false, allowedActions: [], createdAt: Date.now() }
    ]
  });
  assert(taskPanel.includes('data-presidency-task-form'));
  assert(taskPanel.includes('nunca concede poderes presidenciais'));
  assert(taskPanel.includes('data-admin-prereg-review-form'));
  assert(taskPanel.includes('CONFIRM_FOR_ADMISSION'));
  assert(taskPanel.includes('RETURN_FOR_REVISION'));
  assert(taskPanel.includes('Recusar definitivamente'));
  assert(taskPanel.includes('data-admin-prereg-update-form'));
  assert(taskPanel.includes('Legado (etapa presidencial revogada)'));
  assert(!taskPanel.includes('Conferido — aguarda Presidência'));
  assert(!taskPanel.includes('CONFIRM_FOR_PRESIDENCY'));

  const mpMod = await loadMod('build/typescript/member-permissions-section.mjs');
  const mpHtml = mpMod.renderMemberPermissionsHtml({
    schemaVersion: 'member-permissions-read-v1', view: 'SELF', personId: 'PES_ADV', state: 'MEMBRO_EFETIVO',
    selfAccess: { origin: 'SELF_ACCESS', active: true }, automaticFunctions: [], grants: [], requests: [], eligibleCapabilities: [],
    assignedPresidencyTasks: [{ taskId: 'TK_1', revision: 1, boardId: 'DIR-001', assigneePersonId: 'PES_ADV', assigneeFunctionId: 'FN_ADV', assignedByPersonId: 'PES_VICE', title: 'Consolidar pauta', scopeRef: 'PAUTA_1', status: 'ASSIGNED', grantsPresidentialPowers: false, createdAt: Date.now() }],
    preregDrafts: [
      { draftId: 'DR_1', revision: 1, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Candidato Sintético', candidateEmail: 'c@example.invalid', courseCode: 'AGRO', notes: 'Triagem sintética', status: 'DRAFT_READY_FOR_RH', createsMemberLink: false, sendsInvitation: false, allowedActions: ['CONFIRM_FOR_ADMISSION', 'RETURN_FOR_REVISION', 'REJECT'], createdAt: Date.now() },
      { draftId: 'DR_2', revision: 2, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Candidato Devolvido', candidateEmail: 'c2@example.invalid', courseCode: 'AGRO', notes: 'Corrigir e-mail', status: 'RETURNED_FOR_REVISION', createsMemberLink: false, sendsInvitation: false, allowedActions: ['UPDATE'], createdAt: Date.now() },
      { draftId: 'DR_LEG', revision: 2, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Candidato Legado', candidateEmail: 'leg@example.invalid', courseCode: 'AGRO', notes: 'Registro antigo', status: 'CONFIRMED_AWAITING_PRESIDENCY', legacyStatusIncompatible: true, createsMemberLink: false, sendsInvitation: false, allowedActions: [], createdAt: Date.now() }
    ],
    canCreatePreregDraft: true,
    canReviewPreregDraft: false,
    canDirectRegisterAdmission: false
  }, null);
  assert(mpHtml.includes('data-task-ack="TK_1"'));
  assert(mpHtml.includes('data-prereg-draft-form'));
  assert(mpHtml.includes('data-prereg-review-form'));
  assert(mpHtml.includes('data-prereg-update-form'));
  assert(mpHtml.includes('Legado (etapa presidencial revogada)'));
  assert(!mpHtml.includes('Conferido — aguarda Presidência'));

  // Single RH Director: must see direct admission button (NO advisor draft form) + LINK_ENROLLMENT handoff + real linked status
  const rhHtml = mpMod.renderMemberPermissionsHtml({
    schemaVersion: 'member-permissions-read-v1', view: 'SELF', personId: 'PES_RH', state: 'MEMBRO_EFETIVO',
    selfAccess: { origin: 'SELF_ACCESS', active: true }, automaticFunctions: [], grants: [], requests: [], eligibleCapabilities: [],
    assignedPresidencyTasks: [],
    preregDrafts: [
      { draftId: 'DR_CONF', revision: 3, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Pronto', candidateEmail: 'p@example.invalid', courseCode: 'AGRO', notes: 'Conferido', status: 'CONFIRMED_BY_RH', createsMemberLink: false, sendsInvitation: false, linkedEnrollmentId: null, allowedActions: ['LINK_ENROLLMENT'], createdAt: Date.now() },
      { draftId: 'DR_INV', revision: 4, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Convidado', candidateEmail: 'i@example.invalid', courseCode: 'AGRO', notes: 'Vinculado', status: 'CONFIRMED_BY_RH', createsMemberLink: false, sendsInvitation: false, linkedEnrollmentId: 'a'.repeat(32), linkedEnrollmentStatus: 'INVITED', linkedInvitationSent: true, linkedMemberActive: false, allowedActions: [], createdAt: Date.now() },
      { draftId: 'DR_ACT', revision: 4, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Ativo', candidateEmail: 'at@example.invalid', courseCode: 'AGRO', notes: 'Concluído', status: 'CONFIRMED_BY_RH', createsMemberLink: false, sendsInvitation: false, linkedEnrollmentId: 'b'.repeat(32), linkedEnrollmentStatus: 'COMPLETED', linkedInvitationSent: true, linkedMemberActive: true, allowedActions: [], createdAt: Date.now() }
    ],
    canCreatePreregDraft: false,
    canReviewPreregDraft: true,
    canDirectRegisterAdmission: true
  }, null);
  assert(rhHtml.includes('data-prereg-direct-admission'));
  assert(!rhHtml.includes('data-prereg-draft-form'));
  assert(rhHtml.includes('data-prereg-continue-admission="DR_CONF"'));
  assert(rhHtml.includes('Convite disponível no Portal'));
  assert(rhHtml.includes('Vínculo institucional ativo'));
  assert(!rhHtml.slice(rhHtml.indexOf('data-prereg-draft="DR_INV"'), rhHtml.indexOf('data-prereg-draft="DR_ACT"')).includes('Convite enviado: não'));
  assert(!rhHtml.slice(rhHtml.indexOf('data-prereg-draft="DR_ACT"')).includes('Vínculo criado: não'));

  // Same handoff & direct button on Tab 3 (access-catalog.mts)
  const tab3Rh = accessMod.renderPresidencyTasksAndPreregPanel({
    canAssign: false, canDirectRegisterAdmission: true, options: null, tasks: [],
    drafts: [
      { draftId: 'DR_T3', revision: 3, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Tab3 Pronto', candidateEmail: 't3@example.invalid', courseCode: 'AGRO', notes: 'Conferido', status: 'CONFIRMED_BY_RH', createsMemberLink: false, sendsInvitation: false, linkedEnrollmentId: null, allowedActions: ['LINK_ENROLLMENT'], createdAt: Date.now() },
      { draftId: 'DR_T3_ACT', revision: 4, boardId: 'DIR-001', preparedByPersonId: 'PES_ADV', candidateDisplayName: 'Tab3 Ativo', candidateEmail: 't3a@example.invalid', courseCode: 'AGRO', notes: 'Concluído', status: 'CONFIRMED_BY_RH', createsMemberLink: false, sendsInvitation: false, linkedEnrollmentId: 'c'.repeat(32), linkedEnrollmentStatus: 'COMPLETED', linkedInvitationSent: true, linkedMemberActive: true, allowedActions: [], createdAt: Date.now() }
    ]
  });
  assert(tab3Rh.includes('data-prereg-direct-admission'));
  assert(tab3Rh.includes('data-prereg-continue-admission="DR_T3"'));
  assert(tab3Rh.includes('Vínculo institucional ativo'));

  // admin-cadastro-membros.js ignores legacy presidencyReviewRequired and supports sourcePreregDraftId prefill
  const admSrc = fs.readFileSync(path.join(ROOT, 'src/modules/admin-cadastro-membros.js'), 'utf8');
  assert(admSrc.includes("portal:open-member-registration"));
  assert(admSrc.includes('sourcePreregDraftId'));
  assert(!admSrc.includes('revisão prévia da Presidência'));
  assert(!admSrc.includes('data-batch-review'));
  assert(accessSrc.includes('Recusa definitiva: encerra este pré-cadastro'));
  assert(fs.readFileSync(path.join(ROOT, 'src/components/member-permissions-section.mts'), 'utf8').includes('Recusa definitiva: encerra este pré-cadastro'));

  // PERM-01: public-admin-editor must NOT disable Publish solely because draft.sourceHash exists
  const edMod = await loadMod('build/typescript/public-admin-editor.mjs');
  const basePage = {
    schemaVersion: 'canonical-editorial-page-v1', id: 'home', revision: 1, draftRevision: 1, publishedRevision: 0,
    hasDraft: true, published: false, draftEditedByDelegated: false, draftApproval: null,
    draft: { title: 'Home', subtitle: 'Sub', sourceHash: 'abc123', sections: [{ id: 's1', kind: 'text', heading: 'H', body: 'B', order: 0, published: true }] },
    publishedSnapshot: null, updatedAt: Date.now(), updatedByPersonId: 'PES_TIT'
  };
  edMod.resetEditorialStateForTest();
  edMod.setEditorialTabForTest('home');
  edMod.setEditorialViewForTest({
    schemaVersion: 'editorial-admin-view-v1', controlRevision: 1, epoch: 1,
    canManagePages: true, canManageTimeline: false, canPublishPages: true, canApproveDrafts: false,
    delegatedAdvisorOnly: false, requireDraftApprovalForDelegated: true,
    pageActions: { home: { requiresDraftApproval: false, isDraftApproved: false, canSaveDraft: true, canApproveDraft: false, canPublish: true, canUnpublish: false } },
    assignedPageIds: ['home'], pages: { home: basePage, about: null }, timeline: { revision: 0, items: [] },
    history: { home: [], about: [], timeline: [] }, mediaConfig: null, mediaRefs: {}, validUntil: Date.now() + 60000
  });
  const htmlOrdinary = edMod.renderEditorialShell();
  assert(/data-editor-action="publish"[^>]*/.test(htmlOrdinary));
  assert(!/data-editor-action="publish"[^>]*\bdisabled\b/.test(htmlOrdinary), 'Ordinary titular with draft.sourceHash MUST be able to publish without approval');
  assert(!htmlOrdinary.includes('data-editor-action="approve-draft"'), 'Titular without canApproveDrafts must not see approve button');

  edMod.setEditorialViewForTest({
    schemaVersion: 'editorial-admin-view-v1', controlRevision: 1, epoch: 1,
    canManagePages: true, canManageTimeline: false, canPublishPages: true, canApproveDrafts: true,
    delegatedAdvisorOnly: false, requireDraftApprovalForDelegated: true,
    pageActions: { home: { requiresDraftApproval: true, isDraftApproved: false, canSaveDraft: true, canApproveDraft: true, canPublish: false, canUnpublish: false } },
    assignedPageIds: ['home'], pages: { home: { ...basePage, draftEditedByDelegated: true }, about: null }, timeline: { revision: 0, items: [] },
    history: { home: [], about: [], timeline: [] }, mediaConfig: null, mediaRefs: {}, validUntil: Date.now() + 60000
  });
  const htmlPending = edMod.renderEditorialShell();
  assert(/data-editor-action="publish"[^>]*\bdisabled\b/.test(htmlPending), 'Delegated draft requiring approval MUST disable publish until approved');
  assert(htmlPending.includes('data-editor-action="approve-draft"'), 'Director must see approve button');

  edMod.setEditorialViewForTest({
    schemaVersion: 'editorial-admin-view-v1', controlRevision: 1, epoch: 1,
    canManagePages: true, canManageTimeline: false, canPublishPages: true, canApproveDrafts: true,
    delegatedAdvisorOnly: false, requireDraftApprovalForDelegated: true,
    pageActions: { home: { requiresDraftApproval: true, isDraftApproved: true, canSaveDraft: true, canApproveDraft: false, canPublish: true, canUnpublish: false } },
    assignedPageIds: ['home'], pages: { home: { ...basePage, draftEditedByDelegated: true, draftApproval: { approvedByPersonId: 'PES_COM', approvedAt: Date.now(), draftSourceHash: 'abc123' } }, about: null }, timeline: { revision: 0, items: [] },
    history: { home: [], about: [], timeline: [] }, mediaConfig: null, mediaRefs: {}, validUntil: Date.now() + 60000
  });
  const htmlApproved = edMod.renderEditorialShell();
  assert(!/data-editor-action="publish"[^>]*\bdisabled\b/.test(htmlApproved), 'Approved delegated draft MUST enable publish');
  edMod.resetEditorialStateForTest();
});
