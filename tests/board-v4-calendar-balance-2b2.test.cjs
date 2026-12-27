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

  // Mixed occupation (historical TERM-001 + transitional/v4 idTermo: null) must not leak literal "null"
  const html = tenureMod.tenureSegments({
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
  });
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
  a.ok(calDetail.includes('12 mês(es)'));
  a.ok(calDetail.includes('6 mês(es)'));
  a.ok(calDetail.includes('01/06/2027'));
  a.ok(calDetail.includes('Não constitui autorização automática.'));
  a.ok(!calDetail.includes('semestre(s)'));

  // Pending evidence state must never fabricate numeric balance
  const pendingHtml = boardMod.boardProcedureSummary({
    balance: { state: 'PENDING_EVIDENCE', unit: 'MONTHS', reason: 'Conferir os intervalos das prorrogações anteriores.' },
    pending: [],
    latest: null
  }, true);
  a.ok(pendingHtml.includes('Conferir os intervalos das prorrogações anteriores.'));
  a.ok(!pendingHtml.includes('0 mês(es)'));
});
