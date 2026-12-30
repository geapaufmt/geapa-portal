'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);

const baseFn = (overrides = {}) => ({
  schemaVersion: 'safe-member-function-v14',
  idPessoa: 'SYN_PES_001',
  idVigencia: 'SYN_VIG_001',
  roleKey: 'DIRETOR_ADMINISTRATIVO',
  group: 'DIRETORIA',
  scopeKey: 'ADMINISTRACAO',
  idDiretoria: 'SYN_DIR_2026',
  idTermo: null,
  startDate: '2026-05-19',
  endDatePlanned: '2027-05-31',
  endDateReal: null,
  ...overrides
});

const stamp = (ms) => ({ toMillis: () => ms, toDate: () => new Date(ms) });

test('CA-12: safe-member-function-v14 positive cases accepted and frozen on both readers', async () => {
  const servicesDtos = await load('dist/dev/assets/act-command/dtos.mjs');
  const servicesM12 = await load('dist/dev/assets/act-command/m12-dtos.mjs');

  const positives = [
    baseFn({ group: 'DIRETORIA', roleKey: 'DIRETOR_ADMINISTRATIVO', scopeKey: 'ADMINISTRACAO', idTermo: null }),
    baseFn({ group: 'DIRETORIA', roleKey: 'DIRETOR_ADMINISTRATIVO', scopeKey: 'ADMINISTRACAO', idTermo: 'TERM-2026-2' }),
    baseFn({ group: 'ASSESSORIA', roleKey: 'ASSESSOR_COMUNICACAO_1', scopeKey: 'COMUNICACAO', idTermo: null }),
    baseFn({ group: 'CONSELHO', roleKey: 'CONSELHEIRO_CONSULTIVO', scopeKey: null, idTermo: null }),
    baseFn({ group: 'CONSELHO', roleKey: 'CONSELHEIRO_CONSULTIVO', scopeKey: null, idTermo: 'TERM-2026-2' }),
    baseFn({ endDatePlanned: null, endDateReal: '2026-12-31' })
  ];

  for (const input of positives) {
    const outSvc = servicesDtos.decode('memberFunction', input);
    const outM12 = servicesM12.decode(input);
    assert.ok(Object.isFrozen(outSvc));
    assert.ok(Object.isFrozen(outM12));
    assert.deepEqual(outSvc, outM12);
    assert.equal(outSvc.schemaVersion, 'safe-member-function-v14');
    assert.equal(outSvc.idTermo, input.idTermo);
    assert.equal(outSvc.scopeKey, input.scopeKey);
  }
});

test('CA-12: backwards compatibility for v12/v13 functions and indexes preserved', async () => {
  const servicesDtos = await load('dist/dev/assets/act-command/dtos.mjs');
  const servicesM12 = await load('dist/dev/assets/act-command/m12-dtos.mjs');
  const sessionM12 = await load('dist/dev/assets/physical-560120e5c1fbb33e/m12-dtos.mjs');

  const v12 = baseFn({ schemaVersion: 'safe-member-function-v12', idTermo: 'TERM-2026-1' });
  assert.deepEqual(servicesDtos.decode('memberFunction', v12), v12);
  assert.deepEqual(servicesM12.decode(v12), v12);
  assert.deepEqual(sessionM12.decode(v12), v12);

  const v13Dir = baseFn({ schemaVersion: 'safe-member-function-v13', idTermo: 'TERM-2026-1' });
  const v13Cons = baseFn({
    schemaVersion: 'safe-member-function-v13',
    roleKey: 'CONSELHEIRO_CONSULTIVO',
    group: 'CONSELHO',
    scopeKey: null,
    idTermo: 'TERM-2026-1'
  });
  for (const doc of [v13Dir, v13Cons]) {
    assert.deepEqual(servicesDtos.decode('memberFunction', doc), doc);
    assert.deepEqual(servicesM12.decode(doc), doc);
  }

  const idx12 = {
    schemaVersion: 'member-function-index-v12',
    idPessoa: 'SYN_PES_001',
    kind: 'memberCurrentFunctions',
    ids: ['SYN_VIG_001'],
    sourceRevision: 2,
    asOf: stamp(1790000000000),
    validUntil: stamp(1790003600000)
  };
  const idx13 = { ...idx12, schemaVersion: 'member-function-index-v13', authorityEpoch: 3 };
  assert.equal(servicesDtos.decode('memberFunctionIndex', idx12).schemaVersion, 'member-function-index-v12');
  assert.equal(servicesM12.decode(idx12).schemaVersion, 'member-function-index-v12');
  assert.equal(servicesDtos.decode('memberFunctionIndex', idx13).schemaVersion, 'member-function-index-v13');
  assert.equal(servicesM12.decode(idx13).authorityEpoch, 3);
});

test('CA-12 / 2B.1: session/m12-dtos accepts v12/v13/v14 and rejects invalid v12/v13/v14 payloads', async () => {
  const sessionM12 = await load('dist/dev/assets/physical-560120e5c1fbb33e/m12-dtos.mjs');
  const v12 = baseFn({ schemaVersion: 'safe-member-function-v12', idTermo: 'TERM-2026-1' });
  const v13 = baseFn({ schemaVersion: 'safe-member-function-v13', idTermo: 'TERM-2026-1' });
  const v13Cons = baseFn({ schemaVersion: 'safe-member-function-v13', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: 'TERM-2026-1' });
  const v14 = baseFn({ schemaVersion: 'safe-member-function-v14', idTermo: null });
  const v14Cons = baseFn({ schemaVersion: 'safe-member-function-v14', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: null });
  for (const ok of [v12, v13, v13Cons, v14, v14Cons]) {
    assert.deepEqual(sessionM12.decode(ok), ok);
  }
  const idx13 = {
    schemaVersion: 'member-function-index-v13',
    idPessoa: 'SYN_PES_001',
    kind: 'memberCurrentFunctions',
    ids: ['SYN_VIG_001'],
    sourceRevision: 2,
    authorityEpoch: 4,
    asOf: stamp(1790000000000),
    validUntil: stamp(1790003600000)
  };
  assert.equal(sessionM12.decode(idx13).authorityEpoch, 4);

  const v12NullTerm = baseFn({ schemaVersion: 'safe-member-function-v12', idTermo: null });
  const v12NullScope = baseFn({ schemaVersion: 'safe-member-function-v12', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: 'TERM-2026-1' });
  const v13NullTerm = baseFn({ schemaVersion: 'safe-member-function-v13', idTermo: null });
  const v14DirNullScope = baseFn({ schemaVersion: 'safe-member-function-v14', roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', scopeKey: null, idTermo: null });
  for (const invalid of [v12NullTerm, v12NullScope, v13NullTerm, v14DirNullScope]) {
    assert.throws(() => sessionM12.decode(invalid), /SCHEMA_UNSUPPORTED/);
  }
});

test('2B.1: own-reader accepts idTermo null in tenures and v13/v14 in functions/directors', async () => {
  const ownReader = await load('dist/dev/assets/act-command/own-reader.mjs');
  const future = Date.now() + 60000;
  const tenuresOut = ownReader.decodeOwnRead({
    view: 'tenures',
    validUntil: future,
    decisionEligible: false,
    data: {
      schemaVersion: 'member-tenure-presentation-v1',
      asOf: '2026-12-26T15:00:00.000Z',
      tenures: [{
        id: 'TEN_1',
        roleKey: 'DIRETOR_TEMPORARIO',
        group: 'DIRETORIA',
        status: 'CURRENT',
        segments: [{ idVigencia: 'VIG_1', idTermo: null, startDate: '2026-12-01', endDate: '2027-05-18', status: 'CURRENT' }]
      }]
    }
  }, 'tenures');
  assert.equal(tenuresOut.data.tenures[0].segments[0].idTermo, null);

  const fnOut = ownReader.decodeOwnRead({
    view: 'directors',
    validUntil: future,
    decisionEligible: false,
    data: [baseFn({ schemaVersion: 'safe-member-function-v14', idTermo: null })]
  }, 'directors');
  assert.equal(fnOut.data[0].idTermo, null);

  const fnCons = ownReader.decodeOwnRead({
    view: 'functions',
    validUntil: future,
    decisionEligible: false,
    data: [baseFn({ schemaVersion: 'safe-member-function-v14', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: null })]
  }, 'functions');
  assert.equal(fnCons.data[0].scopeKey, null);
});

test('2B.1: transport triggers onDeadline for member-function-index-v13', async () => {
  const { Transport } = await load('dist/dev/assets/physical-560120e5c1fbb33e/transport.mjs');
  let captured = null;
  const Ts = { fromDate: (d) => stamp(d.getTime()) };
  const t = new Transport({ assert() {}, token: async () => 'TOK', pending: new Set() }, Ts);
  t.onDeadline = (until, rev) => { captured = { until, rev }; };
  const targetMs = Date.parse('2026-12-26T16:00:00.000Z');
  t.request = async () => ({
    fields: {
      schemaVersion: { stringValue: 'member-function-index-v13' },
      sourceRevision: { integerValue: '7' },
      authorityEpoch: { integerValue: '2' },
      validUntil: { timestampValue: new Date(targetMs).toISOString() }
    }
  });
  await t.getUnshared('memberCurrentFunctions/SYN_PES_001/index/current', { uid: 'U1', generation: 1 });
  assert.deepEqual(captured, { until: targetMs, rev: 7 });
});

test('CA-12: negative cases rejected on both services/dtos and services/m12-dtos', async () => {
  const servicesDtos = await load('dist/dev/assets/act-command/dtos.mjs');
  const servicesM12 = await load('dist/dev/assets/act-command/m12-dtos.mjs');

  const without = (key) => {
    const copy = baseFn();
    delete copy[key];
    return copy;
  };

  const invalidCases = [
    // v12 / v13 nulls in forbidden positions
    ['v12 null idTermo', baseFn({ schemaVersion: 'safe-member-function-v12', idTermo: null })],
    ['v12 null scopeKey', baseFn({ schemaVersion: 'safe-member-function-v12', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: 'TERM-1' })],
    ['v13 null idTermo', baseFn({ schemaVersion: 'safe-member-function-v13', idTermo: null })],
    ['v13 conselheiro null idTermo', baseFn({ schemaVersion: 'safe-member-function-v13', roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'CONSELHO', scopeKey: null, idTermo: null })],
    // v14 scopeKey null forbidden outside CONSELHEIRO_CONSULTIVO + CONSELHO
    ['v14 presidente null scope', baseFn({ roleKey: 'PRESIDENTE', group: 'DIRETORIA', scopeKey: null })],
    ['v14 diretor null scope', baseFn({ roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'DIRETORIA', scopeKey: null })],
    ['v14 assessor null scope', baseFn({ roleKey: 'ASSESSOR_ADMINISTRATIVO_1', group: 'ASSESSORIA', scopeKey: null })],
    ['v14 conselheiro wrong group', baseFn({ roleKey: 'CONSELHEIRO_CONSULTIVO', group: 'DIRETORIA', scopeKey: null })],
    ['v14 other role in conselho', baseFn({ roleKey: 'DIRETOR_ADMINISTRATIVO', group: 'CONSELHO', scopeKey: null })],
    // reserved or malformed scopeKey
    ['scopeKey literal null', baseFn({ scopeKey: 'null' })],
    ['scopeKey NO_FUNCTIONAL_SCOPE', baseFn({ scopeKey: 'NO_FUNCTIONAL_SCOPE' })],
    ['scopeKey CONSELHO', baseFn({ scopeKey: 'CONSELHO' })],
    ['scopeKey empty', baseFn({ scopeKey: '' })],
    ['scopeKey numeric', baseFn({ scopeKey: 123 })],
    // malformed idTermo
    ['idTermo empty', baseFn({ idTermo: '' })],
    ['idTermo space', baseFn({ idTermo: 'TERM 1' })],
    ['idTermo too long', baseFn({ idTermo: 'A'.repeat(49) })],
    ['idTermo numeric', baseFn({ idTermo: 123 })],
    // missing fields
    ['missing idTermo', without('idTermo')],
    ['missing scopeKey', without('scopeKey')],
    ['missing startDate', without('startDate')],
    // extra / injected fields
    ['extra responsibleFunctionId', baseFn({ responsibleFunctionId: 'SYN_VIG_000' })],
    ['extra capabilities', baseFn({ capabilities: ['ADMIN'] })],
    ['extra field', baseFn({ extra: true })],
    // unknown versions / malformed payloads
    ['unknown v15', baseFn({ schemaVersion: 'safe-member-function-v15' })],
    ['unknown v11', baseFn({ schemaVersion: 'safe-member-function-v11' })],
    ['null payload', null],
    ['empty object', {}],
    // invalid dates / group / idPessoa
    ['invalid civil date', baseFn({ startDate: '2026-02-30' })],
    ['endDatePlanned before start', baseFn({ startDate: '2026-06-01', endDatePlanned: '2026-05-31' })],
    ['endDateReal before start', baseFn({ startDate: '2026-06-01', endDateReal: '2026-05-31' })],
    ['both end dates null', baseFn({ endDatePlanned: null, endDateReal: null })],
    ['invalid group', baseFn({ group: 'OUTRO' })],
    ['invalid idPessoa', baseFn({ idPessoa: 'bad id!' })]
  ];

  for (const [label, payload] of invalidCases) {
    assert.throws(() => servicesDtos.decode('memberFunction', payload), /SCHEMA_UNSUPPORTED/, `services/dtos should reject: ${label}`);
    assert.throws(() => servicesM12.decode(payload), /SCHEMA_UNSUPPORTED/, `services/m12-dtos should reject: ${label}`);
  }

  // kind mismatch on services/dtos
  assert.throws(() => servicesDtos.decode('memberFunctionIndex', baseFn()), /SCHEMA_UNSUPPORTED/);
});

test('CA-12: board-history.mjs preserves clean UTF-8 encoding and Design System V2 classes', async () => {
  const bh = await load('dist/dev/assets/act-ui/board-history.mjs');
  const sample = {
    schemaVersion: 'board-history-v1',
    validUntil: 1790003600000,
    notice: 'Consulta histórica sintética.',
    records: [{
      id: 'SYN_DIR_2026',
      name: 'Gestão Sintética 2026–2027',
      startDate: '2026-05-19',
      endDate: '2027-05-31',
      revision: 1,
      status: 'CURRENT',
      slogan: null,
      presidents: ['Presidência Sintética'],
      directors: 6,
      advisors: 2,
      functions: [],
      terms: [],
      documents: [],
      issues: []
    }]
  };

  const cardsHtml = bh.boardHistoryCards(sample);
  const detailHtml = bh.boardHistoryDetail(sample.records[0]);
  const combined = cardsHtml + '\n' + detailHtml;

  assert.match(cardsHtml, /geapa-list-toolbar-box/);
  assert.match(cardsHtml, /geapa-results/);
  assert.match(cardsHtml, /Situação/);
  assert.match(cardsHtml, /Em exercício/);
  assert.match(detailHtml, /Histórico de Diretorias/);
  assert.match(detailHtml, /Composição da Diretoria ainda não vinculada\./);
  assert.match(detailHtml, /aria-label="Fechar">×<\/button>/);
  assert.doesNotMatch(combined, /Ã[\x80-\xBF]|Â[\x80-\xBF]|â€|ï¿½|\uFFFD/);
});
