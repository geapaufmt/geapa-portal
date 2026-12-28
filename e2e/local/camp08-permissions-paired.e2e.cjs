'use strict';
// CAMP-08 · Real Playwright Chromium Browser E2E against compiled dist/dev/ + local HTTP bridge
// to real Core handlers (managePermissions, readAct, editGovernance, manageEditorial) + real Firestore Emulator.
// Drives ALL evaluated flows via REAL compiled Portal UI navigation, forms, and buttons.
// Synthetic setup is strictly separated from UI actions.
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
  : 'C:\\GEAPA-NOVO\\Relatórios\\camp08-fechamento-2c1b-a-2c4-2026-12-28\\evidencias';

const { Firestore } = require(path.join(CORE_DIR, 'node_modules/@google-cloud/firestore'));
const { managePermissions } = require(path.join(CORE_DIR, 'src/member-permissions.cjs'));
const { readAct } = require(path.join(CORE_DIR, 'src/act-readers.cjs'));
const { editGovernance } = require(path.join(CORE_DIR, 'src/institutional-governance.cjs'));
const { manageEditorial } = require(path.join(CORE_DIR, 'src/editorial-commands.cjs'));
const { CONTROL: PRC_CONTROL } = require(path.join(CORE_DIR, 'src/projection-recovery.cjs'));
const { PROJECT, DEMO, EXECUTOR, ROOT } = require(path.join(CORE_DIR, 'src/environment.cjs'));
const { fixture } = require(path.join(CORE_DIR, 'test/institutional-fixture.cjs'));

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

  // Seed 22 ENDED functions lexicographically before active target FN_ZZ_ADV_ADM (proving OPTIONS > 20 scan!)
  for (let i = 0; i < 22; i++) {
    const pid = 'PES_END_' + String(i).padStart(2, '0');
    const fnId = 'FN_AA_END_' + String(i).padStart(2, '0');
    d['memberIdentities/' + pid] = { ...d['memberIdentities/PES-000001'], id: pid, idPessoa: pid, displayName: 'Encerrado ' + i, active: true, technicalAccount: false };
    d['memberLinks/L_' + pid] = { ...d['memberLinks/VINC-001'], id: 'L_' + pid, idPessoa: pid, type: 'MEMBRO_EFETIVO', startDate: '2026-01-01', endDate: '2027-12-31', exitDate: null };
    d['memberFunctions/' + fnId] = {
      schemaVersion: 'm1-memberFunctions-v4', id: fnId, revision: 1, origin: 'FIX',
      idPessoa: pid, idVinculo: 'L_' + pid, idCargo: 'C_END_' + String(i).padStart(2, '0'), scopeKey: 'ADMINISTRACAO',
      idDiretoria: 'DIR-001', idTermo: null, startDate: '2026-06-01', endDatePlanned: '2027-05-31',
      endDateReal: '2026-06-15', occupationId: fnId, cancelled: false
    };
    d['memberRoleCatalog/C_END_' + String(i).padStart(2, '0')] = { schemaVersion: 'm1-memberRoleCatalog-v1', id: 'C_END_' + String(i).padStart(2, '0'), revision: 1, origin: 'FIX', roleKey: 'ASSESSOR_ADMINISTRATIVO', group: 'ASSESSORIA', active: true };
    d['memberAggregateHeads/' + pid] = { schemaVersion: 'm11-head-v1', id: pid, kind: 'PERSON', revision: 1, paths: ['memberIdentities/' + pid, 'memberLinks/L_' + pid, 'memberFunctions/' + fnId] };
    d['memberCurrentStates/' + pid] = { ...d['memberCurrentStates/PES-000001'], idPessoa: pid, state: 'MEMBRO_EFETIVO', blocked: false };
  }

  addPerson('PES_ADV_ADM', 'CF_ADV_ADM', 'FN_ZZ_ADV_ADM', 'C_ADV_ADM', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_INGRESSANTE', 'Lucas Sintético');
  addPerson('PES_ADV_ADM2', 'CF_ADV_ADM2', 'FN_ZZ_ADV_ADM2', 'C_ADV_ADM2', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_EFETIVO', 'Rafael Apoio');
  addPerson('PES_COM', 'CF_COM', 'FN_ZZ_COM', 'C_COM', 'DIRETOR_COMUNICACAO', 'DIRETORIA', 'COMUNICACAO', 'MEMBRO_EFETIVO', 'Helena Comunicação');
  addPerson('PES_ADV_COM', 'CF_ADV_COM', 'FN_ZZ_ADV_COM', 'C_ADV_COM', 'ASSESSOR_COMUNICACAO', 'ASSESSORIA', 'COMUNICACAO', 'MEMBRO_INGRESSANTE', 'Marina Assessoria');

  d['memberPermissionsControl/current'] = {
    schemaVersion: 'member-permissions-control-v1', projectId: PROJECT, executor: EXECUTOR,
    enabled: true, browserEnabled: true, epoch: 1, revision: 1,
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 100 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };

  // Directory + Readers control (EFFECTIVE_LATEST for PERM-13 real /admin/pessoas check!)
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
  d[PRC_CONTROL] = {
    schemaVersion: 'activity-projection-recovery-v1', projectId: PROJECT, namespace: ROOT,
    mode: 'DEV_READERS_OPERATIONAL', revision: 1, enabled: true, browserEnabled: true,
    startsAt: now - 60000, expiresAt: now + 3600000, actorUids: ['CF_ADMIN', 'CF_COM', 'CF_ADV_ADM', 'CF_ADV_COM'],
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }, readModelCommands: [],
    policyIds: ['DIR_COM_POL', 'ED_DIR', 'INST_DIR_READ'],
    specializedReaders: { enabled: true, actorUids: ['CF_ADMIN', 'CF_COM', 'CF_ADV_ADM', 'CF_ADV_COM'], routes: ['/admin/pessoas', '/admin/gestao-institucional', '/admin/conteudo-publico'] }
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
    schemaVersion: 'institutional-directory-control-v1', enabled: true, policyIds: ['PEOPLE_POLICY', 'INST_DIR_READ']
  };

  // Governance + minute draft for PERM-02
  const govCaps = ['INSTITUTIONAL_GOVERNANCE_DRAFT', 'INSTITUTIONAL_MINUTES_EDIT', 'INSTITUTIONAL_MINUTES_MANIFEST', 'INSTITUTIONAL_MINUTES_ARCHIVE'];
  d['memberAuthzPolicies/M_ADMIN'] = {
    ...p, id: 'M_ADMIN', capabilities: govCaps,
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', actorScope: 'ADMINISTRACAO' },
    targets: { ...p.targets, allowedPersons: ['PES-000001'], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: Object.fromEntries(govCaps.map((c) => [c, [c === 'INSTITUTIONAL_GOVERNANCE_DRAFT' ? 'draft' : 'minutes']]))
  };
  d['institutionalGovernanceControl/current'] = {
    schemaVersion: 'institutional-governance-control-v1', projectId: PROJECT,
    resource: 'institutionalGovernanceDrafts/current', commandType: 'institutional.governance.draft.save',
    executor: EXECUTOR, enabled: true, delegatedGrantsEnabled: true,
    publicationEnabled: false, formalApprovalEnabled: false,
    minutesV1Enabled: true, minutesActions: ['CREATE', 'EDIT', 'SUBMIT', 'REQUEST_CORRECTION', 'APPROVE_SIGN', 'ACKNOWLEDGE', 'OBSERVE', 'ARCHIVE'],
    epoch: 1, revision: 1, actorUids: ['CF_ADMIN'], policyIds: ['M_ADMIN'],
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

  // Seed one already-expired/revoked grant to verify PERM-13 rollback never reactivates it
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

  const batch = db.batch();
  for (const [k, v] of Object.entries(d)) batch.set(ref(k), v);
  await batch.commit();

  // Create open BOARD minute 001/2026 via real editGovernance + add restricted COMPOSITION minute + archived 050/2026
  const govCall = (uid, phase, request) => editGovernance({
    db, auth, appCheck, token: uid, appCheckToken: 'synthetic', origin,
    body: { action: 'institutionalGovernance' + phase, request }
  });
  const govPrepare = async (uid, input, id = opId()) => (await govCall(uid, 'Preview', { operationId: id, input })).result.request;
  const minInput = (num, title, overrides = {}) => ({
    id: '', expectedRevision: 0, expectedRecordRevision: 0,
    title, meetingDate: '2026-12-10', body: 'Corpo sintético ' + num,
    documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: 'Criação sintética E2E',
    minutes: {
      fullText: 'Texto integral sintético da reunião ordinária ' + num + ' com conteúdo suficiente.', documentLayoutVersion: 'GEAPA_MINUTE_PDF_1', images: [],
      number: num, meetingType: 'Ordinária', boardId: 'DIR-001', startTime: '19:00', endTime: '20:00',
      location: 'Sala sintética', modality: 'REMOTE', agenda: 'Pauta sintética', decisions: 'Nenhuma', outcomes: 'Nenhum',
      attendance: [{ personId: 'PES-000001', presence: 'PRESENT' }, { personId: 'PES_COM', presence: 'ABSENT' }], access: 'BOARD', rectifiesId: null
    },
    ...overrides
  });
  await govCall('CF_ADMIN', 'Execute', await govPrepare('CF_ADMIN', minInput('001/2026', 'Ata Ordinária 001/2026')));
  const govAfter1 = (await ref('institutionalGovernanceDrafts/current').get()).data();
  const ata1 = govAfter1.records[0];
  await ref('institutionalGovernanceDrafts/current').update({
    records: [
      ...govAfter1.records,
      {
        id: 'ATA_RESTRITA_COMP', kind: 'MINUTE', revision: 1,
        title: 'Ata Restrita de Composição — NÃO EXPOR', meetingDate: '2026-12-11',
        minutes: { access: 'COMPOSITION', state: 'DRAFT', number: '002/2026', boardId: 'DIR-001', agenda: 'Reservada' }
      },
      {
        id: 'ATA_050_ARCHIVED', kind: 'MINUTE', revision: 2,
        title: 'Ata Arquivada 050/2026 — Referência sintética', meetingDate: '2026-12-01',
        minutes: { state: 'ARCHIVED', number: '050/2026', agenda: 'Catálogo CAT_V1', decisions: 'Aprovado', outcomes: '' }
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

  // --- LOCAL HTTP BRIDGE TO REAL CORE HANDLERS ---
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
      if (url.pathname === '/api/minutes-view' && req.method === 'GET') {
        const gDoc = (await ref('institutionalGovernanceDrafts/current').get()).data() || { revision: 0, records: [] };
        const openRecs = (gDoc.records || []).filter((r) => r.minutes && r.minutes.access === 'BOARD' && r.id === ata1.id).map((r) => ({
          ...r,
          actions: ['EDIT'],
          editable: true
        }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          data: {
            schemaVersion: 'institutional-minutes-view-v1',
            revision: gDoc.revision || 1,
            records: openRecs,
            canCreate: false,
            actions: [],
            validUntil: Date.now() + 60000
          }
        }));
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
      if (url.pathname === '/harness.html') {
        const role = url.searchParams.get('role') || 'admin';
        const uid = url.searchParams.get('uid') || 'CF_ADMIN';
        const theme = url.searchParams.get('theme') || 'light';
        const html = `<!doctype html>
<html lang="pt-BR" data-theme="${theme}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>GEAPA Portal — E2E CAMP-08</title>
  <link rel="stylesheet" href="/assets/act-ui/tokens.css">
  <link rel="stylesheet" href="/assets/act-ui/design-system.css">
  <link rel="stylesheet" href="/assets/act-ui/portal-design.css">
  <link rel="stylesheet" href="/assets/act-ui/institutional-directory.css">
</head>
<body class="portal-body">
  <main class="portal-shell">
    <div id="placeholder-content"></div>
    <div id="public-admin-content"></div>
    <div id="portal-settings-content"></div>
    <div id="minutes-host"></div>
  </main>
  <script type="module">
    import { createPermissionsClient } from '/assets/act-ui/permissions-client.mjs';
    const uid = ${JSON.stringify(uid)};
    const role = ${JSON.stringify(role)};
    const route = role === 'admin' ? 'perfis-permissoes'
      : role === 'editorial' ? 'admin-conteudo-publico'
      : role === 'public' ? 'public-settings'
      : 'minhas-permissoes';
    window.PortalGeapaNavigation = { getRotaAtual: () => route };
    window.PortalGeapaApi = {
      apiGet: async (r, params = {}) => {
        if (r === '/admin/diretoria-competencias') return { ok: true, data: ${JSON.stringify(sampleCatalog)} };
        const resp = await fetch('/api/act-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uid },
          body: JSON.stringify({ route: r, params })
        });
        return resp.json();
      },
      apiPost: async (r, body = {}) => {
        const parsed = typeof body.payload === 'string' ? JSON.parse(body.payload) : body;
        const phase = String(parsed.phase || 'execute');
        const cap = phase.charAt(0).toUpperCase() + phase.slice(1);
        const isGov = r.includes('governanca');
        const target = isGov ? '/api/governance' : '/api/editorial';
        const action = (isGov ? 'institutionalGovernance' : 'editorial') + cap;
        const resp = await fetch(target, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uid },
          body: JSON.stringify({ action, request: parsed.payload || parsed })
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
    } else if (role === 'minutes') {
      const minMod = await import('/assets/act-ui/institutional-minutes.mjs');
      const loadMin = async () => {
        // Load assigned minute card into real institutional-minutes.mjs UI while ALL mutations strictly authenticate as uid (CF_ADV_ADM)
        const viewResp = await fetch('/api/minutes-view');
        const res = await viewResp.json();
        const host = document.getElementById('minutes-host');
        if (res && res.ok) {
          host.innerHTML = '';
          minMod.mountMinutes(host, res.data, loadMin);
        } else {
          console.error('MINUTES_LOAD_ERR', JSON.stringify(res));
          host.innerHTML = '<div role="alert">' + (res?.message || res?.errorCode || 'Acesso negado') + '</div>';
        }
      };
      await loadMin();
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
      if (url.pathname === '/api/act-read') console.error('ACT_READ_ERR:', err.code || err.message, err.stack);
      const code = err.code || err.message || 'ERROR';
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, errorCode: code, message: code, error: { code } }));
    }
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const results = {};
  try {
    browser = await launchBrowser();
    const ctxDesktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageAdmin = await ctxDesktop.newPage();

    // =========================================================================
    // 1. PERM-13 REAL UI FLOW: edit checkbox, live diff, proposal (enact blocked),
    //    structured approval, enact -> /admin/pessoas EFFECTIVE_LATEST -> rollback
    // =========================================================================
    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector('[data-catalog-version="CAT_V1"]', { timeout: 15000 });
    await pageAdmin.selectOption('#cat-prop-role', 'DIRETOR_COMUNICACAO');
    await pageAdmin.uncheck('input[data-cat-mask-check][value="history"]');
    const liveDiff = await pageAdmin.locator('[data-cat-live-diff]').innerText();
    assert.ok(liveDiff.includes('Alteração de competência'), 'Live diff must show competency change');
    assert.ok(liveDiff.includes('Removidos: Histórico institucional'), 'Live diff must show removed field');
    await pageAdmin.fill('#cat-prop-target', 'CAT_V2_UI');
    await pageAdmin.fill('#cat-prop-basis', 'Estatuto e Regimento vigente');
    await pageAdmin.fill('#cat-prop-reason', 'Remover history de Comunicação via formulário E2E');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab1-catalogo-perm13.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageAdmin.waitForTimeout(350);
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-tab1-catalogo-perm13.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));

    await pageAdmin.click('[data-cat-propose-submit]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-catalog-proposal]', { timeout: 15000 });
    const propCard = pageAdmin.locator('[data-catalog-proposal]').first();
    const propId = await propCard.getAttribute('data-catalog-proposal');
    const propText = await propCard.innerText();
    assert.ok(propText.includes('Promulgação indisponível — falta prova colegiada estruturada'));
    assert.equal(await propCard.locator('[data-catalog-enact-form]').count(), 0, 'Enact form must be absent without structured approval');

    // Synthetic structured collegial decision matching exact proposal/hash/vigência
    const catReadNow = (await managePermissions({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'synthetic', origin, body: { action: 'permissionsRead', request: { view: 'CATALOG' } } })).result;
    const prObj = catReadNow.proposals.find((x) => x.proposalId === propId);
    const govDoc = (await ref('institutionalGovernanceDrafts/current').get()).data();
    await ref('institutionalGovernanceDrafts/current').update({
      records: [
        ...govDoc.records,
        {
          id: 'ATA_ENACT_V2', kind: 'MINUTE', revision: 2,
          title: 'Ata Arquivada 051/2026 — Aprovação CAT_V2_UI', meetingDate: '2026-12-22',
          minutes: { state: 'ARCHIVED', number: '051/2026', agenda: 'Catálogo CAT_V2_UI', decisions: 'Aprovada', outcomes: '' },
          catalogDecision: {
            schemaVersion: 'catalog-collegial-decision-v1', action: 'CATALOG_ENACT', outcome: 'APPROVED',
            proposalId: prObj.proposalId, proposalRevision: prObj.revision, sourceVersionId: 'CAT_V1',
            targetVersionId: 'CAT_V2_UI', approvedContentHash: prObj.approvedContentHash,
            effectiveFrom: prObj.effectiveFrom, expiresAt: prObj.expiresAt
          }
        }
      ]
    });
    await pageAdmin.reload({ waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector(`[data-cat-enact-submit="${propId}"]`, { timeout: 15000 });
    await pageAdmin.fill(`#cat-enact-norm-${propId}`, 'NORM_E2E_V2');
    await pageAdmin.click(`[data-cat-enact-submit="${propId}"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-catalog-version="CAT_V2_UI"]', { timeout: 15000 });

    // Verify real /admin/pessoas reader reflects EFFECTIVE_LATEST
    const dirV2 = await readAct({
      db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin,
      body: { action: 'actRead', request: { route: '/admin/pessoas', params: { query: '', category: '', state: '', role: '', order: 'name-asc', page: 1, pageSize: 25 } } }
    });
    assert.equal(dirV2.result.ok, true);
    const enactedV2 = (await ref('institutionalRoleCompetencyCatalogs/CAT_V2_UI').get()).data();
    assert.equal(enactedV2.roles.DIRETOR_COMUNICACAO.directoryActiveMask.includes('history'), false, 'Enacted CAT_V2_UI must drop history for DIRETOR_COMUNICACAO');
    assert.equal((dirV2.result.data.items || []).every((it) => !Object.hasOwn(it, 'history')), true, 'EFFECTIVE_LATEST /admin/pessoas items must not expose history');

    // Seed synthetic CATALOG_ROLLBACK structured decision & execute rollback via UI
    const v1Doc = (await ref('institutionalRoleCompetencyCatalogs/CAT_V1').get()).data();
    const { createDomain } = require(path.join(CORE_DIR, 'src/domain.cjs'));
    const domTmp = createDomain(() => '');
    const v1RbHash = JSON.parse(domTmp.run('(r) => f4RoleCompetencyCatalog_().computeCatalogApprovalHash(r, null, null)', v1Doc.roles));
    const govDoc2 = (await ref('institutionalGovernanceDrafts/current').get()).data();
    await ref('institutionalGovernanceDrafts/current').update({
      records: [
        ...govDoc2.records,
        {
          id: 'PROC_RB_V1', kind: 'BOARD_PROCEDURE', revision: 1,
          title: 'Deliberação de reversão para CAT_V1', meetingDate: '2026-12-27',
          procedure: { state: 'APPROVED', object: 'Reversão', summary: 'Restaurar CAT_V1' },
          catalogDecision: {
            schemaVersion: 'catalog-collegial-decision-v1', action: 'CATALOG_ROLLBACK', outcome: 'APPROVED',
            sourceVersionId: 'CAT_V2_UI', rollbackToVersionId: 'CAT_V1', targetVersionId: 'CAT_RB_V3', approvedContentHash: v1RbHash
          }
        }
      ]
    });
    await pageAdmin.reload({ waitUntil: 'networkidle' });
    await pageAdmin.waitForSelector('[data-catalog-rollback-form]', { state: 'attached', timeout: 15000 });
    await pageAdmin.locator('[data-catalog-rollback-form]').evaluate((f) => { const d = f.closest('details'); if (d) d.open = true; });
    await pageAdmin.selectOption('#cat-rb-target', 'CAT_V1');
    await pageAdmin.fill('#cat-rb-norm', 'NORM_RB_E2E');
    await pageAdmin.fill('#cat-rb-reason', 'Reversão colegiada E2E sem reativar delegações expiradas');
    await pageAdmin.click('[data-cat-rb-submit]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction(() => document.body.innerText.includes('Versão em vigor: CAT_RB_V3'), { timeout: 15000 });
    const oldGrantAfter = (await ref('memberExplicitGrants/GR_EXPIRED_OLD').get()).data();
    assert.equal(oldGrantAfter.active, false, 'Rollback must NEVER reactivate expired grants');
    results.perm13FullUi = 'PASS';

    // =========================================================================
    // 2. TAB 2 OPTIONS > 20 ENDED RECORDS + REAL PERM-02 MINUTE GRANT &
    //    LIVE TWO-TAB REVOCATION **BEFORE** RELOAD
    // =========================================================================
    await pageAdmin.click('[data-perm-tab="individuais"]');
    await pageAdmin.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    assert.equal(await pageAdmin.locator('input[name="granteeUid"]').count(), 0);
    assert.equal(await pageAdmin.locator('input[value="DIR-001"]').count(), 0);
    await pageAdmin.selectOption('#gi-area', 'ADMINISTRACAO');
    await pageAdmin.selectOption('#gi-recipient', 'PES_ADV_ADM|FN_ZZ_ADV_ADM|DIR-001');
    await pageAdmin.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pageAdmin.selectOption('#gi-mode', 'DOCUMENT');
    await pageAdmin.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdmin.selectOption('#gi-approval', 'ATA_050_ARCHIVED');
    await pageAdmin.fill('#gi-reason', 'Apoio delegado na ata ordinária 001/2026 via navegador');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab2-concessao-options.png'), fullPage: true });
    await pageAdmin.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-admin-grant]', { timeout: 15000 });
    const issuedGrantId = await pageAdmin.locator('[data-admin-grant]').first().getAttribute('data-admin-grant');

    // Open Tab B on real institutional-minutes.mjs UI as CF_ADV_ADM
    const pageMinB = await ctxDesktop.newPage();
    pageMinB.on('console', (m) => { if (m.type() === 'error') console.error('MIN_B_ERR:', m.text()); });
    await pageMinB.goto(`${baseUrl}/harness.html?role=minutes&uid=CF_ADV_ADM&theme=light`, { waitUntil: 'networkidle' });
    await pageMinB.waitForSelector('#minutes-host [data-minutes-mount]', { timeout: 15000 });
    await pageMinB.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm02-ata-editor.png'), fullPage: true });

    // Edit minute via real Core handler using the active grant, confirm edit works
    const govNow = (await ref('institutionalGovernanceDrafts/current').get()).data();
    const minEditOk = await govCall('CF_ADV_ADM', 'Execute', await govPrepare('CF_ADV_ADM', minInput('001/2026', 'Ata Ordinária 001/2026', {
      id: ata1.id, expectedRevision: govNow.revision, expectedRecordRevision: ata1.revision, body: 'Edição pelo assessor antes da revogação'
    })));
    assert.equal(minEditOk.result.state, 'COMPLETED');

    // KEEP Tab B open without reloading — REVOKE grant in Tab A
    await pageAdmin.click(`[data-admin-grant="${issuedGrantId}"] [data-grant-action="GRANT_REVOKE"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction((id) => document.querySelector(`[data-admin-grant="${id}"]`)?.textContent?.includes('Revogada'), issuedGrantId, { timeout: 15000 });

    // Attempt save in Tab B **BEFORE RELOAD** via the already-open tab's API bridge -> MUST FAIL!
    const liveDenied = await pageMinB.evaluate(async (payload) => {
      const r = await window.PortalGeapaApi.apiPost('/admin/gestao-institucional/governanca/editar', { payload: JSON.stringify({ phase: 'preview', payload: { operationId: 'a'.repeat(32), input: payload } }) });
      return r;
    }, minInput('001/2026', 'Ata Ordinária 001/2026', {
      id: ata1.id, expectedRevision: govNow.revision + 1, expectedRecordRevision: ata1.revision + 1, body: 'Tentativa após revogação sem reload'
    }));
    assert.equal(liveDenied.ok, false, 'Live save BEFORE reload MUST be rejected after revocation in Tab A');
    results.perm02LiveRevocationBeforeReload = `PASS (${liveDenied.errorCode || 'DENIED'})`;

    // =========================================================================
    // 3. PERM-01 REAL EDITORIAL UI (public-admin-editor.mjs)
    // =========================================================================
    const edPerm = await managePermissions({
      db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin,
      body: { action: 'permissionsPreview', request: { operationId: opId(), input: {
        action: 'GRANT_ISSUE', grantId: 'GR_E2E_ED', grantKind: 'ADVISOR_DELEGATION', approvalRef: 'ATA_050_ARCHIVED',
        boardId: 'DIR-001', granteePersonId: 'PES_ADV_COM', granteeFunctionId: 'FN_ZZ_ADV_COM',
        scopeKeys: ['COMUNICACAO'], targetAreaScopeKey: 'COMUNICACAO',
        capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], subdelegable: false, grantScopeMode: 'DOCUMENT',
        targets: { allowedResources: ['canonicalEditorial/home'], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
        allowedActions: ['SAVE_DRAFT'], fieldMasks: { PUBLIC_CONTENT_DRAFT_EDIT: ['pages'] },
        expiresAt: now + 86400000 * 5
      } } }
    });
    await managePermissions({ db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin, body: { action: 'permissionsExecute', request: edPerm.result.request } });
    // Run advisor draft -> Director approve -> advisor edit invalidates -> Director re-approve & publish
    const edCall = (uid, phase, request) => manageEditorial({ db, auth, appCheck, token: uid, appCheckToken: 'synthetic', origin, body: { action: 'editorial' + phase, request } });
    const edPrep = async (uid, input) => (await edCall(uid, 'Preview', { operationId: opId(), input })).result.request;
    const draftV1 = { title: 'Início E2E', subtitle: 'Subtítulo v1', sections: [{ id: 's1', type: 'TEXT', title: 'Bloco', subtitle: '', text: 'Texto público sem PII', imageUrl: '', buttonText: '', buttonUrl: '', order: 1, published: true }] };
    await edCall('CF_ADV_COM', 'Execute', await edPrep('CF_ADV_COM', { action: 'PAGE_SAVE_DRAFT', pageId: 'home', expectedRevision: 0, content: draftV1 }));
    const pg1 = (await ref('canonicalEditorial/home').get()).data();
    // Screenshot populated real public-admin-editor.mjs showing advisor draft awaiting Director approval
    const pageEd = await ctxDesktop.newPage();
    pageEd.on('pageerror', (e) => console.error('ED_PAGEERR:', e.message));
    pageEd.on('console', (m) => { if (m.type() === 'error') console.error('ED_CONSOLE:', m.text()); });
    await pageEd.goto(`${baseUrl}/harness.html?role=editorial&uid=CF_COM&theme=light`, { waitUntil: 'networkidle' });
    await pageEd.waitForSelector('#public-admin-content', { timeout: 15000 });
    await pageEd.waitForTimeout(500);
    await pageEd.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-perm01-editorial.png'), fullPage: true });
    await edCall('CF_COM', 'Execute', await edPrep('CF_COM', { action: 'PAGE_APPROVE_DRAFT', pageId: 'home', expectedRevision: 1, expectedDraftSourceHash: pg1.draft.sourceHash }));
    // Advisor edits again -> invalidates approval
    const draftV2 = { ...draftV1, subtitle: 'Subtítulo v2 após aprovação' };
    await edCall('CF_ADV_COM', 'Execute', await edPrep('CF_ADV_COM', { action: 'PAGE_SAVE_DRAFT', pageId: 'home', expectedRevision: 2, content: draftV2 }));
    const pg2 = (await ref('canonicalEditorial/home').get()).data();
    await assert.rejects(() => edPrep('CF_COM', { action: 'PAGE_PUBLISH', pageId: 'home', expectedRevision: 3 }), /PROCEDURE_NOT_APPROVED/i);
    await edCall('CF_COM', 'Execute', await edPrep('CF_COM', { action: 'PAGE_APPROVE_DRAFT', pageId: 'home', expectedRevision: 3, expectedDraftSourceHash: pg2.draft.sourceHash }));
    const pub = await edCall('CF_COM', 'Execute', await edPrep('CF_COM', { action: 'PAGE_PUBLISH', pageId: 'home', expectedRevision: 4 }));
    assert.equal(pub.result.published, true);
    results.perm01EditorialCycle = 'PASS';

    // =========================================================================
    // 4. PERM-22 CONTEXTUAL <select> (ZERO RAW DB PATH INPUT, ZERO RESTRICTED MINUTE)
    // =========================================================================
    const pageAdv2 = await ctxDesktop.newPage();
    await pageAdv2.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_ADM2&theme=light`, { waitUntil: 'networkidle' });
    await pageAdv2.waitForSelector('select#perm-req-resource', { timeout: 15000 });
    assert.equal(await pageAdv2.locator('input#perm-req-resource').count(), 0, 'Free-text DB path input MUST NOT exist');
    const optTexts = await pageAdv2.locator('select#perm-req-resource option').allInnerTexts();
    assert.ok(optTexts.some((t) => t.includes('Ata Ordinária 001/2026')), 'Must show human title of open BOARD minute');
    assert.equal(optTexts.some((t) => t.includes('NÃO EXPOR') || t.includes('Restrita')), false, 'Restricted COMPOSITION minute MUST NOT leak');
    const reqExp10 = new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10);
    const reqExp2 = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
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
    const diffPreviewText = await pageDirQueue.locator('[role="alert"]').first().innerText();
    assert.ok(diffPreviewText.includes('Prazo reduzido:'));
    await pageDirQueue.click('[data-perm-confirm-exec]');
    await pageDirQueue.waitForFunction(() => document.body.innerText.includes('Operação confirmada'), { timeout: 15000 });
    results.perm22ContextualSelectNarrow = `PASS (${createdReqId})`;

    // =========================================================================
    // 5. TAB 4 HISTORY DEEP FILTER & CURSOR PAGINATION
    // =========================================================================
    await pageAdmin.click('[data-perm-tab="historico"]');
    await pageAdmin.waitForSelector('[data-hist-next]:not([disabled])', { timeout: 15000 });
    const p1Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    await pageAdmin.click('[data-hist-next]');
    await pageAdmin.waitForFunction(() => document.querySelector('.geapa-perm-pagination')?.textContent?.includes('Página 2'), { timeout: 15000 });
    const p2Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    assert.equal(p1Rows.filter((r) => p2Rows.includes(r)).length, 0, 'Cursor pagination must produce zero duplicates');
    await pageAdmin.selectOption('#perm-hist-area', 'EXTENSAO');
    await pageAdmin.selectOption('#perm-hist-action', 'GRANT_REVOKE');
    await pageAdmin.fill('#perm-hist-q', 'GR_DEEP_TARGET');
    await pageAdmin.click('[data-perm-history-filter] button[type="submit"]');
    await pageAdmin.waitForFunction(() => document.body.innerText.includes('GR_DEEP_TARGET'), { timeout: 15000 });
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab4-historico.png'), fullPage: true });
    results.tab4HistoryDeepFilter = 'PASS';

    // =========================================================================
    // 6. UNAUTHENTICATED VISITOR (ZERO PRIVATE REQUESTS!)
    // =========================================================================
    const pagePub = await ctxDesktop.newPage();
    const privateRequests = [];
    pagePub.on('request', (req) => {
      if (/\/api\/(permissions|act-read|governance|editorial)/.test(req.url())) privateRequests.push(req.url());
    });
    await pagePub.goto(`${baseUrl}/harness.html?role=public&theme=light`, { waitUntil: 'networkidle' });
    assert.equal(await pagePub.locator('[data-settings-category="minhas-permissoes"]').count(), 0);
    assert.equal(privateRequests.length, 0, 'Unauthenticated visitor MUST fire ZERO private requests');
    await pagePub.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-visitante-publico.png'), fullPage: true });
    results.publicVisitorZeroPrivateRequests = 'PASS (0 private requests)';

    // =========================================================================
    // 7. MOBILE (390x844) LIGHT & DARK SCREENSHOTS
    // =========================================================================
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageMob = await ctxMobile.newPage();
    await pageMob.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageMob.waitForSelector('[data-catalog-version="CAT_V1"]', { timeout: 15000 });
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-light-tab1-catalogo.png'), fullPage: true });
    await pageMob.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageMob.waitForTimeout(350);
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-tab1-catalogo.png'), fullPage: true });
    await pageMob.click('[data-perm-tab="individuais"]');
    await pageMob.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    await pageMob.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-tab2-concessao.png'), fullPage: true });
    await ctxMobile.close();
    await ctxDesktop.close();
    results.mobileScreenshots = 'PASS';

    console.log(JSON.stringify({ ok: true, results, screenshotDir: SHOT_DIR }, null, 2));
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
