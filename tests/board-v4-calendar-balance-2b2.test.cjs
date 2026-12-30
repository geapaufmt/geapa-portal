'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

test('2B.2 Portal: safe-member-function-v14 (idTermo: null), mixed tenureSegments, and calendar balance summary (unit: MONTHS)', async () => {
  const servicesDtos = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-command/m12-dtos.mjs')).href);
  const sessionDtos = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-command/dtos.mjs')).href);
  const tenureMod = await import(pathToFileURL(path.join(root, 'build/typescript/institutional-tenure.mjs')).href);
  const boardMod = await import(pathToFileURL(path.join(root, 'build/typescript/board-competencies.mjs')).href);

  const v14 = {
    schemaVersion: 'safe-member-function-v14',
    idPessoa: 'PES-000002',
    idVigencia: 'VIG_TR_2027',
    roleKey: 'DIRETOR_ADMINISTRATIVO',
    group: 'DIRETORIA',
    scopeKey: 'ADMINISTRACAO',
    idDiretoria: 'DIR_2026_2027',
    idTermo: null,
    startDate: '2027-05-19',
    endDatePlanned: '2027-05-31',
    endDateReal: null
  };
  const decoded1 = servicesDtos.decode(v14);
  a.equal(decoded1.idTermo, null);
  a.equal(decoded1.schemaVersion, 'safe-member-function-v14');
  a.throws(() => servicesDtos.decode({ ...v14, schemaVersion: 'safe-member-function-v13' }));
  const decoded2 = sessionDtos.decode('memberFunction', v14);
  a.equal(decoded2.idTermo, null);
  a.equal(decoded2.schemaVersion, 'safe-member-function-v14');
  a.throws(() => sessionDtos.decode('memberFunction', { ...v14, schemaVersion: 'safe-member-function-v13' }));

  // Mixed occupation (historical TERM-001 + transitional/v4 idTermo: null) stays clean in common view and safe in audit view
  const mixedTenure = {
    id: 'VIG_MIX_0',
    sourceKind: 'CANONICAL_OCCUPATION',
    roleKey: 'DIRETOR_ADMINISTRATIVO',
    group: 'DIRETORIA',
    idDiretoria: 'DIR_2026_2027',
    boardName: 'Gestão 2026-2027',
    boardStartDate: '2026-05-19',
    boardEndDate: '2027-05-31',
    startDate: '2026-11-19',
    endDate: '2027-05-31',
    status: 'CURRENT',
    segments: [
      { idVigencia: 'VIG_MIX_0', idTermo: 'TERM-001', startDate: '2026-11-19', endDate: '2027-05-18', status: 'ENDED' },
      { idVigencia: 'VIG_MIX_1', idTermo: null, startDate: '2027-05-19', endDate: '2027-05-31', status: 'CURRENT' }
    ]
  };
  a.equal(tenureMod.tenureSegments(mixedTenure), '');
  const html = tenureMod.tenureSegments(mixedTenure, { showTechnicalAudit: true });
  a.ok(html.includes('Os segmentos abaixo organizam o mesmo exercício.'));
  a.ok(html.includes('Não vinculado a termo semestral'));
  a.ok(!/>null</.test(html));

  // Calendar balance rendering before/during/after transition
  const calDetail = boardMod.boardProcedureSummary({
    balance: {
      state: 'CALCULATED',
      unit: 'MONTHS',
      asOf: '2027-06-01',
      ordinaryRemaining: { months: 12, residualDays: 0 },
      extraordinaryRemaining: { months: 6, residualDays: 0 },
      notice: 'Saldo em meses de calendário (18 ordinários + até 6 extraordinários acumulados). Não constitui autorização automática.'
    },
    pending: [],
    latest: null
  }, true);
  a.ok(calDetail.includes('12 meses'));
  a.ok(calDetail.includes('6 meses'));
  a.ok(calDetail.includes('01/06/2027'));
  a.ok(calDetail.includes('Não constitui autorização automática.'));
  a.ok(!calDetail.includes('semestre(s)'));
  a.ok(!calDetail.includes('mês(es)'));

  // Pending evidence state must never fabricate numeric balance
  const pendingHtml = boardMod.boardProcedureSummary({
    balance: { state: 'PENDING_EVIDENCE', unit: 'MONTHS', reason: 'Conferir os intervalos das prorrogações anteriores.' },
    pending: [],
    latest: null
  }, true);
  a.ok(pendingHtml.includes('Conferir os intervalos das prorrogações anteriores.'));
  a.ok(!pendingHtml.includes('0 meses'));
  a.ok(!pendingHtml.includes('0 mês'));
});

test('2B.2 Portal: TEMPORARY_OFFICE freeDismissalAllowed and regular enrollment status rendering without internal ID inputs', async () => {
  const procMod = await import(pathToFileURL(path.join(root, 'build/typescript/board-procedures.mjs')).href);

  const tmpFields = procMod.procedureFields('TEMPORARY_OFFICE', [], { roles: [], responsibleFunctions: [] }, 'DIR_2027_2028');
  a.ok(tmpFields.includes('name="freeDismissalAllowed" type="checkbox"'));
  a.ok(!/name="freeDismissalAllowed"[^>]*checked/.test(tmpFields));
  a.ok(tmpFields.includes('Sem esta autorização expressa no ato de criação'));
  a.ok(!tmpFields.includes('name="personId"'));
  a.ok(!tmpFields.includes('enrollmentEvidenceRef'));

  const dirFields = procMod.procedureFields('DIRECTOR_APPOINTMENT', [], { roles: [{ id: 'CARGO_COM', label: 'Comunicação' }], responsibleFunctions: [] }, 'DIR_2027_2028');
  a.ok(dirFields.includes('data-enrollment-status'));
  a.ok(!dirFields.includes('enrollmentEvidenceRef'));
  a.ok(!/type="checkbox"/.test(dirFields));

  const validHtml = procMod.renderRegularEnrollmentStatus({ required: true, status: 'VALID', courseEligible: true, validUntil: Date.parse('2027-12-31T23:59:59-04:00'), guidance: '' });
  a.ok(validHtml.includes('Matrícula regular válida'));
  a.ok(validHtml.includes('data-enrollment-badge="VALID"'));

  const missingHtml = procMod.renderRegularEnrollmentStatus({ required: true, status: 'MISSING', courseEligible: true, validUntil: null, guidance: 'Solicite conferência administrativa/RH.' });
  a.ok(missingHtml.includes('Comprovação ausente'));
  a.ok(missingHtml.includes('Solicite conferência administrativa/RH.'));

  const expiredHtml = procMod.renderRegularEnrollmentStatus({ required: true, status: 'EXPIRED', courseEligible: true, validUntil: Date.parse('2027-01-01T12:00:00-04:00'), guidance: 'Renove a conferência.' });
  a.ok(expiredHtml.includes('Comprovação expirada'));

  const reviewHtml = procMod.renderRegularEnrollmentStatus({ required: true, status: 'NEEDS_REVIEW', courseEligible: false, validUntil: null, guidance: 'Revisão cadastral.' });
  a.ok(reviewHtml.includes('Requer revisão'));

  a.equal(procMod.renderRegularEnrollmentStatus({ required: false, status: 'NOT_REQUIRED' }), '');
  a.equal(procMod.renderRegularEnrollmentStatus(undefined), '');

  const detailHtml = procMod.procedureDetail({
    id: 'GOV_' + '1'.repeat(32),
    revision: 1,
    kind: 'BOARD_PROCEDURE',
    title: 'Nomeação temporária',
    presentation: {
      regularEnrollment: { required: true, status: 'VALID', courseEligible: true, validUntil: Date.parse('2027-12-31T23:59:59-04:00'), guidance: '' }
    },
    procedure: {
      type: 'TEMPORARY_OFFICE', boardId: 'DIR_2027_2028', state: 'DRAFT', title: 'Nomeação temporária',
      object: 'Obj', basis: 'Art. 21', reason: 'Motivo', contentHash: 'a'.repeat(64), contentVersion: 1,
      proposer: 'PES_PRES', createdAt: 1794000000000, openedAt: null, deadline: null, closedAt: null,
      target: { personId: 'PES_T', freeDismissalAllowed: true }, rule: 'UNANIMITY', electorate: null, votes: [],
      enactment: { state: 'NOT_ENACTED' }
    }
  });
  a.ok(detailHtml.includes('Comprovação de matrícula regular (Agronomia)'));
  a.ok(detailHtml.includes('Matrícula regular válida'));
  a.ok(detailHtml.includes('Permite dispensa administrativa'));
  a.ok(detailHtml.includes('Sim'));
});
