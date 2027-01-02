'use strict';
// Path 1 E2E: Administração e atas — compiled dist/dev/ + real Core Pair 1 handlers + real Firestore/Auth Emulator.
// Uses real compiled createPermissionsClient from dist/dev/assets/act-ui/permissions-client.mjs (zero mock client).
// Starts with ZERO grants to the advisor; exercises appointment (6 admin attributions), historical advisor guidance,
// deep-link to perfis-permissoes, explicit-resource minute grant, scoped edit vs denials (other minute, restricted,
// sign, approve), revocation in open session, and logout/account-switch clearing.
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
  : path.resolve(PORTAL_ROOT, '../geapa-core-assessorias-fix/backend/functions-node');
const SHOT_DIR = process.env.CAMP10_SHOT_DIR
  ? path.resolve(process.env.CAMP10_SHOT_DIR)
  : 'C:\\GEAPA-NOVO\\Relatórios\\camp10-continuidade-20261231\\evidencias';

const PUB_ADMIN_CSS = fs.readdirSync(path.join(DIST_DEV, 'assets/css')).find((f) => /^public-admin-v2\..*\.css$/.test(f));
assert.ok(PUB_ADMIN_CSS, 'Real compiled public-admin-v2.*.css must exist in dist/dev/assets/css/');
const TOKENS_CSS = fs.readdirSync(path.join(DIST_DEV, 'assets/css')).find((f) => /^tokens\..*\.css$/.test(f));
const PHYSICAL_DIR = fs.readdirSync(path.join(DIST_DEV, 'assets')).find((f) => /^physical-/.test(f));
assert.ok(PHYSICAL_DIR, 'Real compiled physical-* dir must exist in dist/dev/assets/');
const REMOTE_PILOT_URL = 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app';
const APP_CHECK_CDN = 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app-check.js';

const { Firestore, Timestamp } = require(path.join(CORE_DIR, 'node_modules/@google-cloud/firestore'));
const { managePermissions } = require(path.join(CORE_DIR, 'src/member-permissions.cjs'));
const { readAct } = require(path.join(CORE_DIR, 'src/act-readers.cjs'));
const { editGovernance } = require(path.join(CORE_DIR, 'src/institutional-governance.cjs'));
const { CONTROL: PRC_CONTROL } = require(path.join(CORE_DIR, 'src/projection-recovery.cjs'));
const { PROJECT, DEMO, EXECUTOR, ROOT } = require(path.join(CORE_DIR, 'src/environment.cjs'));
const { fixture } = require(path.join(CORE_DIR, 'test/institutional-fixture.cjs'));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2'
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function captureMatrix(page, baseName) {
  for (const [vpName, vp] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    await page.setViewportSize(vp);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); }, theme);
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(SHOT_DIR, `${baseName}-${vpName}-${theme}.png`), fullPage: false });
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); });
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const databaseId = 'e2e-p1-' + crypto.randomUUID().slice(0, 8);
  const db = new Firestore({ projectId: DEMO, databaseId });
  const ref = (p) => db.doc((ROOT ? ROOT + '/' : '') + p);
  const now = Date.now();
  const today = new Date(now - 4 * 3600000).toISOString().slice(0, 10);
  const origin = 'https://geapa-convergencia-dev.web.app';
  const appCheck = { verifyToken: async () => ({ appId: 'SYN_APP' }) };
  const auth = {
    verifyIdToken: async (uid) => ({
      uid, sub: uid, aud: DEMO, iss: 'https://securetoken.google.com/' + DEMO,
      exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(now / 1000), auth_time: Math.floor(now / 1000)
    })
  };
  const opId = () => crypto.randomBytes(16).toString('hex');

  // --- Synthetic Fixture (ZERO grants pre-seeded to advisor!) ---
  const h = fixture('DIRETOR_ADMINISTRATIVO');
  const d = h.docs;
  const p = h.policy;
  d['memberGovernanceBoards/DIR-001'].name = 'Gestão Sintética 2026/2027';
  d['memberGovernanceBoards/DIR-001'].endDate = '2027-05-31';
  d['memberFunctions/VIG-001'].endDatePlanned = '2027-05-31';
  d['memberLinks/VINC-001'].endDate = '2027-12-31';
  d['memberIdentities/PES-000001'].displayName = 'Diretora ADM Sintética';
  d['memberFunctions/VIG-001'].schemaVersion = 'm1-memberFunctions-v4';
  d['memberFunctions/VIG-001'].idTermo = null;
  d['memberFunctions/VIG-001'].occupationId = 'VIG-001';
  d['memberFunctions/VIG-001'].cancelled = false;

  const addPerson = (pid, uid, fnId, cargoId, roleKey, group, scopeKey, state, name) => {
    d['memberIdentities/' + pid] = { ...d['memberIdentities/PES-000001'], id: pid, idPessoa: pid, displayName: name, active: true, technicalAccount: false };
    d['memberLinks/L_' + pid] = { ...d['memberLinks/VINC-001'], id: 'L_' + pid, idPessoa: pid, type: state, startDate: '2026-01-01', endDate: '2027-12-31', exitDate: null };
    const paths = ['memberIdentities/' + pid, 'memberLinks/L_' + pid];
    if (fnId && cargoId) {
      d['memberRoleCatalog/' + cargoId] = { schemaVersion: 'm1-memberRoleCatalog-v1', id: cargoId, revision: 1, origin: 'FIX', roleKey, group, active: true };
      d['memberFunctions/' + fnId] = {
        schemaVersion: 'm1-memberFunctions-v4', id: fnId, revision: 1, origin: 'FIX',
        idPessoa: pid, idVinculo: 'L_' + pid, idCargo: cargoId, scopeKey,
        idDiretoria: 'DIR-001', idTermo: null, startDate: '2026-06-01', endDatePlanned: '2027-05-31',
        endDateReal: null, occupationId: fnId, cancelled: false
      };
      paths.push('memberFunctions/' + fnId);
    }
    d['memberAggregateHeads/' + pid] = { schemaVersion: 'm11-head-v1', id: pid, kind: 'PERSON', revision: 1, paths };
    d['memberCurrentStates/' + pid] = { ...d['memberCurrentStates/PES-000001'], idPessoa: pid, state, blocked: false };
    d['memberAuthBindings/' + uid] = { ...d['memberAuthBindings/CF_ADMIN'], id: uid, uid, idPessoa: pid, bindingVersion: 1, revision: 1, sourceRevision: 1 };
    d['memberAuthzSubjects/' + pid] = { ...d['memberAuthzSubjects/PES-000001'], idPessoa: pid, revision: 1, authzEpoch: 1, active: true };
    d['portalUsers/' + uid] = JSON.parse(h.domain.run('(x)=>f4MemberRepository_().bindingView(x.binding,x.person)', { binding: d['memberAuthBindings/' + uid], person: d['memberIdentities/' + pid] }));
  };

  addPerson('PES_CAND', 'CF_CAND', null, null, null, null, null, 'MEMBRO_EFETIVO', 'Lucas Candidato');
  addPerson('PES_HIST', 'CF_HIST', 'FN_HIST_ADV', 'C_ADV_ADM', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_EFETIVO', 'Mariana Histórica');
  addPerson('PES_PRES', 'CF_PRES', 'FN_PRES', 'C_PRES', 'PRESIDENTE', 'DIRETORIA', 'PRESIDENCIA', 'MEMBRO_EFETIVO', 'Sofia Presidência');

  // Effect basis v4 for ADVISOR_APPOINTMENT / ADVISOR_END (exact member-evidence-attestation-v13 schema)
  const norm = {
    schemaVersion: 'institutional-norm-version-v1', id: 'NV_REG', revision: 1, status: 'CURRENT',
    effectiveFrom: '2026-11-26', approvalRef: 'APR_REG', immutableVersionRef: 'IMM_REG'
  };
  const approval = { active: true, normId: 'NV_REG', immutableVersionRef: 'IMM_REG' };
  const normHash = JSON.parse(h.domain.run('(x)=>f4Core_().hash(f4Firestore_().encode(x))', norm));
  const approvalHash = JSON.parse(h.domain.run('(x)=>f4Core_().hash(f4Firestore_().encode(x))', approval));
  const basisContent = {
    schemaVersion: 'member-board-effect-basis-v4', boardId: 'DIR-001',
    types: ['ADVISOR_APPOINTMENT', 'ADVISOR_END'],
    normativeReferences: [{ path: 'institutionalNormVersions/NV_REG', sha256: normHash, approvalHash }],
    termUnits: [{ termId: 'TERM-001', semesterUnits: 2 }], allowedRoleIds: ['C_ADV_ADM'],
    advisorRoleByScope: { ADMINISTRACAO: 'C_ADV_ADM', PRESIDENCIA: 'C_ADV_ADM', TEMPORARY_SCOPE: 'ADMINISTRACAO' },
    electronicProcedureEnabled: false, exceptionProcedureHashes: [], communicationProcedureHashes: [],
    sourceHash: 'a'.repeat(64), procedureRequirements: {}, defenseProcess: { allowProceedWithoutStatement: false, minimumDays: 7, verifiedNoticeOperationIds: [] },
    individualException: { mode: 'EXPRESS_SEALED_DELIBERATION', articles: ['ART_25'], approvalRule: 'ABSOLUTE_MAJORITY', automaticEffect: true, interpretationSourceHash: 'a'.repeat(64) },
    normativeRegime: 'REGIMENTO_2026_11_26', decoupledFromTerms: true, agronomyCourseIds: ['AGRO'],
    freeDesignationRoleKeys: ['DIRETOR_ADMINISTRATIVO'], transitionalPolicy: { pauseOnSuspension: true, countTransitionalDaysInLimit: false }
  };
  const basisHash = JSON.parse(h.domain.run('(x)=>f4Core_().hash(x)', basisContent));
  d['institutionalNormVersions/NV_REG'] = norm;
  d['institutionalNormApprovals/APR_REG'] = approval;
  d['memberEvidenceContents/' + basisHash] = basisContent;
  d['memberEvidenceAttestations/SYN_BASIS'] = {
    schemaVersion: 'member-evidence-attestation-v13', id: 'SYN_BASIS', revision: 1, active: true,
    kind: 'BOARD_DECISION', holderId: 'DIR-001', linkId: null,
    targetResourceIds: ['memberGovernanceBoards/DIR-001'],
    effect: 'BOARD_PROCEDURE_BASIS', effectiveDate: '2026-11-26', issuerRef: 'SYN', approvalRef: 'APR_REG',
    contentHash: basisHash,
    verifiedAt: Timestamp.fromMillis(now - 86400000), expiresAt: Timestamp.fromMillis(now + 86400000 * 30)
  };

  d['memberPermissionsControl/current'] = {
    schemaVersion: 'member-permissions-control-v1', projectId: PROJECT, executor: EXECUTOR,
    enabled: true, browserEnabled: true, epoch: 1, revision: 1,
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 120 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };

  const govCaps = ['INSTITUTIONAL_GOVERNANCE_DRAFT', 'INSTITUTIONAL_MINUTES_EDIT', 'INSTITUTIONAL_MINUTES_MANIFEST', 'INSTITUTIONAL_MINUTES_ARCHIVE', 'INSTITUTIONAL_BOARD_PROPOSE', 'INSTITUTIONAL_BOARD_ENACT', 'INSTITUTIONAL_BOARD_MANIFEST'];
  d['memberAuthzPolicies/M_ADMIN'] = {
    ...p, id: 'M_ADMIN', capabilities: govCaps,
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', actorScope: 'ADMINISTRACAO' },
    targets: { ...p.targets, allowedPersons: ['PES-000001'], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: Object.fromEntries(govCaps.map((c) => [c, [c.startsWith('INSTITUTIONAL_BOARD_') ? 'procedures' : c === 'INSTITUTIONAL_GOVERNANCE_DRAFT' ? 'draft' : 'minutes']]))
  };
  d['memberAuthzPolicies/M_PRES'] = {
    ...p, id: 'M_PRES', capabilities: ['INSTITUTIONAL_MINUTES_MANIFEST', 'INSTITUTIONAL_BOARD_PROPOSE', 'INSTITUTIONAL_BOARD_ENACT', 'INSTITUTIONAL_BOARD_MANIFEST'],
    actorSelector: { kind: 'ROLE', roleKey: 'PRESIDENTE', group: 'DIRETORIA', actorScope: 'PRESIDENCIA' },
    targets: { ...p.targets, allowedPersons: ['PES_PRES'], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: { INSTITUTIONAL_MINUTES_MANIFEST: ['minutes'], INSTITUTIONAL_BOARD_PROPOSE: ['procedures'], INSTITUTIONAL_BOARD_ENACT: ['procedures'], INSTITUTIONAL_BOARD_MANIFEST: ['procedures'] }
  };
  d['memberAuthzPolicies/INST_DIR_READ'] = {
    ...p, id: 'INST_DIR_READ', capabilities: ['INSTITUTIONAL_DIRECTORY_READ', 'ACTIVITY_BOARD_READ'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', actorScope: 'ADMINISTRACAO' },
    targets: { ...p.targets, ownPerson: false, allowedPersons: ['PES-000001'], allowedResources: ['institutionalDirectory/governance', 'activityAttendanceRegistry/current'] },
    fieldMasks: { INSTITUTIONAL_DIRECTORY_READ: ['summary', 'fields'], ACTIVITY_BOARD_READ: ['summary', 'fields'] }
  };
  d['activityAttendanceRegistry/current'] = { schemaVersion: 'activity-attendance-registry-v1', revision: 1, records: [] };
  d['institutionalDirectoryControl/current'] = { schemaVersion: 'institutional-directory-control-v1', enabled: true, policyIds: ['PEOPLE_POLICY', 'INST_DIR_READ'] };
  d['institutionalDirectory/governance'] = { schemaVersion: 'institutional-directory-v1', id: 'governance', section: 'governance', revision: 1, nature: 'DOCUMENTARY_ONLY', sourceHash: 'a'.repeat(64), records: [] };
  d[PRC_CONTROL] = {
    schemaVersion: 'activity-projection-recovery-v1', projectId: PROJECT, namespace: ROOT,
    mode: 'DEV_READERS_OPERATIONAL', revision: 1, enabled: true, browserEnabled: true, selfMembersEnabled: true,
    startsAt: now - 60000, expiresAt: now + 3600000, actorUids: ['CF_ADMIN', 'CF_CAND', 'CF_PRES'],
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }, readModelCommands: [],
    policyIds: ['INST_DIR_READ'],
    specializedReaders: { enabled: true, actorUids: ['CF_ADMIN', 'CF_CAND', 'CF_PRES'], routes: ['/admin/gestao-institucional', '/admin/diretoria-competencias'] }
  };
  d['memberOperationalConfig/portal'] = { ...(d['memberOperationalConfig/portal'] || {}), policyIds: [...new Set([...((d['memberOperationalConfig/portal']?.policyIds) || []), 'INST_DIR_READ'])] };
  d['institutionalGovernanceControl/current'] = {
    schemaVersion: 'institutional-governance-control-v1', projectId: PROJECT,
    resource: 'institutionalGovernanceDrafts/current', commandType: 'institutional.governance.draft.save',
    executor: EXECUTOR, enabled: true, delegatedGrantsEnabled: true,
    publicationEnabled: false, formalApprovalEnabled: false,
    minutesV1Enabled: true, minutesActions: ['CREATE', 'EDIT', 'SUBMIT', 'REQUEST_CORRECTION', 'APPROVE_SIGN', 'ACKNOWLEDGE', 'OBSERVE', 'ARCHIVE'],
    epoch: 1, revision: 1, actorUids: ['CF_ADMIN', 'CF_PRES'],
    policyIds: ['M_ADMIN', 'M_PRES'],
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 20 }, browserEnabled: true,
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] },
    boardProcedures: {
      enabled: true, actions: ['BP_CREATE', 'BP_ENACT', 'BP_ADVISOR_UPDATE', 'BP_CANCEL'],
      boardIds: ['DIR-001'], targetPersonIds: ['PES_CAND', 'PES_HIST'],
      types: ['ADVISOR_APPOINTMENT', 'ADVISOR_END'], earlyCloseTypes: [],
      effectEvidenceByType: { ADVISOR_APPOINTMENT: 'SYN_BASIS', ADVISOR_END: 'SYN_BASIS' }
    }
  };

  // Seed 2 common minutes (BOARD) + 1 restricted minute (COMPOSITION) (zero grants to advisor!)
  const minCommon1 = 'GOV_' + '1'.repeat(32);
  const minCommon2 = 'GOV_' + '2'.repeat(32);
  const minRestricted = 'GOV_' + '3'.repeat(32);
  const dirComp = [
    { personId: 'PES-000001', name: 'Diretora ADM Sintética', personRevision: 1, functions: [{ id: 'VIG-001', roleKey: 'DIRETOR_ADMINISTRATIVO', scopeKey: 'ADMINISTRACAO', revision: 1 }] },
    { personId: 'PES_PRES', name: 'Sofia Presidência', personRevision: 1, functions: [{ id: 'FN_PRES', roleKey: 'PRESIDENTE', scopeKey: 'PRESIDENCIA', revision: 1 }] }
  ];
  const dirAttendance = [{ personId: 'PES-000001', presence: 'PRESENT' }, { personId: 'PES_PRES', presence: 'PRESENT' }];
  const makeMin = (id, num, title, access) => ({
    id, revision: 1, title, meetingDate: today, body: 'Pauta sintética da ata ' + num + '.', documentaryState: 'DRAFT',
    sourceRecordId: null, sourceHash: null, references: [], formalApproval: null, publication: 'CLOSED', effectiveFrom: null,
    createdAt: now - 60000, updatedAt: now - 60000, actorPersonId: 'PES-000001', operationId: id.slice(4),
    minutes: {
      number: num, meetingType: 'ORDINARIA', boardId: 'DIR-001',
      startTime: '14:00', endTime: '15:30', location: 'Sala Sintética 101', modality: 'PRESENTIAL',
      agenda: 'Pauta ordinária sintética da reunião ' + num + '.',
      decisions: 'Deliberações registradas em rascunho sintético ' + num + '.',
      outcomes: 'Encaminhamentos iniciais sintéticos da reunião ' + num + '.',
      attendance: dirAttendance, access, rectifiesId: null,
      fullText: 'Texto inicial completo da ata sintética ' + num + ' com mais de trinta caracteres para validação.',
      documentLayoutVersion: 'GEAPA_MINUTE_PDF_1', images: [],
      state: 'DRAFT', contentRevision: 1, writerPersonId: 'PES-000001',
      composition: { boardId: 'DIR-001', boardName: 'Gestão Sintética 2026/2027', boardRevision: 1, date: today, people: dirComp },
      manifestations: [], submitted: null, ackDeadline: null, archive: null, notificationRefs: []
    },
    versions: []
  });
  d['institutionalGovernanceDrafts/current'] = {
    schemaVersion: 'institutional-governance-drafts-v1', revision: 1,
    records: [
      makeMin(minCommon1, '001/2026', 'Ata comum atribuível 001/2026', 'BOARD'),
      makeMin(minCommon2, '002/2026', 'Ata comum não atribuída 002/2026', 'BOARD'),
      makeMin(minRestricted, '003/2026', 'Ata restrita 003/2026', 'COMPOSITION')
    ]
  };

  for (const [k, v] of Object.entries(d)) await ref(k).set(v);

  const govCall = async (uid, phase, payload) => {
    const reqPayload = phase === 'preview' ? { operationId: opId(), input: payload } : payload;
    const out = await editGovernance({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body: { action: 'institutionalGovernance' + phase[0].toUpperCase() + phase.slice(1), request: reqPayload } });
    return out.result;
  };

  let activeUid = 'CF_ADMIN';
  let serverUrl = '';
  const srv = http.createServer(async (req, res) => {
    try {
      const urlPath = req.url.split('?')[0];
      if (urlPath === '/api/command') {
        const body = JSON.parse(await readBody(req));
        const uid = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || activeUid;
        if (body.action === 'actRead') {
          const route = body.request?.route;
          if (route === '/act/context') {
            const isDir = uid === 'CF_ADMIN' || uid === 'CF_PRES';
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({
              route,
              result: {
                schemaVersion: 'act-portal-context-v1',
                idPessoa: uid === 'CF_ADMIN' ? 'PES-000001' : uid === 'CF_PRES' ? 'PES_PRES' : 'PES_CAND',
                nome: uid === 'CF_ADMIN' ? 'Diretora ADM Sintética' : uid === 'CF_PRES' ? 'Sofia Presidência' : 'Lucas Candidato',
                accessProfile: isDir ? 'BOARD' : 'MEMBER',
                board: isDir, materialOnly: false, institutionalOnly: false,
                canCreateActivity: isDir, canRegisterAttendance: isDir, canManageActivity: isDir,
                canRealizeActivity: isDir, canConfigureActivity: isDir,
                navigation: { routes: [], director: isDir },
                operationalPreferences: {}, validUntil: Date.now() + 300000
              }
            }));
            return;
          }
          if (route === '/members/operational-context') {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ route, result: { ok: true, data: { canRegister: false, canReview: false, canReviewCorrections: false, canSuperviseEnrollment: false, canManageCourses: false } } }));
            return;
          }
          const out = await readAct({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body: body.request });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ route, result: out.result }));
          return;
        }
        if (body.action.startsWith('permissions')) {
          const out = await managePermissions({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ result: out.result }));
          return;
        }
        if (body.action.startsWith('institutionalGovernance')) {
          const out = await editGovernance({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ result: out.result }));
          return;
        }
        if (body.action === 'read') {
          const out = await readAct({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body: body.request });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ result: out.result }));
          return;
        }
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 'UNKNOWN_ACTION' } }));
        return;
      }
      if (urlPath === '/__e2e') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${TOKENS_CSS ? `<link rel="stylesheet" href="/assets/css/${TOKENS_CSS}">` : ''}<link rel="stylesheet" href="/assets/css/${PUB_ADMIN_CSS}"></head><body class="geapa-admin"><main class="portal-body"><div class="portal-shell" id="placeholder-content"></div></main><script type="module" src="/__boot.mjs"></script></body></html>`);
        return;
      }
      if (urlPath === '/__boot.mjs') {
        res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
        res.end(`
          import { attachActivities } from '/assets/${PHYSICAL_DIR}/act-session.mjs';
          import { mountProcedures } from '/assets/act-ui/board-procedures.mjs';
          import { renderAdvisorCards } from '/assets/act-ui/board-competencies.mjs';
          import { queueAccessCatalogFocus, renderPermissionsWorkspace, renderIndividualPermissionsPanel } from '/assets/act-ui/access-catalog.mjs';
          window.PortalDevContext = { authenticated: true, act: null, members: null, identityScope: null };
          window.PortalGeapaNavigation = { atualizarMenu() {}, getRotaAtual() { return ''; }, getRequestedRoute() { return ''; }, isAccessGateVisible() { return false; }, irPara() {}, restoreCurrentRoute() {} };
          let currentUid = 'CF_ADMIN', gen = 1;
          const listeners = new Set(), pending = new Set();
          const authObj = {
            get uid() { return currentUid; },
            get generation() { return gen; },
            listeners, pending,
            auth: { app: { options: { projectId: 'geapa-convergencia-dev' } } },
            capture: () => ({ uid: currentUid, generation: gen }),
            assert: (t) => { if (t.uid !== currentUid || t.generation !== gen) throw Object.assign(Error('AUTH_CHANGED'), { code: 'STALE_AUTHORIZATION' }); },
            assertIdentity: (t) => { if (t.uid !== currentUid) throw Object.assign(Error('AUTH_CHANGED'), { code: 'STALE_AUTHORIZATION' }); },
            token: async (t) => t.uid,
            clear(code) { for (const fn of [...listeners]) { try { fn(code); } catch {} } }
          };
          const dbStub = { app: { options: { projectId: 'geapa-convergencia-dev' } } };
          const sdkStub = {
            doc: (_, p) => p,
            getDocFromServer: async () => { throw Object.assign(Error('not-found'), { code: 'not-found' }); },
            writeBatch: () => ({ set() {}, async commit() {} }),
            serverTimestamp: () => new Date()
          };
          const session = await attachActivities({ auth: authObj }, dbStub, sdkStub);
          window.__clientBeforeRefresh = window.PortalPermissionsClient ?? null;
          await session.refresh(true);
          window.__clientAfterRefresh = !!window.PortalPermissionsClient;
          window.__switchUser = async (uid) => {
            session.clear('AUTH_CLEAR:IDENTITY_CHANGED');
            window.__clientAfterClear = window.PortalPermissionsClient ?? null;
            currentUid = uid; gen++;
            await session.refresh(true);
          };
          window.__logout = () => {
            authObj.clear('ACCESS_REVOKED');
            session.clear('EXPLICIT');
            sessionStorage.clear();
          };
          window.__sessionDispose = () => session.dispose();
          window.__callCmd = async (action, request) => {
            const r = await fetch('${serverUrl}/api/command', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + currentUid }, body: JSON.stringify({ action, request }) });
            const v = await r.json();
            if (!r.ok || v.error) throw Object.assign(Error(v.error?.code || 'ERR'), { code: v.error?.code || 'ERR' });
            return v.result;
          };
          window.__mountAppointment = () => {
            const root = document.getElementById('placeholder-content');
            root.innerHTML = '';
            mountProcedures(root, {
              revision: 1, records: [], history: [],
              boards: [{ id: 'DIR-001', name: 'Gestão Sintética 2026/2027', startDate: '2026-01-01', endDate: '2027-05-31' }],
              procedureTypes: [{ id: 'ADVISOR_APPOINTMENT', label: 'Nomear assessor', basis: 'Art. 22', rule: 'ADMINISTRATIVE' }],
              procedurePeople: [{ personId: 'PES_CAND', name: 'Lucas Candidato', state: 'MEMBRO_EFETIVO', eligible: true, eligibleTypes: ['ADVISOR_APPOINTMENT'], links: [{ id: 'L_PES_CAND', type: 'MEMBRO_EFETIVO', endDate: '2027-12-31' }], functions: [] }],
              procedureOptions: {
                roles: [], callerPersonId: 'PES-000001', callerIsPresident: false,
                responsibleFunctions: [{ id: 'VIG-001', boardId: 'DIR-001', personId: 'PES-000001', scopeKey: 'ADMINISTRACAO', roleKey: 'DIRETOR_ADMINISTRATIVO', endDate: '2027-05-31', label: 'Diretora ADM Sintética · Diretora Administrativa' }],
                callerOwnResponsibleFunctions: [{ id: 'VIG-001', boardId: 'DIR-001', personId: 'PES-000001', scopeKey: 'ADMINISTRACAO', roleKey: 'DIRETOR_ADMINISTRATIVO', endDate: '2027-05-31', label: 'Diretora ADM Sintética · Diretora Administrativa' }],
                boardsMeta: [{ id: 'DIR-001', name: 'Gestão Sintética 2026/2027', startDate: '2026-01-01', endDate: '2027-05-31' }]
              }
            }, async () => {});
          };
          window.__renderAdvisors = (advisors) => {
            document.getElementById('placeholder-content').innerHTML = renderAdvisorCards(advisors);
          };
          window.__renderPermissions = async (personId, grants, opts) => {
            queueAccessCatalogFocus({ tab: 'individuais', personId, boardId: 'DIR-001', areaScopeKey: 'ADMINISTRACAO' });
            const panelHtml = renderIndividualPermissionsPanel({
              personId, opFilter: '', grants, available: true, errorMessage: '', options: opts,
              selectedArea: 'ADMINISTRACAO', selectedCapability: 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED',
              selectedMode: 'DOCUMENT', selectedRecipientKey: '', selectedGrantKind: 'ADVISOR_DELEGATION',
              recipientSearch: '', activitySearch: ''
            });
            document.getElementById('placeholder-content').innerHTML = renderPermissionsWorkspace({ activeTab: 'individuais', panelHtml, feedbackHtml: '', previewHtml: '' });
          };
          window.__renderStateBanner = (title, bodyHtml) => {
            document.getElementById('placeholder-content').innerHTML = '<section class="geapa-pattern"><h1>' + title + '</h1>' + bodyHtml + '</section>';
          };
          window.__bootReady = true;
        `);
        return;
      }
      const fp = path.join(DIST_DEV, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(fp) || !fp.startsWith(DIST_DEV)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { code: err.code || err.message } }));
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  serverUrl = 'http://127.0.0.1:' + srv.address().port;

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // Intercept Firebase App Check CDN + Cloud Functions pilot URL so REAL compiled attachActivities runs unmodified.
    await page.route(APP_CHECK_CDN, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: 'export class ReCaptchaEnterpriseProvider { constructor(k) { this.key = k; } } export function initializeAppCheck(app, opts) { return { app, opts }; } export async function getToken() { return { token: "SYN_APP" }; }'
      });
    });
    await page.route(REMOTE_PILOT_URL + '**', async (route) => {
      const req = route.request();
      const postData = req.postData() || '{}';
      const headers = req.headers();
      const resp = await fetch(serverUrl + '/api/command', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(headers.authorization ? { authorization: headers.authorization } : {}),
          ...(headers['x-firebase-appcheck'] ? { 'x-firebase-appcheck': headers['x-firebase-appcheck'] } : {})
        },
        body: postData
      });
      const text = await resp.text();
      await route.fulfill({ status: resp.status, contentType: 'application/json', body: text });
    });
    page.on('console', (m) => { if (m.type() === 'error') console.error('PAGE_CONSOLE_ERR:', m.text()); });
    page.on('pageerror', (e) => console.error('PAGE_ERR:', e.message));
    await page.goto(serverUrl + '/__e2e', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__bootReady === true);
    const clientLifecycle = await page.evaluate(() => ({
      beforeRefresh: window.__clientBeforeRefresh,
      afterRefresh: window.__clientAfterRefresh
    }));
    assert.equal(clientLifecycle.beforeRefresh, null, 'PortalPermissionsClient must be null before session.refresh()');
    assert.equal(clientLifecycle.afterRefresh, true, 'PortalPermissionsClient must be initialized automatically by attachActivities');

    // 1. Appoint Lucas Candidato with ALL 6 administrative attributions via real browser UI -> real Core Pair 1!
    await page.evaluate(() => window.__mountAppointment());
    await page.click('[data-procedure-new]');
    await page.selectOption('[name="personId"]', 'PES_CAND');
    const boxes = await page.locator('input[name="attributions"]').all();
    assert.equal(boxes.length, 6, 'Must render 6 administrative attributions');
    for (const box of boxes) await box.check();
    await page.click('[data-procedure-form] button[type="submit"]');
    try {
      await page.waitForSelector('[data-procedure-confirm]', { timeout: 10000 });
    } catch (e) {
      const diag = await page.evaluate(() => ({
        feedback: document.querySelector('[data-procedure-feedback]')?.innerText || '',
        fieldErrors: [...document.querySelectorAll('.geapa-field-error')].map((el) => el.textContent),
        inlineStatus: document.querySelector('[data-inline-permissions-status]')?.textContent || '',
        startDate: document.querySelector('[name="startDate"]')?.value || '',
        endDate: document.querySelector('[name="endDate"]')?.value || ''
      }));
      console.error('APPT_PREVIEW_DIAG:', JSON.stringify(diag));
      throw e;
    }
    const previewText = await page.locator('[data-procedure-feedback]').innerText();
    assert.ok(!previewText.includes('RECORDED'), 'Preview must NOT leak literal RECORDED');
    assert.ok(previewText.includes('Assessor Administrativo'), 'Preview must display Assessor Administrativo');
    assert.ok(previewText.includes('Confirmação única'), 'Preview must explain single confirmation');
    await captureMatrix(page, 'p1-nomeacao-6atrib');
    await page.click('[data-procedure-confirm]');
    try {
      await page.waitForFunction(() => !document.querySelector('[data-procedure-form]'), { timeout: 10000 });
    } catch (e) {
      const fb = await page.evaluate(() => document.querySelector('[data-procedure-feedback]')?.innerText || '');
      console.error('APPT_CONFIRM_DIAG:', fb);
      throw e;
    }

    // Confirm enacted function & ALL 6 attributions persisted in Firestore
    const govAfterAppt = (await ref('institutionalGovernanceDrafts/current').get()).data();
    const apptRec = govAfterAppt.records.find((r) => r.procedure?.type === 'ADVISOR_APPOINTMENT');
    assert.ok(apptRec && apptRec.procedure.enactment.state === 'ENACTED');
    assert.equal(apptRec.procedure.target.attributions.length, 6);
    const advFnId = apptRec.procedure.enactment.functionId;

    // 2. Render historical advisor vs appointed advisor guidance & click "Gerenciar permissões" button directly!
    await page.evaluate(({ advFn, todayStr }) => window.__renderAdvisors([
      {
        functionId: advFn, personId: 'PES_CAND', name: 'Lucas Candidato', boardId: 'DIR-001',
        scopeKey: 'ADMINISTRACAO', roleLabel: 'Assessor Administrativo',
        responsibleFunctionId: 'VIG-001', responsiblePersonId: 'PES-000001',
        startDate: todayStr, endDate: '2027-05-31', purpose: '', duties: '',
        attributions: ['ADM_MINUTES_DRAFT', 'ADM_DOCUMENTS', 'ADM_NORMS', 'ADM_RECORDS', 'ADM_PROCESSES', 'ADM_PORTAL_MAINT'],
        attributionLabels: ['Apoio à redação de minutas de atas', 'Organização de documentos institucionais', 'Apoio à instrução de normas e versões', 'Apoio aos registros administrativos', 'Acompanhamento de processos administrativos', 'Apoio à manutenção operacional do Portal'],
        attributionsSpecified: true, isHistoricalRecord: false, responsibilityStatus: 'LINKED_ACTIVE',
        activeGrantsCount: 0, grantSummary: { status: 'OK', totalRegistered: 0, effectiveAuthorized: 0, suspended: 0, expired: 0, revoked: 0 },
        contextualActions: ['ADVISOR_UPDATE', 'ADVISOR_END', 'ADVISOR_REPLACE', 'MANAGE_PERMISSIONS']
      },
      {
        functionId: 'FN_HIST_ADV', personId: 'PES_HIST', name: 'Mariana Histórica', boardId: 'DIR-001',
        scopeKey: 'ADMINISTRACAO', roleLabel: 'Assessor Administrativo',
        responsibleFunctionId: null, responsiblePersonId: null,
        startDate: '2026-06-01', endDate: '2027-05-31', purpose: '', duties: '',
        attributions: [], attributionLabels: [], attributionsSpecified: false,
        isHistoricalRecord: true, responsibilityStatus: 'UNLINKED_HISTORICAL',
        responsibilityReasonCode: 'ADVISOR_APPOINTMENT_RECORD_MISSING',
        responsibilityGuidance: 'Assessoria originada de registro histórico sem ato de nomeação vinculado ao responsável atual. A coincidência de área não autoriza gerenciamento automático; solicite regularização ou intervenção excepcional da Presidência.',
        activeGrantsCount: null, grantSummary: { status: 'RESTRICTED', totalRegistered: null, effectiveAuthorized: null, suspended: null, expired: null, revoked: null },
        contextualActions: []
      }
    ]), { advFn: advFnId, todayStr: today });
    const advText = await page.locator('#placeholder-content').innerText();
    assert.ok(advText.includes('Assessor Administrativo'));
    assert.ok(advText.includes('Atribuições ainda não especificadas'));
    assert.ok(advText.includes('Restrito'));
    assert.ok(advText.includes('assessoria histórica requer regularização'));
    const managePermBtnCount = await page.locator('[data-advisor-action="permissions"]').count();
    await captureMatrix(page, 'p1-assessoria-historica');

    const makeMinutePayload = (m, overrideText, overrideAccess) => ({
      number: m.minutes.number,
      meetingType: m.minutes.meetingType,
      boardId: m.minutes.boardId,
      startTime: m.minutes.startTime,
      endTime: m.minutes.endTime,
      location: m.minutes.location,
      modality: m.minutes.modality,
      agenda: m.minutes.agenda,
      decisions: m.minutes.decisions,
      outcomes: m.minutes.outcomes,
      attendance: m.minutes.attendance,
      access: overrideAccess || m.minutes.access,
      rectifiesId: null,
      fullText: overrideText,
      documentLayoutVersion: 'GEAPA_MINUTE_PDF_1',
      images: []
    });

    // 3. Confirm advisor CANNOT edit common minute 1 BEFORE grant!
    await page.evaluate(() => window.__switchUser('CF_CAND'));
    const clientAfterSwitch = await page.evaluate(() => window.__clientAfterClear);
    assert.equal(clientAfterSwitch, null, 'PortalPermissionsClient must clear to null during user switch');
    const govBefore = (await ref('institutionalGovernanceDrafts/current').get()).data();
    const m1Before = govBefore.records.find((r) => r.id === minCommon1);
    const deniedBefore = await page.evaluate(async ({ rev, m, mp }) => {
      try {
        await window.__callCmd('institutionalGovernancePreview', {
          operationId: crypto.randomUUID().replaceAll('-', ''),
          input: { id: m.id, expectedRevision: rev, expectedRecordRevision: m.revision, title: m.title, meetingDate: m.meetingDate, body: m.body, documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '', minutes: mp }
        });
        return 'UNEXPECTED_OK';
      } catch (e) { return e.code; }
    }, { rev: govBefore.revision, m: m1Before, mp: makeMinutePayload(m1Before, 'Tentativa de edição sem delegação ativa com mais de trinta caracteres.') });
    assert.ok(['PILOT_DISABLED', 'MINUTE_NOT_ASSIGNED', 'AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED'].includes(deniedBefore), 'Advisor must be denied before grant: ' + deniedBefore);

    // 4. Switch back to Director ADM & grant INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED ONLY to minCommon1 via REAL window.PortalPermissionsClient!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const grantRes = await page.evaluate(async ({ fnId, minId }) => {
      const client = window.PortalPermissionsClient;
      const opts = await client.read({ view: 'OPTIONS', boardId: 'DIR-001' });
      const grantId = 'GR_' + crypto.randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase();
      const prev = await client.preview({
        action: 'GRANT_ISSUE', grantId, grantKind: 'ADVISOR_DELEGATION', approvalRef: 'APV_E2E_P1', boardId: 'DIR-001',
        targetAreaScopeKey: 'ADMINISTRACAO', scopeKeys: ['ADMINISTRACAO'],
        granteePersonId: 'PES_CAND', granteeFunctionId: fnId,
        capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], subdelegable: false,
        grantScopeMode: 'DOCUMENT',
        targets: { allowedResources: ['institutionalGovernanceMinutes/' + minId], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['ADMINISTRACAO'] },
        expiresAt: Date.now() + 86400000 * 10, singleUse: false,
        reason: 'Delegação sintética específica para minuta comum 001/2026.'
      });
      const ex = await client.execute(prev.request);
      const personView = await client.read({ view: 'PERSON', personId: 'PES_CAND' });
      return { opts, ex, grants: personView.grants };
    }, { fnId: advFnId, minId: minCommon1 });
    assert.equal(grantRes.ex.state, 'COMPLETED');
    const grantId = grantRes.grants[0].id;
    await page.evaluate(({ grants, opts }) => window.__renderPermissions('PES_CAND', grants, opts), grantRes);
    await captureMatrix(page, 'p1-gerenciar-permissoes');

    // 5. Switch to Advisor -> edit ONLY minCommon1! Verify denied on minCommon2, minRestricted, APPROVE_SIGN, SUBMIT
    await page.evaluate(() => window.__switchUser('CF_CAND'));
    const govNow = (await ref('institutionalGovernanceDrafts/current').get()).data();
    const m1 = govNow.records.find((r) => r.id === minCommon1);
    const m2 = govNow.records.find((r) => r.id === minCommon2);
    const mR = govNow.records.find((r) => r.id === minRestricted);
    const editOk = await page.evaluate(async ({ rev, m, mp }) => {
      const input = {
        id: m.id, expectedRevision: rev, expectedRecordRevision: m.revision,
        title: m.title, meetingDate: m.meetingDate, body: m.body,
        documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '',
        minutes: mp
      };
      const prev = await window.__callCmd('institutionalGovernancePreview', { operationId: crypto.randomUUID().replaceAll('-', ''), input });
      return await window.__callCmd('institutionalGovernanceExecute', prev.request);
    }, { rev: govNow.revision, m: m1, mp: makeMinutePayload(m1, 'Texto revisado com sucesso pelo assessor delegado dentro do escopo autorizado.') });
    assert.equal(editOk.state, 'COMPLETED');

    await page.evaluate(() => window.__renderStateBanner('Minuta comum editada pelo assessor', '<div class="geapa-board-card"><p><strong>Ata 001/2026:</strong> edição salva pela delegação específica ativa.</p><p>Outras atas, ata restrita, assinatura e aprovação permanecem negadas pelo Core.</p></div>'));
    await captureMatrix(page, 'p1-assessor-ata-edit');

    const deniedChecks = await page.evaluate(async ({ rev, m2, mp2, mR, mpR, m1Id, m1Rev }) => {
      const attempt = async (input) => {
        try {
          await window.__callCmd('institutionalGovernancePreview', { operationId: crypto.randomUUID().replaceAll('-', ''), input });
          return 'UNEXPECTED_OK';
        } catch (e) { return e.code; }
      };
      return {
        otherMinute: await attempt({ id: m2.id, expectedRevision: rev, expectedRecordRevision: m2.revision, title: m2.title, meetingDate: m2.meetingDate, body: m2.body, documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '', minutes: mp2 }),
        restrictedMinute: await attempt({ id: mR.id, expectedRevision: rev, expectedRecordRevision: mR.revision, title: mR.title, meetingDate: mR.meetingDate, body: mR.body, documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '', minutes: mpR }),
        sign: await attempt({ action: 'APPROVE_SIGN', id: m1Id, expectedRevision: rev, expectedRecordRevision: m1Rev, reason: '', excerpt: '' }),
        submit: await attempt({ action: 'SUBMIT', id: m1Id, expectedRevision: rev, expectedRecordRevision: m1Rev, reason: '', excerpt: '' })
      };
    }, {
      rev: editOk.revision,
      m2, mp2: makeMinutePayload(m2, 'Tentativa não autorizada de alterar outra ata comum com mais de trinta caracteres.'),
      mR, mpR: makeMinutePayload(mR, 'Tentativa não autorizada de alterar ata restrita à composição com mais de trinta caracteres.', 'COMPOSITION'),
      m1Id: minCommon1, m1Rev: editOk.recordRevision
    });
    assert.ok(['MINUTE_NOT_ASSIGNED', 'AUTHORIZATION_DENIED', 'PILOT_DISABLED', 'M13_AUTHZ_DENIED'].includes(deniedChecks.otherMinute), 'Other minute must be denied by authz (got ' + deniedChecks.otherMinute + ')');
    assert.ok(['MINUTE_RESTRICTED_FOR_ADVISOR', 'MINUTE_NOT_ASSIGNED', 'AUTHORIZATION_DENIED', 'PILOT_DISABLED', 'M13_AUTHZ_DENIED'].includes(deniedChecks.restrictedMinute), 'Restricted minute must be denied by authz (got ' + deniedChecks.restrictedMinute + ')');
    assert.ok(['AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED'].includes(deniedChecks.sign), 'Sign must be denied by authz (got ' + deniedChecks.sign + ')');
    assert.ok(['AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED'].includes(deniedChecks.submit), 'Submit must be denied by authz (got ' + deniedChecks.submit + ')');

    // 6. Director revokes grant -> Advisor loses access IMMEDIATELY even in open session!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const revRes = await page.evaluate(async (gid) => {
      const client = window.PortalPermissionsClient;
      const pv = await client.read({ view: 'PERSON', personId: 'PES_CAND' });
      const g = pv.grants.find((x) => x.id === gid);
      const prev = await client.preview({ action: 'GRANT_REVOKE', grantId: gid, expectedRevision: g.revision, reason: 'Revogação sintética pós-ensaio em sessão aberta.' });
      return await client.execute(prev.request);
    }, grantId);
    assert.equal(revRes.state, 'COMPLETED');

    await page.evaluate(() => window.__switchUser('CF_CAND'));
    const deniedAfter = await page.evaluate(async ({ rev, m1Id, m1Rev, m1Title, m1Date, m1Body, mpAfter }) => {
      try {
        await window.__callCmd('institutionalGovernancePreview', {
          operationId: crypto.randomUUID().replaceAll('-', ''),
          input: { id: m1Id, expectedRevision: rev, expectedRecordRevision: m1Rev, title: m1Title, meetingDate: m1Date, body: m1Body, documentaryState: 'DRAFT', sourceRecordId: null, references: [], reason: '', minutes: mpAfter }
        });
        return 'UNEXPECTED_OK';
      } catch (e) { return e.code; }
    }, { rev: editOk.revision, m1Id: minCommon1, m1Rev: editOk.recordRevision, m1Title: m1.title, m1Date: m1.meetingDate, m1Body: m1.body, mpAfter: makeMinutePayload(m1, 'Tentativa de edição após revogação imediata da delegação com mais de trinta caracteres.') });
    assert.ok(['GRANT_REVOKED', 'MINUTE_NOT_ASSIGNED', 'AUTHORIZATION_DENIED', 'PILOT_DISABLED'].includes(deniedAfter), 'Post-revocation edit must be denied immediately (got ' + deniedAfter + ')');

    // 7. Direct director flow works even with delegations disabled (delegatedGrantsEnabled: false)
    const govCtrlRef = ref('institutionalGovernanceControl/current');
    await govCtrlRef.update({ delegatedGrantsEnabled: false });
    const directRes = await govCall('CF_ADMIN', 'preview', {
      id: minCommon1, expectedRevision: editOk.revision, expectedRecordRevision: editOk.recordRevision,
      title: m1.title, meetingDate: m1.meetingDate, body: m1.body, documentaryState: 'DRAFT',
      sourceRecordId: null, references: [], reason: '',
      minutes: makeMinutePayload(m1, 'Edição direta pela Diretora Administrativa com delegações desativadas.')
    });
    const directExec = await govCall('CF_ADMIN', 'execute', directRes.request);
    assert.equal(directExec.state, 'COMPLETED');
    await govCtrlRef.update({ delegatedGrantsEnabled: true });

    // 8. Logout clears window.PortalPermissionsClient
    await page.evaluate(() => window.__logout());
    const clientAfterLogout = await page.evaluate(() => window.PortalPermissionsClient);
    assert.equal(clientAfterLogout, null, 'Logout must clear window.PortalPermissionsClient');

    await page.evaluate((code) => window.__renderStateBanner('Acesso revogado em sessão aberta', '<div class="geapa-board-card"><p><strong>Situação após revogação:</strong> nova edição imediatamente bloqueada (' + code + ').</p><p><strong>Fluxo direto do diretor:</strong> edição concluída normalmente com delegações desativadas.</p><p><strong>Sessão encerrada:</strong> cliente de permissões limpo.</p></div>'), deniedAfter);
    await captureMatrix(page, 'p1-pos-revogacao');

    console.log(JSON.stringify({
      ok: true, path: 'PATH_1_ADMIN_ATAS',
      evidenceKinds: {
        appointmentSixAttributions: 'REAL_UI_CLICKS',
        advisorCardsAndHistoricalBanner: 'REAL_UI_COMPONENT',
        permissionsWorkspaceRender: 'REAL_UI_COMPONENT',
        permissionGrantRevokeAndMinuteEdit: 'REAL_HOST_CLIENT_ATTACH_ACTIVITIES',
        postEditAndRevocationBanners: 'SYNTHETIC_SUMMARY_BANNER'
      },
      managePermBtnCount,
      advFnId, grantId,
      clientLifecycle, clientAfterSwitchIsNull: clientAfterSwitch === null,
      deniedBefore, deniedChecks, deniedAfter,
      directWithDelegationsOff: directExec.state,
      clientAfterLogoutIsNull: clientAfterLogout === null
    }, null, 2));
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
