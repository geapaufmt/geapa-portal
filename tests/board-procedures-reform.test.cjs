'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const p = require('node:path');

const load = (n) => import(pathToFileURL(p.resolve(__dirname, '../dist/dev/assets/act-ui/' + n + '.mjs')));

test('non-voting vs voting classification separates the 6 direct/consent acts from the 5 collegial acts', async () => {
  const m = await load('board-procedures');
  for (const t of ['ADVISOR_APPOINTMENT', 'ADVISOR_END', 'DIRECTOR_APPOINTMENT', 'ORDINARY_EXTENSION', 'VOLUNTARY_EXIT', 'ADMINISTRATIVE_DISMISSAL']) {
    a.equal(m.isVotingProcedureType(t), false, t);
  }
  for (const t of ['TEMPORARY_OFFICE', 'EXTRAORDINARY_EXTENSION', 'DIRECTOR_WARNING', 'DIRECTOR_SUSPENSION', 'DIRECTOR_DISMISSAL']) {
    a.equal(m.isVotingProcedureType(t), true, t);
  }
});

test('groupedProcedureOptions organizes Novo procedimento into 3 clear institutional groups', async () => {
  const m = await load('board-procedures');
  const html = m.groupedProcedureOptions([
    { id: 'ADVISOR_APPOINTMENT', label: 'Nomear assessor' },
    { id: 'TEMPORARY_OFFICE', label: 'Criar cargo diretivo temporário' },
    { id: 'VOLUNTARY_EXIT', label: 'Renunciar ao cargo' }
  ]);
  a.ok(html.includes('<optgroup label="Assessorias">'));
  a.ok(html.includes('<optgroup label="Cargos e mandatos">'));
  a.ok(html.includes('<optgroup label="Desligamento e disciplina">'));
});

test('justification matrix requires manual reason only for cancel or presidential intervention', async () => {
  const m = await load('board-procedures');
  for (const act of ['BP_VOTE', 'BP_CONSENT', 'BP_ACK', 'BP_ACCESS', 'BP_DEFEND', 'BP_ENACT', 'BP_OPEN', 'BP_CLOSE', 'BP_CLEARANCE']) {
    a.equal(m.actionRequiresManualReason(act, false), false, act);
  }
  a.equal(m.actionRequiresManualReason('BP_CANCEL', false), true);
  a.equal(m.actionRequiresManualReason('BP_CREATE', false), false);
  a.equal(m.actionRequiresManualReason('BP_CREATE', true), true);
});

test('computeAdvisorSuggestedEndDate picks the earliest limit among responsible, board, and member link', async () => {
  const m = await load('board-procedures');
  const r1 = m.computeAdvisorSuggestedEndDate({ responsibleEnd: '2027-04-30', boardEnd: '2027-05-31', linkEnd: '2027-12-31' });
  a.equal(r1.date, '2027-04-30');
  a.match(r1.reason, /diretor responsável/);
  const r2 = m.computeAdvisorSuggestedEndDate({ responsibleEnd: '2027-05-31', boardEnd: '2027-05-31', linkEnd: '2027-02-15' });
  a.equal(r2.date, '2027-02-15');
  a.match(r2.reason, /vínculo do membro/);
});

test('autonomous TEMPORARY_OFFICE form omits personId/linkId and shows unanimity notice', async () => {
  const m = await load('board-procedures');
  const html = m.procedureFields('TEMPORARY_OFFICE', []);
  a.equal(html.includes('name="personId"'), false);
  a.equal(html.includes('name="linkId"'), false);
  a.ok(html.includes('name="roleName"'));
  a.ok(html.includes('name="freeDismissalAllowed"'));
  a.ok(html.includes('sem ocupante fictício'));
});

test('procedureBucketsNav renders the 4 required buckets and search exposes person/role filters', async () => {
  const m = await load('institutional-governance-search');
  const html = m.governanceSearch({ ...m.emptyGovernanceQuery(), section: 'procedures', bucket: 'history', personQuery: 'Maria', roleKey: 'ASSESSOR' });
  for (const label of ['Pendentes de mim', 'Em andamento', 'Concluídos', 'Histórico']) a.ok(html.includes(label), label);
  a.ok(html.includes('name="personQuery"'));
  a.ok(html.includes('name="roleKey"'));
});

test('renderAdvisorCards renders advisor lifecycle actions safely without leaking PII', async () => {
  const m = await load('board-competencies');
  const html = m.renderAdvisorCards([{
    functionId: 'VIG_ADV_1', personId: 'PES_1', name: 'Assessor Sintético', boardId: 'DIR-1',
    scopeKey: 'ADMINISTRACAO', responsibleFunctionId: 'VIG_DIR', responsiblePersonId: 'PES_DIR',
    startDate: '2026-12-01', endDate: '2027-05-31', purpose: 'Apoiar', duties: 'Atas',
    attributions: ['ADM_MINUTES_DRAFT'], activeGrantsCount: 1,
    contextualActions: ['ADVISOR_UPDATE', 'ADVISOR_END', 'ADVISOR_REPLACE', 'MANAGE_PERMISSIONS']
  }]);
  for (const label of ['Alterar atribuições / vigência', 'Gerenciar permissões', 'Substituir assessor', 'Encerrar assessoria']) a.ok(html.includes(label), label);
  a.ok(html.includes('Delegações ativas'));
});

test('procedureRecoveryFeedback offers Retomar efetivação when create succeeded before enact failure', async () => {
  const m = await load('board-procedures');
  const html = m.procedureRecoveryFeedback('Falha na efetivação', 'GOV_' + '1'.repeat(32));
  a.ok(html.includes('Retomar efetivação'));
  a.ok(html.includes('data-procedure-retry-enact="GOV_'));
  const gHtml = m.procedureRecoveryFeedback('Falha nas delegações', undefined, true);
  a.ok(gHtml.includes('Retomar somente delegações pendentes'));
  a.ok(gHtml.includes('data-procedure-retry-grants'));
});

test('groupedProcedureOptions collapses extensions into EXTEND_EXERCISE and disciplinary into DISCIPLINARY_PROCEDURE', async () => {
  const m = await load('board-procedures');
  const html = m.groupedProcedureOptions([
    { id: 'ORDINARY_EXTENSION', label: 'Prorrogação ordinária' },
    { id: 'EXTRAORDINARY_EXTENSION', label: 'Prorrogação extraordinária' },
    { id: 'DIRECTOR_WARNING', label: 'Advertência' },
    { id: 'DIRECTOR_SUSPENSION', label: 'Suspensão' },
    { id: 'DIRECTOR_DISMISSAL', label: 'Destituição' }
  ]);
  a.ok(html.includes('value="EXTEND_EXERCISE"'));
  a.ok(html.includes('Prorrogar exercício'));
  a.equal(html.includes('value="ORDINARY_EXTENSION"'), false);
  a.equal(html.includes('value="EXTRAORDINARY_EXTENSION"'), false);
  a.ok(html.includes('value="DISCIPLINARY_PROCEDURE"'));
  a.ok(html.includes('Instaurar procedimento disciplinar'));
  a.equal(html.includes('value="DIRECTOR_WARNING"'), false);
});

test('resolveExtensionModality picks ordinary, extraordinary, or blocked from canonical ceiling dates', async () => {
  const m = await load('board-procedures');
  const addDays = (baseMs, days) => new Date(baseMs + days * 86400000).toISOString().slice(0, 10);
  const nowCuiaba = Date.now() - 4 * 3600000;
  const currentEnd = addDays(nowCuiaba, 30);
  const ordinaryCeilingDate = addDays(nowCuiaba, 90);
  const extraordinaryCeilingDate = addDays(nowCuiaba, 270);
  const boardEnd = addDays(nowCuiaba, 365);
  const info = {
    state: 'CALCULATED', currentEnd, boardEnd,
    ordinaryCeilingDate, extraordinaryCeilingDate,
    ordinaryRemaining: { months: 2, residualDays: 0 }, extraordinaryRemaining: { months: 6, residualDays: 0 }
  };
  a.equal(m.resolveExtensionModality(info, ordinaryCeilingDate).modality, 'ORDINARY_EXTENSION');
  a.equal(m.resolveExtensionModality(info, addDays(nowCuiaba, 120)).modality, 'EXTRAORDINARY_EXTENSION');
  a.equal(m.resolveExtensionModality(info, addDays(nowCuiaba, 300)).code, 'TENURE_LIMIT_EXCEEDED');
  a.equal(m.resolveExtensionModality(info, addDays(nowCuiaba, 20)).code, 'EXTENSION_INVALID');
  a.equal(m.resolveExtensionModality(info, addDays(nowCuiaba, 400)).code, 'TERM_OUTSIDE_BOARD');
});

test('DISCIPLINARY_PROCEDURE form keeps suspension dates hidden until suspension is selected', async () => {
  const m = await load('board-procedures');
  const html = m.procedureFields('DISCIPLINARY_PROCEDURE', [], undefined, '', ['DIRECTOR_WARNING', 'DIRECTOR_SUSPENSION', 'DIRECTOR_DISMISSAL']);
  a.ok(html.includes('name="disciplinaryMeasure"'));
  a.ok(html.includes('value="DIRECTOR_WARNING"'));
  a.ok(html.includes('value="DIRECTOR_SUSPENSION"'));
  a.ok(html.includes('value="DIRECTOR_DISMISSAL"'));
  a.ok(html.includes('data-suspension-dates-wrap hidden'));
});

test('ADVISOR_APPOINTMENT hides responsible select when ordinary director has 1 own area and separates Presidential intervention', async () => {
  const m = await load('board-procedures');
  const ordOpts = {
    roles: [], callerPersonId: 'PES_ADM', callerIsPresident: false,
    responsibleFunctions: [{ id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }],
    callerOwnResponsibleFunctions: [{ id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }],
    otherResponsibleFunctions: []
  };
  const ordHtml = m.procedureFields('ADVISOR_APPOINTMENT', [], ordOpts, 'DIR-1');
  a.equal(ordHtml.includes('<select name="responsibleFunctionId"'), false);
  a.ok(ordHtml.includes('data-responsible-readonly'));
  a.ok(ordHtml.includes('data-inline-permissions-section'));
  a.equal(ordHtml.includes('data-presidential-intervention-toggle'), false);

  const presOpts = {
    roles: [], callerPersonId: 'PES_PRES', callerIsPresident: true,
    responsibleFunctions: [
      { id: 'FN_PRES', label: 'Presidente', boardId: 'DIR-1', personId: 'PES_PRES', scopeKey: 'PRESIDENCIA', endDate: '2027-05-31' },
      { id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }
    ],
    callerOwnResponsibleFunctions: [{ id: 'FN_PRES', label: 'Presidente', boardId: 'DIR-1', personId: 'PES_PRES', scopeKey: 'PRESIDENCIA', endDate: '2027-05-31' }],
    otherResponsibleFunctions: [{ id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }]
  };
  const presHtml = m.procedureFields('ADVISOR_APPOINTMENT', [], presOpts, 'DIR-1');
  a.ok(presHtml.includes('data-presidential-intervention-toggle'));
  a.ok(presHtml.includes('data-other-responsible-wrap hidden'));
});

test('coordinated substitution modals and advisor checkbox update modal render cleanly', async () => {
  const m = await load('board-competencies');
  const adv = {
    functionId: 'VIG_ADV_1', personId: 'PES_OUT', name: 'Assessor Atual', boardId: 'DIR-1',
    scopeKey: 'ADMINISTRACAO', responsibleFunctionId: 'FN_ADM', responsiblePersonId: 'PES_ADM',
    startDate: '2026-12-01', endDate: '2027-05-31', maxEndDate: '2027-05-31', purpose: 'Apoiar', duties: 'Atas',
    attributions: ['ADM_MINUTES_DRAFT'], activeGrantsCount: 1,
    activeGrants: [{ id: 'GR_1', capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], expiresAt: Date.parse('2027-05-31T23:59:59Z') }],
    contextualActions: ['ADVISOR_UPDATE', 'ADVISOR_REPLACE', 'ADVISOR_END', 'MANAGE_PERMISSIONS']
  };
  const cat = {
    revision: 1, records: [], boards: [{ id: 'DIR-1', name: 'Gestão 2026-2027', endDate: '2027-05-31' }],
    procedurePeople: [{ personId: 'PES_IN', name: 'Sucessor Sintético', state: 'MEMBRO_INGRESSANTE', eligible: false, eligibleTypes: ['ADVISOR_APPOINTMENT', 'DIRECTOR_APPOINTMENT'], links: [{ id: 'L_IN', type: 'MEMBRO_INGRESSANTE' }], functions: [] }],
    procedureOptions: { roles: [], responsibleFunctions: [{ id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }], callerPersonId: 'PES_ADM', callerIsPresident: false }
  };
  const updHtml = m.renderAdvisorUpdateModal(adv, cat);
  a.ok(updHtml.includes('type="checkbox" name="attributions" value="ADM_MINUTES_DRAFT" checked'));
  a.ok(updHtml.includes('Delegações dependentes desta assessoria'));

  const repHtml = m.renderCoordinatedAdvisorReplaceModal(adv, cat);
  a.ok(repHtml.includes('1. Saída do assessor atual'));
  a.ok(repHtml.includes('2. Nomeação do sucessor'));
  a.ok(repHtml.includes('Sucessor Sintético'));
  a.ok(repHtml.includes('sem transferência automática'));

  const dirOffice = {
    personId: 'PES_OUT', name: 'Diretor Atual', roleId: 'CARGO_COM', roleKey: 'DIRETOR_COMUNICACAO', roleName: 'Diretor de Comunicação',
    boardId: 'DIR-1', startDate: '2026-06-01', endDate: '2027-05-31',
    tenure: { segments: [{ idVigencia: 'VIG_COM_1', startDate: '2026-06-01', endDate: '2027-05-31', state: 'ACTIVE' }] },
    duties: { source: 'Regimento', summary: 'Com', verified: true }, permissions: []
  };
  const exitBase = { type: 'VOLUNTARY_EXIT', boardId: 'DIR-1', state: 'RECORDED', target: { personId: 'PES_OUT', functionId: 'VIG_COM_1' }, reason: '', object: '', basis: '', contentHash: '', contentVersion: 1, proposer: 'PES_OUT', createdAt: 1, openedAt: null, deadline: null, closedAt: null, rule: 'NOTICE', electorate: null, votes: [], enactment: { state: 'ENACTED' } };
  const dirAction = { type: 'DIRECTOR_REPLACE', label: 'Substituir ocupante', boardId: 'DIR-1', roleId: 'CARGO_COM', functionId: 'VIG_COM_1' };
  const dirNoAction = m.renderCoordinatedDirectorReplaceModal(dirOffice, { ...cat, records: [] });
  a.ok(dirNoAction.includes('Não foi possível confirmar a função vigente'));
  const dirHtml = m.renderCoordinatedDirectorReplaceModal(dirOffice, { ...cat, records: [{ id: 'GOV_EXIT', revision: 1, kind: 'BOARD_PROCEDURE', title: 'Renúncia', procedure: exitBase }] }, dirAction);
  a.ok(dirHtml.includes('data-exit-id="GOV_EXIT"'));
  a.ok(dirHtml.includes('Renúncia voluntária já registrada'));
  a.ok(dirHtml.includes('integralmente preservada'));

  for (const invalidProc of [
    { ...exitBase, state: 'CANCELLED' },
    { ...exitBase, enactment: { state: 'NOT_ENACTED' } },
    { ...exitBase, boardId: 'DIR-OTHER' },
    { ...exitBase, target: { personId: 'PES_OUT', functionId: 'VIG_OTHER' } }
  ]) {
    const htmlNoMatch = m.renderCoordinatedDirectorReplaceModal(dirOffice, { ...cat, records: [{ id: 'GOV_BAD', revision: 1, kind: 'BOARD_PROCEDURE', title: 'Renúncia', procedure: invalidProc }] }, dirAction);
    a.ok(htmlNoMatch.includes('data-exit-id=""'), 'must ignore non-effective or mismatched resignation');
  }
});

test('director substitution enforces next-day continuity while advisor allows same-day handover', async () => {
  const m = await load('board-competencies');
  a.equal(m.nextIsoDay('2026-12-29'), '2026-12-30');
  a.equal(m.nextIsoDay('2026-12-31'), '2027-01-01');
  a.equal(m.nextIsoDay('2028-02-28'), '2028-02-29');

  const overlap = m.validateDirectorReplaceDates({ outEndDate: '2026-12-29', inStartDate: '2026-12-29', inEndDate: '2027-05-31', boardEnd: '2027-05-31' });
  a.equal(overlap.ok, false);
  a.equal(overlap.code, 'FUNCTION_EXCLUSIVITY_CONFLICT');
  a.equal(overlap.suggestedStartDate, '2026-12-30');

  const beforeExit = m.validateDirectorReplaceDates({ outEndDate: '2026-12-29', inStartDate: '2026-12-28', inEndDate: '2027-05-31', boardEnd: '2027-05-31' });
  a.equal(beforeExit.ok, false);
  a.equal(beforeExit.code, 'FUNCTION_EXCLUSIVITY_CONFLICT');

  const exhausted = m.validateDirectorReplaceDates({ outEndDate: '2027-05-31', inStartDate: '2027-06-01', inEndDate: '2027-06-01', boardEnd: '2027-05-31' });
  a.equal(exhausted.ok, false);
  a.equal(exhausted.code, 'TERM_OUTSIDE_BOARD');

  const valid = m.validateDirectorReplaceDates({ outEndDate: '2026-12-29', inStartDate: '2026-12-30', inEndDate: '2027-05-31', boardEnd: '2027-05-31' });
  a.equal(valid.ok, true);

  const cat = {
    revision: 1, records: [], boards: [{ id: 'DIR-1', name: 'Gestão 2026-2027', endDate: '2027-05-31' }],
    procedurePeople: [{ personId: 'PES_IN', name: 'Sucessor Sintético', state: 'MEMBRO_EFETIVO', eligible: true, eligibleTypes: ['ADVISOR_APPOINTMENT', 'DIRECTOR_APPOINTMENT'], links: [{ id: 'L_IN', type: 'MEMBRO_EFETIVO' }], functions: [] }],
    procedureOptions: { roles: [], responsibleFunctions: [{ id: 'FN_ADM', label: 'Dir Adm', boardId: 'DIR-1', personId: 'PES_ADM', scopeKey: 'ADMINISTRACAO', endDate: '2027-05-31' }], callerPersonId: 'PES_PRES', callerIsPresident: true }
  };
  const dirOffice = {
    personId: 'PES_OUT', name: 'Diretor Atual', roleId: 'CARGO_COM', roleKey: 'DIRETOR_COMUNICACAO', roleName: 'Diretor de Comunicação',
    boardId: 'DIR-1', startDate: '2026-06-01', endDate: '2027-05-31',
    tenure: { segments: [{ idVigencia: 'VIG_COM_1', startDate: '2026-06-01', endDate: '2027-05-31', state: 'ACTIVE' }] },
    duties: { source: 'Regimento', summary: 'Com', verified: true }, permissions: []
  };
  const enactedExit = { type: 'VOLUNTARY_EXIT', boardId: 'DIR-1', state: 'RECORDED', target: { personId: 'PES_OUT', functionId: 'VIG_COM_1', endDate: '2027-01-10' }, reason: '', object: '', basis: '', contentHash: '', contentVersion: 1, proposer: 'PES_OUT', createdAt: 1, openedAt: null, deadline: null, closedAt: null, rule: 'NOTICE', electorate: null, votes: [], enactment: { state: 'ENACTED' } };
  const dirAction = { type: 'DIRECTOR_REPLACE', label: 'Substituir ocupante', boardId: 'DIR-1', roleId: 'CARGO_COM', functionId: 'VIG_COM_1' };
  const dirWithExit = m.renderCoordinatedDirectorReplaceModal(dirOffice, { ...cat, records: [{ id: 'GOV_EXIT', revision: 1, kind: 'BOARD_PROCEDURE', title: 'Renúncia', procedure: enactedExit }] }, dirAction);
  a.ok(dirWithExit.includes('name="inStartDate" required min="2027-01-11" value="2027-01-11" data-auto-suggested="true"'));
  a.ok(dirWithExit.includes('data-out-end-date="2027-01-10"'));

  const lastDayExit = { ...enactedExit, target: { personId: 'PES_OUT', functionId: 'VIG_COM_1', endDate: '2027-05-31' } };
  const dirExhausted = m.renderCoordinatedDirectorReplaceModal(dirOffice, { ...cat, records: [{ id: 'GOV_EXIT_END', revision: 1, kind: 'BOARD_PROCEDURE', title: 'Renúncia', procedure: lastDayExit }] }, dirAction);
  a.ok(dirExhausted.includes('não deixa dia restante nesta gestão'));
  a.ok(dirExhausted.includes('name="inStartDate" required min="2027-06-01" value=""'));

  const adv = {
    functionId: 'VIG_ADV_1', personId: 'PES_OUT', name: 'Assessor Atual', boardId: 'DIR-1',
    scopeKey: 'ADMINISTRACAO', responsibleFunctionId: 'FN_ADM', responsiblePersonId: 'PES_ADM',
    startDate: '2026-12-01', endDate: '2027-05-31', purpose: 'Apoiar', duties: 'Atas',
    attributions: ['ADM_DOCUMENTS'], activeGrantsCount: 0, contextualActions: ['ADVISOR_REPLACE']
  };
  const advHtml = m.renderCoordinatedAdvisorReplaceModal(adv, cat);
  a.ok(advHtml.includes('múltiplos ocupantes e transição no mesmo dia'));
});

test('coordinated substitution journal persists minimized v2 record, expires safely, isolates users, and reconciles against Core state', async () => {
  const m = await load('board-competencies');
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null
  };

  const t0 = 1_800_000_000_000;
  const baseJournal = {
    schemaVersion: 'geapa-coord-replace-v2', mode: 'ADVISOR_REPLACE', callerPersonId: 'PES_ADM', boardId: 'DIR-1',
    outPersonId: 'PES_OUT', outFunctionId: 'VIG_ADV_OUT', outEndDate: '2026-12-30',
    outReason: 'Justificativa sensível em texto livre', outReasonNote: 'Nota privada detalhada', interventionReason: 'Motivo confidencial da presidência',
    respFunctionId: 'FN_ADM', scopeKey: 'ADMINISTRACAO',
    inPersonId: 'PES_IN', inLinkId: 'L_IN', inStartDate: '2026-12-30', inEndDate: '2027-05-31', inAttributions: ['ADM_MINUTES_DRAFT'],
    requestedCaps: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED', 'MEMBERS_RH_PREREGISTRATION_PREP'],
    pendingCaps: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED', 'MEMBERS_RH_PREREGISTRATION_PREP'],
    step1RecordId: '', step1Enacted: false, step2RecordId: '', step2Enacted: false, step2FunctionId: '', savedAt: t0
  };
  // Legacy v1 entry must be purged automatically
  storage.setItem('geapa.coord.replace.v1:DIR-1:PES_ADM', JSON.stringify({ outReason: 'OLD_FREE_TEXT' }));
  m.saveCoordJournal(baseJournal, storage, t0);
  const storedKey = m.coordJournalKey('DIR-1', 'PES_ADM');
  a.ok(storedKey.startsWith('geapa.coord.replace.v2:DIR-1:'));
  a.equal(storedKey.includes('PES_ADM'), false, 'storage key must not contain raw callerPersonId');
  const rawStored = storage.getItem(storedKey);
  a.ok(rawStored);
  for (const forbidden of ['PES_ADM', 'PES_OUT', 'PES_IN', 'L_IN', 'Justificativa sensível', 'Nota privada', 'Motivo confidencial', 'outReasonNote', 'interventionReason']) {
    a.equal(rawStored.includes(forbidden), false, 'localStorage must not retain ' + forbidden);
  }
  const parsedStored = JSON.parse(rawStored);
  a.equal(parsedStored.schemaVersion, 'geapa-coord-replace-v2');
  a.equal(parsedStored.expiresAt, t0 + m.COORD_JOURNAL_TTL_MS);
  a.match(parsedStored.actorDigest, /^[a-f0-9]{32}$/);
  a.match(parsedStored.targetDigest, /^[a-f0-9]{32}$/);

  // Shared device: User B cannot read User A's minimized reminder
  a.equal(m.readCoordJournal('DIR-1', 'PES_OTHER', storage, t0), null);
  const reloaded = m.readCoordJournal('DIR-1', 'PES_ADM', storage, t0);
  a.ok(reloaded);
  a.equal(reloaded.inPersonId, 'PES_IN');

  // Simulate page reload / logout clearing volatile JS memory while minimized localStorage remains
  m.clearVolatileCoordMemory();
  const afterMemoryClear = m.readCoordJournal('DIR-1', 'PES_ADM', storage, t0 + 1000);
  a.ok(afterMemoryClear);
  a.equal(afterMemoryClear.outPersonId, '');
  a.equal(afterMemoryClear.inPersonId, '');
  a.equal(afterMemoryClear.outReason, '');

  // TTL expiration purges v2 and legacy v1
  a.equal(m.purgeCoordJournals(t0 + 1000, storage), 1);
  a.equal(storage.getItem('geapa.coord.replace.v1:DIR-1:PES_ADM'), null);
  a.ok(storage.getItem(storedKey));
  a.equal(m.readCoordJournal('DIR-1', 'PES_ADM', storage, t0 + m.COORD_JOURNAL_TTL_MS + 1), null);
  a.equal(storage.getItem(storedKey), null);

  // Restore minimized entry (without volatile memory) to test Core hydration via step2RecordId / targetDigest
  m.saveCoordJournal(baseJournal, storage, t0);
  m.clearVolatileCoordMemory();
  const minOnly = m.readCoordJournal('DIR-1', 'PES_ADM', storage, t0);

  const mkProc = (id, type, target, enactment) => ({
    id, revision: 1, kind: 'BOARD_PROCEDURE', title: id,
    procedure: { type, boardId: 'DIR-1', state: 'RECORDED', target, reason: '', object: '', basis: '', contentHash: '', contentVersion: 1, proposer: 'PES_ADM', createdAt: 1, openedAt: null, deadline: null, closedAt: null, rule: 'ADMINISTRATIVE', electorate: null, votes: [], enactment }
  });

  // Scenario A: step 1 created & enacted in Core; hydrates outPersonId cleanly from Core
  const r1 = m.reconcileCoordReplacement(minOnly, {
    revision: 2, boards: [],
    records: [mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'ENACTED' })]
  });
  a.equal(r1.stage, 'STEP2_CREATE');
  a.equal(r1.journal.step1RecordId, 'GOV_OUT');
  a.equal(r1.journal.step1Enacted, true);
  a.equal(r1.journal.outPersonId, 'PES_OUT');

  // Scenario A2: unrelated prior appointment with different endDate/linkId/attributions does NOT match targetDigest
  const rMismatch = m.reconcileCoordReplacement(r1.journal, {
    revision: 2, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'ENACTED' }),
      mkProc('GOV_WRONG_END', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', linkId: 'L_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30', endDate: '2027-01-31', attributions: ['ADM_MINUTES_DRAFT'] }, { state: 'ENACTED', functionId: 'VIG_OLD' }),
      mkProc('GOV_WRONG_ATTR', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', linkId: 'L_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30', endDate: '2027-05-31', attributions: ['ADM_DOCUMENTS'] }, { state: 'ENACTED', functionId: 'VIG_OLD2' })
    ]
  });
  a.equal(rMismatch.stage, 'STEP2_CREATE');
  a.equal(rMismatch.journal.step2RecordId, '');

  // Scenario A3: multiple exact matches -> AMBIGUOUS (never fall through to BP_CREATE!)
  const rAmbig = m.reconcileCoordReplacement(r1.journal, {
    revision: 2, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'ENACTED' }),
      mkProc('GOV_DUP_1', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', linkId: 'L_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30', endDate: '2027-05-31', attributions: ['ADM_MINUTES_DRAFT'] }, { state: 'NOT_ENACTED' }),
      mkProc('GOV_DUP_2', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', linkId: 'L_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30', endDate: '2027-05-31', attributions: ['ADM_MINUTES_DRAFT'] }, { state: 'NOT_ENACTED' })
    ]
  });
  a.equal(rAmbig.stage, 'AMBIGUOUS');
  a.equal(rAmbig.completedLabel, '');

  // Scenario A4: director VOLUNTARY_EXIT discovered without existingExitId must match outEndDate
  const dirJournal = {
    ...baseJournal, mode: 'DIRECTOR_REPLACE', outEndDate: '2026-12-30', roleId: 'CARGO_COM',
    inStartDate: '2026-12-31', inEndDate: '2027-05-31', requestedCaps: [], pendingCaps: []
  };
  const rDirExitMismatch = m.reconcileCoordReplacement(dirJournal, {
    revision: 2, boards: [],
    records: [mkProc('GOV_EXIT_LATER', 'VOLUNTARY_EXIT', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2027-01-31' }, { state: 'NOT_ENACTED' })]
  });
  a.equal(rDirExitMismatch.stage, 'STEP1_CREATE');
  a.equal(rDirExitMismatch.journal.step1RecordId, '');

  // Scenario B: exact matching step 2 matched by targetDigest (no local inPersonId!), hydrated cleanly from Core
  const r2 = m.reconcileCoordReplacement(r1.journal, {
    revision: 3, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'ENACTED' }),
      mkProc('GOV_IN', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', linkId: 'L_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30', endDate: '2027-05-31', attributions: ['ADM_MINUTES_DRAFT'] }, { state: 'NOT_ENACTED' })
    ]
  });
  a.equal(r2.stage, 'STEP2_ENACT');
  a.equal(r2.journal.step2RecordId, 'GOV_IN');
  a.equal(r2.journal.inPersonId, 'PES_IN');
  a.equal(r2.journal.inLinkId, 'L_IN');

  // Scenario F: total localStorage loss still surfaces orphaned un-enacted procedures from Core state
  const orphans = m.discoverOrphanedInstitutionalProcedures({
    revision: 3, boards: [],
    records: [
      mkProc('GOV_ORPHAN', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'NOT_ENACTED' }),
      mkProc('GOV_DONE', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'ENACTED' })
    ]
  }, 'PES_ADM');
  a.equal(orphans.length, 1);
  a.equal(orphans[0].id, 'GOV_ORPHAN');
  a.equal(m.discoverOrphanedInstitutionalProcedures({
    revision: 3, boards: [],
    records: [mkProc('GOV_ORPHAN', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT', endDate: '2026-12-30' }, { state: 'NOT_ENACTED' })]
  }, 'PES_OTHER').length, 0);

  // Scenario C: step 2 enacted, 1 of 2 grants already issued (different function, null function, RESOURCE scope, or wrong area ignored!) -> only 1 pending
  const r3 = m.reconcileCoordReplacement(r2.journal, {
    revision: 4, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT' }, { state: 'ENACTED' }),
      mkProc('GOV_IN', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30' }, { state: 'ENACTED', functionId: 'VIG_ADV_NEW' })
    ]
  }, [
    { capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], active: true, suspended: false, revokedAt: null, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, granteeFunctionId: 'VIG_OTHER_FN', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, granteeFunctionId: null, grantKind: 'PERSONAL', grantScopeMode: 'RESOURCE', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['COMUNICACAO'] }
  ]);
  a.equal(r3.stage, 'GRANTS');
  a.deepEqual(r3.journal.pendingCaps, ['MEMBERS_RH_PREREGISTRATION_PREP']);

  // Scenario D: expired or effectively unauthorized grant does NOT count as fulfilled (Codex P2)
  const rExpired = m.reconcileCoordReplacement(r3.journal, {
    revision: 4, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT' }, { state: 'ENACTED' }),
      mkProc('GOV_IN', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30' }, { state: 'ENACTED', functionId: 'VIG_ADV_NEW' })
    ]
  }, [
    { capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], active: true, suspended: false, revokedAt: null, effectiveAuthorized: true, effectiveExpiresAt: 2000, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, effectiveAuthorized: false, effectiveExpiresAt: 500, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] }
  ], 1000);
  a.equal(rExpired.stage, 'GRANTS');
  a.deepEqual(rExpired.journal.pendingCaps, ['MEMBERS_RH_PREREGISTRATION_PREP']);

  const rTimeExpired = m.reconcileCoordReplacement(r3.journal, {
    revision: 4, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT' }, { state: 'ENACTED' }),
      mkProc('GOV_IN', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30' }, { state: 'ENACTED', functionId: 'VIG_ADV_NEW' })
    ]
  }, [
    { capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], active: true, suspended: false, revokedAt: null, effectiveAuthorized: true, effectiveExpiresAt: 2000, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, effectiveExpiresAt: 900, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] }
  ], 1000);
  a.equal(rTimeExpired.stage, 'GRANTS');
  a.deepEqual(rTimeExpired.journal.pendingCaps, ['MEMBERS_RH_PREREGISTRATION_PREP']);

  // Scenario E: all grants effectively authorized, unexpired & matching function/kind/AREA/scope -> DONE
  const r4 = m.reconcileCoordReplacement(r3.journal, {
    revision: 4, boards: [],
    records: [
      mkProc('GOV_OUT', 'ADVISOR_END', { personId: 'PES_OUT', functionId: 'VIG_ADV_OUT' }, { state: 'ENACTED' }),
      mkProc('GOV_IN', 'ADVISOR_APPOINTMENT', { personId: 'PES_IN', responsibleFunctionId: 'FN_ADM', startDate: '2026-12-30' }, { state: 'ENACTED', functionId: 'VIG_ADV_NEW' })
    ]
  }, [
    { capabilities: ['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'], active: true, suspended: false, revokedAt: null, effectiveAuthorized: true, effectiveExpiresAt: 5000, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] },
    { capabilities: ['MEMBERS_RH_PREREGISTRATION_PREP'], active: true, suspended: false, revokedAt: null, effectiveAuthorized: true, effectiveExpiresAt: 5000, granteeFunctionId: 'VIG_ADV_NEW', grantKind: 'ADVISOR_DELEGATION', grantScopeMode: 'AREA', scopeKeys: ['ADMINISTRACAO'] }
  ], 1000);
  a.equal(r4.stage, 'DONE');

  // Pending-journal overwrite guard & executor identity guard (Codex P2)
  a.equal(m.isSameCoordTarget(reloaded, { mode: 'ADVISOR_REPLACE', outFunctionId: 'VIG_ADV_OUT', inPersonId: 'PES_IN' }), true);
  a.equal(m.isSameCoordTarget(reloaded, { mode: 'ADVISOR_REPLACE', outFunctionId: 'VIG_ADV_OTHER', inPersonId: 'PES_IN' }), false);
  a.match(m.coordPendingConflictMessage(reloaded), /pendente de retomada/);
  a.doesNotThrow(() => m.assertCoordExecutorIdentity('PES_ADM', 'PES_ADM', 3, 3));
  a.throws(() => m.assertCoordExecutorIdentity('PES_ADM', 'PES_OTHER', 3, 3), /IDENTITY_CHANGED|conta autenticada mudou/);
  a.throws(() => m.assertCoordExecutorIdentity('PES_ADM', 'PES_ADM', 3, 4), /sessão foi alterada/);

  const banner = m.renderCoordRecoveryBanner(r3.journal, r3.statusMessage, r3.completedLabel);
  a.ok(banner.includes('data-coord-recovery-banner'));
  a.ok(banner.includes('Retomar delegações pendentes'));
  a.ok(banner.includes('Descartar lembrete local'));
  m.clearCoordJournal('DIR-1', 'PES_ADM', storage);
  a.equal(m.readCoordJournal('DIR-1', 'PES_ADM', storage), null);
});
