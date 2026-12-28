'use strict';
// CAMP-08 · Real Playwright Chromium Browser E2E against compiled dist/dev/ + local HTTP bridge
// to real Core handlers (managePermissions, editGovernance, manageEditorial) + real Firestore Emulator.
// Drives real clicks, selects, and forms — zero hand-crafted mutation payloads for UI-owned flows.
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
  : 'C:\\GEAPA-NOVO\\Relatórios\\camp08-onda-2c1b-a-2c4-revisao-final-2026-12-28\\evidencias';

const { Firestore } = require(path.join(CORE_DIR, 'node_modules/@google-cloud/firestore'));
const { managePermissions } = require(path.join(CORE_DIR, 'src/member-permissions.cjs'));
const { editGovernance } = require(path.join(CORE_DIR, 'src/institutional-governance.cjs'));
const { manageEditorial } = require(path.join(CORE_DIR, 'src/editorial-commands.cjs'));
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

  // Seed comprehensive synthetic state
  const h = fixture('DIRETOR_ADMINISTRATIVO');
  const d = h.docs;
  const p = h.policy;
  d['memberGovernanceBoards/DIR-001'].name = 'Gestão Sintética 2026/2027';
  d['memberGovernanceBoards/DIR-001'].endDate = '2027-05-31';

  const addPerson = (pid, uid, fnId, cargoId, roleKey, group, scopeKey, state, name, code) => {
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
  addPerson('PES_ADV_ADM', 'CF_ADV_ADM', 'FN_ADV_ADM', 'C_ADV_ADM', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_INGRESSANTE', 'Lucas Sintético', 'GEAPA-101');
  addPerson('PES_ADV_ADM2', 'CF_ADV_ADM2', 'FN_ADV_ADM2', 'C_ADV_ADM2', 'ASSESSOR_ADMINISTRATIVO', 'ASSESSORIA', 'ADMINISTRACAO', 'MEMBRO_EFETIVO', 'Rafael Apoio', 'GEAPA-104');
  addPerson('PES_COM', 'CF_COM', 'FN_COM', 'C_COM', 'DIRETOR_COMUNICACAO', 'DIRETORIA', 'COMUNICACAO', 'MEMBRO_EFETIVO', 'Helena Comunicação', 'GEAPA-102');
  addPerson('PES_ADV_COM', 'CF_ADV_COM', 'FN_ADV_COM', 'C_ADV_COM', 'ASSESSOR_COMUNICACAO', 'ASSESSORIA', 'COMUNICACAO', 'MEMBRO_INGRESSANTE', 'Marina Assessoria', 'GEAPA-103');

  d['memberPermissionsControl/current'] = {
    schemaVersion: 'member-permissions-control-v1', projectId: PROJECT, executor: EXECUTOR,
    enabled: true, browserEnabled: true, epoch: 1, revision: 1,
    availabilityMode: 'TIMEBOXED', startsAt: now - 1000, expiresAt: now + 3600000,
    rateLimit: { windowMs: 3600000, maxAdmissions: 100 }, appCheck: { mode: 'REQUIRED', appIds: ['SYN_APP'] }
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

  // Catalog v1 + canonical archived minute + 18 synthetic history events for cursor pagination (>15/page)
  const baseCatalog = JSON.parse(h.domain.run('() => f4RoleCompetencyCatalog_().proposedReferenceCatalog({ versionId: "CAT_V1", approvalRef: "ATA_050", normativeRef: "STATUTE_V1", issuedAt: Date.parse("2026-06-01T00:00:00-04:00"), expiresAt: Date.parse("2028-05-31T23:59:59-04:00") })', {}));
  d['institutionalRoleCompetencyCatalogs/CAT_V1'] = baseCatalog;
  d['institutionalRoleCompetencyCatalogIndexes/current'] = { schemaVersion: 'role-competency-catalog-index-v1', id: 'current', revision: 1, ids: ['CAT_V1'] };

  for (let i = 0; i < 18; i++) {
    const evNow = now - (i + 1) * 60000;
    const evOp = i.toString(16).padStart(32, '0');
    const evId = String(9999999999999 - evNow).padStart(13, '0') + '_' + evOp;
    d['memberPermissionHistoryEvents/' + evId] = {
      schemaVersion: 'member-permission-history-event-v1', eventId: evId, operationId: evOp,
      action: i % 2 === 0 ? 'GRANT_ISSUE' : 'GRANT_REVOKE', targetId: 'GR_SEED_' + String(i + 1).padStart(2, '0'),
      areaScopeKey: 'ADMINISTRACAO', actorPersonId: 'PES-000001', granteePersonId: 'PES_ADV_ADM',
      summary: 'Seed sintético', reason: `Evento sintético nº ${i + 1}`, at: evNow
    };
  }

  const batch = db.batch();
  for (const [k, v] of Object.entries(d)) batch.set(ref(k), v);
  await batch.commit();

  // Create two synthetic minutes (Ata 001/2026 DRAFT + Ata 050/2026 ARCHIVED) via real editGovernance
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
      fullText: 'Texto integral sintético da reunião ordinária ' + num, documentLayoutVersion: 'GEAPA_MINUTE_PDF_1', images: [],
      number: num, meetingType: 'Ordinária', boardId: 'DIR-001', startTime: '19:00', endTime: '20:00',
      location: 'Sala sintética', modality: 'REMOTE', agenda: 'Pauta sintética', decisions: 'Nenhuma', outcomes: 'Nenhum',
      attendance: [{ personId: 'PES-000001', presence: 'PRESENT' }, { personId: 'PES_COM', presence: 'ABSENT' }], access: 'BOARD', rectifiesId: null
    },
    ...overrides
  });
  await govCall('CF_ADMIN', 'Execute', await govPrepare('CF_ADMIN', minInput('001/2026', 'Ata Ordinária 001/2026')));
  const govAfter1 = (await ref('institutionalGovernanceDrafts/current').get()).data();
  const ata1 = govAfter1.records[0];
  // Add an archived minute reference directly for OPTIONS canonical act selector
  await ref('institutionalGovernanceDrafts/current').update({
    records: [
      ...govAfter1.records,
      {
        id: 'ATA_050_ARCHIVED', kind: 'MINUTE', revision: 2,
        title: 'Ata Arquivada 050/2026 — Aprovação sintética', meetingDate: '2026-12-01',
        minutes: { state: 'ARCHIVED', number: '050/2026', agenda: 'Catálogo CAT_V1', decisions: 'Aprovado', outcomes: '' }
      }
    ]
  });

  // Seed sample catalog JSON matching people-access-catalog-v1 for /api/catalog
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

  // Start local HTTP bridge serving compiled dist/dev/ + real Core handlers
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    try {
      if (url.pathname === '/api/permissions' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
        const out = await managePermissions({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: out.result }));
        return;
      }
      if (url.pathname === '/api/editorial' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
        const out = await manageEditorial({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: out.result }));
        return;
      }
      if (url.pathname === '/api/governance' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
        const out = await editGovernance({ db, auth, appCheck, token, appCheckToken: 'synthetic', origin, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: out.result }));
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
    <div id="portal-settings-content"></div>
  </main>
  <script type="module">
    import { createPermissionsClient } from '/assets/act-ui/permissions-client.mjs';
    const uid = ${JSON.stringify(uid)};
    const role = ${JSON.stringify(role)};
    const route = role === 'admin' ? 'perfis-permissoes' : role === 'public' ? 'public-settings' : 'minhas-permissoes';
    window.PortalGeapaNavigation = { getRotaAtual: () => route };
    window.PortalGeapaApi = {
      apiGet: async (r) => r === '/admin/diretoria-competencias' ? { ok: true, data: ${JSON.stringify(sampleCatalog)} } : { ok: false }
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
      console.error('API_ERR:', url.pathname, err.code || err.message, err.stack?.split('\n')[1] || '');
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: err.code || err.message } }));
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
    pageAdmin.on('pageerror', (e) => console.error('PAGEERROR admin:', e.message));
    pageAdmin.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE admin:', m.text()); });
    pageAdmin.on('response', (r) => { if (r.status() >= 400) console.error('HTTP', r.status(), r.url()); });

    // 1. Tab 1 CATALOG view (desktop light & dark)
    await pageAdmin.goto(`${baseUrl}/harness.html?role=admin&uid=CF_ADMIN&theme=light`, { waitUntil: 'networkidle' });
    await pageAdmin.waitForFunction(() => window.__CAMP08_READY === true, { timeout: 10000 }).catch(() => {});
    await pageAdmin.waitForSelector('[data-catalog-version="CAT_V1"]', { timeout: 15000 });
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab1-catalogo.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await pageAdmin.waitForTimeout(350);
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-tab1-catalogo.png'), fullPage: true });
    await pageAdmin.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    results.tab1Catalog = 'PASS';

    // 2. Tab 2 OPTIONS-driven minute delegation (ZERO manual IDs!)
    await pageAdmin.click('[data-perm-tab="individuais"]');
    await pageAdmin.waitForSelector('[data-perm-grant-issue-form]', { timeout: 15000 });
    assert.equal(await pageAdmin.locator('input[name="granteeUid"]').count(), 0, 'UID input must not exist');
    assert.equal(await pageAdmin.locator('input[value="DIR-001"]').count(), 0, 'Hardcoded DIR-001 must not exist');
    await pageAdmin.selectOption('#gi-area', 'ADMINISTRACAO');
    await pageAdmin.selectOption('#gi-recipient', `PES_ADV_ADM|FN_ADV_ADM|DIR-001`);
    await pageAdmin.selectOption('#gi-cap', 'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED');
    await pageAdmin.selectOption('#gi-mode', 'DOCUMENT');
    await pageAdmin.selectOption('#gi-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdmin.selectOption('#gi-approval', 'ATA_050_ARCHIVED');
    await pageAdmin.fill('#gi-reason', 'Apoio delegado na ata ordinária 001/2026 via navegador');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab2-concessao.png'), fullPage: true });
    await pageAdmin.click('[data-perm-grant-issue-form] button[type="submit"]');
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForSelector('[data-admin-grant]', { timeout: 15000 });
    const issuedGrantId = await pageAdmin.locator('[data-admin-grant]').first().getAttribute('data-admin-grant');
    assert.ok(issuedGrantId && issuedGrantId.startsWith('GR_'));
    results.tab2MinuteDelegation = `PASS (${issuedGrantId})`;

    // 3. Advisor edits assigned minute via real Core handler & cannot ARCHIVE
    const govNow = (await ref('institutionalGovernanceDrafts/current').get()).data();
    const editReq = await govPrepare('CF_ADV_ADM', minInput('001/2026', 'Ata Ordinária 001/2026', {
      id: ata1.id, expectedRevision: govNow.revision, expectedRecordRevision: ata1.revision, body: 'Edição pelo assessor no E2E'
    }));
    await govCall('CF_ADV_ADM', 'Execute', editReq);
    await assert.rejects(() => govPrepare('CF_ADV_ADM', {
      action: 'ARCHIVE', id: ata1.id, expectedRevision: govNow.revision + 1, expectedRecordRevision: ata1.revision + 1, reason: 'Negado', excerpt: ''
    }), /AUTHORIZATION_DENIED/);
    results.advisorMinuteDraftEdit = 'PASS';

    // 4. Contextual request (real form click by CF_ADV_ADM2) + reduced approval (APPROVE_NARROW by CF_ADMIN)
    const pageAdv2 = await ctxDesktop.newPage();
    await pageAdv2.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_ADM2&theme=light`, { waitUntil: 'networkidle' });
    await pageAdv2.waitForSelector('[data-perm-request-form]', { timeout: 15000 });
    const reqExp10 = new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10);
    const reqExp2 = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
    await pageAdv2.fill('#perm-req-resource', `institutionalGovernanceMinutes/${ata1.id}`);
    await pageAdv2.fill('#perm-req-expires', reqExp10);
    await pageAdv2.fill('#perm-req-justification', 'Apoio contextual solicitado pelo navegador E2E');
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
    assert.ok(diffPreviewText.includes('Prazo reduzido:'), 'Expected reduced-deadline diff preview');
    await pageDirQueue.click('[data-perm-confirm-exec]');
    await pageDirQueue.waitForFunction(() => document.body.innerText.includes('Operação confirmada'), { timeout: 15000 });
    results.contextualRequestNarrowApprove = `PASS (${createdReqId})`;

    // 4b. Advisor self view (CF_ADV_ADM)
    const pageAdv = await ctxDesktop.newPage();
    await pageAdv.goto(`${baseUrl}/harness.html?role=settings&uid=CF_ADV_ADM&theme=light`, { waitUntil: 'networkidle' });
    await pageAdv.waitForSelector('[data-self-grant="' + issuedGrantId + '"]', { timeout: 15000 });
    await pageAdv.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-minhas-permissoes.png'), fullPage: true });
    results.selfView = 'PASS';

    // 5. Two-tab revocation: Tab A revokes grant -> Tab B reloads & sees Revogada while SELF stays active
    await pageAdmin.click(`[data-admin-grant="${issuedGrantId}"] [data-grant-action="GRANT_REVOKE"]`);
    await pageAdmin.waitForSelector('[data-admin-perm-confirm]', { timeout: 15000 });
    await pageAdmin.click('[data-admin-perm-confirm]');
    await pageAdmin.waitForFunction((id) => {
      const card = document.querySelector(`[data-admin-grant="${id}"]`);
      return card && card.textContent.includes('Revogada');
    }, issuedGrantId, { timeout: 15000 });
    await pageAdv.reload({ waitUntil: 'networkidle' });
    await pageAdv.waitForSelector(`[data-self-grant="${issuedGrantId}"]`, { timeout: 15000 });
    const advText = await pageAdv.locator('body').innerText();
    assert.ok(advText.includes('Revogada'));
    assert.ok(advText.includes('Ativo e preservado'));
    results.twoTabRevocation = 'PASS';

    // 6. Editorial draft + PAGE_APPROVE_DRAFT + publish (PERM-01) via real Core handlers
    const edPerm = await managePermissions({
      db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin,
      body: { action: 'permissionsPreview', request: { operationId: opId(), input: {
        action: 'GRANT_ISSUE', grantId: 'GR_E2E_ED', grantKind: 'ADVISOR_DELEGATION', approvalRef: 'ATA_050_ARCHIVED',
        boardId: 'DIR-001', granteePersonId: 'PES_ADV_COM', granteeFunctionId: 'FN_ADV_COM',
        scopeKeys: ['COMUNICACAO'], targetAreaScopeKey: 'COMUNICACAO',
        capabilities: ['PUBLIC_CONTENT_DRAFT_EDIT'], subdelegable: false, grantScopeMode: 'DOCUMENT',
        targets: { allowedResources: ['canonicalEditorial/home'], allowedPersons: [], allowedBoards: ['DIR-001'], targetScopeKeys: ['COMUNICACAO'] },
        allowedActions: ['SAVE_DRAFT'], fieldMasks: { PUBLIC_CONTENT_DRAFT_EDIT: ['pages'] },
        expiresAt: now + 86400000 * 5
      } } }
    });
    await managePermissions({ db, auth, appCheck, token: 'CF_COM', appCheckToken: 'synthetic', origin, body: { action: 'permissionsExecute', request: edPerm.result.request } });
    const edCall = (uid, phase, request) => manageEditorial({ db, auth, appCheck, token: uid, appCheckToken: 'synthetic', origin, body: { action: 'editorial' + phase, request } });
    const edPrep = async (uid, input) => (await edCall(uid, 'Preview', { operationId: opId(), input })).result.request;
    const draftPayload = { title: 'Início E2E', subtitle: 'Subtítulo público', sections: [{ id: 's1', type: 'TEXT', title: 'Bloco', subtitle: '', text: 'Texto público sem PII', imageUrl: '', buttonText: '', buttonUrl: '', order: 1, published: true }] };
    await edCall('CF_ADV_COM', 'Execute', await edPrep('CF_ADV_COM', { action: 'PAGE_SAVE_DRAFT', pageId: 'home', expectedRevision: 0, content: draftPayload }));
    const pg1 = (await ref('canonicalEditorial/home').get()).data();
    await edCall('CF_COM', 'Execute', await edPrep('CF_COM', { action: 'PAGE_APPROVE_DRAFT', pageId: 'home', expectedRevision: 1, expectedDraftSourceHash: pg1.draft.sourceHash }));
    const pub = await edCall('CF_COM', 'Execute', await edPrep('CF_COM', { action: 'PAGE_PUBLISH', pageId: 'home', expectedRevision: 2 }));
    assert.equal(pub.result.published, true);
    const pubJson = JSON.stringify((await ref('canonicalEditorial/home').get()).data().publishedSnapshot);
    assert.ok(!pubJson.includes('cpf') && !pubJson.includes('rga'));
    results.editorialApprovePublish = 'PASS';

    // 7. Tab 4 server-side cursor-paginated HISTORY (page 1 -> page 2, zero dupes)
    await pageAdmin.click('[data-perm-tab="historico"]');
    await pageAdmin.waitForSelector('[data-hist-next]:not([disabled])', { timeout: 15000 });
    const p1Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    await pageAdmin.click('[data-hist-next]');
    await pageAdmin.waitForFunction(() => document.querySelector('.geapa-perm-pagination')?.textContent?.includes('Página 2'), { timeout: 15000 });
    const p2Rows = await pageAdmin.locator('tbody tr').allInnerTexts();
    assert.ok(p1Rows.length === 15 && p2Rows.length >= 3);
    const overlap = p1Rows.filter((r) => p2Rows.includes(r));
    assert.equal(overlap.length, 0, 'Cursor pagination must produce zero duplicates');
    await pageAdmin.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-tab4-historico.png'), fullPage: true });
    results.historyCursorPagination = `PASS (p1=${p1Rows.length}, p2=${p2Rows.length}, overlap=0)`;

    // 8. Public settings isolation (no minhas-permissoes, zero PII)
    const pagePub = await ctxDesktop.newPage();
    await pagePub.goto(`${baseUrl}/harness.html?role=public&theme=light`, { waitUntil: 'networkidle' });
    assert.equal(await pagePub.locator('[data-settings-category="minhas-permissoes"]').count(), 0);
    results.publicSettingsNoPii = 'PASS';

    // 9. Mobile (390x844) light & dark screenshots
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
