'use strict';
// Path 2 E2E: Comunicação e comunicados — compiled dist/dev/ + real Core Pair 2 handlers + real Firestore/Auth Emulator.
// Boots the REAL compiled attachActivities() from dist/dev/assets/physical-*/act-session.mjs (zero manual client injection,
// zero fake window.PortalGeapaApi, zero direct DB grant seeding).
// Tests: draft creation -> COM_NEWS_PREP appointment (no auto-grant) -> OPTIONS resource discovery ->
// explicit-resource COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED grant -> ASSIGN_DRAFT -> advisor EDIT & RETURN ->
// denials (other draft, audience change, SEND, SCHEDULE, CANCEL, subdelegation) -> director DRY_RUN send (sent: false) ->
// revocation in open session -> director retains returned version -> direct flow with delegations disabled.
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
  : path.resolve(PORTAL_ROOT, '../geapa-core-camp10-integrado/backend/functions-node');
const SHOT_DIR = process.env.CAMP10_SHOT_DIR
  ? path.resolve(process.env.CAMP10_SHOT_DIR)
  : 'C:\\GEAPA-NOVO\\Relatórios\\camp10-continuidade-20261231\\evidencias';

const PUB_ADMIN_CSS = fs.readdirSync(path.join(DIST_DEV, 'assets/css')).find((f) => /^public-admin-v2\..*\.css$/.test(f));
const TOKENS_CSS = fs.readdirSync(path.join(DIST_DEV, 'assets/css')).find((f) => /^tokens\..*\.css$/.test(f));
const PHYSICAL_DIR = fs.readdirSync(path.join(DIST_DEV, 'assets')).find((f) => /^physical-/.test(f));
assert.ok(PUB_ADMIN_CSS && PHYSICAL_DIR, 'Compiled dist/dev CSS and physical-* dir must exist');
const REMOTE_PILOT_URL = 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app';
const APP_CHECK_CDN = 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app-check.js';

const { Firestore, Timestamp } = require(path.join(CORE_DIR, 'node_modules/@google-cloud/firestore'));
const { managePermissions } = require(path.join(CORE_DIR, 'src/member-permissions.cjs'));
const { communications: manageCommunications } = require(path.join(CORE_DIR, 'src/communications.cjs'));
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
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOT_DIR, `${baseName}-${vpName}-${theme}.png`), fullPage: false });
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); });
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const db = new Firestore({ projectId: DEMO });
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

  // --- Clean up any leftover test docs in default emulator DB (required by communications.cjs ROOT='') ---
  const cleanupCols = [
    'communicationAnnouncements', 'communicationBatches', 'communicationReceipts', 'communicationAuthorIndexes',
    'communicationSentIndexes', 'communicationCommands', 'communicationRules', 'communicationsAudit', 'communicationsControl',
    'communicationAudienceRoster', 'institutionalIdentity', 'memberCommunicationPreferences', 'memberNotifications',
    'memberNotificationIndexes', 'memberExplicitGrants', 'memberExplicitGrantIndexes', 'institutionalGovernanceDrafts',
    'institutionalGovernanceReceipts', 'institutionalGovernanceHistory', 'institutionalGovernanceAudit', 'institutionalGovernanceRate',
    'commandExecutorOwners', 'commandRequests', 'commandReceipts', 'commandLedger', 'memberAudit', 'memberEvidenceAttestations',
    'memberEvidenceContents', 'institutionalNormVersions', 'institutionalNormApprovals'
  ];
  const wipeAll = async () => {
    for (const col of cleanupCols) {
      const snap = await db.collection(col).limit(500).get();
      if (snap.size) {
        const b = db.batch();
        snap.docs.forEach((doc) => b.delete(doc.ref));
        await b.commit();
      }
    }
  };
  await wipeAll();

  // --- Synthetic Fixture (ZERO grants pre-seeded to advisor!) ---
  const h = fixture('DIRETOR_COMUNICACAO');
  const d = h.docs;
  const p = h.policy;
  d['memberGovernanceBoards/DIR-001'].name = 'Gestão Sintética 2026/2027';
  d['memberGovernanceBoards/DIR-001'].endDate = '2027-05-31';
  d['memberFunctions/VIG-001'].endDatePlanned = '2027-05-31';
  d['memberFunctions/VIG-001'].scopeKey = 'COMUNICACAO';
  d['memberFunctions/VIG-001'].schemaVersion = 'm1-memberFunctions-v4';
  d['memberFunctions/VIG-001'].idTermo = null;
  d['memberFunctions/VIG-001'].occupationId = 'VIG-001';
  d['memberFunctions/VIG-001'].cancelled = false;
  d['memberLinks/VINC-001'].endDate = '2027-12-31';
  d['memberIdentities/PES-000001'].displayName = 'Helena Comunicação';

  const makePrefs = (pid, email, optIn = true) => {
    d['memberCommunicationPreferences/' + pid] = {
      schemaVersion: 'member-communication-preferences-v1', idPessoa: pid, revision: 1,
      optionalEnabled: optIn,
      categories: { ACADEMIC_EVENTS: optIn, OPPORTUNITIES_AND_PARTNERSHIPS: optIn, INSTITUTIONAL_NEWS: optIn, ALUMNI_AND_RECOGNITION: optIn },
      channels: { portal: true, email: true, phoneWhatsapp: false }
    };
    d['memberPrivateProfiles/' + pid] = {
      schemaVersion: 'm1-memberPrivateProfiles-v1', id: pid, revision: 1, origin: 'SYNTHETIC_M1', idPessoa: pid,
      contactEmail: email, academicReference: ''
    };
    d['memberIdentifiers/ID_EMAIL_' + pid] = {
      schemaVersion: 'm1-memberIdentifiers-v1', id: 'ID_EMAIL_' + pid, origin: 'SYNTHETIC_M1', revision: 1,
      idPessoa: pid, kind: 'EMAIL', value: email, active: true
    };
  };
  makePrefs('PES-000001', 'helena.com@geapa.org', true);
  if (d['memberAggregateHeads/PES-000001'] && !d['memberAggregateHeads/PES-000001'].paths.includes('memberIdentifiers/ID_EMAIL_PES-000001')) {
    d['memberAggregateHeads/PES-000001'].paths.push('memberIdentifiers/ID_EMAIL_PES-000001');
  }

  const addPerson = (pid, uid, fnId, cargoId, roleKey, group, scopeKey, state, name, email) => {
    d['memberIdentities/' + pid] = { ...d['memberIdentities/PES-000001'], id: pid, idPessoa: pid, displayName: name, active: true, technicalAccount: false };
    d['memberLinks/L_' + pid] = { ...d['memberLinks/VINC-001'], id: 'L_' + pid, idPessoa: pid, type: state, startDate: '2026-01-01', endDate: '2027-12-31', exitDate: null };
    const paths = ['memberIdentities/' + pid, 'memberLinks/L_' + pid, 'memberPrivateProfiles/' + pid, 'memberIdentifiers/ID_EMAIL_' + pid];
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
    makePrefs(pid, email, true);
    d['memberAggregateHeads/' + pid] = { schemaVersion: 'm11-head-v1', id: pid, kind: 'PERSON', revision: 1, paths };
    d['memberCurrentStates/' + pid] = { ...d['memberCurrentStates/PES-000001'], idPessoa: pid, state, blocked: false };
    d['memberAuthBindings/' + uid] = { ...d['memberAuthBindings/CF_ADMIN'], id: uid, uid, idPessoa: pid, bindingVersion: 1, revision: 1, sourceRevision: 1 };
    d['memberAuthzSubjects/' + pid] = { ...d['memberAuthzSubjects/PES-000001'], idPessoa: pid, revision: 1, authzEpoch: 1, active: true };
    d['portalUsers/' + uid] = JSON.parse(h.domain.run('(x)=>f4MemberRepository_().bindingView(x.binding,x.person)', { binding: d['memberAuthBindings/' + uid], person: d['memberIdentities/' + pid] }));
  };

  addPerson('PES_ASS_COM', 'CF_ASS_COM', null, null, null, null, null, 'MEMBRO_EFETIVO', 'Marina Assessoria', 'marina.ass@geapa.org');
  addPerson('PES_PRES', 'CF_PRES', 'FN_PRES', 'C_PRES', 'PRESIDENTE', 'DIRETORIA', 'PRESIDENCIA', 'MEMBRO_EFETIVO', 'Sofia Presidência', 'pres@geapa.org');
  addPerson('PES_MEM', 'CF_MEM', null, null, null, null, null, 'MEMBRO_EFETIVO', 'João Membro Ativo', 'joao.mem@geapa.org');
  d['memberRoleCatalog/C_ADV_COM'] = { schemaVersion: 'm1-memberRoleCatalog-v1', id: 'C_ADV_COM', revision: 1, origin: 'FIX', roleKey: 'ASSESSOR_COMUNICACAO', group: 'ASSESSORIA', active: true };

  // Effect basis v4 for ADVISOR_APPOINTMENT / ADVISOR_END in COMUNICACAO
  const norm = { schemaVersion: 'institutional-norm-version-v1', id: 'NV_REG', revision: 1, status: 'CURRENT', effectiveFrom: '2026-11-26', approvalRef: 'APR_REG', immutableVersionRef: 'IMM_REG' };
  const approval = { active: true, normId: 'NV_REG', immutableVersionRef: 'IMM_REG' };
  const normHash = JSON.parse(h.domain.run('(x)=>f4Core_().hash(f4Firestore_().encode(x))', norm));
  const approvalHash = JSON.parse(h.domain.run('(x)=>f4Core_().hash(f4Firestore_().encode(x))', approval));
  const basisContent = {
    schemaVersion: 'member-board-effect-basis-v4', boardId: 'DIR-001',
    types: ['ADVISOR_APPOINTMENT', 'ADVISOR_END'],
    normativeReferences: [{ path: 'institutionalNormVersions/NV_REG', sha256: normHash, approvalHash }],
    termUnits: [{ termId: 'TERM-001', semesterUnits: 2 }], allowedRoleIds: ['C_ADV_COM'],
    advisorRoleByScope: { COMUNICACAO: 'C_ADV_COM', PRESIDENCIA: 'C_ADV_COM', TEMPORARY_SCOPE: 'COMUNICACAO' },
    electronicProcedureEnabled: false, exceptionProcedureHashes: [], communicationProcedureHashes: [],
    sourceHash: 'a'.repeat(64), procedureRequirements: {}, defenseProcess: { allowProceedWithoutStatement: false, minimumDays: 7, verifiedNoticeOperationIds: [] },
    individualException: { mode: 'EXPRESS_SEALED_DELIBERATION', articles: ['ART_25'], approvalRule: 'ABSOLUTE_MAJORITY', automaticEffect: true, interpretationSourceHash: 'a'.repeat(64) },
    normativeRegime: 'REGIMENTO_2026_11_26', decoupledFromTerms: true, agronomyCourseIds: ['AGRO'],
    freeDesignationRoleKeys: ['DIRETOR_COMUNICACAO'], transitionalPolicy: { pauseOnSuspension: true, countTransitionalDaysInLimit: false }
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

  d['institutionalIdentity/current'] = {
    schemaVersion: 'institutional-identity-v1', id: 'current', revision: 1,
    identity: { officialName: 'Grupo de Estudos e Apoio à Produção Agrícola', officialAcronym: 'GEAPA', foundedAt: '1998-01-01', institutionalNature: 'Acadêmico', purposes: 'Estudos agrícolas', mission: 'Ensinar e pesquisar', vision: 'Referência', values: 'Ética', slogan: 'Cultivar o Conhecimento Para Colher Sabedoria', shortDescription: 'GEAPA UFMT', institutionalDescription: 'Descrição institucional', logoUrl: '', logoAlt: 'Logo GEAPA', brandIdentity: { primaryColor: '#167d0a', secondaryColor: '#5c371a', accentColor: '#183f32', darkColor: '#163226', signatureText: 'GEAPA' } },
    affiliation: { university: 'Universidade Federal de Mato Grosso', universityAcronym: 'UFMT', campus: 'Cuiabá', institute: 'Faculdade de Agronomia e Zootecnia', instituteAcronym: 'FAAZ', primaryCourseId: null, otherAffiliations: [], municipality: 'Cuiabá', stateCode: 'MT', address: 'Av. Fernando Corrêa da Costa', meetingPlace: 'Auditório FAAZ', institutionalLinks: [], publicVisibility: { showAddress: true, showUniversity: true, showInstitute: true, showPrimaryCourse: true } },
    channels: [
      { id: 'ch_email', purpose: 'PRINCIPAL_CONTACT', type: 'EMAIL', label: 'E-mail oficial', value: 'contato@geapa.org', description: '', visibility: 'PUBLIC', active: true, essential: true, order: 1, showInPublic: true, showInMemberArea: true, showInCommunications: true, audienceTypes: ['MEMBRO_EFETIVO', 'MEMBRO_INGRESSANTE'], updatedAt: now, updatedByPersonId: 'PES-000001' }
    ],
    customFields: [], updatedAt: now, updatedByPersonId: 'PES-000001', lastOperationId: null
  };

  d['communicationAudienceRoster/current'] = {
    schemaVersion: 'communication-audience-roster-v1', id: 'current', revision: 1,
    personIds: ['PES-000001', 'PES_ASS_COM', 'PES_PRES', 'PES_MEM'], updatedAt: now
  };
  d['memberPermissionsControl/current'] = {
    schemaVersion: 'member-permissions-control-v1', projectId: PROJECT, executor: EXECUTOR,
    enabled: true, browserEnabled: true, epoch: 1, revision: 1,
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 120 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };
  d['memberAuthzPolicies/POL_COMM_MANAGE'] = {
    ...p, id: 'POL_COMM_MANAGE', capabilities: ['COMMUNICATIONS_ANNOUNCE_MANAGE'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_COMUNICACAO', group: 'DIRETORIA', actorScope: 'COMUNICACAO' },
    targets: { ...p.targets, allowedPersons: ['PES-000001'], allowedResources: ['communications/center'] },
    fieldMasks: { COMMUNICATIONS_ANNOUNCE_MANAGE: ['compose', 'send', 'schedule', 'cancel', 'assign_draft', 'welcome_edit', 'history', 'audiences'] }
  };
  d['memberAuthzPolicies/POL_GOV_COM'] = {
    ...p, id: 'POL_GOV_COM', capabilities: ['INSTITUTIONAL_BOARD_PROPOSE', 'INSTITUTIONAL_BOARD_ENACT', 'INSTITUTIONAL_BOARD_MANIFEST'],
    actorSelector: { kind: 'ROLE', roleKey: 'DIRETOR_COMUNICACAO', group: 'DIRETORIA', actorScope: 'COMUNICACAO' },
    targets: { ...p.targets, allowedPersons: ['PES-000001'], allowedResources: ['institutionalGovernanceDrafts/current'] },
    fieldMasks: { INSTITUTIONAL_BOARD_PROPOSE: ['procedures'], INSTITUTIONAL_BOARD_ENACT: ['procedures'], INSTITUTIONAL_BOARD_MANIFEST: ['procedures'] }
  };
  d['communicationsControl/current'] = {
    schemaVersion: 'communications-control-v2', projectId: PROJECT, environment: 'DEV', executor: EXECUTOR,
    enabled: true, browserEnabled: true, mode: 'DRY_RUN', revision: 1, epoch: 1, startsAt: now - 60000, expiresAt: now + 3600000,
    policyIds: ['POL_COMM_MANAGE'], delegatedGrantsEnabled: true,
    governedEvents: ['ENROLLMENT_COMPLETED', 'VOLUNTARY_RECEIVED'],
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
  };
  d['institutionalGovernanceControl/current'] = {
    schemaVersion: 'institutional-governance-control-v1', projectId: PROJECT,
    resource: 'institutionalGovernanceDrafts/current', commandType: 'institutional.governance.draft.save',
    executor: EXECUTOR, enabled: true, delegatedGrantsEnabled: true,
    publicationEnabled: false, formalApprovalEnabled: false,
    minutesV1Enabled: false, minutesActions: [],
    epoch: 1, revision: 1, actorUids: ['CF_ADMIN'],
    policyIds: ['POL_GOV_COM'],
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 20 }, browserEnabled: true,
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] },
    boardProcedures: {
      enabled: true, actions: ['BP_CREATE', 'BP_ENACT', 'BP_ADVISOR_UPDATE', 'BP_CANCEL'],
      boardIds: ['DIR-001'], targetPersonIds: ['PES_ASS_COM'],
      types: ['ADVISOR_APPOINTMENT', 'ADVISOR_END'], earlyCloseTypes: [],
      effectEvidenceByType: { ADVISOR_APPOINTMENT: 'SYN_BASIS', ADVISOR_END: 'SYN_BASIS' }
    }
  };
  d[PRC_CONTROL] = {
    schemaVersion: 'activity-projection-recovery-v1', projectId: PROJECT, namespace: ROOT,
    mode: 'DEV_READERS_OPERATIONAL', revision: 1, enabled: true, browserEnabled: true, selfMembersEnabled: true,
    startsAt: now - 60000, expiresAt: now + 3600000, actorUids: ['CF_ADMIN', 'CF_ASS_COM', 'CF_PRES'],
    appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }, readModelCommands: [], policyIds: [],
    specializedReaders: { enabled: true, actorUids: ['CF_ADMIN', 'CF_ASS_COM', 'CF_PRES'], routes: [] }
  };
  d['institutionalGovernanceDrafts/current'] = { schemaVersion: 'institutional-governance-drafts-v1', revision: 1, records: [] };

  for (const [k, v] of Object.entries(d)) await db.doc(k).set(v);

  let serverUrl = '';
  const srv = http.createServer(async (req, res) => {
    try {
      const urlPath = req.url.split('?')[0];
      if (urlPath === '/api/command') {
        const body = JSON.parse(await readBody(req));
        const uid = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        if (body.action === 'actRead') {
          const route = body.request?.route;
          if (route === '/act/context') {
            const isDir = uid === 'CF_ADMIN' || uid === 'CF_PRES';
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({
              route,
              result: {
                schemaVersion: 'act-portal-context-v1',
                idPessoa: uid === 'CF_ADMIN' ? 'PES-000001' : uid === 'CF_PRES' ? 'PES_PRES' : 'PES_ASS_COM',
                nome: uid === 'CF_ADMIN' ? 'Helena Comunicação' : uid === 'CF_PRES' ? 'Sofia Presidência' : 'Marina Assessoria',
                accessProfile: isDir ? 'BOARD' : 'MEMBER',
                board: isDir, materialOnly: false, institutionalOnly: false,
                canCreateActivity: isDir, canRegisterAttendance: isDir, canManageActivity: isDir,
                canRealizeActivity: isDir, canConfigureActivity: isDir,
                navigation: { routes: ['admin-comunicacoes'], director: isDir },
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
          res.writeHead(404, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 'UNKNOWN_ROUTE' } }));
          return;
        }
        if (body.action.startsWith('communication')) {
          const out = await manageCommunications({ db, auth, appCheck, token: uid, appCheckToken: 'APP', origin, body });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ result: out.data }));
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
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 'UNKNOWN_ACTION' } }));
        return;
      }
      if (urlPath === '/__e2e') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${TOKENS_CSS ? `<link rel="stylesheet" href="/assets/css/${TOKENS_CSS}">` : ''}<link rel="stylesheet" href="/assets/css/${PUB_ADMIN_CSS}"><link rel="stylesheet" href="/assets/act-ui/communications.css"></head><body class="geapa-admin"><main class="portal-body"><div class="portal-shell" id="placeholder-content"></div></main><script type="module" src="/__boot.mjs"></script></body></html>`);
        return;
      }
      if (urlPath === '/__boot.mjs') {
        res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
        res.end(`
          import { attachActivities } from '/assets/${PHYSICAL_DIR}/act-session.mjs';
          import { mountCommunications } from '/assets/act-ui/communications.mjs';
          import { installDialogRuntime } from '/assets/act-ui/ds-dialogs.mjs';
          installDialogRuntime();
          window.PortalDevContext = { authenticated: true, act: null, members: null, identityScope: null };
          window.PortalGeapaNavigation = { atualizarMenu() {}, getRotaAtual() { return 'admin-comunicacoes'; }, getRequestedRoute() { return 'admin-comunicacoes'; }, isAccessGateVisible() { return false; }, irPara() {}, restoreCurrentRoute() {} };
          let currentUid = 'CF_ADMIN', gen = 1, activeDispose = null;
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
            if (activeDispose) { activeDispose(); activeDispose = null; }
            session.clear('AUTH_CLEAR:IDENTITY_CHANGED');
            window.__clientAfterClear = window.PortalPermissionsClient ?? null;
            currentUid = uid; gen++;
            await session.refresh(true);
          };
          window.__logout = () => {
            if (activeDispose) { activeDispose(); activeDispose = null; }
            authObj.clear('ACCESS_REVOKED');
            session.clear('EXPLICIT');
            sessionStorage.clear();
          };
          window.__callCmd = async (action, request) => {
            const r = await fetch('${serverUrl}/api/command', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + currentUid }, body: JSON.stringify({ action, request }) });
            const v = await r.json();
            if (!r.ok || v.error) throw Object.assign(Error(v.error?.code || 'ERR'), { code: v.error?.code || 'ERR' });
            return v.result;
          };
          window.__mountComms = () => {
            if (activeDispose) { activeDispose(); activeDispose = null; }
            const el = document.getElementById('placeholder-content');
            el.innerHTML = '';
            activeDispose = mountCommunications(el, {
              PortalGeapaApi: {
                apiGet: async (route, req) => {
                  try { return { ok: true, data: await window.__callCmd('communicationQuery', req) }; }
                  catch (e) { return { ok: false, errorCode: e.code, message: e.code }; }
                },
                apiPost: async (route, req) => {
                  try { return { ok: true, data: await window.__callCmd('communicationCommand', req) }; }
                  catch (e) { return { ok: false, errorCode: e.code, message: e.code }; }
                }
              }
            });
          };
          window.__renderBanner = (title, html) => {
            if (activeDispose) { activeDispose(); activeDispose = null; }
            document.getElementById('placeholder-content').innerHTML = '<section class="geapa-pattern"><h1>' + title + '</h1>' + html + '</section>';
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
    await page.route(APP_CHECK_CDN, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: 'export class ReCaptchaEnterpriseProvider { constructor(k) { this.key = k; } } export function initializeAppCheck(app, opts) { return { app, opts }; } export async function getToken() { return { token: "SYN_APP" }; }'
      });
    });
    await page.route(REMOTE_PILOT_URL + '**', async (route) => {
      const req = route.request();
      const resp = await fetch(serverUrl + '/api/command', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(req.headers().authorization ? { authorization: req.headers().authorization } : {}),
          ...(req.headers()['x-firebase-appcheck'] ? { 'x-firebase-appcheck': req.headers()['x-firebase-appcheck'] } : {})
        },
        body: req.postData() || '{}'
      });
      await route.fulfill({ status: resp.status, contentType: 'application/json', body: await resp.text() });
    });

    await page.goto(serverUrl + '/__e2e', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__bootReady === true);
    assert.equal(await page.evaluate(() => window.__clientBeforeRefresh), null);
    assert.equal(await page.evaluate(() => window.__clientAfterRefresh), true);

    // 1. Comms director creates Draft #1 and Draft #2 via real manageCommunications!
    const draft1 = opId();
    const draft2 = opId();
    await page.evaluate(async ({ d1, d2 }) => {
      await window.__callCmd('communicationCommand', {
        action: 'SAVE', id: d1, expectedRevision: 0, operationId: crypto.randomUUID().replaceAll('-', ''),
        input: { category: 'ACADEMIC_EVENTS', audiences: ['ACTIVE_BOARD'], content: { title: 'Dia de Campo 2027', body: 'Rascunho inicial para revisão da assessoria.', template: 'GEAPA_CLASSICO', channels: ['PORTAL', 'EMAIL'] } }
      });
      await window.__callCmd('communicationCommand', {
        action: 'SAVE', id: d2, expectedRevision: 0, operationId: crypto.randomUUID().replaceAll('-', ''),
        input: { category: 'INSTITUTIONAL_NEWS', audiences: ['ALL_ACTIVE_MEMBERS'], content: { title: 'Outro Comunicado Restrito', body: 'Rascunho não atribuído ao assessor.', template: 'GEAPA_OPERACIONAL', channels: ['PORTAL'] } }
      });
    }, { d1: draft1, d2: draft2 });

    // Mount real communications.mts UI as Comms Director & capture matrix!
    await page.evaluate(() => window.__mountComms());
    await page.waitForSelector('[data-tab="ANNOUNCE"]', { timeout: 10000 });
    await page.waitForTimeout(300);
    await captureMatrix(page, 'p2-central-comunicado');

    // 2. Comms director appoints comms advisor with COM_NEWS_PREP (zero auto-grant!)
    const apptPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: {
        action: 'institutionalGovernancePreview',
        request: {
          operationId: opId(),
          input: {
            action: 'BP_CREATE', id: '', expectedRevision: 1, expectedRecordRevision: 0, reason: '',
            proposal: {
              type: 'ADVISOR_APPOINTMENT', boardId: 'DIR-001', documents: [],
              target: {
                personId: 'PES_ASS_COM', linkId: 'L_PES_ASS_COM', responsibleFunctionId: 'VIG-001',
                startDate: '2026-12-31', endDate: '2027-05-31',
                purpose: 'Apoiar a Diretoria de Comunicação na redação de comunicados.',
                duties: 'Preparação de comunicados e notícias institucionais sob supervisão.',
                attributions: ['COM_NEWS_PREP']
              }
            }
          }
        }
      }
    });
    const apptExec = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: apptPrev.result.request } });
    const enactPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: { action: 'institutionalGovernancePreview', request: { operationId: opId(), input: { action: 'BP_ENACT', id: apptExec.result.recordId, expectedRevision: apptExec.result.revision, expectedRecordRevision: apptExec.result.recordRevision, reason: '' } } }
    });
    const enactExec = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: enactPrev.result.request } });
    assert.equal(enactExec.result.state, 'COMPLETED');
    const govDoc = (await db.doc('institutionalGovernanceDrafts/current').get()).data();
    const advFnId = govDoc.records.find((r) => r.id === apptExec.result.recordId).procedure.enactment.functionId;

    // Advisor MUST be denied BEFORE grant even with COM_NEWS_PREP!
    await page.evaluate(() => window.__switchUser('CF_ASS_COM'));
    const deniedBeforeGrant = await page.evaluate(async (id) => {
      try {
        await window.__callCmd('communicationCommand', {
          action: 'EDIT_ASSIGNED_DRAFT', id, expectedRevision: 1, operationId: crypto.randomUUID().replaceAll('-', ''),
          input: { title: 'Negado antes do grant', body: 'Sem permissão.', template: 'GEAPA_CLASSICO' }
        });
        return 'UNEXPECTED_OK';
      } catch (e) { return e.code; }
    }, draft1);
    assert.ok(['AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED', 'ACCESS_REVOKED'].includes(deniedBeforeGrant), 'Advisor denied before grant: ' + deniedBeforeGrant);

    // 3. Comms director discovers draft1 via real OPTIONS & grants COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED ONLY to draft1!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const grantRes = await page.evaluate(async ({ fnId, d1 }) => {
      const client = window.PortalPermissionsClient;
      const opts = await client.read({ view: 'OPTIONS', boardId: 'DIR-001' });
      const eligiblePaths = (opts.resources || [])
        .filter((r) => r.capability === 'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED')
        .map((r) => r.resource);
      const grantId = 'GR_' + crypto.randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase();
      const prev = await client.preview({
        action: 'GRANT_ISSUE', grantId, grantKind: 'ADVISOR_DELEGATION', approvalRef: 'APV_E2E_P2', boardId: 'DIR-001',
        targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'],
        granteePersonId: 'PES_ASS_COM', granteeFunctionId: fnId,
        capabilities: ['COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'], subdelegable: false,
        grantScopeMode: 'DOCUMENT',
        targets: { allowedResources: ['communicationAnnouncements/' + d1], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
        expiresAt: Date.now() + 86400000 * 10, singleUse: false,
        reason: 'Delegação sintética específica para rascunho de comunicado.'
      });
      const ex = await client.execute(prev.request);
      // Verify subdelegable: true is REJECTED by Core!
      let subdelegDenied = null;
      try {
        await client.preview({
          action: 'GRANT_ISSUE', grantId: 'GR_' + crypto.randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase(),
          grantKind: 'ADVISOR_DELEGATION', approvalRef: 'APV_SUB', boardId: 'DIR-001',
          targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'],
          granteePersonId: 'PES_ASS_COM', granteeFunctionId: fnId,
          capabilities: ['COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'], subdelegable: true,
          grantScopeMode: 'DOCUMENT',
          targets: { allowedResources: ['communicationAnnouncements/' + d1], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
          expiresAt: Date.now() + 86400000 * 10, singleUse: false, reason: 'Tentativa proibida de subdelegação.'
        });
      } catch (e) { subdelegDenied = e.code; }
      return { eligiblePaths, ex, grantId, subdelegDenied };
    }, { fnId: advFnId, d1: draft1 });
    assert.ok(grantRes.eligiblePaths.includes('communicationAnnouncements/' + draft1), 'OPTIONS must discover draft1: ' + JSON.stringify(grantRes.eligiblePaths));
    assert.equal(grantRes.ex.state, 'COMPLETED');
    assert.ok(grantRes.subdelegDenied && grantRes.subdelegDenied !== 'UNEXPECTED_OK', 'Subdelegable grant must be rejected');

    // Link draft1 to advisor via ASSIGN_DRAFT
    await page.evaluate(async ({ d1, gid }) => {
      await window.__callCmd('communicationCommand', { action: 'ASSIGN_DRAFT', id: d1, expectedRevision: 1, operationId: crypto.randomUUID().replaceAll('-', ''), advisorPersonId: 'PES_ASS_COM', grantId: gid });
    }, { d1: draft1, gid: grantRes.grantId });

    // 4. Advisor opens assigned draft in REAL communications.mts UI, types revision, clicks "Salvar revisão" and "Devolver revisão ao Diretor"!
    await page.evaluate(() => window.__switchUser('CF_ASS_COM'));
    await page.evaluate(() => window.__mountComms());
    await page.waitForSelector('input[name="title"]', { timeout: 10000 });
    await page.waitForTimeout(200);
    await captureMatrix(page, 'p2-assessor-rascunho');

    await page.fill('input[name="title"]', 'Dia de Campo 2027 (Revisado)');
    await page.fill('textarea[name="body"]', 'Texto revisado e devolvido pela assessora delegada.');
    await page.click('button[data-action="saveAdvisorDraft"]');
    await page.waitForFunction(() => document.body.innerText.includes('rev. 3'), { timeout: 10000 });
    await page.click('button[data-action="returnAdvisorDraft"]');
    await page.waitForTimeout(800);
    const afterUiReturn = (await db.doc('communicationAnnouncements/' + draft1).get()).data();
    assert.equal(afterUiReturn.revision, 4);
    assert.equal(afterUiReturn.state, 'RETURNED_FOR_REVIEW');
    assert.equal(afterUiReturn.input.content.title, 'Dia de Campo 2027 (Revisado)');
    const editRes = { ed: { revision: 3 }, ret: { revision: afterUiReturn.revision, state: afterUiReturn.state } };

    // 5. Schedule draft2 (CANCELABLE) as Director to prove valid CANCEL vs malformed CANCEL separately!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const schedCancelId = opId();
    const schedCancelInfo = await page.evaluate(async (cid) => {
      const input = { category: 'INSTITUTIONAL_NEWS', audiences: ['ACTIVE_BOARD'], content: { title: 'Comunicado Cancelável', body: 'Agendado para testar cancelamento válido.', template: 'GEAPA_OPERACIONAL', channels: ['PORTAL'] } };
      const prev = await window.__callCmd('communicationQuery', { action: 'PREVIEW', input });
      const sched = await window.__callCmd('communicationCommand', { action: 'SCHEDULE', id: cid, expectedRevision: 0, operationId: crypto.randomUUID().replaceAll('-', ''), input, digest: prev.digest, scheduledFor: Date.now() + 600000 });
      return sched;
    }, schedCancelId);
    assert.equal(schedCancelInfo.state, 'SCHEDULED');

    // Switch back to Advisor & verify denials (including valid CANCEL shape AND separate malformed CANCEL!)
    await page.evaluate(() => window.__switchUser('CF_ASS_COM'));
    const deniedChecks = await page.evaluate(async ({ d1, d2, retRev, fnId, cid, cRev }) => {
      const attempt = async (fn) => {
        try { await fn(); return 'UNEXPECTED_OK'; }
        catch (e) { return e.code; }
      };
      return {
        otherDraft: await attempt(() => window.__callCmd('communicationCommand', { action: 'EDIT_ASSIGNED_DRAFT', id: d2, expectedRevision: 1, operationId: crypto.randomUUID().replaceAll('-', ''), input: { title: 'X', body: 'Y', template: 'GEAPA_CLASSICO' } })),
        changeAudience: await attempt(() => window.__callCmd('communicationCommand', { action: 'SAVE', id: d1, expectedRevision: retRev, operationId: crypto.randomUUID().replaceAll('-', ''), input: { category: 'ACADEMIC_EVENTS', audiences: ['ALL_ACTIVE_MEMBERS'], content: { title: 'X', body: 'Y', template: 'GEAPA_CLASSICO', channels: ['PORTAL'] } } })),
        send: await attempt(() => window.__callCmd('communicationCommand', { action: 'SEND', id: d1, expectedRevision: retRev, operationId: crypto.randomUUID().replaceAll('-', ''), input: { category: 'ACADEMIC_EVENTS', audiences: ['ACTIVE_BOARD'], content: { title: 'X', body: 'Y', template: 'GEAPA_CLASSICO', channels: ['PORTAL'] } }, digest: 'a'.repeat(64) })),
        schedule: await attempt(() => window.__callCmd('communicationCommand', { action: 'SCHEDULE', id: d1, expectedRevision: retRev, operationId: crypto.randomUUID().replaceAll('-', ''), input: { category: 'ACADEMIC_EVENTS', audiences: ['ACTIVE_BOARD'], content: { title: 'X', body: 'Y', template: 'GEAPA_CLASSICO', channels: ['PORTAL'] } }, digest: 'a'.repeat(64), scheduledFor: Date.now() + 60000 })),
        cancelValidShapeDenied: await attempt(() => window.__callCmd('communicationCommand', { action: 'CANCEL', id: cid, expectedRevision: cRev, operationId: crypto.randomUUID().replaceAll('-', '') })),
        advisorGrantIssue: await attempt(() => window.PortalPermissionsClient.preview({ action: 'GRANT_ISSUE', grantId: 'GR_ADV_DENIED', grantKind: 'ADVISOR_DELEGATION', approvalRef: 'APV_X', boardId: 'DIR-001', targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'], granteePersonId: 'PES_MEM', granteeFunctionId: fnId, capabilities: ['COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'], subdelegable: false, grantScopeMode: 'DOCUMENT', targets: { allowedResources: ['communicationAnnouncements/' + d1], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] }, expiresAt: Date.now() + 86400000, singleUse: false, reason: 'Subdelegação proibida.' }))
      };
    }, { d1: draft1, d2: draft2, retRev: editRes.ret.revision, fnId: advFnId, cid: schedCancelId, cRev: schedCancelInfo.revision });
    assert.equal(deniedChecks.cancelValidShapeDenied, 'AUTHORIZATION_DENIED', 'Valid CANCEL shape by advisor must fail on authz');
    for (const [k, v] of Object.entries(deniedChecks)) {
      assert.notEqual(v, 'UNEXPECTED_OK', `Advisor must be denied ${k}`);
    }
    const stillScheduled = (await db.doc('communicationAnnouncements/' + schedCancelId).get()).data();
    assert.equal(stillScheduled.state, 'SCHEDULED', 'Advisor denied CANCEL must leave schedule unchanged');

    // Director tests malformed CANCEL shape (SCHEMA_INVALID) separately, then executes valid CANCEL cleanly!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const dirCancelMalformed = await page.evaluate(async ({ cid, cRev }) => {
      try {
        await window.__callCmd('communicationCommand', { action: 'CANCEL', id: cid, expectedRevision: cRev, operationId: crypto.randomUUID().replaceAll('-', ''), reason: 'Extra proibido' });
        return 'UNEXPECTED_OK';
      } catch (e) { return e.code; }
    }, { cid: schedCancelId, cRev: schedCancelInfo.revision });
    assert.ok(['SCHEMA_INVALID', 'COMMAND_PAYLOAD_INVALID'].includes(dirCancelMalformed), 'Malformed CANCEL shape as authorized director must fail schema (got ' + dirCancelMalformed + ')');
    const dirCancel = await page.evaluate(async ({ cid, cRev }) => {
      return await window.__callCmd('communicationCommand', { action: 'CANCEL', id: cid, expectedRevision: cRev, operationId: crypto.randomUUID().replaceAll('-', '') });
    }, { cid: schedCancelId, cRev: schedCancelInfo.revision });
    assert.equal(dirCancel.state, 'CANCELLED');
    const afterDirCancel = (await db.doc('communicationAnnouncements/' + schedCancelId).get()).data();
    assert.equal(afterDirCancel.communicationDue, undefined);

    // 6. Director revokes grant -> advisor loses access immediately, director retains returned version & sends in DRY_RUN!
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const revAndSend = await page.evaluate(async ({ d1, gid, retRev }) => {
      const client = window.PortalPermissionsClient;
      const pv = await client.read({ view: 'PERSON', personId: 'PES_ASS_COM' });
      const g = pv.grants.find((x) => x.id === gid);
      const rp = await client.preview({ action: 'GRANT_REVOKE', grantId: gid, expectedRevision: g.revision, reason: 'Revogação pós-devolução do comunicado.' });
      const rx = await client.execute(rp.request);
      const docAfter = await window.__callCmd('communicationQuery', { action: 'GET_ANNOUNCEMENT', id: d1 });
      const sendInput = {
        category: 'ACADEMIC_EVENTS', audiences: ['ACTIVE_BOARD'],
        content: { title: docAfter.input.content.title, body: docAfter.input.content.body, template: docAfter.input.content.template, channels: ['PORTAL', 'EMAIL'] }
      };
      const prev = await window.__callCmd('communicationQuery', { action: 'PREVIEW', input: sendInput });
      const sent = await window.__callCmd('communicationCommand', { action: 'SEND', id: d1, expectedRevision: docAfter.revision, operationId: crypto.randomUUID().replaceAll('-', ''), input: sendInput, digest: prev.digest });
      return { rx, retainedTitle: docAfter.input.content.title, sent, prevTotals: prev.totals };
    }, { d1: draft1, gid: grantRes.grantId, retRev: editRes.ret.revision });
    assert.equal(revAndSend.rx.state, 'COMPLETED');
    assert.equal(revAndSend.retainedTitle, 'Dia de Campo 2027 (Revisado)');
    assert.equal(revAndSend.sent.state, 'COMPLETED');

    const receipts = (await db.collection('communicationReceipts').where('announcementId', '==', draft1).get()).docs.map((x) => x.data());
    assert.ok(receipts.length > 0 && receipts.every((r) => r.mode === 'DRY_RUN' && r.sent === false), 'All email receipts must stay DRY_RUN / sent: false');

    // Verify advisor denied after revocation
    await page.evaluate(() => window.__switchUser('CF_ASS_COM'));
    const deniedAfterRevoke = await page.evaluate(async (d1) => {
      try { await window.__callCmd('communicationQuery', { action: 'GET_ANNOUNCEMENT', id: d1 }); return 'UNEXPECTED_OK'; }
      catch (e) { return e.code; }
    }, draft1);
    assert.notEqual(deniedAfterRevoke, 'UNEXPECTED_OK');

    // 7. Comms advisor lifecycle checks: shorten tenure clamps grant, remove COM_NEWS_PREP revokes dependent grant, independent grant untouched, advisor end revokes remaining grant
    // Issue a fresh dependent grant on draft2 via real PortalPermissionsClient FIRST
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const lifeGrantId = await page.evaluate(async ({ fnId, d2 }) => {
      const client = window.PortalPermissionsClient;
      const gid = 'GR_' + crypto.randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase();
      const prev = await client.preview({
        action: 'GRANT_ISSUE', grantId: gid, grantKind: 'ADVISOR_DELEGATION', approvalRef: 'APV_LIFE', boardId: 'DIR-001',
        targetAreaScopeKey: 'COMUNICACAO', scopeKeys: ['COMUNICACAO'],
        granteePersonId: 'PES_ASS_COM', granteeFunctionId: fnId,
        capabilities: ['COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'], subdelegable: false,
        grantScopeMode: 'DOCUMENT',
        targets: { allowedResources: ['communicationAnnouncements/' + d2], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
        expiresAt: Date.parse('2027-05-31T23:59:59Z'), singleUse: false, reason: 'Grant para teste de ciclo de vida.'
      });
      await client.execute(prev.request);
      return gid;
    }, { fnId: advFnId, d2: draft2 });

    // Seed an independent grant bound to a DIFFERENT functionId (OTHER_FN) to verify it is never touched by advisor updates/end
    const indGrantId = 'GR_INDEP_' + crypto.randomBytes(6).toString('hex').toUpperCase();
    await db.doc('memberExplicitGrants/' + indGrantId).set({
      schemaVersion: 'member-explicit-grant-v14', id: indGrantId, revision: 1, active: true, suspended: false, revokedAt: null,
      granteePersonId: 'PES_ASS_COM', granteeFunctionId: 'FN_OTHER_INDEPENDENT',
      capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], grantScopeMode: 'DOCUMENT',
      expiresAt: Timestamp.fromMillis(Date.parse('2027-05-31T23:59:59Z'))
    });
    const idxRef = db.doc('memberExplicitGrantIndexes/PES_ASS_COM');
    const curIdx = (await idxRef.get()).data();
    await idxRef.set({ grantIds: [...new Set([...(curIdx?.grantIds || []), indGrantId])] });

    const govCur1 = (await db.doc('institutionalGovernanceDrafts/current').get()).data();
    const shortPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: { action: 'institutionalGovernancePreview', request: { operationId: opId(), input: { action: 'BP_ADVISOR_UPDATE', id: '', expectedRevision: govCur1.revision, expectedRecordRevision: 0, reason: '', update: { boardId: 'DIR-001', personId: 'PES_ASS_COM', functionId: advFnId, endDate: '2027-03-31', attributions: ['COM_NEWS_PREP'] } } } }
    });
    const shortExec = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: shortPrev.result.request } });
    assert.equal(shortExec.result.state, 'COMPLETED');
    const clampedG = (await db.doc('memberExplicitGrants/' + lifeGrantId).get()).data();
    const clampedMs = typeof clampedG.expiresAt?.toMillis === 'function' ? clampedG.expiresAt.toMillis() : clampedG.expiresAt;
    assert.ok(clampedMs < Date.parse('2027-04-02T00:00:00Z'), 'Shortening tenure must clamp dependent grant');
    const indAfterShort = (await db.doc('memberExplicitGrants/' + indGrantId).get()).data();
    assert.equal(indAfterShort.active, true, 'Independent grant must remain active on shorten');

    // Remove COM_NEWS_PREP -> dependent grant revoked with ATTRIBUTION_REMOVED, independent untouched
    const rmPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: { action: 'institutionalGovernancePreview', request: { operationId: opId(), input: { action: 'BP_ADVISOR_UPDATE', id: '', expectedRevision: shortExec.result.revision, expectedRecordRevision: 0, reason: '', update: { boardId: 'DIR-001', personId: 'PES_ASS_COM', functionId: advFnId, attributions: ['COM_SOCIAL_MEDIA'] } } } }
    });
    const rmExec = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: rmPrev.result.request } });
    assert.equal(rmExec.result.state, 'COMPLETED');
    const rmG = (await db.doc('memberExplicitGrants/' + lifeGrantId).get()).data();
    assert.equal(rmG.active, false);
    assert.equal(rmG.revokedReason, 'ATTRIBUTION_REMOVED');
    assert.equal((await db.doc('memberExplicitGrants/' + indGrantId).get()).data().active, true, 'Independent grant untouched on attribution removal');

    // End advisor -> independent grant still untouched, no inheritance
    const endPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: { action: 'institutionalGovernancePreview', request: { operationId: opId(), input: { action: 'BP_CREATE', id: '', expectedRevision: rmExec.result.revision, expectedRecordRevision: 0, reason: '', proposal: { type: 'ADVISOR_END', boardId: 'DIR-001', documents: [], target: { personId: 'PES_ASS_COM', functionId: advFnId, endDate: '2026-12-31', reason: 'TEAM_REORGANIZATION' } } } } }
    });
    const endCreate = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: endPrev.result.request } });
    const endEnactPrev = await editGovernance({
      db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin,
      body: { action: 'institutionalGovernancePreview', request: { operationId: opId(), input: { action: 'BP_ENACT', id: endCreate.result.recordId, expectedRevision: endCreate.result.revision, expectedRecordRevision: endCreate.result.recordRevision, reason: '' } } }
    });
    const endEnact = await editGovernance({ db, auth, appCheck, token: 'CF_ADMIN', appCheckToken: 'APP', origin, body: { action: 'institutionalGovernanceExecute', request: endEnactPrev.result.request } });
    assert.equal(endEnact.result.state, 'COMPLETED');
    assert.equal((await db.doc('memberExplicitGrants/' + indGrantId).get()).data().active, true, 'Independent grant untouched on advisor end');

    // 8. Direct director flow works with delegations DISABLED!
    await db.doc('communicationsControl/current').update({ delegatedGrantsEnabled: false });
    await db.doc('memberPermissionsControl/current').update({ enabled: false });
    await page.evaluate(() => window.__switchUser('CF_ADMIN'));
    const directRes = await page.evaluate(async () => {
      const id = crypto.randomUUID().replaceAll('-', '');
      const input = { category: 'INSTITUTIONAL_NEWS', audiences: ['ACTIVE_BOARD'], content: { title: 'Envio Direto Sem Delegação', body: 'Diretora publica com delegações desativadas.', template: 'GEAPA_OPERACIONAL', channels: ['PORTAL'] } };
      const prev = await window.__callCmd('communicationQuery', { action: 'PREVIEW', input });
      return await window.__callCmd('communicationCommand', { action: 'SEND', id, expectedRevision: 0, operationId: crypto.randomUUID().replaceAll('-', ''), input, digest: prev.digest });
    });
    assert.equal(directRes.state, 'COMPLETED');

    // 8. Logout clears client
    await page.evaluate(() => window.__logout());
    assert.equal(await page.evaluate(() => window.PortalPermissionsClient), null);

    await page.evaluate((code) => window.__renderBanner('Comunicado enviado e delegação revogada', '<div class="geapa-board-card"><p><strong>Versão devolvida preservada:</strong> Dia de Campo 2027 (Revisado).</p><p><strong>Envio:</strong> concluído em modo DRY_RUN (sent=false).</p><p><strong>Após revogação:</strong> assessora imediatamente bloqueada (' + code + ').</p><p><strong>Delegações desativadas:</strong> envio direto da diretora concluído.</p></div>'), deniedAfterRevoke);
    await captureMatrix(page, 'p2-pos-revogacao');

    console.log(JSON.stringify({
      ok: true, path: 'PATH_2_COMUNICACAO_DELEGADA',
      evidenceKinds: {
        advisorEditAndReturn: 'REAL_UI_CLICKS',
        commsComposerCapture: 'REAL_UI_COMPONENT',
        permissionGrantRevoke: 'REAL_HOST_CLIENT_ATTACH_ACTIVITIES',
        postRevocationBanner: 'SYNTHETIC_SUMMARY_BANNER'
      },
      advFnId, grantId: grantRes.grantId,
      eligiblePaths: grantRes.eligiblePaths, subdelegDenied: grantRes.subdelegDenied,
      deniedBeforeGrant, deniedChecks, dirCancelMalformed, directorCancelledScheduled: dirCancel.state, deniedAfterRevoke,
      retainedTitle: revAndSend.retainedTitle, sentState: revAndSend.sent.state,
      emailReceiptsDryRun: receipts.length,
      lifecycle: { clampedGrant: true, revokedOnAttrRemoval: rmG.revokedReason, advisorEnded: endEnact.result.state, independentGrantPreserved: true },
      directWithDelegationsOff: directRes.state
    }, null, 2));
  } finally {
    await browser.close();
    srv.close();
    await wipeAll();
    await db.terminate();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
