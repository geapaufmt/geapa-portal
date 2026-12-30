'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const load = (n) => import(pathToFileURL(path.resolve(__dirname, '../dist/dev/assets/act-ui/' + n + '.mjs')));

test('DIRECTOR_REPLACE strictly resolves authorized action functionId, never segments[0] or person-only match', async () => {
  const m = await load('board-competencies');
  const office = {
    personId: 'PES_DUP',
    name: 'Titular Acumulado',
    roleId: 'CARGO_COM',
    roleKey: 'DIRETOR_COMUNICACAO',
    currentFunctionId: 'VIG-LEG-DIRETORIA-10_SD_2026_2',
    boardId: '2026-2027',
    startDate: '2026-05-19',
    endDate: '2027-05-18',
    tenure: {
      id: 'VIG-LEG-DIRETORIA-10_SD_2026_1',
      roleKey: 'DIRETOR_COMUNICACAO',
      group: 'DIRETORIA',
      idDiretoria: '2026-2027',
      boardName: '3ª Diretoria',
      boardStartDate: '2026-05-19',
      boardEndDate: '2027-05-18',
      startDate: '2026-05-19',
      endDate: '2027-05-18',
      status: 'CURRENT',
      segments: [
        { idVigencia: 'VIG-LEG-DIRETORIA-10_SD_2026_1', idTermo: 'SD_2026_1', startDate: '2026-05-19', endDate: '2026-11-18', status: 'ENDED' },
        { idVigencia: 'VIG-LEG-DIRETORIA-10_SD_2026_2', idTermo: 'SD_2026_2', startDate: '2026-11-19', endDate: '2027-05-18', status: 'CURRENT' }
      ]
    },
    procedureActions: [{ type: 'DIRECTOR_REPLACE', label: 'Substituir ocupante', boardId: '2026-2027', personId: 'PES_DUP', roleId: 'CARGO_COM', functionId: 'VIG-LEG-DIRETORIA-10_SD_2026_2' }],
    duties: { source: 'Regimento', summary: 'Comunicação', verified: true },
    permissions: []
  };
  const otherOffice = {
    ...office,
    roleId: 'CARGO_TEMP',
    roleKey: 'DIRETOR_TEMPORARIO',
    currentFunctionId: 'VIG_TEMP_1',
    procedureActions: [{ type: 'DIRECTOR_REPLACE', label: 'Substituir ocupante', boardId: '2026-2027', personId: 'PES_DUP', roleId: 'CARGO_TEMP', functionId: 'VIG_TEMP_1' }]
  };

  // Multi-office disambiguation by exact item index, role, board, person and functionId
  const found = m.findOfficeProcedureAction([office, otherOffice], {
    officeItemIdx: '1', officeProcedure: '0', officePerson: 'PES_DUP', officeBoard: '2026-2027', officeRole: 'CARGO_TEMP', officeFn: 'VIG_TEMP_1'
  });
  a.ok(found);
  a.equal(found.office.roleId, 'CARGO_TEMP');
  a.equal(found.action.functionId, 'VIG_TEMP_1');

  // Mismatched role/fn must return null (fail-closed)
  a.equal(m.findOfficeProcedureAction([office, otherOffice], {
    officeItemIdx: '0', officeProcedure: '0', officePerson: 'PES_DUP', officeBoard: '2026-2027', officeRole: 'CARGO_TEMP', officeFn: 'VIG_TEMP_1'
  }), null);

  // resolveDirectorReplaceAction rejects expired, missing functionId, and stale functionId
  const validUntil = Date.now() + 60000;
  const okRes = m.resolveDirectorReplaceAction(office, office.procedureActions[0], validUntil);
  a.equal(okRes.ok, true);
  a.equal(okRes.functionId, 'VIG-LEG-DIRETORIA-10_SD_2026_2');
  a.equal(m.resolveDirectorReplaceAction(office, { ...office.procedureActions[0], functionId: '' }, validUntil).code, 'FUNCTION_ID_MISSING');
  a.equal(m.resolveDirectorReplaceAction(office, { ...office.procedureActions[0], functionId: 'VIG-LEG-DIRETORIA-10_SD_2026_1' }, validUntil).code, 'FUNCTION_STALE');
  a.equal(m.resolveDirectorReplaceAction(office, office.procedureActions[0], Date.now() - 1000).code, 'CONTEXT_EXPIRED');

  // Modal MUST bind data-out-fn to action.functionId (sem 2), NEVER segments[0] (sem 1)
  const html = m.renderCoordinatedDirectorReplaceModal(office, { revision: 1, records: [], boards: [{ id: '2026-2027', name: '3ª Diretoria', startDate: '2026-05-19', endDate: '2027-05-18' }], procedurePeople: [] }, office.procedureActions[0]);
  a.ok(html.includes('data-out-fn="VIG-LEG-DIRETORIA-10_SD_2026_2"'));
  a.ok(!html.includes('data-out-fn="VIG-LEG-DIRETORIA-10_SD_2026_1"'));

  // Missing action functionId must render fail-closed alert instead of falling back to segments[0]
  const failHtml = m.renderCoordinatedDirectorReplaceModal(office, { revision: 1, records: [], boards: [], procedurePeople: [] }, { type: 'DIRECTOR_REPLACE', label: 'Substituir', boardId: '2026-2027', personId: 'PES_DUP' });
  a.ok(failHtml.includes('role="alert"'));
  a.ok(!failHtml.includes('data-out-fn='));
});

test('boardHistoryDetail renders 5 canonical sections, distinguishes 31/05 regimental vs 18/05 and 01/03 individual, and hides technical IDs', async () => {
  const m = await load('board-history');
  const board2 = {
    id: '2025-2026', name: '2ª Diretoria', startDate: '2025-05-19', endDate: '2026-05-18', revision: 1, status: 'ENDED',
    slogan: null, presidents: ['Titular P1'], directors: 5, advisors: 1, directorExercises: 5, advisorExercises: 1, totalExercises: 6,
    regimentoTransition: null,
    compositionChanges: [{ date: '2025-09-04', kind: 'ENTRY', label: 'Entrada no exercício', roleName: 'Assessoria de Comunicação', roleKey: 'ASSESSOR_COMUNICACAO_1', group: 'ASSESSORIA', scopeKey: 'COMUNICACAO', personName: 'Titular A1', source: 'RECORD_DATE' }],
    functions: [],
    occupations: [
      { occupationId: 'OCC_P', explicit: false, personId: 'P1', name: 'Titular P1', roleId: 'PRESIDENTE', roleName: 'Presidente', roleKey: 'PRESIDENTE', group: 'DIRETORIA', scopeKey: 'PRESIDENCIA', startDate: '2025-05-19', endDate: '2026-05-18', endKind: 'REALIZED', duration: { months: 12, residualDays: 0, totalDays: 365 }, segments: [{ functionId: 'VIG-LEG-DIRETORIA-1_SD_2025_1', termId: 'SD_2025_1', personId: 'P1', name: 'Titular P1', linkId: 'LNK-1', roleId: 'PRESIDENTE', roleName: 'Presidente', roleKey: 'PRESIDENTE', group: 'DIRETORIA', startDate: '2025-05-19', endDate: '2025-11-18', revision: 1 }] },
      { occupationId: 'OCC_A', explicit: false, personId: 'A1', name: 'Titular A1', roleId: 'ASSESSOR_COMUNICACAO_1', roleName: 'Assessoria de Comunicação', roleKey: 'ASSESSOR_COMUNICACAO_1', group: 'ASSESSORIA', scopeKey: 'COMUNICACAO', startDate: '2025-09-04', endDate: '2026-05-18', endKind: 'REALIZED', duration: { months: 8, residualDays: 15, totalDays: 257 }, segments: [] }
    ],
    terms: [{ associationId: 'R1', id: 'SD_2025_1', name: 'SD_2025_1', startDate: '2025-05-19', endDate: '2025-11-18' }],
    documents: [], issues: ['Enriquecimento documental ainda não vinculado à gestão canônica.']
  };
  const html2 = m.boardHistoryDetail(board2);
  for (const heading of ['Informações gerais', 'Diretoria', 'Assessorias', 'Alterações da composição', 'Documentos da gestão']) {
    a.ok(html2.includes(heading), heading);
  }
  a.ok(html2.includes('12 meses (365 dias)'));
  a.ok(html2.includes('Comunicação'));
  a.ok(html2.includes('Não há documentos institucionais vinculados a esta gestão.'));
  a.ok(!html2.includes('VIG-LEG-DIRETORIA-1_SD_2025_1'));
  a.ok(!html2.includes('LNK-1'));
  a.ok(!html2.includes('SD_2025_1'));
  a.ok(!html2.includes('Semestres internos'));
  a.ok(!html2.includes('Observações documentais'));

  const board3 = {
    ...board2, id: '2026-2027', name: '3ª Diretoria', startDate: '2026-05-19', endDate: '2027-05-18', status: 'CURRENT',
    regimentoTransition: { applicable: true, applied: false, documentedBoardEndDate: '2027-05-18', regimentalEndDate: '2027-05-31', verificationDate: '2027-05-18', transitionalWindowStart: '2027-05-19', transitionalWindowEnd: '2027-05-31', transitionalDays: 13, countTransitionalDaysInLimit: false },
    occupations: [
      { occupationId: 'O1', explicit: false, personId: 'P1', name: 'Dir Prevista', roleKey: 'DIRETOR_COMUNICACAO', roleName: 'Diretoria de Comunicação', group: 'DIRETORIA', scopeKey: 'COMUNICACAO', startDate: '2026-05-19', endDate: '2027-05-18', endKind: 'PLANNED', transition: { eligibleByDate: true, applied: false, verificationDate: '2027-05-18', regimentalEndDate: '2027-05-31' }, segments: [] },
      { occupationId: 'O2', explicit: true, personId: 'P2', name: 'Dir 01-03', roleKey: 'DIRETOR_ADMINISTRATIVO', roleName: 'Diretoria Administrativa', group: 'DIRETORIA', scopeKey: 'ADMINISTRACAO', startDate: '2026-09-10', endDate: '2027-03-01', endKind: 'PLANNED', transition: null, segments: [] }
    ]
  };
  const html3 = m.boardHistoryDetail(board3);
  a.ok(html3.includes('Período regimental'));
  a.ok(html3.includes('31/05/2027'));
  a.ok(html3.includes('Término documental registrado'));
  a.ok(html3.includes('18/05/2027'));
  a.ok(html3.includes('01/03/2027'));
  a.equal((html3.match(/geapa-transition-note/g) || []).length, 2);
  const idx01 = html3.indexOf('Dir 01-03');
  const idxPrev = html3.indexOf('Dir Prevista');
  a.ok(!html3.slice(idx01, idxPrev > idx01 ? idxPrev : undefined).includes('condicionada à verificação de exercício regular'));

  // After transition is applied, pending notice must disappear
  const html3Applied = m.boardHistoryDetail({
    ...board3, endDate: '2027-05-31',
    regimentoTransition: { ...board3.regimentoTransition, applied: true, documentedBoardEndDate: '2027-05-31' },
    occupations: [{ ...board3.occupations[0], endDate: '2027-05-31', transition: { eligibleByDate: true, applied: true, verificationDate: '2027-05-18', regimentalEndDate: '2027-05-31', transitionalDays: 13 } }]
  });
  a.ok(!html3Applied.includes('condicionada à verificação de exercício regular'));
  a.ok(html3Applied.includes('Transição regimental aplicada'));

  // Planned / future exercise cards must preserve Exercício previsto status instead of Em exercício
  const htmlPlanned = m.boardHistoryDetail({
    ...board2, status: 'PLANNED', regimentoTransition: null,
    occupations: [{ ...board2.occupations[0], status: 'FUTURE', endKind: 'PLANNED', endDateReal: null }]
  });
  a.ok(htmlPlanned.includes('Exercício previsto'));
  a.ok(!htmlPlanned.includes('Em exercício'));
});

test('boardProcedureSummary renders 5 distinct balance indicators, post-transition 378d, proper inflection and no redundant empty lines', async () => {
  const m = await load('board-competencies');
  const html = m.boardProcedureSummary({
    balance: {
      state: 'CALCULATED', unit: 'MONTHS', asOf: '2026-12-30',
      accrued: { months: 7, residualDays: 12, totalDays: 226 },
      remainingOrdinaryAccrued: { months: 10, residualDays: 19 },
      committed: { months: 12, residualDays: 0, totalDays: 365 },
      ordinaryRemaining: { months: 6, residualDays: 0 },
      extraordinaryRemaining: { months: 6, residualDays: 0 },
      transitionalDays: 0,
      notice: 'Saldo não constitui autorização.'
    },
    pending: [], latest: null
  }, true);
  a.ok(html.includes('Tempo computado até 30/12/2026'));
  a.ok(html.includes('7 meses e 12 dias'));
  a.ok(html.includes('Saldo ordinário nesta data'));
  a.ok(html.includes('10 meses e 19 dias'));
  a.ok(html.includes('Tempo comprometido'));
  a.ok(html.includes('12 meses'));
  a.ok(html.includes('Saldo ordinário após vigências'));
  a.ok(html.includes('6 meses'));
  a.ok(html.includes('Saldo extraordinário (sujeito a deliberação)'));
  a.ok(!html.includes('mês(es)'));
  a.ok(!html.includes('dia(s)'));
  a.ok(!html.includes('0 procedimento'));
  a.ok(!html.includes('Nenhum procedimento informado nesta consulta.'));
  a.ok(html.includes('Nenhum procedimento pendente ou registrado para esta função.'));

  const cardHtml = m.boardProcedureSummary({
    balance: { state: 'CALCULATED', unit: 'MONTHS', asOf: '2026-12-30', ordinaryRemaining: { months: 1, residualDays: 1 } },
    pending: [], latest: null
  }, false);
  a.ok(cardHtml.includes('1 mês e 1 dia'));
  a.ok(!cardHtml.includes('Nenhum procedimento'));

  const postTransHtml = m.boardProcedureSummary({
    balance: {
      state: 'CALCULATED', unit: 'MONTHS', asOf: '2027-05-31',
      accrued: { months: 12, residualDays: 0, totalDays: 365 },
      remainingOrdinaryAccrued: { months: 6, residualDays: 0 },
      committed: { months: 12, residualDays: 0, totalDays: 365 },
      ordinaryRemaining: { months: 6, residualDays: 0 },
      extraordinaryRemaining: { months: 6, residualDays: 0 },
      transitionalDays: 13,
      historical: { months: 12, residualDays: 13, totalDays: 378 },
      notice: 'Saldo não constitui autorização.'
    },
    pending: [], latest: null
  }, true);
  a.ok(postTransHtml.includes('13 dias transitórios sem consumo de limite'));
  a.ok(postTransHtml.includes('378 dias'));
  a.ok(postTransHtml.includes('12 meses'));

  const pendingHtml = m.boardProcedureSummary({
    balance: { state: 'PENDING_EVIDENCE', unit: 'MONTHS', reason: 'Evidência ausente.' },
    pending: [], latest: null
  }, true);
  a.ok(pendingHtml.includes('Evidência ausente.'));
  a.ok(!pendingHtml.includes('0 meses'));
});

test('temporal states in Cuiaba distinguish future appointment, active, active with defined end, and ended', async () => {
  const ten = await load('institutional-tenure');
  const bh = await load('board-history');
  const bc = await load('board-competencies');

  // Scheduled future exit (2027-01-15)
  const scheduled = { startDate: '2026-06-01', endDate: '2027-01-15', endDateReal: '2027-01-15', endKind: 'SCHEDULED', status: 'CURRENT' };
  const sBefore = ten.resolveTenureTemporalState(scheduled, '2026-12-30T12:00:00-04:00');
  a.equal(sBefore.state, 'CURRENT_ENDING');
  a.equal(sBefore.badgeLabel, 'Em exercício · término definido');
  a.equal(sBefore.endLabel, 'Término definido');

  // Last inclusive day (2027-01-15 23:59 Cuiabá = 2027-01-16T03:59Z) -> still active with defined end!
  const sLast = ten.resolveTenureTemporalState(scheduled, '2027-01-16T03:59:00Z');
  a.equal(sLast.state, 'CURRENT_ENDING');
  a.equal(sLast.badgeLabel, 'Em exercício · término definido');

  // Next day (2027-01-16 00:00 Cuiabá = 2027-01-16T04:00Z) -> ended!
  const sAfter = ten.resolveTenureTemporalState(scheduled, '2027-01-16T04:00:00Z');
  a.equal(sAfter.state, 'ENDED');
  a.equal(sAfter.badgeLabel, 'Encerrado');
  a.equal(sAfter.endLabel, 'Término realizado');

  // Future appointment
  const fut = { startDate: '2027-02-01', endDate: '2027-05-18', endDateReal: null, endKind: 'PLANNED', status: 'FUTURE' };
  const sFut = ten.resolveTenureTemporalState(fut, '2026-12-30T12:00:00-04:00');
  a.equal(sFut.state, 'FUTURE');
  a.equal(sFut.badgeLabel, 'Exercício previsto');
  a.equal(sFut.endLabel, 'Término previsto');

  // Render in boardHistoryDetail & board-competencies card
  const detailHtml = bh.boardHistoryDetail({
    id: '2026-2027', name: '3ª Diretoria', startDate: '2026-05-19', endDate: '2027-05-18', revision: 1, status: 'CURRENT',
    slogan: null, presidents: [], directors: 2, advisors: 0, functions: [], terms: [], documents: [], issues: [], asOf: '2026-12-30T12:00:00-04:00',
    occupations: [
      { occupationId: 'O1', explicit: true, personId: 'P1', name: 'Saída Futura', roleKey: 'DIRETOR_COMUNICACAO', roleName: 'Diretoria de Comunicação', group: 'DIRETORIA', ...scheduled, segments: [] },
      { occupationId: 'O2', explicit: true, personId: 'P2', name: 'Nomeação Futura', roleKey: 'DIRETOR_EXTENSAO', roleName: 'Diretoria de Extensão', group: 'DIRETORIA', ...fut, segments: [] }
    ],
    compositionChanges: [
      { date: '2026-11-18', enactedDate: '2026-11-18', effectiveDate: '2027-03-01', resultingPeriod: { startDate: '2026-09-10', endDate: '2027-03-01' }, kind: 'EXTRAORDINARY_EXTENSION', label: 'Prorrogação extraordinária', roleName: 'Diretoria Administrativa', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', personName: 'Titular P5', source: 'PROCEDURE' },
      { date: '2026-12-30', enactedDate: '2026-12-30', effectiveDate: '2027-01-15', resultingPeriod: { startDate: '2026-06-01', endDate: '2027-01-15' }, kind: 'VOLUNTARY_EXIT', label: 'Saída voluntária', roleName: 'Diretoria de Comunicação', roleKey: 'DIRETOR_COMUNICACAO', group: 'DIRETORIA', personName: 'Saída Futura', source: 'PROCEDURE' }
    ]
  });
  a.ok(detailHtml.includes('Em exercício · término definido'));
  a.ok(detailHtml.includes('Término definido'));
  a.ok(detailHtml.includes('Exercício previsto'));
  a.ok(detailHtml.includes('Efetivado em 18/11/2026 · Vigência resultante: 10/09/2026 a 01/03/2027'));
  a.ok(detailHtml.includes('Efetivado em 30/12/2026 · Término definido para 15/01/2027'));

  const cardsHtml = bh.boardHistoryCards({ schemaVersion: 'board-history-v1', validUntil: Date.now() + 60000, notice: 'Nota.', records: [{ id: 'B1', name: 'Gestão 1', startDate: '2025-05-19', endDate: '2026-05-18', revision: 1, status: 'ENDED', slogan: null, presidents: [], directors: 1, advisors: 0, functions: [], terms: [], documents: [], issues: [] }] });
  a.ok(cardsHtml.includes('1 gestão'));
  a.ok(!cardsHtml.includes('gestão(ões)'));

  const compHtml = bc.renderBoardCompetencies({
    schemaVersion: 'board-competencies-v1', asOf: '2026-12-30T16:00:00Z', validUntil: Date.now() + 60000, notice: 'Nota.',
    items: [{ personId: 'P1', name: 'Saída Futura', roleKey: 'DIRETOR_COMUNICACAO', boardId: '2026-2027', startDate: '2026-06-01', endDate: '2027-01-15', endKind: 'SCHEDULED', tenure: { boardName: '3ª Diretoria', endDateReal: '2027-01-15', segments: [] }, duties: { source: 'Regimento', summary: 'Com', verified: true }, permissions: [] }]
  });
  a.ok(compHtml.includes('Em exercício · término definido'));
  a.ok(compHtml.includes('Término definido'));
  a.ok(compHtml.includes('3ª Diretoria'));
  a.ok(!compHtml.includes('>2026-2027<'));
  const detailCompHtml = bc.renderBoardOfficeDetail({
    schemaVersion: 'board-competencies-v1', asOf: '2026-12-30T16:00:00Z', validUntil: Date.now() + 60000, notice: 'Nota.',
    items: [{ personId: 'P1', name: 'Saída Futura', roleKey: 'DIRETOR_COMUNICACAO', boardId: '2026-2027', startDate: '2026-06-01', endDate: '2027-01-15', endKind: 'SCHEDULED', tenure: { boardName: '3ª Diretoria', endDateReal: '2027-01-15', segments: [] }, duties: { source: 'Regimento', summary: 'Com', verified: true }, permissions: [] }]
  }, 5);
  a.ok(detailCompHtml.includes('3ª Diretoria'));
  a.ok(!detailCompHtml.includes('>2026-2027<'));
});
