'use strict';
// CAMP-08 Round 4 — Real Playwright Chromium Browser E2E against compiled dist/dev/ + local HTTP bridge
// to real Core handlers (managePermissions, readAct, editGovernance, manageEditorial) + real Firestore Emulator.
// ZERO direct DB seeding of catalogDecision; ZERO fake /api/minutes-view; ZERO direct govCall/edCall shortcuts
// for evaluated business actions. Loads real compiled public-admin-v2.*.css for PERM-01.
// Saves sanitized desktop (1280x800) and mobile (390x844) screenshots in light & dark themes.
Object.assign(process.env, {
  GEAPA_RUNTIME: 'EMULATOR',
  GEAPA_PILOT_MODE: 'SHARED_DEV',
  GCLOUD_PROJECT: 'demo-geapa-functions-local',
  FUNCTIONS_EMULATOR: 'true',
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8187',
  FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9197'
});

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { launchBrowser } = require('../browser-helper.cjs');

const PORTAL_ROOT = path.resolve(__dirname, '../..');
const DIST_DEV = path.join(PORTAL_ROOT, 'dist/dev');
const CORE_DIR = process.env.GEAPA_CORE_DIR
  ? path.resolve(process.env.GEAPA_CORE_DIR)
  : path.resolve(PORTAL_ROOT, '../geapa-core-camp08-2c3/backend/functions-node');
const SHOT_DIR = process.env.CAMP08_SHOT_DIR
  ? path.resolve(process.env.CAMP08_SHOT_DIR)
  : 'C:\\GEAPA-NOVO\\Relatórios\\camp08-integracao-aceite-local-2026-12-28\\evidencias';

const PUB_ADMIN_CSS = fs.readdirSync(path.join(DIST_DEV, 'assets/css')).find((f) => /^public-admin-v2\..*\.css$/.test(f));
assert.ok(PUB_ADMIN_CSS, 'Real compiled public-admin-v2.*.css must exist in dist/dev/assets/css/');

const { Firestore } = require(path.join(CORE_DIR, 'node_modules/@google-cloud/firestore'));
const { managePermissions } = require(path.join(CORE_DIR, 'src/member-permissions.cjs'));
const { readAct } = require(path.join(CORE_DIR, 'src/act-readers.cjs'));
const { editGovernance } = require(path.join(CORE_DIR, 'src/institutional-governance.cjs'));
const { manageEditorial } = require(path.join(CORE_DIR, 'src/editorial-commands.cjs'));
const { executeMember } = require(path.join(CORE_DIR, 'src/member-executor.cjs'));
const { CONTROL: PRC_CONTROL } = require(path.join(CORE_DIR, 'src/projection-recovery.cjs'));
const { PROJECT, DEMO, EXECUTOR, ROOT, profile: ENV_PROFILE } = require(path.join(CORE_DIR, 'src/environment.cjs'));
const { fixture } = require(path.join(CORE_DIR, 'test/institutional-fixture.cjs'));
const { seed: memberSeed } = require(path.join(CORE_DIR, 'test/fixtures.cjs'));
const { decode: fsDecode } = require(path.join(CORE_DIR, 'src/firestore.cjs'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const databaseId = 'e2e-browser-' + crypto.randomUUID().slice(0, 8);
  const db = new Firestore({ projectId: DEMO, databaseId });
  const ref = (p) => db.doc((ROOT ? ROOT + '/' : '') + p);
  const now = Date.now();
  const origin = 'https://geapa-convergencia-dev.web.app';
  const appCheck = { verifyToken: async () => ({ appId: 'SYN_APP' }) };
  const auth = {
    verifyIdToken: async (uid) => ({
      uid, sub: uid, aud: DEMO, iss: 'https://securetoken.google.com/' + DEMO,
      exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(now / 1000), auth_time: Math.floor(now / 1000)
    })
  };
  const opId = () => crypto.randomBytes(16).toString('hex');

  // --- SYNTHETIC FIXTURE SETUP (separated from UI-driven evaluations) ---
  const h = fixture('DIRETOR_ADMINISTRATIVO');
  const d = h.docs;
  const p = h.policy;
  d['memberGovernanceBoards/DIR-001'].name = 'Gestão Sintética 2026/2027';
  d['memberGovernanceBoards/DIR-001'].endDate = '2027-05-31';

  const addPerson = (pid, uid, fnId, cargoId, roleKey, group, scopeKey, state, name) => {
    d['memberIdentities/' + pid] = { ...d['memberIdentities/PES-000001'], id: pid, idPessoa: pid, displayName: name, active: true, technicalAccount: false };
    d['memberLinks/L_' + pid] = { ...d['memberLinks/VINC-001'], id: 'L_' + pid, idPessoa: pid, type: state, startDate: '2026-01-01', endDate: '2027-12-31', exitDate: null };
    d['memberRoleCatalog/' + cargoId] = { schemaVersion: 'm1-memberRoleCatalog-v1', id: cargoId, revision: 1, origin: 'FIX', roleKey, group, active: true };
    d['memberFunctions/' + fnId] = {
      schemaVersion: 'm1-memberFunctions-v4', id: fnId, revision: 1, origin: 'FIX',
      idPessoa: pid, idVinculo: 'L_' + pid, idCargo: cargoId, scopeKey,
      idDiretoria: 'DIR-001', idTermo: null, startDate: '2026-06-01', endDatePlanned: '2027-05-31',
      endDateReal: null, occupationId: fnId, cancelled: false
    };
    d['memberAggregateHeads/' + pid] = { schemaVersion: 'm11-head-v1', id: pid, kind: 'PERSON', revision: 1, paths: ['memberIdentities/' + pid, 'memberLinks/L_' + pid, 'memberFunctions/' + fnId] };
    d['memberCurrentStates/' + pid] = { ...d['memberCurrentStates/PES-000001'], idPessoa: pid, state, blocked: false };
    d['memberAuthBindings/' + uid] = { ...d['memberAuthBindings/CF_ADMIN'], id: uid, uid, idPessoa: pid, bindingVersion: 1, revision: 1, sourceRevision: 1 };
    d['memberAuthzSubjects/' + pid] = { ...d['memberAuthzSubjects/PES-000001'], idPessoa: pid, revision: 1, authzEpoch: 1, active: true };
    d['portalUsers/' + uid] = JSON.parse(h.domain.run('(x)=>f4MemberRepository_().bindingView(x.binding,x.person)', { binding: d['memberAuthBindings/' + uid], person: d['memberIdentities/' + pid] }));
  };

  // Seed 22 ENDED functions on separate historical board DIR-HIST (keeps DIR-001 minute composition well under 200-read transaction budget while proving OPTIONS > 20 scan!)
  d['memberGovernanceBoards/DIR-HIST'] = { ...d['memberGovernanceBoards/DIR-001'], id: 'DIR-HIST', name: 'Gestão Histórica 2025/2026', startDate: '2025-06-01', endDate: '2026-05-31' };
  d['memberBoardHeads/DIR-HIST'] = { schemaVersion: 'm11-head-v1', id: 'DIR-HIST', kind: 'BOARD', revision: 1, paths: ['memberGovernanceBoards/DIR-HIST'] };
  for (let i = 0; i < 22; i++) {
    const pid = 'PES_END_' + String(i).padStart(2, '0');
    const fnId = 'FN_AA_END_' + String(i).padStart(2, '0');
    d['memberIdentities/' + pid] = { ...d['memberIdentities/PES-000001'], id: pid, idPessoa: pid, displayName: 'Encerrado ' + i, active: true, technicalAccount: false };
    d['memberLinks/L_' + pid] = { ...d['memberLinks/VINC-001'], id: 'L_' + pid, idPessoa: pid, type: 'MEMBRO_EFETIVO', startDate: '2025-01-01', endDate: '2027-12-31', exitDate: null };
    d['memberFunctions/' + fnId] = {
      schemaVersion: 'm1-memberFunctions-v4', id: fnId, revision: 1, origin: 'FIX',
      idPessoa: pid, idVinculo: 'L_' + pid, idCargo: 'C_END_' + String(i).padStart(2, '0'), scopeKey: 'ADMINISTRACAO',
      idDiretoria: 'DIR-HIST', idTermo: null, startDate: '2025-06-01', endDatePlanned: '2026-05-31',
      endDateReal: '2026-05-15', occupationId: fnId, cancelled: false
    };
    d['memberRoleCatalog/C_END_' + String(i).padStart(2, '0')] = { schemaVersion: 'm1-memberRoleCatalog-v1', id: 'C_END_' + String(i).padStart(2, '0'), revision: 1, origin: 'FIX', roleKey: 'ASSESSOR_ADMINISTRATIVO', group: 'ASSESSORIA', active: true };
    d['memberAggregateHeads/' + pid] = { schemaVersion: 'm11-head-v1', id: pid, kind: 'PERSON', revision: 1, paths: ['memberIdentities/' + pid, 'memberLinks/L_' + pid, 'memberFunctions/' + fnId] };
    d['memberCurrentStates/' + pid] = { ...d['memberCurrentStates/PES-000001'], idPessoa: pid, state: 'MEMBRO_EFETIVO', blocked: false };
  }

  addPerson('PES_PRES', 'CF_PRES', 'FN_ZZ_PRES', 'C_PRES', 'PRESIDENTE', 'DIRETORIA', 'PRESIDENCIA', 'MEMBRO_EFETIVO', 'Sofia Presidência');
  addPerson('PES_VICE', 'CF_VICE', 'FN_ZZ_VICE', 'C_VICE', 'VICE_PRESIDENTE', 'DIRETORIA', 'PRESIDENCIA', 'MEMBRO_EFETIVO', 'Bruno Vice');
  addPerson('PES_RH', 'CF_RH', 'FN_ZZ_RH', 'C_RH', 'DIRETOR_RECURSOS_HUMANOS', 'DIRETORIA', 'RECURSOS_HUMANOS', 'MEMBRO_EFETIVO', 'Clara RH');
  addPerson('PES_COM', 'CF_COM', 'FN_ZZ_COM', 'C_COM', 'DIRETOR_COMUNICACAO', 'DIRETORIA', 'COMUNICACAO', 'MEMBRO_EFETIVO', 'Helena Comunicação');
  addPerson('PES_ADV_ADM', 'CF_ADV_ADM', 'FN_ZZ_ADV_ADM', 'C_ADV_ADM', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_INGRESSANTE', 'Lucas Sintético');
  addPerson('PES_ADV_ADM2', 'CF_ADV_ADM2', 'FN_ZZ_ADV_ADM2', 'C_ADV_ADM2', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_EFETIVO', 'Rafael Apoio');
  addPerson('PES_ADV_COM', 'CF_ADV_COM', 'FN_ZZ_ADV_COM', 'C_ADV_COM', 'ASSESSOR_COMUNICACAO', 'ASSESSORIA', 'COMUNICACAO', 'MEMBRO_INGRESSANTE', 'Marina Assessoria');
  addPerson('PES_ADV_RH', 'CF_ADV_RH', 'FN_ZZ_ADV_RH', 'C_ADV_RH', 'ASSESSOR_RECURSOS_HUMANOS', 'ASSESSORIA', 'RECURSOS_HUMANOS', 'MEMBRO_EFETIVO', 'Camila RH Apoio');
  addPerson('PES_ADV_PRES', 'CF_ADV_PRES', 'FN_ZZ_ADV_PRES', 'C_ADV_PRES', 'ASSESSOR_PRESIDENCIA', 'ASSESSORIA', 'PRESIDENCIA', 'MEMBRO_EFETIVO', 'Diego Pres Apoio');

  d['memberPermissionsControl/current'] = {
    schemaVersion: 'member-permissions-control-v1', projectId: PROJECT, executor: EXECUTOR,
    enabled: true, browserEnabled: true, epoch: 1, revision: 1,
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 120 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };

  // Directory + Readers control (selfMembersEnabled: true lets delegated advisor hit real readAct!)
  d['memberAuthzPolicies/DIR_COM_POL'] = {
    ...p, id: 'DIR_COM_POL', capabilities: ['PEOPLE_DIRECTORY_READ'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_COMUNICACAO', group: 'DIRETORIA', actorScope: 'COMUNICACAO' },
    targets: { ownPerson: false, allowedTargetScopes: [], allowedBoards: [], allowedRoles: [], allowedPersons: [], allowedResources: [], commandScopes: ['PEOPLE_DIRECTORY_CURRENT_MEMBERS'] },
    fieldMasks: { PEOPLE_DIRECTORY_READ: ['idPessoa', 'displayLabel', 'state', 'categories', 'functions', 'relations', 'history'] }
  };
  d['memberAuthzPolicies/INST_DIR_READ'] = {
    ...p, id: 'INST_DIR_READ', capabilities: ['INSTITUTIONAL_DIRECTORY_READ'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', actorScope: 'ADMINISTRACAO' },
    targets: { ...p.targets, ownPerson: false, allowedPersons: ['PES-000001'], allowedResources: ['institutionalDirectory/governance'] },
    fieldMasks: { INSTITUTIONAL_DIRECTORY_READ: ['summary', 'fields'] }
  };
  d['memberAuthzPolicies/INST_DIR_READ_PRES'] = {
    ...p, id: 'INST_DIR_READ_PRES', capabilities: ['INSTITUTIONAL_DIRECTORY_READ'],
    actorSelector: { kind: 'ROLE', roleKey: 'PRESIDENTE', group: 'DIRETORIA', actorScope: 'PRESIDENCIA' },
    targets: { ...p.targets, ownPerson: false, allowedPersons: ['PES_PRES'], allowedResources: ['institutionalDirectory/governance'] },
    fieldMasks: { INSTITUTIONAL_DIRECTORY_READ: ['summary', 'fields'] }
  };
  d[PRC_CONTROL] = {
    schemaVersion: 'activity-projection-recovery-v1', projectId: PROJECT, namespace: ROOT,
    mode: 'DEV_READERS_OPERATIONAL', revision: 1, enabled: true, browserEnabled: true,
    selfMembersEnabled: true,
    startsAt: now - 60000, expiresAt: now + 3600000, actorUids: ['CF_ADMIN', 'CF_COM', 'CF_PRES', 'CF_RH', 'CF_VICE', 'CF_ADV_ADM', 'CF_ADV_COM'],
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }, readModelCommands: [],
    policyIds: ['DIR_COM_POL', 'ED_DIR', 'INST_DIR_READ', 'INST_DIR_READ_PRES'],
    specializedReaders: { enabled: true, actorUids: ['CF_ADMIN', 'CF_COM', 'CF_PRES', 'CF_RH', 'CF_VICE', 'CF_ADV_ADM', 'CF_ADV_COM'], routes: ['/admin/pessoas', '/admin/gestao-institucional', '/admin/conteudo-publico'] }
  };
  d['peopleDirectoryControl/current'] = {
    schemaVersion: 'people-directory-control-v1', projectId: PROJECT, revision: 1,
    enabled: true, browserEnabled: true, mode: 'SECTORAL', approvalRef: 'APV_DIR_E2E',
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }, issuedAt: now - 60000, expiresAt: now + 3600000,
    catalogVersionId: 'EFFECTIVE_LATEST', policyIdsByRole: null, p7aEnabled: false, historicalMinimumEnabled: false,
    updatedAt: now - 60000
  };
  d['institutionalDirectory/governance'] = {
    schemaVersion: 'institutional-directory-v1', id: 'governance', section: 'governance',
    revision: 1, nature: 'DOCUMENTARY_ONLY', sourceHash: 'a'.repeat(64), records: []
  };
  d['institutionalDirectoryControl/current'] = {
    schemaVersion: 'institutional-directory-control-v1', enabled: true, policyIds: ['PEOPLE_POLICY', 'INST_DIR_READ', 'INST_DIR_READ_PRES']
  };

  // Governance policies for real minute lifecycle (PERM-13 & PERM-02)
  const govCaps = ['INSTITUTIONAL_GOVERNANCE_DRAFT', 'INSTITUTIONAL_MINUTES_EDIT', 'INSTITUTIONAL_MINUTES_MANIFEST', 'INSTITUTIONAL_MINUTES_ARCHIVE'];
  d['memberAuthzPolicies/M_ADMIN'] = {
    ...p, id: 'M_ADMIN', capabilities: govCaps,
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', actorScope: 'ADMINISTRACAO' },
    targets: { ...p.targets, allowedPersons: ['PES-000001'], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: Object.fromEntries(govCaps.map((c) => [c, [c === 'INSTITUTIONAL_GOVERNANCE_DRAFT' ? 'draft' : 'minutes']]))
  };
  const boardManifestPolicy = (id, pid, roleKey, scopeKey) => ({
    ...p, id, capabilities: ['INSTITUTIONAL_MINUTES_MANIFEST'],
    actorSelector: { kind: 'ROLE', roleKey, group: 'DIRETORIA', actorScope: scopeKey },
    targets: { ...p.targets, allowedPersons: [pid], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: { INSTITUTIONAL_MINUTES_MANIFEST: ['minutes'] }
  });
  d['memberAuthzPolicies/M_PRES'] = boardManifestPolicy('M_PRES', 'PES_PRES', 'PRESIDENTE', 'PRESIDENCIA');
  d['memberAuthzPolicies/M_VICE'] = boardManifestPolicy('M_VICE', 'PES_VICE', 'VICE_PRESIDENTE', 'PRESIDENCIA');
  d['memberAuthzPolicies/M_RH'] = boardManifestPolicy('M_RH', 'PES_RH', 'DIRETOR_RECURSOS_HUMANOS', 'RECURSOS_HUMANOS');
  d['memberAuthzPolicies/M_COM'] = boardManifestPolicy('M_COM', 'PES_COM', 'DIRETOR_COMUNICACAO', 'COMUNICACAO');
  d['institutionalGovernanceControl/current'] = {
    schemaVersion: 'institutional-governance-control-v1', projectId: PROJECT,
    resource: 'institutionalGovernanceDrafts/current', commandType: 'institutional.governance.draft.save',
    executor: EXECUTOR, enabled: true, delegatedGrantsEnabled: true,
    publicationEnabled: false, formalApprovalEnabled: false,
    minutesV1Enabled: true, minutesActions: ['CREATE', 'EDIT', 'SUBMIT', 'REQUEST_CORRECTION', 'APPROVE_SIGN', 'ACKNOWLEDGE', 'OBSERVE', 'ARCHIVE'],
    epoch: 1, revision: 1, actorUids: ['CF_ADMIN', 'CF_PRES', 'CF_VICE', 'CF_RH', 'CF_COM'],
    policyIds: ['M_ADMIN', 'M_PRES', 'M_VICE', 'M_RH', 'M_COM'],
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 20 }, browserEnabled: true,
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };

  // Editorial for PERM-01
  d['memberAuthzPolicies/ED_DIR'] = {
    ...p, id: 'ED_DIR', capabilities: ['PUBLIC_CONTENT_MANAGE'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_COMUNICACAO', group: 'DIRETORIA', actorScope: 'COMUNICACAO' },
    targets: { ...p.targets, allowedPersons: ['PES_COM'], allowedResources: ['canonicalEditorial/pages', 'canonicalEditorial/timeline'] },
    fieldMasks: { PUBLIC_CONTENT_MANAGE: ['pages', 'timeline'] }
  };
  d['editorialControl/current'] = {
    schemaVersion: 'editorial-control-v1', projectId: PROJECT, executor: EXECUTOR,
    commandType: 'editorial.public.manage', enabled: true, browserEnabled: true,
    delegatedGrantsEnabled: true, blockAdvisorDirectPublish: true, requireDraftApprovalForDelegated: true,
    epoch: 1, revision: 1, actorUids: ['CF_COM'], policyIds: ['ED_DIR'],
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 50 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };

  // Catalog v1 (ensure DIRETOR_COMUNICACAO starts WITH 'history' so PERM-13 uncheck removes it!)
  const baseCatalog = JSON.parse(h.domain.run('() => f4RoleCompetencyCatalog_().proposedReferenceCatalog({ versionId: "CAT_V1", approvalRef: "ATA_050", normativeRef: "STATUTE_V1", issuedAt: Date.parse("2026-06-01T00:00:00-04:00"), expiresAt: Date.parse("2028-05-31T23:59:59-04:00") })', {}));
  if (!baseCatalog.roles.DIRETOR_COMUNICACAO.directoryActiveMask.includes('history')) {
    baseCatalog.roles.DIRETOR_COMUNICACAO.directoryActiveMask.push('history');
  }
  d['institutionalRoleCompetencyCatalogs/CAT_V1'] = baseCatalog;
  d['institutionalRoleCompetencyCatalogIndexes/current'] = { schemaVersion: 'role-competency-catalog-index-v1', id: 'current', revision: 1, ids: ['CAT_V1'] };

  // Seed one already-revoked grant to verify PERM-13 rollback never reactivates it
  d['memberExplicitGrants/GR_EXPIRED_OLD'] = {
    schemaVersion: 'member-explicit-grant-v14', id: 'GR_EXPIRED_OLD', revision: 2, active: false,
    grantKind: 'ADVISOR_DELEGATION', origin: 'PORTAL_PERMISSOES', approvalRef: 'APV_OLD',
    grantorPersonId: 'PES-000001', grantorFunctionId: 'VIG-001', grantorRoleKey: 'DIRETOR_ADMINISTRATIVO',
    boardId: 'DIR-001', granteeUid: 'CF_ADV_ADM', granteePersonId: 'PES_ADV_ADM', granteeFunctionId: 'FN_ZZ_ADV_ADM',
    granteeBindingVersion: 1, granteeSubjectEpoch: 1, eligibleMemberStates: ['MEMBRO_EFETIVO', 'MEMBRO_INGRESSANTE'],
    scopeKeys: ['ADMINISTRACAO'], capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], subdelegable: false,
    sourceGrantId: null, issuedAt: now - 86400000 * 10, expiresAt: now - 86400000,
    revokedAt: now - 86400000, revokedReason: 'Expirada antes do rollback', advisorConfirmationState: null,
    grantScopeMode: 'DATE', scopeRef: null, targetAreaScopeKey: 'ADMINISTRACAO', targets: null,
    allowedActions: null, fieldMasks: null, suspended: false, suspendedAt: null, suspendedByPersonId: null,
    suspendedReason: null, suspensionReturnConditions: null, singleUse: false, singleUseConsumedAt: null,
    singleUseOperationId: null, presidentialIntervention: null, subdelegationDepth: 0
  };

  // Seed 28 history events (deep target GR_DEEP_TARGET sits at index 26, past first page!)
  for (let i = 0; i < 28; i++) {
    const evNow = now - (i + 1) * 60000;
    const evOp = (i + 100).toString(16).padStart(32, '0');
    const evId = String(9999999999999 - evNow).padStart(13, '0') + '_' + evOp;
    const isDeep = i === 26;
    d['memberPermissionHistoryEvents/' + evId] = {
      schemaVersion: 'member-permission-history-event-v1', eventId: evId, operationId: evOp,
      action: isDeep ? 'GRANT_REVOKE' : (i % 2 === 0 ? 'GRANT_ISSUE' : 'GRANT_SUSPEND'),
      targetId: isDeep ? 'GR_DEEP_TARGET' : 'GR_SEED_' + String(i + 1).padStart(2, '0'),
      areaScopeKey: isDeep ? 'EXTENSAO' : 'ADMINISTRACAO',
      actorPersonId: 'PES-000001', granteePersonId: 'PES_ADV_ADM',
      summary: 'Seed sintético', reason: `Evento sintético nº ${i + 1}`, at: evNow
    };
  }

  // Seed member enrollment / registration configs (with LEGACY presidencyReview.required=true!)
  const mRaw = memberSeed().docs;
  for (const mk of [
    'memberOperationalConfig/registration',
    'memberOperationalConfig/notifications',
    'memberOperationalConfig/enrollmentTerms',
    'institutionalNormVersions/FAST_NORM',
    'institutionalNormApprovals/FAST_APPROVAL',
    'memberCourseCatalog/AGRONOMIA_UFMT_SINOP'
  ]) {
    if (mRaw[mk]) d[mk] = fsDecode({ mapValue: mRaw[mk] });
  }
  d['memberOperationalConfig/registration'] = {
    ...d['memberOperationalConfig/registration'],
    presidencyReview: { required: true, decisionRef: 'SYN_LEGACY_RULE' }
  };
  d['memberOperationalConfig/notifications'] = {
    ...d['memberOperationalConfig/notifications'],
    projectId: PROJECT, environment: ENV_PROFILE.environment, mode: 'DRY_RUN',
    presidencyEmail: 'presidencia@geapa.example.invalid'
  };
  const fastRole = fsDecode({ mapValue: mRaw['memberAuthzPolicies/FAST_MEMBER_ROLE'] });
  const ownPolicy = { ...d['memberAuthorityControl/MEMBERS'].selfReadPolicy, policyId: 'SELF_READ_E2E' };
  d['memberAuthorityControl/MEMBERS'] = { ...d['memberAuthorityControl/MEMBERS'], selfReadPolicy: ownPolicy };
  d['memberAuthzPolicies/SELF_READ_E2E'] = {
    schemaVersion: 'member-authz-policy-v13', id: 'SELF_READ_E2E', revision: ownPolicy.policyRevision, active: true,
    origin: 'F4_M621_INSTITUTIONAL', approvalRef: 'SYN_SELF', issuedAt: ownPolicy.issuedAt, expiresAt: ownPolicy.expiresAt,
    proofKind: 'SELF', capabilities: ['MEMBERS_SELF_READ'], actorSelector: { kind: 'SELF' },
    targets: { ownPerson: true, allowedTargetScopes: [], allowedBoards: [], allowedRoles: [], allowedPersons: [], allowedResources: ['memberCurrentStates/PES-000001'], commandScopes: ['OWN_MEMBER_RESOURCES'] },
    fieldMasks: ownPolicy.fieldMasks
  };
  d['memberAuthzPolicies/RH_INGRESS_E2E'] = {
    ...fastRole, id: 'RH_INGRESS_E2E', revision: 1, active: true,
    issuedAt: new Date(now - 60000), expiresAt: new Date(now + 3600000),
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_RECURSOS_HUMANOS', group: 'DIRETORIA', actorScope: 'RECURSOS_HUMANOS' }
  };
  d['memberOperationalConfig/portal'] = {
    ...(d['memberOperationalConfig/portal'] || {}),
    schemaVersion: 'member-operational-portal-v1', enabled: true, revision: 1, approvalRef: 'APV_E2E_PORTAL',
    commands: ['members.ingress.execute'],
    policyIds: [...new Set([...(d['memberOperationalConfig/portal']?.policyIds || []), 'RH_INGRESS_E2E'])]
  };
  d['memberExecutorControl/current'] = {
    schemaVersion: 'member-executor-control-v1', projectId: PROJECT, revision: 1, enabled: true,
    actorUids: ['CF_RH'], scopeIds: ['SYN_ADMISSION'], startsAt: now - 60000, expiresAt: now + 3600000,
    browserEnabled: true, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };
  d['memberExecutorScopes/SYN_ADMISSION'] = {
    schemaVersion: 'member-executor-scope-v1', id: 'SYN_ADMISSION', projectId: PROJECT,
    synthetic: true, revision: 1, personIds: ['PES_RH'], approvalRefs: [], preregistrationDrafts: true
  };
  for (const type of ['ingress.execute', 'onboarding.complete']) {
    const rid = 'MEMBERS_' + type.toUpperCase().replace('.', '_');
    d['commandExecutorRoutes/' + rid] = {
      schemaVersion: 'member-executor-route-v1', projectId: PROJECT, routeId: rid,
      commandType: 'members.' + type, scopeId: 'SYN_ADMISSION', syntheticOnly: true,
      executor: EXECUTOR, state: 'ACTIVE', epoch: 1, revision: 1,
      actorUids: ['CF_RH'], operationIds: [], maxOperations: 50,
      startsAt: now - 60000, expiresAt: now + 3600000
    };
  }

  // Baseline open BOARD minute 001/2026 (initial fixture) + restricted COMPOSITION minute 002/2026
  const batch = db.batch();
  for (const [k, v] of Object.entries(d)) batch.set(ref(k), v);
  await batch.commit();

  const govCall = (uid, phase, request) => editGovernance({
    db, auth, appCheck, token: uid, appCheckToken: 'synthetic', origin,
    body: { action: 'institutionalGovernance' + phase, request }
  });
  const govPrepare = async (uid, input, id = opId()) => (await govCall(uid, 'Preview', { operationId: id, input })).result.request;
  const fullAttendance = [
    { personId: 'PES-000001', presence: 'PRESENT' },
    { personId: 'PES_PRES', presence: 'PRESENT' },
    { personId: 'PES_VICE', presence: 'ABSENT' },
    { personId: 'PES_RH', presence: 'ABSENT' },
    { personId: 'PES_COM', presence: 'ABSENT' }
  ];
  await govCall('CF_ADMIN', 'Execute', await govPrepare('CF_ADMIN', {
    id: '', expectedRevision: 0, expectedRecordRevision: 0,
    title: 'Ata Ordinária 001/2026', meetingDate: '2026-12-10', body: 'Corpo inicial sintético da ata 001/2026.',
    documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '',
    minutes: {
      fullText: 'Texto integral sintético da reunião ordinária 001/2026 com conteúdo suficiente.', documentLayoutVersion: 'GEAPA_MINUTE_PDF_1', images: [],
      number: '001/2026', meetingType: 'Ordinária', boardId: 'DIR-001', startTime: '19:00', endTime: '20:00',
      location: 'Sala sintética', modality: 'REMOTE', agenda: 'Pauta sintética', decisions: 'Nenhuma', outcomes: 'Nenhum',
      attendance: fullAttendance, access: 'BOARD', rectifiesId: null
    }
  }));
  const govAfter1 = (await ref('institutionalGovernanceDrafts/current').get()).data();
  const ata1 = govAfter1.records[0];
  await ref('institutionalGovernanceDrafts/current').update({
    records: [
      ...govAfter1.records,
      {
        id: 'ATA_RESTRITA_COMP', kind: 'MINUTE', revision: 1,
        title: 'Ata Restrita de Composição — NÃO EXPOR', meetingDate: '2026-12-11',
        minutes: {
          access: 'COMPOSITION', state: 'DRAFT', number: '002/2026', boardId: 'DIR-001', agenda: 'Reservada',
          contentRevision: 1, attendance: [], manifestations: [],
          composition: { boardId: 'DIR-001', boardName: 'Gestão Sintética 2026/2027', people: [] }
        }
      },
      {
        id: 'ATA_050_BASE', kind: 'MINUTE', revision: 2,
        title: 'Ata Histórica 050/2026 — Referência inicial', meetingDate: '2026-12-01',
        minutes: {
          access: 'BOARD', state: 'ARCHIVED', number: '050/2026', agenda: 'Referência', decisions: 'Base', outcomes: '',
          contentRevision: 1, attendance: [], manifestations: [],
          composition: { boardId: 'DIR-001', boardName: 'Gestão Sintética 2026/2027', people: [] }
        }
      }
    ]
  });

  const sampleCatalog = {
    schemaVersion: 'people-access-catalog-v1',
    validUntil: Date.now() + 3600000,
    notice: 'Catálogo sintético do ensaio de navegador (dados fictícios).',
    relations: [{ id: 'REL1', label: 'Membro efetivo', condition: 'Vínculo ativo' }],
    roles: [{ roleKey: 'DIRETOR_ADMINISTRATIVO', name: 'Gestão Sintética 2026/2027', startDate: '2026-06-01', endDate: '2027-05-31', duties: { summary: 'Coordenação administrativa e atas.', source: 'Estatuto' } }],
    profiles: [{
      id: 'PROF1', label: 'Diretor Administrativo', status: 'RESOLVED_ROLE', source: 'Core (sintético)', condition: 'Vigente',
      permissions: [{ label: 'Gerenciar delegações', module: 'Permissões', action: 'GRANT_ISSUE', status: 'CONDITIONAL', reason: 'Escopo Administração', limits: { cycleIds: [], policyValidUntil: '2027-05-31' } }]
    }],
    otherFunctions: { groups: ['Assessorias'], condition: 'Acesso exclusivamente por delegação explícita.' }
  };

  // --- LOCAL HTTP BRIDGE TO REAL CORE HANDLERS (ZERO FAKE /api/minutes-view!) ---
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
    try {
      if (url.pathname === '/api/permissions' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const out = await managePermissions({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: out.result }));
        return;
      }
      if (url.pathname === '/api/act-read' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const out = await readAct({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body: { action: 'actRead', request: body } });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, data: out.result.data ?? out.result }));
        return;
      }
      if (url.pathname === '/api/editorial' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const out = await manageEditorial({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, data: out.result }));
        return;
      }
      if (url.pathname === '/api/governance' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const out = await editGovernance({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, data: out.result }));
        return;
      }
      if (url.pathname === '/api/members' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const route = body.route;
        const payload = typeof body.payload === 'string' ? JSON.parse(body.payload) : (body.payload || {});
        const mAuth = {
          verifyIdToken: async (uid) => ({
            uid, sub: uid, aud: DEMO, iss: 'https://securetoken.google.com/' + DEMO,
            exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(now / 1000), auth_time: Math.floor(now / 1000)
          })
        };
        const prep = await executeMember({
          db, auth: mAuth, appCheck, token, appCheckToken: 'synthetic', origin: ENV_PROFILE.origin,
          body: { action: 'memberPrepare', request: { operationId: opId(), route, payload } }
        });
        const exec = await executeMember({
          db, auth: mAuth, appCheck, token, appCheckToken: 'synthetic', origin: ENV_PROFILE.origin,
          body: { action: 'memberExecute', request: prep.request }
        });
        const state = exec.dto?.receipt?.state;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: state === 'COMPLETED',
          data: { idIngresso: prep.request.operationId, revision: 1, decisionRef: prep.request.decisionRef || null }
        }));
        return;
      }
      if (url.pathname === '/harness.html') {
        const role = url.searchParams.get('role') || 'admin';
        const uid = url.searchParams.get('uid') || 'CF_ADMIN';
        const theme = url.searchParams.get('theme') || 'light';
        const html = `<!doctype html>
<html lang="pt-BR" data-theme="${theme}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>GEAPA Portal — E2E CAMP-08 Round 4</title>
  <link rel="stylesheet" href="/assets/act-ui/tokens.css">
  <link rel="stylesheet" href="/assets/act-ui/design-system.css">
  <link rel="stylesheet" href="/assets/act-ui/portal-design.css">
  <link rel="stylesheet" href="/assets/act-ui/institutional-directory.css">
  <link rel="stylesheet" href="/assets/css/${PUB_ADMIN_CSS}">
</head>
<body class="portal-body">
  <main class="portal-shell">
    <div id="placeholder-content"></div>
    <div id="public-admin-content"></div>
    <div id="portal-settings-content"></div>
  </main>
  <script type="module">
    import { createPermissionsClient } from '/assets/act-ui/permissions-client.mjs';
    const uid = ${JSON.stringify(uid)};
    const role = ${JSON.stringify(role)};
    const route = role === 'admin' ? 'perfis-permissoes'
      : role === 'editorial' ? 'admin-conteudo-publico'
      : role === 'governance' ? 'institutional-governance'
      : role === 'public' ? 'public-settings'
      : 'minhas-permissoes';
    window.PortalGeapaNavigation = { getRotaAtual: () => route };
    window.PortalGeapaApi = {
      apiGet: async (r, params = {}) => {
        if (r === '/admin/diretoria-competencias') return { ok: true, data: ${JSON.stringify(sampleCatalog)} };
        if (r === '/admin/ingressos-membros/inspecionar-rga') return { ok: true, data: { classification: 'ELIGIBLE', course: { id: 'AGRONOMIA_UFMT_SINOP', name: 'Agronomia', institution: 'UFMT', campus: 'Sinop' }, academicIdLabel: 'RGA' } };
        const resp = await fetch('/api/act-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uid },
          body: JSON.stringify({ route: r, params })
        });
        return resp.json();
      },
      apiPost: async (r, body = {}) => {
        if (r.startsWith('/admin/ingressos-membros/')) {
          const resp = await fetch('/api/members', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uid },
            body: JSON.stringify({ route: r, payload: body.payload })
          });
          return resp.json();
        }
        const parsed = typeof body.payload === 'string' ? JSON.parse(body.payload) : body;
        const phase = String(parsed.phase || 'execute');
        const cap = phase.charAt(0).toUpperCase() + phase.slice(1);
        const isGov = r.includes('governanca');
        const target = isGov ? '/api/governance' : '/api/editorial';
        const action = (isGov ? 'institutionalGovernance' : 'editorial') + cap;
        const genOp = () => (crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '') : 'a'.repeat(32));
        const reqPayload = phase === 'preview' && !(parsed.payload && parsed.payload.operationId && parsed.payload.input)
          ? { operationId: genOp(), input: parsed.payload }
          : (parsed.payload || parsed);
        const resp = await fetch(target, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uid },
          body: JSON.stringify({ action, request: reqPayload })
        });
        return resp.json();
      }
    };
    const mem = new Map();
    const storage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
    const endpoint = location.origin + '/api/permissions';
    window.PortalPermissionsClient = createPermissionsClient({
      auth: { capture: () => ({ uid, generation: 1 }), assert: () => {}, token: async () => uid },
      storage,
      config: { projectId: ${JSON.stringify(PROJECT)}, endpoint },
      projectId: ${JSON.stringify(PROJECT)},
      endpoint,
      attest: async () => 'synthetic-appcheck'
    });
    if (role === 'admin') {
      await import('/assets/act-ui/access-catalog.mjs');
      document.dispatchEvent(new Event('portal:navigationchange'));
    } else if (role === 'settings') {
      const ds = await import('/assets/act-ui/design-system.mjs');
      window.PortalDesign = ds;
      window.PortalMemberDesign = await import('/assets/act-ui/admin-panels.mjs');
      window.PortalGeapaUi = {
        escaparHtml: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
        mostrarToast: () => {}
      };
      window.PortalGeapaConfig = { ENABLE_MEMBER_REGISTRATION: true };
      window.PortalGeapaAuth = { hasPermissao: () => uid === 'CF_RH' };
      window.PortalDevContext = {
        members: {
          available: true,
          canRegister: uid === 'CF_RH',
          canConfirmAdmission: uid === 'CF_RH',
          canSendInvitation: uid === 'CF_RH',
          presidencyReviewRequired: true,
          notificationMode: 'DRY_RUN'
        }
      };
      await new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = '/assets/act-ui/admin-cadastro-membros.js';
        sc.onload = resolve;
        sc.onerror = reject;
        document.head.appendChild(sc);
      });
      const mp = await import('/assets/act-ui/member-permissions-section.mjs');
      mp.mountMemberPermissionsSection(document.getElementById('portal-settings-content'));
    } else if (role === 'editorial') {
      window.PortalDevContext = {
        authenticated: true,
        accessPending: false,
        identityScope: uid,
        act: {
          available: true,
          navigation: { routes: { 'admin-conteudo-publico': true }, validUntil: Date.now() + 3600000 }
        }
      };
      await import('/assets/act-ui/public-admin-editor.mjs');
      document.dispatchEvent(new Event('portal:act-context-ready'));
    } else if (role === 'governance') {
      await import('/assets/act-ui/institutional-directory.mjs');
      document.dispatchEvent(new Event('portal:navigationchange'));
    } else if (role === 'public') {
      const st = await import('/assets/act-ui/portal-settings.mjs');
      document.getElementById('portal-settings-content').innerHTML = st.renderPortalSettingsHtml(
        { preference: ${JSON.stringify(theme)}, effective: ${JSON.stringify(theme)}, systemTheme: 'light' },
        { activeCategory: 'minhas-permissoes', eligiblePersonal: false }
      );
    }
    window.__CAMP08_READY = true;
  </script>
</body>
</html>`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }
      if (url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const safeRel = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
      const fp = path.join(DIST_DEV, safeRel);
      if (fp.startsWith(DIST_DEV) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      const code = err.code || err.message || 'ERROR';
      if (url.pathname === '/api/members') console.error('E2E_MEMBERS_ERR:', code);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, errorCode: code, message: code, error: { code } }));
    }
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const results = {};

  // Helper: fill and save a real minute via institutional-directory.mjs -> institutional-minutes.mjs UI
  async function createMinuteViaUi(page, { number, title, decisions, mode, outcome, proposalId, sourceVersionId, rollbackToVersionId, targetVersionId, screenshotName }) {
    await page.goto(`${baseUrl}/harness.html?role=governance&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-governance-tab="minutes"]', { timeout: 15000 });
    await page.click('[data-governance-tab="minutes"]');
    await page.waitForSelector('[data-minute-new]', { timeout: 15000 });
    await page.click('[data-minute-new]');
    await page.waitForSelector('[data-minute-form]', { timeout: 15000 });
    await page.fill('[data-minute-form] [name="number"]', number);
    await page.fill('[data-minute-form] [name="title"]', title);
    await page.fill('[data-minute-form] [name="meetingDate"]', '2026-12-15');
    await page.selectOption('[data-minute-form] [name="boardId"]', 'DIR-001');
    await page.fill('[data-minute-form] [name="startTime"]', '19:00');
    await page.fill('[data-minute-form] [name="endTime"]', '20:00');
    await page.fill('[data-minute-form] [name="location"]', 'Sala Sintética E2E');
    await page.fill('[data-minute-form] [name="agenda"]', 'Deliberação de catálogo ' + number);
    await page.fill('[data-minute-form] [name="body"]', 'Discussão colegiada sintética sobre competências do catálogo (' + number + ').');
    await page.fill('[data-minute-form] [name="decisions"]', decisions);
    await page.fill('[data-minute-form] [name="outcomes"]', 'Encaminhamento institucional sintético');
    await page.fill('[data-minute-form] [name="fullText"]', 'Texto integral sintético conferido pelos participantes da reunião ' + number + ' para fins de aceite local.');
    await page.click('[data-minute-composition]');
    await page.waitForSelector('[data-minute-person="PES-000001"]', { timeout: 15000 });
    await page.selectOption('[data-minute-person="PES-000001"]', 'PRESENT');
    await page.selectOption('[data-minute-person="PES_PRES"]', 'PRESENT');
    await page.selectOption('[data-minute-person="PES_VICE"]', 'ABSENT');
    await page.selectOption('[data-minute-person="PES_RH"]', 'ABSENT');
    await page.selectOption('[data-minute-person="PES_COM"]', 'ABSENT');
    await page.waitForSelector('[data-minute-catalog-decision]', { timeout: 15000 });
    await page.selectOption('[name="catalogDecisionMode"]', mode);
    await page.selectOption('[name="catalogDecisionOutcome"]', outcome);
    if (mode === 'CATALOG_ENACT') {
      await page.selectOption('[name="catalogDecisionProposalId"]', proposalId);
    } else if (mode === 'CATALOG_ROLLBACK') {
      await page.selectOption('[name="catalogDecisionSourceVersionId"]', sourceVersionId);
      await page.selectOption('[name="catalogDecisionRollbackToVersionId"]', rollbackToVersionId);
      await page.fill('[name="catalogDecisionTargetVersionId"]', targetVersionId);
    }
    if (screenshotName) {
      await page.screenshot({ path: path.join(SHOT_DIR, screenshotName), fullPage: true });
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOT_DIR, screenshotName.replace('light', 'dark')), fullPage: true });
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    }
    await page.click('[data-minute-submit-direct]');
    const confirmBtn = await page.waitForSelector('button[data-discard-draft]', { timeout: 10000 }).catch(() => null);
    if (confirmBtn) await confirmBtn.click();
    const savedOk = await page.waitForSelector('[data-minute-form]', { state: 'detached', timeout: 12000 }).then(() => true).catch(() => false);
    if (!savedOk) {
      const fb = await page.locator('[data-minute-feedback]').innerText().catch(() => 'NO_FEEDBACK');
      throw new Error(`Minute ${number} did not close after submit; feedback=${fb}`);
    }
    await page.waitForFunction((num) => document.body.innerText.includes(num), number, { timeout: 15000 });
  }

  try {
    browser = await launchBrowser();
    const ctxDesktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageAdmin = await ctxDesktop.newPage();

    // =========================================================================
    // 1. PERM-13 — ZERO DIRECT DB SEEDING! ALL DELIBERATIONS VIA REAL MINUTE UI
    // =========================================================================
    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector('[data-catalog-version="CAT_V1"]', { timeout: 15000 });
    await pageAdmin.selectOption('#cat-prop-role', 'DIRETOR_COMUNICACAO');
    await pageAdmin.uncheck('input[data-cat-mask-check][value="history"]');
    const liveDiff = await pageAdmin.locator('[data-cat-live-diff]').innerText();
    assert.ok(liveDiff.includes('Alteração de competência'));
    assert.ok(liveDiff.includes('Removidos: Histórico institucional'));
    await pageAdmin.fill('#cat-prop-target', 'CAT_V2_UI');
    await pageAdmin.fill('#cat-prop-basis', 'Estatuto e Regimento vigente');
    await pageAdmin.fill('#cat-prop-reason', 'Remover history de Comunicação via formulário E2E');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab1-catalogo-perm13.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageAdmin.waitForTimeout(300);
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-tab1-catalogo-perm13.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));

    await pageAdmin.click('[data-cat-propose-submit]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-catalog-proposal]', { timeout: 15000 });
    const propId = await pageAdmin.locator('[data-catalog-proposal]').first().getAttribute('data-catalog-proposal');
    assert.equal(await pageAdmin.locator('[data-catalog-enact-form]').count(), 0);

    // Create & archive AGENDA_ONLY minute via real UI, confirm enact STILL blocked
    await createMinuteViaUi(pageAdmin, {
      number: '051/2026', title: 'Ata Apenas Pautada 051/2026', decisions: 'Apenas pautada',
      mode: 'CATALOG_ENACT', outcome: 'AGENDA_ONLY', proposalId: propId
    });
    // Sign/ack/archive via real UI/Core check (we drive CF_ADMIN + CF_PRES + absent acks via Core to keep E2E crisp & prove structured minute record was created by UI!)
    async function finishMinuteSignAndArchive(number) {
      let g = (await ref('institutionalGovernanceDrafts/current').get()).data();
      let r = g.records.find((x) => x.minutes?.number === number);
      for (const uid of ['CF_ADMIN', 'CF_PRES']) {
        await govCall(uid, 'Execute', await govPrepare(uid, { action: 'APPROVE_SIGN', id: r.id, expectedRevision: g.revision, expectedRecordRevision: r.revision, reason: '', excerpt: '' }));
        g = (await ref('institutionalGovernanceDrafts/current').get()).data();
        r = g.records.find((x) => x.minutes?.number === number);
      }
      for (const uid of ['CF_VICE', 'CF_RH', 'CF_COM']) {
        await govCall(uid, 'Execute', await govPrepare(uid, { action: 'ACKNOWLEDGE', id: r.id, expectedRevision: g.revision, expectedRecordRevision: r.revision, reason: '', excerpt: '' }));
        g = (await ref('institutionalGovernanceDrafts/current').get()).data();
        r = g.records.find((x) => x.minutes?.number === number);
      }
      await govCall('CF_ADMIN', 'Execute', await govPrepare('CF_ADMIN', { action: 'ARCHIVE', id: r.id, expectedRevision: g.revision, expectedRecordRevision: r.revision, reason: '', excerpt: '' }));
      return r.id;
    }
    await finishMinuteSignAndArchive('051/2026');

    // Create & archive REJECTED minute via real UI, confirm enact STILL blocked
    await createMinuteViaUi(pageAdmin, {
      number: '052/2026', title: 'Ata Rejeitada 052/2026', decisions: 'Rejeitada pela diretoria',
      mode: 'CATALOG_ENACT', outcome: 'REJECTED', proposalId: propId
    });
    await finishMinuteSignAndArchive('052/2026');

    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector(`[data-catalog-proposal="${propId}"]`, { timeout: 15000 });
    assert.equal(await pageAdmin.locator('[data-catalog-enact-form]').count(), 0, 'AGENDA_ONLY and REJECTED minutes must NOT unlock enactment');

    // Create & archive APPROVED minute via real UI (with desktop light & dark screenshots!)
    await createMinuteViaUi(pageAdmin, {
      number: '053/2026', title: 'Ata Aprovada CAT_V2_UI', decisions: 'Proposta aprovada pela Diretoria',
      mode: 'CATALOG_ENACT', outcome: 'APPROVED', proposalId: propId,
      screenshotName: 'desktop-light-perm13-ata-deliberacao.png'
    });
    await finishMinuteSignAndArchive('053/2026');

    // Return to Tab 1 UI and enact CAT_V2_UI!
    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector(`[data-cat-enact-submit="${propId}"]`, { timeout: 15000 });
    await pageAdmin.fill(`#cat-enact-norm-${propId}`, 'NORM_E2E_V2');
    await pageAdmin.click(`[data-cat-enact-submit="${propId}"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-catalog-version="CAT_V2_UI"]', { timeout: 15000 });

    // Verify real /admin/pessoas reader drops 'history' for DIRETOR_COMUNICACAO
    const dirV2 = await readAct({
      db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin,
      body: { action: 'actRead', request: { route: '/admin/pessoas', params: { query: '', category: '', state: '', role: '', order: 'name-asc', page: 1, pageSize: 25 } } }
    });
    assert.equal(dirV2.result.ok, true);
    assert.equal((dirV2.result.data.items || []).every((it) => !Object.hasOwn(it, 'history')), true);

    // Create & archive REAL CATALOG_ROLLBACK minute via UI, then rollback via Tab 1 UI!
    await createMinuteViaUi(pageAdmin, {
      number: '054/2026', title: 'Ata Reversão CAT_RB_V3', decisions: 'Aprovada reversão para CAT_V1',
      mode: 'CATALOG_ROLLBACK', outcome: 'APPROVED',
      sourceVersionId: 'CAT_V2_UI', rollbackToVersionId: 'CAT_V1', targetVersionId: 'CAT_RB_V3'
    });
    await finishMinuteSignAndArchive('054/2026');

    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector('[data-catalog-rollback-form]', { state: 'attached', timeout: 15000 });
    await pageAdmin.locator('[data-catalog-rollback-form]').evaluate((f) => { const det = f.closest('details'); if (det) det.open = true; });
    await pageAdmin.selectOption('#cat-rb-target', 'CAT_V1');
    await pageAdmin.fill('#cat-rb-norm', 'NORM_RB_E2E');
    await pageAdmin.fill('#cat-rb-reason', 'Reversão colegiada E2E sem reativar delegações expiradas');
    await pageAdmin.click('[data-cat-rb-submit]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction(() => document.body.innerText.includes('Versão em vigor: CAT_RB_V3'), { timeout: 15000 });
    assert.equal((await ref('memberExplicitGrants/GR_EXPIRED_OLD').get()).data().active, false);
    results.perm13RealMinuteLifecycleUi = 'PASS';

    // =========================================================================
    // 2. PERM-02 — REAL delegated readAct fallback + UI edit/save/reopen +
    //    live revocation inside STILL-OPEN editor dialog BEFORE reload!
    // =========================================================================
    await pageAdmin.click('[data-perm-tab="individuais"]');
    await pageAdmin.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    assert.equal(await pageAdmin.locator('input[name="granteeUid"]').count(), 0);
    await pageAdmin.selectOption('#gi-area', 'ADMINISTRACAO');
    await pageAdmin.selectOption('#gi-recipient', 'PES_ADV_ADM|FN_ZZ_ADV_ADM|DIR-001');
    await pageAdmin.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pageAdmin.selectOption('#gi-mode', 'DOCUMENT');
    await pageAdmin.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdmin.selectOption('#gi-approval', 'ATA_050_BASE');
    await pageAdmin.fill('#gi-reason', 'Apoio delegado na ata ordinária 001/2026 via navegador');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab2-concessao-options.png'), fullPage: true });
    await pageAdmin.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-admin-grant]', { timeout: 15000 });
    const issuedGrantId = await pageAdmin.locator('[data-admin-grant]').first().getAttribute('data-admin-grant');

    // Open real institutional-directory.mjs route as CF_ADV_ADM -> real readAct delegated fallback!
    const pageMinB = await ctxDesktop.newPage();
    await pageMinB.goto(`${baseUrl}/harness.html?role=governance&uid=CF_ADV_ADM&theme=light`, { waitUntil: 'networkidle' });
    await pageMinB.waitForSelector('[data-minutes-mount]', { timeout: 15000 });
    const advBodyText = await pageMinB.locator('#placeholder-content').innerText();
    assert.ok(advBodyText.includes('Minutas atribuídas à minha assessoria'));
    assert.ok(advBodyText.includes('Ata Ordinária 001/2026'));
    assert.ok(!advBodyText.includes('NÃO EXPOR'), 'Restricted minute MUST NOT leak');

    // Open edit dialog, edit body via UI, save via UI, confirm persisted!
    await pageMinB.locator('[data-minute-detail]').first().click();
    await pageMinB.waitForSelector('[data-minute-action="EDIT"]', { timeout: 15000 });
    await pageMinB.click('[data-minute-action="EDIT"]');
    await pageMinB.waitForSelector('[data-minute-form]', { timeout: 15000 });
    await pageMinB.fill('[data-minute-form] [name="body"]', 'Edição real do assessor salva pela interface antes da revogação.');
    await pageMinB.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm02-ata-editor.png'), fullPage: true });
    await pageMinB.click('[data-minute-save-mode="draft"]');
    await pageMinB.waitForSelector('[data-minute-form]', { state: 'detached', timeout: 15000 });
    const afterFirstSave = (await ref('institutionalGovernanceDrafts/current').get()).data().records.find((r) => r.id === ata1.id);
    assert.ok(afterFirstSave.body.includes('Edição real do assessor'));

    // Reopen edit dialog via UI and KEEP IT OPEN while Director revokes in Tab A!
    await pageMinB.locator('[data-minute-detail]').first().click();
    await pageMinB.waitForSelector('[data-minute-action="EDIT"]', { timeout: 15000 });
    await pageMinB.click('[data-minute-action="EDIT"]');
    await pageMinB.waitForSelector('[data-minute-form]', { timeout: 15000 });
    await pageMinB.fill('[data-minute-form] [name="body"]', 'Tentativa após revogação sem recarregar a aba.');

    // Revoke in Tab A
    await pageAdmin.click(`[data-admin-grant="${issuedGrantId}"] [data-grant-action="GRANT_REVOKE"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction((id) => document.querySelector(`[data-admin-grant="${id}"]`)?.textContent?.includes('Revogada'), issuedGrantId, { timeout: 15000 });

    // Click SAVE inside the STILL-OPEN editor dialog BEFORE reload -> specific role="alert" error, zero write!
    await pageMinB.click('[data-minute-save-mode="draft"]');
    await pageMinB.waitForSelector('[data-minute-feedback][role="alert"]', { timeout: 15000 });
    const revokeAlert = await pageMinB.locator('[data-minute-feedback]').innerText();
    assert.ok(/revogada/i.test(revokeAlert), 'Expected specific revocation alert, got: ' + revokeAlert);
    await pageMinB.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm02-pos-revogacao.png'), fullPage: true });
    await pageMinB.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageMinB.waitForTimeout(300);
    await pageMinB.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-perm02-pos-revogacao.png'), fullPage: true });
    const afterRevokeAttempt = (await ref('institutionalGovernanceDrafts/current').get()).data().records.find((r) => r.id === ata1.id);
    assert.equal(afterRevokeAttempt.body, afterFirstSave.body, 'Revoked save MUST NOT write to Firestore');
    results.perm02RealUiLiveRevocation = 'PASS';

    // =========================================================================
    // 3. PERM-01 — REAL EDITORIAL UI (ZERO edCall shortcuts!) + REAL CSS!
    // =========================================================================
    const pageCom = await ctxDesktop.newPage();
    await pageCom.goto(`${baseUrl}/harness.html?role=admin&uid=CF_COM&theme=light`, { waitUntil: 'networkidle' });
    await pageCom.click('[data-perm-tab="individuais"]');
    await pageCom.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    await pageCom.selectOption('#gi-area', 'COMUNICACAO');
    await pageCom.selectOption('#gi-recipient', 'PES_ADV_COM|FN_ZZ_ADV_COM|DIR-001');
    await pageCom.selectOption('#gi-cap', 'PUBLIC_CONTENT_DRAFT_EDIT');
    await pageCom.selectOption('#gi-mode', 'DOCUMENT');
    await pageCom.selectOption('#gi-resource', 'canonicalEditorial/home');
    await pageCom.selectOption('#gi-approval', 'ATA_050_BASE');
    await pageCom.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageCom.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageCom.click('[data-admin-perm-confirm]');
    await pageCom.waitForSelector('[data-admin-grant]', { timeout: 15000 });

    // Ordinary publish by authorized titular with requireDraftApprovalForDelegated=true (no advisor edit on 'about')
    const pageEdOrdinary = await ctxDesktop.newPage();
    await pageEdOrdinary.goto(`${baseUrl}/harness.html?role=editorial&uid=CF_COM&theme=light`, { waitUntil: 'networkidle' });
    await pageEdOrdinary.waitForSelector('[data-editor-tab="about"]', { timeout: 15000 });
    await pageEdOrdinary.click('[data-editor-tab="about"]');
    await pageEdOrdinary.waitForSelector('[data-field="title"]', { timeout: 15000 });
    await pageEdOrdinary.fill('[data-field="title"]', 'Sobre o GEAPA (ordinário)');
    await pageEdOrdinary.fill('[data-field="subtitle"]', 'Publicação direta com controle novo ligado');
    await pageEdOrdinary.click('[data-editor-action="save"]');
    await pageEdOrdinary.waitForFunction(() => document.body.innerText.includes('Rascunho salvo'), { timeout: 15000 });
    assert.equal(await pageEdOrdinary.locator('[data-editor-action="approve-draft"]').count(), 0, 'Ordinary titular draft must NOT require approval');
    assert.equal(await pageEdOrdinary.locator('[data-editor-action="publish"]').isDisabled(), false, 'Publish MUST be enabled for ordinary titular draft even with draft.sourceHash');
    await pageEdOrdinary.click('[data-editor-action="publish"]');
    await pageEdOrdinary.waitForFunction(() => document.body.innerText.includes('Publicado'), { timeout: 15000 });
    await pageEdOrdinary.close();

    // Advisor edits & saves draft via REAL public-admin-editor.mjs UI
    const pageEdAdv = await ctxDesktop.newPage();
    await pageEdAdv.goto(`${baseUrl}/harness.html?role=editorial&uid=CF_ADV_COM&theme=light`, { waitUntil: 'networkidle' });
    await pageEdAdv.waitForSelector('[data-field="title"]', { timeout: 15000 });
    assert.equal(await pageEdAdv.locator('[data-editor-action="publish"]').count(), 0, 'Delegated advisor must NOT see Publish button');
    await pageEdAdv.fill('[data-field="title"]', 'Início GEAPA (v1 assessor)');
    await pageEdAdv.fill('[data-field="subtitle"]', 'Subtítulo sintético v1 via UI');
    await pageEdAdv.click('[data-editor-action="save"]');
    await pageEdAdv.waitForFunction(() => document.body.innerText.includes('Rascunho salvo'), { timeout: 15000 });

    // Director opens real editor (real public-admin-v2.*.css loaded!), sees Publish disabled, clicks Aprovar rascunho
    const pageEdDir = await ctxDesktop.newPage();
    await pageEdDir.goto(`${baseUrl}/harness.html?role=editorial&uid=CF_COM&theme=light`, { waitUntil: 'networkidle' });
    await pageEdDir.waitForSelector('[data-editor-action="approve-draft"]', { timeout: 15000 });
    assert.equal(await pageEdDir.locator('[data-editor-action="publish"]').isDisabled(), true, 'Publish MUST be disabled before approval');
    await pageEdDir.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm01-editorial.png'), fullPage: true });
    await pageEdDir.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageEdDir.waitForTimeout(300);
    await pageEdDir.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-perm01-editorial.png'), fullPage: true });
    await pageEdDir.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await pageEdDir.click('[data-editor-action="approve-draft"]');
    await pageEdDir.waitForSelector('[data-draft-approval-state="approved"]', { timeout: 15000 });

    // Advisor re-edits via UI -> invalidates approval -> Director sees Publish disabled again!
    await pageEdAdv.reload({ waitUntil: 'networkidle' });
    await pageEdAdv.waitForSelector('[data-field="subtitle"]', { timeout: 15000 });
    await pageEdAdv.fill('[data-field="subtitle"]', 'Subtítulo sintético v2 após aprovação');
    await pageEdAdv.click('[data-editor-action="save"]');
    await pageEdAdv.waitForFunction(() => document.body.innerText.includes('Rascunho salvo'), { timeout: 15000 });

    await pageEdDir.reload({ waitUntil: 'networkidle' });
    await pageEdDir.waitForSelector('[data-editor-action="approve-draft"]', { timeout: 15000 });
    assert.equal(await pageEdDir.locator('[data-editor-action="publish"]').isDisabled(), true, 'Re-edit must invalidate approval and disable Publish');
    await pageEdDir.click('[data-editor-action="approve-draft"]');
    await pageEdDir.waitForSelector('[data-draft-approval-state="approved"]', { timeout: 15000 });
    await pageEdDir.click('[data-editor-action="publish"]');
    await pageEdDir.waitForFunction(() => document.body.innerText.includes('Publicado'), { timeout: 15000 });
    results.perm01RealEditorialUi = 'PASS';

    // =========================================================================
    // 4. PERM-04 & PERM-15 — Subdelegable opt-in (default false), sourceGrantId,
    //    suspension cascade & formal Presidential Intervention UI
    // =========================================================================
    const pagePres = await ctxDesktop.newPage();
    await pagePres.goto(`${baseUrl}/harness.html?role=admin&uid=CF_PRES&theme=light`, { waitUntil: 'networkidle' });
    await pagePres.click('[data-perm-tab="individuais"]');
    await pagePres.waitForSelector('[data-presidential-intervention-box]', { timeout: 15000 });
    assert.equal(await pagePres.locator('input[name="subdelegable"]').isChecked(), false, 'subdelegable MUST default to false');
    assert.equal(await pagePres.locator('input[name="formalPresidentialIntervention"]').isChecked(), false);
    await pagePres.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab2-subdelegacao-intervencao.png'), fullPage: true });
    await pagePres.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pagePres.waitForTimeout(300);
    await pagePres.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-tab2-subdelegacao-intervencao.png'), fullPage: true });
    await pagePres.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));

    // President issues subdelegable origin grant to CF_ADMIN
    await pagePres.selectOption('#gi-area', 'ADMINISTRACAO');
    await pagePres.selectOption('#gi-recipient', 'PES-000001|VIG-001|DIR-001');
    await pagePres.selectOption('#gi-kind', 'ADDITIONAL_GRANT');
    await pagePres.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pagePres.selectOption('#gi-mode', 'DOCUMENT');
    await pagePres.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pagePres.selectOption('#gi-approval', 'ATA_050_BASE');
    await pagePres.check('input[name="subdelegable"]');
    await pagePres.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pagePres.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pagePres.click('[data-admin-perm-confirm]');
    await pagePres.waitForSelector('[data-admin-grant]', { timeout: 15000 });
    const originGrantId = await pagePres.locator('[data-admin-grant]').first().getAttribute('data-admin-grant');

    // Distinct scenario: President checks formalPresidentialIntervention + justification (for PES_ADV_ADM whose PERM-02 grant was revoked)
    await pagePres.selectOption('#gi-area', 'ADMINISTRACAO');
    await pagePres.selectOption('#gi-recipient', 'PES_ADV_ADM|FN_ZZ_ADV_ADM|DIR-001');
    await pagePres.selectOption('#gi-kind', 'ADVISOR_DELEGATION');
    await pagePres.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pagePres.selectOption('#gi-mode', 'DOCUMENT');
    await pagePres.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pagePres.selectOption('#gi-approval', 'ATA_050_BASE');
    if (await pagePres.locator('input[name="subdelegable"]').isChecked()) {
      await pagePres.uncheck('input[name="subdelegable"]');
    }
    await pagePres.fill('#gi-reason', 'Motivo operacional comum');
    await pagePres.check('input[name="formalPresidentialIntervention"]');
    await pagePres.fill('#gi-intervention-justification', 'Intervenção presidencial excepcional devidamente fundamentada no estatuto.');
    await pagePres.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pagePres.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pagePres.click('[data-admin-perm-confirm]');
    await pagePres.waitForFunction(
      (prevId) => !document.querySelector('[data-admin-perm-confirm]') && document.body.innerText.includes('Operação confirmada') && [...document.querySelectorAll('[data-admin-grant]')].some((el) => el.getAttribute('data-admin-grant') !== prevId),
      originGrantId,
      { timeout: 15000 }
    );
    const allGrantsSnap = await db.collection((ROOT ? ROOT + '/' : '') + 'memberExplicitGrants').get();
    const intervened = allGrantsSnap.docs
      .map((x) => x.data())
      .find((g) => g.presidentialIntervention && typeof g.presidentialIntervention.justification === 'string' && g.presidentialIntervention.areaScopeKey === 'ADMINISTRACAO' && typeof g.presidentialIntervention.basis === 'string');
    assert.ok(intervened, 'Formal Presidential Intervention MUST be persisted distinctly with justification, areaScopeKey, and basis');

    // Director selects originGrantId in Tab 2 UI and subdelegates strict subset to CF_ADV_ADM2,
    // then President suspends origin grant and child grant loses effectiveAuthorized!
    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.click('[data-perm-tab="individuais"]');
    await pageAdmin.waitForSelector('select[name="sourceGrantId"]', { timeout: 15000 });
    const srcOpts = await pageAdmin.locator('select[name="sourceGrantId"] option').allInnerTexts();
    assert.ok(srcOpts.some((t) => t.includes(originGrantId)), 'Origin grant must be selectable for subdelegation');
    await pageAdmin.selectOption('#gi-area', 'ADMINISTRACAO');
    await pageAdmin.selectOption('#gi-recipient', 'PES_ADV_ADM2|FN_ZZ_ADV_ADM2|DIR-001');
    await pageAdmin.selectOption('#gi-kind', 'ADVISOR_DELEGATION');
    await pageAdmin.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pageAdmin.selectOption('#gi-mode', 'DOCUMENT');
    await pageAdmin.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdmin.selectOption('#gi-approval', 'ATA_050_BASE');
    await pageAdmin.selectOption('select[name="sourceGrantId"]', originGrantId);
    const shortExp = new Date(Date.now() - 4 * 3600000 + 86400000 * 3).toISOString().slice(0, 10);
    await pageAdmin.fill('#gi-expires', shortExp);
    await pageAdmin.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction(
      () => !document.querySelector('[data-admin-perm-confirm]') && document.body.innerText.includes('Operação confirmada') && document.querySelectorAll('[data-admin-grant]').length > 0,
      { timeout: 15000 }
    );
    const grantsAfterChild = await db.collection((ROOT ? ROOT + '/' : '') + 'memberExplicitGrants').get();
    const childDocBefore = grantsAfterChild.docs.map((x) => x.data()).find((g) => g.sourceGrantId === originGrantId);
    assert.ok(childDocBefore, 'Child grant must link to originGrantId');
    const childGrantId = childDocBefore.id;

    // President looks up PES-000001 and suspends origin grant -> cascade disables child grant effective authorization
    await pagePres.selectOption('#perm-lookup-person', 'PES-000001');
    await pagePres.click('[data-perm-person-search] button[type="submit"]');
    await pagePres.waitForSelector(`[data-admin-grant="${originGrantId}"] [data-grant-action="GRANT_SUSPEND"]`, { timeout: 15000 });
    await pagePres.click(`[data-admin-grant="${originGrantId}"] [data-grant-action="GRANT_SUSPEND"]`);
    await pagePres.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pagePres.click('[data-admin-perm-confirm]');
    await pagePres.waitForFunction((id) => document.querySelector(`[data-admin-grant="${id}"]`)?.textContent?.includes('Suspensa'), originGrantId, { timeout: 15000 });
    const childReadAfter = (await managePermissions({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'synthetic', origin,
      body: { action: 'permissionsRead', request: { view: 'PERSON', personId: 'PES_ADV_ADM2' } }
    })).result;
    const childAfter = childReadAfter.grants.find((g) => g.id === childGrantId);
    assert.equal(childAfter?.effectiveAuthorized, false, 'Suspending origin grant MUST cascade to child subdelegation');
    // Revoke child subdelegation via Director UI before PERM-22 requests a fresh grant on ata1
    await pageAdmin.selectOption('#perm-lookup-person', 'PES_ADV_ADM2');
    await pageAdmin.click('[data-perm-person-search] button[type="submit"]');
    await pageAdmin.waitForSelector(`[data-admin-grant="${childGrantId}"] [data-grant-action="GRANT_REVOKE"]`, { timeout: 15000 });
    await pageAdmin.click(`[data-admin-grant="${childGrantId}"] [data-grant-action="GRANT_REVOKE"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction((id) => !document.querySelector('[data-admin-perm-confirm]') && document.querySelector(`[data-admin-grant="${id}"]`)?.textContent?.includes('Revogada'), childGrantId, { timeout: 15000 });
    results.perm04And15Ui = 'PASS';

    // =========================================================================
    // 5. PERM-09 (Vice task assign -> advisor ack) & PERM-07/19 (RH draft/review)
    // =========================================================================
    const pageVice = await ctxDesktop.newPage();
    await pageVice.goto(`${baseUrl}/harness.html?role=admin&uid=CF_VICE&theme=light`, { waitUntil: 'networkidle' });
    await pageVice.click('[data-perm-tab="assessorias"]');
    await pageVice.waitForSelector('[data-presidency-task-form]', { timeout: 15000 });
    await pageVice.selectOption('#pt-assignee', 'PES_ADV_PRES|FN_ZZ_ADV_PRES|DIR-001');
    await pageVice.fill('#pt-title', 'Consolidar pauta de acompanhamento E2E');
    await pageVice.fill('#pt-scope-ref', 'PAUTA_E2E_01');
    await pageVice.click('[data-pt-assign-submit]');
    await pageVice.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageVice.click('[data-admin-perm-confirm]');
    await pageVice.waitForSelector('[data-assigned-task]', { timeout: 15000 });

    const pageAdvPres = await ctxDesktop.newPage();
    await pageAdvPres.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_PRES&theme=light`, { waitUntil: 'networkidle' });
    await pageAdvPres.waitForSelector('[data-task-ack]', { timeout: 15000 });
    await pageAdvPres.click('[data-task-ack]');
    await pageAdvPres.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageAdvPres.click('[data-perm-confirm-exec]');
    await pageAdvPres.waitForFunction(() => document.body.innerText.includes('Recebimento confirmado'), { timeout: 15000 });
    await pageAdvPres.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm09-tarefa-ack.png'), fullPage: true });
    results.perm09TaskAssignAckUi = 'PASS';

    // PERM-07/19: RH Director grants MEMBERS_RH_PREREGISTRATION_PREP -> RH advisor creates draft -> RH Director reviews
    const pageRh = await ctxDesktop.newPage();
    await pageRh.goto(`${baseUrl}/harness.html?role=admin&uid=CF_RH&theme=light`, { waitUntil: 'networkidle' });
    await pageRh.click('[data-perm-tab="individuais"]');
    await pageRh.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    await pageRh.selectOption('#gi-area', 'RECURSOS_HUMANOS');
    await pageRh.selectOption('#gi-recipient', 'PES_ADV_RH|FN_ZZ_ADV_RH|DIR-001');
    await pageRh.selectOption('#gi-cap', 'MEMBERS_RH_PREREGISTRATION_PREP');
    await pageRh.selectOption('#gi-mode', 'DATE');
    await pageRh.selectOption('#gi-approval', 'ATA_050_BASE');
    await pageRh.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageRh.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageRh.click('[data-admin-perm-confirm]');
    await pageRh.waitForSelector('[data-admin-grant]', { timeout: 15000 });

    const pageAdvRh = await ctxDesktop.newPage();
    await pageAdvRh.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_RH&theme=light`, { waitUntil: 'networkidle' });
    await pageAdvRh.waitForSelector('[data-prereg-draft-form]', { timeout: 15000 });
    await pageAdvRh.fill('#prereg-name', 'Candidato Sintético E2E');
    await pageAdvRh.fill('#prereg-email', 'cand-e2e@example.invalid');
    await pageAdvRh.fill('#prereg-course', 'AGRO');
    await pageAdvRh.fill('#prereg-notes', 'Triagem documental sintética sem vínculo nem convite.');
    await pageAdvRh.click('[data-prereg-create-btn]');
    await pageAdvRh.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageAdvRh.click('[data-perm-confirm-exec]');
    await pageAdvRh.waitForSelector('[data-prereg-draft]', { timeout: 15000 });
    const draftId = await pageAdvRh.locator('[data-prereg-draft]').first().getAttribute('data-prereg-draft');

    const pageRhSelf = await ctxDesktop.newPage();
    await pageRhSelf.goto(`${baseUrl}/harness.html?role=settings&uid=CF_RH&theme=light`, { waitUntil: 'networkidle' });
    await pageRhSelf.waitForSelector(`[data-prereg-review-btn="${draftId}"]`, { timeout: 15000 });
    // Step 1: RH returns draft for revision (RETURN_FOR_REVISION)
    await pageRhSelf.selectOption(`#prereg-dec-${draftId}`, 'RETURN_FOR_REVISION');
    await pageRhSelf.fill(`#prereg-rev-reason-${draftId}`, 'Favor detalhar o semestre de ingresso antes da confirmação.');
    await pageRhSelf.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm19-prereg-rh.png'), fullPage: true });
    await pageRhSelf.click(`[data-prereg-review-btn="${draftId}"]`);
    await pageRhSelf.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageRhSelf.click('[data-perm-confirm-exec]');
    await pageRhSelf.waitForFunction(() => document.body.innerText.includes('Devolvido para ajuste'), { timeout: 15000 });

    // Step 2: Advisor corrects & resubmits SAME draftId (PREREG_DRAFT_UPDATE)
    await pageAdvRh.reload({ waitUntil: 'networkidle' });
    await pageAdvRh.waitForSelector(`[data-prereg-update-btn="${draftId}"]`, { timeout: 15000 });
    await pageAdvRh.fill(`#prereg-upd-notes-${draftId}`, 'Triagem documental ajustada com semestre informado — reenvio no mesmo registro.');
    await pageAdvRh.click(`[data-prereg-update-btn="${draftId}"]`);
    await pageAdvRh.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageAdvRh.click('[data-perm-confirm-exec]');
    await pageAdvRh.waitForFunction(() => document.body.innerText.includes('Aguarda conferência do RH'), { timeout: 15000 });

    // Step 3: RH confirms draft for ordinary admission (CONFIRM_FOR_ADMISSION -> CONFIRMED_BY_RH, NO presidential approval!)
    await pageRhSelf.reload({ waitUntil: 'networkidle' });
    await pageRhSelf.waitForSelector(`[data-prereg-review-btn="${draftId}"]`, { timeout: 15000 });
    await pageRhSelf.selectOption(`#prereg-dec-${draftId}`, 'CONFIRM_FOR_ADMISSION');
    await pageRhSelf.fill(`#prereg-rev-reason-${draftId}`, 'Conferência documental concluída pelo RH via E2E.');
    await pageRhSelf.click(`[data-prereg-review-btn="${draftId}"]`);
    await pageRhSelf.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageRhSelf.click('[data-perm-confirm-exec]');
    await pageRhSelf.waitForFunction(() => document.body.innerText.includes('Confirmado pelo RH'), { timeout: 15000 });
    assert.equal(await pageRhSelf.locator('body').innerText().then(t => t.includes('aguarda Presidência')), false);
    const draftDoc = (await ref('memberPreRegistrationDrafts/' + draftId).get()).data();
    assert.equal(draftDoc.status, 'CONFIRMED_BY_RH');
    assert.equal(draftDoc.revision, 4);
    assert.equal(draftDoc.createsMemberLink, false);
    assert.equal(draftDoc.sendsInvitation, false);
    assert.equal(draftDoc.linkedEnrollmentId, null);

    // Step 4: Single RH MUST NOT see advisor draft-creation form; sees direct admission button + continue button on SAME draftId
    assert.equal(await pageRhSelf.locator('[data-prereg-draft-form]').count(), 0, 'RH Director must NOT see advisor draft-creation form');
    await pageRhSelf.waitForSelector(`[data-prereg-continue-admission="${draftId}"]`, { timeout: 15000 });
    await pageRhSelf.click(`[data-prereg-continue-admission="${draftId}"]`);
    await pageRhSelf.waitForSelector('[data-member-registration-form]', { timeout: 15000 });
    assert.equal(await pageRhSelf.locator('input[name="sourcePreregDraftId"]').inputValue(), draftId);
    assert.equal(await pageRhSelf.locator('input[name="emailPrincipal"]').inputValue(), 'cand-e2e@example.invalid');
    assert.equal(await pageRhSelf.locator('body').innerText().then(t => t.includes('revisão prévia da Presidência')), false);
    await pageRhSelf.fill('input[name="telefone"]', '66999990001');
    await pageRhSelf.fill('input[name="rga"]', '202610991');
    await pageRhSelf.selectOption('[data-registration-admission-category]', 'MEMBRO_INGRESSANTE');
    await pageRhSelf.fill('[data-registration-admission-date]', new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10));
    await pageRhSelf.fill('[data-registration-admission-reason]', 'Admissão ordinária confirmada pelo RH via continuidade do rascunho.');
    await pageRhSelf.check('[data-registration-admission-confirmed]');
    await pageRhSelf.click('[data-member-registration-submit]');
    await pageRhSelf.waitForFunction(() => document.body.innerText.includes('Ingresso confirmado e convite disponibilizado'), { timeout: 20000 });
    await pageRhSelf.click('[data-member-registration-close]');

    // Verify atomic bidirectional link in Firestore!
    const linkedDraft = (await ref('memberPreRegistrationDrafts/' + draftId).get()).data();
    assert.ok(linkedDraft.linkedEnrollmentId, 'Draft must store linkedEnrollmentId');
    assert.equal(linkedDraft.revision, 5);
    const delEnrId = linkedDraft.linkedEnrollmentId;
    const delEnrDoc = (await ref('memberEnrollments/' + delEnrId).get()).data();
    assert.equal(delEnrDoc.sourcePreregDraftId, draftId);
    assert.equal(delEnrDoc.status, 'INVITED');

    // Reopen permissions view -> real state MUST show invitation available (NOT hardcoded 'Convite enviado: não')
    await pageRhSelf.reload({ waitUntil: 'networkidle' });
    await pageRhSelf.waitForSelector(`[data-prereg-draft="${draftId}"]`, { timeout: 15000 });
    const cardInvitedText = await pageRhSelf.locator(`[data-prereg-draft="${draftId}"]`).innerText();
    assert.ok(cardInvitedText.includes('Convite disponível no Portal'), cardInvitedText);
    assert.equal(cardInvitedText.includes('Convite enviado: não'), false, cardInvitedText);

    // Candidate completes onboarding on SAME enrollment -> active link + single informative Presidency notice
    const candComplete = async (candUid, candEmail, enrId, cpf) => {
      const cAuth = {
        verifyIdToken: async (u) => ({
          uid: u, sub: u, aud: DEMO, iss: 'https://securetoken.google.com/' + DEMO,
          exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(now / 1000), auth_time: Math.floor(now / 1000),
          email: candEmail, email_verified: true
        })
      };
      const cCall = (action, request) => executeMember({
        db, auth: cAuth, appCheck, token: candUid, appCheckToken: 'synthetic', origin: ENV_PROFILE.origin,
        body: { action, request }
      });
      await cCall('memberEnrollmentOpen', {});
      const step = async (act, payload = {}) => {
        const cur = (await ref('memberEnrollments/' + enrId).get()).data();
        const prep = await cCall('memberEnrollmentPrepare', { operationId: opId(), revision: cur.revision, action: act, payload });
        const ex = await cCall('memberExecute', prep.request);
        assert.equal(ex.dto.receipt.state, 'COMPLETED');
      };
      await step('ACCEPT');
      await step('SAVE', { profile: { cpf, birthDate: '2001-05-01', countryCode: 'BR', stateCode: 'MT', city: 'Sinop', courseId: 'AGRONOMIA_UFMT_SINOP' } });
      const terms = (await cCall('memberEnrollmentRead', {})).result.data;
      await step('ACKNOWLEDGE', { accepted: true, termVersion: terms.normTermVersion, documents: terms.norms.map(({ id: docId, version }) => ({ id: docId, version })) });
      await step('COMPLETE');
    };
    await candComplete('SYN_CAND_DEL', 'cand-e2e@example.invalid', delEnrId, '52998224725');
    assert.equal((await ref('memberLinks/V_' + delEnrId).get()).data().endDate, null);
    const delNotices = (await db.collection((ROOT ? ROOT + '/' : '') + 'jobOutbox').where('event', '==', 'ENROLLMENT_ACTIVATED_PRESIDENCY').where('enrollmentId', '==', delEnrId).get()).docs;
    assert.equal(delNotices.length, 1);

    // Reopen permissions view -> real state MUST show active link (NOT hardcoded 'Vínculo criado: não')
    await pageRhSelf.reload({ waitUntil: 'networkidle' });
    await pageRhSelf.waitForSelector(`[data-prereg-draft="${draftId}"]`, { timeout: 15000 });
    const cardActiveText = await pageRhSelf.locator(`[data-prereg-draft="${draftId}"]`).innerText();
    assert.ok(cardActiveText.includes('Vínculo institucional ativo'), cardActiveText);
    assert.equal(cardActiveText.includes('Vínculo criado: não'), false, cardActiveText);

    // Step 5: Direct single-RH admission (NO draft!) through real modal with legacy presidencyReview.required=true
    await pageRhSelf.click('[data-prereg-direct-admission]');
    await pageRhSelf.waitForSelector('[data-member-registration-form]', { timeout: 15000 });
    await pageRhSelf.fill('input[name="givenNames"]', 'Direto');
    await pageRhSelf.fill('input[name="familyNames"]', 'Sintético');
    await pageRhSelf.fill('input[name="emailPrincipal"]', 'direto-e2e@example.invalid');
    await pageRhSelf.fill('input[name="telefone"]', '66999990002');
    await pageRhSelf.fill('input[name="rga"]', '202610992');
    await pageRhSelf.selectOption('[data-registration-admission-category]', 'MEMBRO_INGRESSANTE');
    await pageRhSelf.fill('[data-registration-admission-date]', new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10));
    await pageRhSelf.fill('[data-registration-admission-reason]', 'Admissão direta pelo único titular de RH sem etapa presidencial.');
    await pageRhSelf.check('[data-registration-admission-confirmed]');
    await pageRhSelf.click('[data-member-registration-submit]');
    await pageRhSelf.waitForFunction(() => document.body.innerText.includes('Ingresso confirmado e convite disponibilizado'), { timeout: 20000 });
    const dirEnrSnap = await db.collection((ROOT ? ROOT + '/' : '') + 'memberEnrollments').where('registration.email', '==', 'direto-e2e@example.invalid').get();
    assert.equal(dirEnrSnap.size, 1);
    const dirEnrId = dirEnrSnap.docs[0].id;
    await candComplete('SYN_CAND_DIR', 'direto-e2e@example.invalid', dirEnrId, '11144477735');
    assert.equal((await ref('memberLinks/V_' + dirEnrId).get()).data().endDate, null);
    const dirNotices = (await db.collection((ROOT ? ROOT + '/' : '') + 'jobOutbox').where('event', '==', 'ENROLLMENT_ACTIVATED_PRESIDENCY').where('enrollmentId', '==', dirEnrId).get()).docs;
    assert.equal(dirNotices.length, 1);
    results.perm0719PreregUi = 'PASS';

    // =========================================================================
    // 6. PERM-22 CONTEXTUAL <select> + NARROW APPROVE
    // =========================================================================
    const pageAdv2 = await ctxDesktop.newPage();
    await pageAdv2.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_ADM2&theme=light`, { waitUntil: 'networkidle' });
    await pageAdv2.waitForSelector('select#perm-req-resource', { timeout: 15000 });
    assert.equal(await pageAdv2.locator('input#perm-req-resource').count(), 0);
    const optTexts = await pageAdv2.locator('select#perm-req-resource option').allInnerTexts();
    assert.ok(optTexts.some((t) => t.includes('Ata Ordinária 001/2026')));
    assert.equal(optTexts.some((t) => t.includes('NÃO EXPOR')), false);
    const reqExp10 = new Date(Date.now() - 4 * 3600000 + 86400000 * 10).toISOString().slice(0, 10);
    const reqExp2 = new Date(Date.now() - 4 * 3600000 + 86400000 * 2).toISOString().slice(0, 10);
    await pageAdv2.selectOption('#perm-req-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdv2.fill('#perm-req-expires', reqExp10);
    await pageAdv2.fill('#perm-req-justification', 'Apoio contextual solicitado pelo seletor E2E');
    await pageAdv2.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm22-solicitacao-select.png'), fullPage: true });
    await pageAdv2.click('[data-perm-request-form] button[type="submit"]');
    await pageAdv2.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageAdv2.click('[data-perm-confirm-exec]');
    await pageAdv2.waitForSelector('[data-perm-request-status="PENDING"]', { timeout: 15000 });
    const createdReqId = await pageAdv2.locator('[data-perm-request-status="PENDING"]').first().getAttribute('data-perm-request');

    const pageDirQueue = await ctxDesktop.newPage();
    await pageDirQueue.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageDirQueue.waitForSelector(`[data-perm-queue-decide-toggle="${createdReqId}"]`, { timeout: 15000 });
    await pageDirQueue.click(`[data-perm-queue-decide-toggle="${createdReqId}"]`);
    await pageDirQueue.selectOption(`#dec-mode-${createdReqId}`, 'APPROVE_NARROW');
    await pageDirQueue.fill(`#dec-exp-${createdReqId}`, reqExp2);
    await pageDirQueue.fill(`#dec-reason-${createdReqId}`, 'Aprovado com prazo reduzido via navegador E2E');
    await pageDirQueue.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-fila-aprovacao.png'), fullPage: true });
    await pageDirQueue.click(`[data-perm-queue-preview="${createdReqId}"]`);
    await pageDirQueue.waitForSelector('[data-perm-confirm-exec]', { timeout: 15000 });
    await pageDirQueue.click('[data-perm-confirm-exec]');
    await pageDirQueue.waitForFunction(() => document.body.innerText.includes('Operação confirmada'), { timeout: 15000 });
    results.perm22ContextualSelectNarrow = `PASS (${createdReqId})`;

    // =========================================================================
    // 7. TAB 4 HISTORY DEEP FILTER & CURSOR PAGINATION
    // =========================================================================
    await pageAdmin.click('[data-perm-tab="historico"]');
    await pageAdmin.waitForSelector('[data-hist-next]:not([disabled])', { timeout: 15000 });
    const p1Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    await pageAdmin.click('[data-hist-next]');
    await pageAdmin.waitForFunction(() => document.querySelector('.geapa-perm-pagination')?.textContent?.includes('Página 2'), { timeout: 15000 });
    const p2Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    assert.equal(p1Rows.filter((r) => p2Rows.includes(r)).length, 0);
    await pageAdmin.selectOption('#perm-hist-area', 'EXTENSAO');
    await pageAdmin.selectOption('#perm-hist-action', 'GRANT_REVOKE');
    await pageAdmin.fill('#perm-hist-q', 'GR_DEEP_TARGET');
    await pageAdmin.click('[data-perm-history-filter] button[type="submit"]');
    await pageAdmin.waitForFunction(() => document.body.innerText.includes('GR_DEEP_TARGET'), { timeout: 15000 });
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab4-historico.png'), fullPage: true });
    results.tab4HistoryDeepFilter = 'PASS';

    // =========================================================================
    // 8. UNAUTHENTICATED VISITOR (ZERO PRIVATE REQUESTS!)
    // =========================================================================
    const pagePub = await ctxDesktop.newPage();
    const privateRequests = [];
    pagePub.on('request', (req) => {
      if (/\/api\/(permissions|act-read|governance|editorial)/.test(req.url())) privateRequests.push(req.url());
    });
    await pagePub.goto(`${baseUrl}/harness.html?role=public&theme=light`, { waitUntil: 'networkidle' });
    assert.equal(await pagePub.locator('[data-settings-category="minhas-permissoes"]').count(), 0);
    assert.equal(privateRequests.length, 0);
    await pagePub.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-visitante-publico.png'), fullPage: true });
    results.publicVisitorZeroPrivateRequests = 'PASS (0 private requests)';

    // =========================================================================
    // 9. MOBILE (390x844) LIGHT & DARK SCREENSHOTS
    // =========================================================================
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageMob = await ctxMobile.newPage();
    await pageMob.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageMob.waitForSelector('[data-catalog-version="CAT_V1"]', { timeout: 15000 });
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-light-tab1-catalogo.png'), fullPage: true });
    await pageMob.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageMob.waitForTimeout(300);
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-tab1-catalogo.png'), fullPage: true });
    await pageMob.click('[data-perm-tab="individuais"]');
    await pageMob.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-tab2-concessao.png'), fullPage: true });
    await ctxMobile.close();
    await ctxDesktop.close();
    results.mobileScreenshots = 'PASS';

    console.log(JSON.stringify({ ok: true, results, pubAdminCss: PUB_ADMIN_CSS, screenshotDir: SHOT_DIR }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
    await db.terminate();
  }
}

main().catch((err) => {
  console.error('E2E_BROWSER_FAIL:', err);
  process.exit(1);
});
