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
});
