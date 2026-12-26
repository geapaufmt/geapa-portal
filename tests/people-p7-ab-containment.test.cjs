'use strict';

// P7-A / P7-B Portal containment & cache-hygiene verification tests (CAMP-07 2026-12-26).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '..');
const loadPeople = () => import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/people-directory.mjs')));

const FIELDS_19 = {
  displayName: 'Marina Alves Sintética',
  givenNames: 'Marina',
  familyNames: 'Alves Sintética',
  preferredName: 'Marina',
  nickname: 'Mari',
  socialName: null,
  contactEmail: 'marina.syn@example.invalid',
  phone: '+5566999990701',
  phoneConfirmationStatus: 'CONFIRMED',
  course: { id: 'CRS_AGRO', name: 'Agronomia', shortName: 'Agro', institution: 'UFMT', campus: 'Sinop', academicUnit: 'ICAA', active: true },
  academicReference: '',
  entrySemester: '2024/1',
  accountBindingStatus: 'VINCULADA',
  profileCompleteness: { complete: true, status: 'COMPLETE', essentialMissing: [], complementaryMissing: [], declinedComplementary: [], missingFields: [], profileRevision: 2 },
  cpfMasked: '***.***.***-01',
  birthDate: null,
  naturalness: null,
  sex: null,
  individualAuthorizations: { optionalCommunications: false }
};

test('P7-B Portal: renderCadastralPanel tolerates 19-field mask (without rga) cleanly, shows Não autorizado, keeps Cadastro completo and blocks stale RGA', async () => {
  const m = await loadPeople();
  const mask19 = Object.keys(FIELDS_19);
  assert.equal(mask19.includes('rga'), false);
  assert.equal(mask19.length, 19);

  // 20-field baseline renders RGA value
  const html20 = m.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-SYN-P7B',
      purpose: 'ADMINISTRATIVE_CADASTRAL_CONSULTATION',
      authorizedFields: [...mask19, 'rga'],
      canRevealCpf: false,
      cpfRevealed: false,
      demographicsDisclosed: false,
      fields: { ...FIELDS_19, rga: '2024119901' }
    }
  });
  assert.ok(html20.includes('2024119901'));
  assert.equal(html20.includes('data-cadastral-reveal-cpf'), false);

  // 19-field containment omits RGA value, marks Não autorizado, keeps remaining 19 fields and Cadastro completo
  const html19 = m.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-SYN-P7B',
      purpose: 'ADMINISTRATIVE_CADASTRAL_CONSULTATION',
      authorizedFields: mask19,
      canRevealCpf: false,
      cpfRevealed: false,
      demographicsDisclosed: false,
      fields: { ...FIELDS_19 }
    }
  });
  assert.equal(html19.includes('2024119901'), false);
  assert.ok(html19.includes('<dt>RGA</dt><dd><span class="geapa-field-state">Não autorizado</span></dd>'));
  assert.ok(html19.includes('Marina Alves Sintética'));
  assert.ok(html19.includes('Agronomia'));
  assert.ok(html19.includes('Cadastro completo'));
  assert.ok(html19.includes('***.***.***-01'));
  assert.equal(html19.includes('data-cadastral-reveal-cpf'), false);
  assert.equal(html19.includes('Pendências essenciais'), false);
});

test('P7-A Portal: peopleDetail hides academicSummary and RGA panel when Core revokes them (EGRESSO/DESLIGADO) and handles RET-03 purged RGA', async () => {
  const m = await loadPeople();
  const detailHist = m.peopleDetail({
    idPessoa: 'SYN_EG_IN',
    institutionalCode: 'GEAPA-990205',
    displayLabel: 'Egresso Sintético',
    state: 'EGRESSO',
    categories: ['EGRESS'],
    rgaConsultationAvailable: false,
    privateFieldsAvailable: false,
    history: { links: [], functions: [], events: [] }
  });
  assert.equal(detailHist.includes('Informações acadêmicas (Diretório Interno)'), false);
  assert.equal(detailHist.includes('data-person-rga-root'), false);
  assert.equal(detailHist.includes('data-rga-consult'), false);
  assert.equal(detailHist.includes('data-person-tab="cadastral"'), false);

  const purgedHtml = m.renderRgaPanel({
    status: 'ready',
    data: { schemaVersion: 'people-rga-detail-v1', idPessoa: 'SYN_EF_PURGED', rga: null, rgaPurged: true, purpose: 'INSTITUTIONAL_ACADEMIC_VERIFICATION' }
  });
  assert.ok(purgedHtml.includes('Descartado (RET-03)'));
});

test('Portal admin-membros.js clears in-memory RGA/CPF/cadastral state on close, switch, expiry, and session changes', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/modules/admin-membros.js'), 'utf8');
  assert.ok(src.includes("document.addEventListener('portal:act-session-cleared'"));
  assert.ok(src.includes("document.addEventListener('portal:act-session-suspended'"));
  assert.ok(src.includes("document.addEventListener('portal:members-session-unavailable'"));
  assert.ok(src.includes('clearCadastral();clearRga();'));
  assert.ok(src.includes('cadastral.data.fields = {};'));
  assert.ok(src.includes('delete rgaState.data.rga;'));
  assert.ok(src.includes('scheduleRgaExpiry(res.validUntil,reqGen);'));
  assert.ok(src.includes('scheduleCadastralExpiry(res.validUntil,reqCadastralGen);'));
  // Ensure fetchCadastral replaces cadastral.data wholesale instead of merging old rga field
  assert.ok(src.includes("cadastral={status:'ready',data:res.data,"));
});
