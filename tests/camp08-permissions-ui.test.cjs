'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const loadMod = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

test('CAMP-08 Portal: access-catalog preserves people-access-catalog-v1 compat and renders 4 accessible DS V2 tabs', async () => {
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

    // Legacy compat render
    const legacyHtml = mod.renderAccessCatalog(sampleCatalog);
    assert(legacyHtml.includes('Perfis e permissões'));
    assert(legacyHtml.includes('Catálogo sintético de teste.'));

    // 4-tab DS V2 workspace render
    const wsHtml = mod.renderPermissionsWorkspace({
      activeTab: 'perfis',
      panelHtml: mod.renderCatalogProfilesPanel(sampleCatalog)
    });
    dom.window.document.body.innerHTML = wsHtml;
    const tabs = [...dom.window.document.querySelectorAll('[role="tab"]')];
    assert.equal(tabs.length, 4);
    assert.deepEqual(tabs.map((t) => t.dataset.permTab), ['perfis', 'individuais', 'assessorias', 'historico']);
    assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
    assert.equal(tabs[1].getAttribute('aria-selected'), 'false');

    // Individual permissions tab (with active/suspended grants)
    const indHtml = mod.renderIndividualPermissionsPanel({
      personId: 'PES_ADV_COM',
      opFilter: '',
      available: true,
      grants: [{
        id: 'GR_1', schemaVersion: 'member-explicit-grant-v14', revision: 1, grantKind: 'ADVISOR_DELEGATION',
        origin: 'ADVISOR_DELEGATION', active: true, suspended: false, revokedAt: null, revokedReason: null,
        capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], scopeKeys: ['COMUNICACAO'], targets: null,
        grantScopeMode: 'DOCUMENT', singleUse: false, singleUseConsumedAt: null,
        grantorPersonId: 'PES_DIR', grantorFunctionId: 'FN_DIR', granteePersonId: 'PES_ADV_COM', granteeFunctionId: 'FN_ADV',
        sourceGrantId: null, expiresAt: Date.now() + 86400000, effectiveAuthorized: true, effectiveReason: null, effectiveExpiresAt: Date.now() + 86400000
      }]
    });
    assert(indHtml.includes('Editar rascunho de conteúdo público atribuído'));
    assert(indHtml.includes('data-perm-grant-issue-form'));
    assert(indHtml.includes('data-grant-action="GRANT_SUSPEND"'));
    assert(indHtml.includes('data-grant-action="GRANT_REVOKE"'));

    const previewHtml = mod.renderImpactPreviewBox({
      preview: {
        action: 'GRANT_REVOKE',
        impact: { effect: 'GRANT_REVOKE', capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], dependentGrantsAffected: ['GR_CHILD_1'], selfAccessPreserved: true },
        documentHash: 'a'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000
      },
      request: { operationId: 'b'.repeat(32), input: {}, documentHash: 'a'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000, digest: 'c'.repeat(64) }
    }, 'Resumo de revogação');
    assert(previewHtml.includes('Delegações dependentes afetadas: 1'));
    assert(previewHtml.includes('Acesso próprio (SELF): Sim (preservado)'));
    assert(previewHtml.includes('Editar rascunho de conteúdo público atribuído'));

    // Advisories tab explicitly states 0 restored permissions
    const advHtml = mod.renderAdvisoriesPanel({
      available: true,
      transitions: [{
        transitionId: 'TR_1', revision: 1, boardId: 'DIR-001', scopeKey: 'COMUNICACAO',
        personId: 'PES_ADV_COM', functionId: 'FN_ADV', state: 'CONFIRMATION_PENDING',
        linkPreserved: true, successorDirectorPersonId: 'PES_DIR', outgoingDirectorPersonId: 'PES_OUT',
        windowStartDate: '2026-12-20', windowEndDateExclusive: '2027-01-04', windowEndsAtExclusive: Date.now() + 86400000,
        restoredPermissions: []
      }]
    });
    assert(advHtml.includes('Confirmar o vínculo não restaura permissões anteriores'));
    assert(advHtml.includes('Confirmação pendente'));
    assert(advHtml.includes('data-adv-action="ADVISORY_TRANSITION_CONFIRM"'));

    // History tab explicitly notes ex-member history stays in Directory
    const histHtml = mod.renderHistoryPanel({
      available: true,
      filter: '',
      page: 1,
      events: [{ operationId: 'a'.repeat(32), action: 'GRANT_ISSUE', targetId: 'GR_1', actorPersonId: 'PES_DIR', reason: 'Apoio editorial', at: Date.now() }]
    });
    assert(histHtml.includes('O histórico cadastral de ex-membros permanece restrito ao Diretório.'));
    assert(histHtml.includes('Concessão ou delegação registrada'));
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});

test('CAMP-08 Portal: minhas-permissoes is registered strictly as personal category and public Configurações stays unchanged', async () => {
  const settings = await loadMod('build/typescript/portal-settings.mjs');
  const publicIds = settings.SETTINGS_CATEGORIES.filter((c) => c.group === 'public').map((c) => c.id);
  const personalIds = settings.SETTINGS_CATEGORIES.filter((c) => c.group === 'personal').map((c) => c.id);
  assert.deepEqual(publicIds, ['aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade']);
  assert(personalIds.includes('minhas-permissoes'));
  assert.equal(settings.isPersonalSettingsCategory('minhas-permissoes'), true);
  assert.equal(settings.resolveSettingsCategoryFromHash('#/configuracoes/minhas-permissoes'), 'minhas-permissoes');

  const unauthHtml = settings.renderPortalSettingsHtml({ preference: 'light', effective: 'light', systemTheme: 'light' }, {
    activeCategory: 'minhas-permissoes',
    eligiblePersonal: false
  });
  assert(!unauthHtml.includes('data-settings-category="minhas-permissoes"'), 'Public Configurações must never expose minhas-permissoes');

  const authHtml = settings.renderPortalSettingsHtml({ preference: 'light', effective: 'light', systemTheme: 'light' }, {
    activeCategory: 'minhas-permissoes',
    eligiblePersonal: true
  });
  assert(authHtml.includes('data-settings-category="minhas-permissoes"'), 'Authenticated personal Configurações must expose minhas-permissoes');
});

test('CAMP-08 Portal: member-permissions-section shows request form only when eligible and supports preview-then-execute queue', async () => {
  const mod = await loadMod('build/typescript/member-permissions-section.mjs');
  const baseSelf = {
    schemaVersion: 'member-permissions-read-v1',
    view: 'SELF',
    personId: 'PES_PLAIN',
    state: 'MEMBRO_EFETIVO',
    selfAccess: { origin: 'SELF_ACCESS', active: true },
    automaticFunctions: [],
    grants: [],
    requests: [],
    eligibleCapabilities: []
  };
  const plainHtml = mod.renderMemberPermissionsHtml(baseSelf, null);
  assert(plainHtml.includes('Acesso próprio do membro'));
  assert(!plainHtml.includes('data-perm-request-form'), 'Ineligible members must not see request form');

  const advHtml = mod.renderMemberPermissionsHtml({
    ...baseSelf,
    personId: 'PES_ADV',
    automaticFunctions: [{ idVigencia: 'FN_1', roleKey: 'ASSESSOR_COMUNICACAO', group: 'ASSESSORIA', scopeKey: 'COMUNICACAO', boardId: 'DIR-001', endDate: '2027-05-31', origin: 'ACTIVE_ROLE_FUNCTION' }],
    eligibleCapabilities: [{
      capability: 'PUBLIC_CONTENT_DRAFT_EDIT', permId: 'PERM-01', areaScopeKey: 'COMUNICACAO',
      grantKind: 'ADVISOR_DELEGATION', boardId: 'DIR-001', functionId: 'FN_1', roleKey: 'ASSESSOR_COMUNICACAO',
      allowedActions: ['SAVE_DRAFT'], allowedFields: ['pages'], requiresExplicitResource: true
    }],
    requests: [{
      requestId: 'REQ_1', revision: 1, status: 'PENDING', grantKind: 'ADVISOR_DELEGATION',
      requesterPersonId: 'PES_ADV', requesterUid: 'CF_ADV', requesterFunctionId: 'FN_1', requesterRoleKey: 'ASSESSOR_COMUNICACAO',
      boardId: 'DIR-001', targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'],
      capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], grantScopeMode: 'DOCUMENT', scopeRef: null,
      targets: { allowedResources: ['canonicalEditorial/home'], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
      allowedActions: ['SAVE_DRAFT'], fieldMasks: null, singleUse: false,
      requestedExpiresAt: Date.now() + 86400000, justification: 'Apoio na revisao', createdAt: Date.now(),
      decidedAt: null, decidedByPersonId: null, decision: null, decisionReason: null, resultingGrantId: null
    }]
  }, null);
  assert(advHtml.includes('data-perm-request-form'), 'Eligible advisors must see contextual request form');
  assert(advHtml.includes('data-perm-cancel-req="REQ_1"'), 'Requester must see cancel button on PENDING request');

  // Verify zero raw hex colors and zero --geapa-p-* in new TS files
  for (const rel of ['src/components/permissions-client.mts', 'src/components/member-permissions-section.mts', 'src/components/access-catalog.mts']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.deepEqual(src.match(/#[0-9a-fA-F]{3,8}\b/g) || [], [], `${rel} must not contain raw hex color literals`);
    assert(!src.includes('--geapa-p-'), `${rel} must not reference primitive --geapa-p-* tokens`);
  }
});
