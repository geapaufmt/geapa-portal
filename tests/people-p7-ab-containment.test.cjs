'use strict';

// P7-A / P7-B Portal containment, 20 vs 19 vs 18 field UI tests, and cache-hygiene verification.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const loadPeople = () => import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/people-directory.mjs')));
const loadDs = () => import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/design-system.mjs')));

const SYNTHETIC_RGA = '2024119901';
const FIELDS_18 = {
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
  entrySemester: '2024/1',
  accountBindingStatus: 'VINCULADA',
  profileCompleteness: { complete: true, status: 'COMPLETE', essentialMissing: [], complementaryMissing: [], declinedComplementary: [], missingFields: [], profileRevision: 2 },
  cpfMasked: '***.***.***-01',
  birthDate: null,
  naturalness: null,
  sex: null,
  individualAuthorizations: { optionalCommunications: false }
};

test('P7-B Portal: compara 20, 19 (substituído) e 18 campos — 18 omite RGA e Referência acadêmica sem pedir nova coleta', async () => {
  const m = await loadPeople();
  const mask18 = Object.keys(FIELDS_18);
  assert.equal(mask18.length, 18);
  assert.equal(mask18.includes('rga'), false);
  assert.equal(mask18.includes('academicReference'), false);

  const html20 = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false,
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: [...mask18, 'rga', 'academicReference'], canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18, rga: SYNTHETIC_RGA, academicReference: SYNTHETIC_RGA } }
  });
  assert.ok(html20.includes(SYNTHETIC_RGA));

  const html19 = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false,
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: [...mask18, 'academicReference'], canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18, academicReference: SYNTHETIC_RGA } }
  });
  assert.ok(html19.includes('<dt>Código de identificação acadêmica</dt><dd><span class="geapa-field-state">Não incluído nesta ficha</span></dd>'));
  assert.equal(html19.includes('Não autorizado'), false);
  assert.ok(html19.includes(SYNTHETIC_RGA), '19 campos ainda expõe academicReference espelhado');

  const html18 = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false,
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: mask18, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18 } }
  });
  assert.equal(html18.includes(SYNTHETIC_RGA), false);
  assert.equal(html18.includes('Não autorizado'), false);
  assert.ok(html18.includes('<dt>Código de identificação acadêmica</dt><dd><span class="geapa-field-state">Não incluído nesta ficha</span></dd>'));
  assert.equal(html18.includes('Referência acadêmica'), false);
  assert.ok(html18.includes('Marina Alves Sintética'));
  assert.ok(html18.includes('Agronomia'));
  assert.ok(html18.includes('Cadastro completo'));
  assert.ok(html18.includes('***.***.***-01'));
  assert.equal(html18.includes('data-cadastral-reveal-cpf'), false);
  assert.equal(html18.includes('Pendências essenciais'), false);

  const html18Avail = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false, rgaConsultationAvailable: true, rgaConsultationStatus: 'AVAILABLE', academicIdLabel: 'Código de identificação acadêmica (RGA)',
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: mask18, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18 } }
  });
  assert.ok(html18Avail.includes('Código de identificação acadêmica (RGA)'));
  assert.ok(html18Avail.includes('Disponível mediante consulta específica'));
  assert.ok(html18Avail.includes('data-cadastral-goto-rga'));
  assert.ok(html18Avail.includes('Consultar código acadêmico'));
  assert.equal(html18Avail.includes('Referência acadêmica'), false);

  const html18Disabled = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false, rgaConsultationAvailable: false, rgaConsultationStatus: 'DISABLED', academicIdLabel: 'Código de identificação acadêmica (RGA)',
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: mask18, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18 } }
  });
  assert.ok(html18Disabled.includes('Consulta ao código acadêmico ainda indisponível'));
  assert.equal(html18Disabled.includes('data-cadastral-goto-rga'), false);
  assert.equal(html18Disabled.includes('Não autorizado'), false);
});

test('P7-B Portal JSDOM: transição 20 -> 18 em admin-membros.js limpa valor antigo após retorno à ficha, troca de usuário e sessão encerrada', async () => {
  const ds = await loadDs();
  const pd = await loadPeople();
  const dom = new JSDOM('<!doctype html><html><body><div id="admin-membros-content"></div><div id="membro-admin-modal" hidden><h2 id="membro-admin-modal-title"></h2><div id="membro-admin-modal-content"></div><button type="button" data-admin-modal-close>Fechar</button></div></body></html>', { url: 'https://portal-geapa.web.app/membros.html' });
  const prev = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement, Element: globalThis.Element, CustomEvent: globalThis.CustomEvent, HTMLButtonElement: globalThis.HTMLButtonElement, HTMLFormElement: globalThis.HTMLFormElement };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, CustomEvent: dom.window.CustomEvent, HTMLButtonElement: dom.window.HTMLButtonElement, HTMLFormElement: dom.window.HTMLFormElement });
  try {
    dom.window.PortalDesign = ds;
    dom.window.PortalPeople = { cards: pd.peopleCards, detail: pd.peopleDetail, filters: pd.peopleFilters, accounts: () => {}, cadastral: pd.renderCadastralPanel, rga: pd.renderRgaPanel };
    dom.window.PortalDevContext = { members: { available: true, canReadPeople: true } };
    dom.window.PortalGeapaAuth = { hasPermissao: () => false, getUsuarioAtual: () => ({ idPessoa: 'PES-000001' }) };
    dom.window.PortalGeapaUi = { escaparHtml: s => ds.esc(s), formatarRotulo: s => String(s), montarLoadingLocal: m => `<p>${m}</p>` };
    dom.window.PortalGeapaNavigation = { getRotaAtual: () => 'admin-membros' };

    let mode = '20';
    const mask18 = Object.keys(FIELDS_18);
    dom.window.PortalGeapaApi = {
      async apiGet(route) {
        if (route === '/admin/pessoas') {
          return { ok: true, data: { items: [{ idPessoa: 'PES-SYN-P7B', institutionalCode: 'GEAPA-990701', displayLabel: 'Marina Alves Sintética', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'] }], page: 1, pageSize: 25, total: 1, pages: 1, snapshot: 'a'.repeat(64), options: { states: ['MEMBRO_EFETIVO'], roles: [] } } };
        }
        if (route === '/admin/pessoas/detalhe') {
          return { ok: true, data: { idPessoa: 'PES-SYN-P7B', institutionalCode: 'GEAPA-990701', displayLabel: 'Marina Alves Sintética', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'], privateFieldsAvailable: true, rgaConsultationAvailable: false, history: { links: [], functions: [], events: [] } } };
        }
        if (route === '/admin/pessoas/dados-cadastrais') {
          const authFields = mode === '20' ? [...mask18, 'rga', 'academicReference'] : mask18;
          const fields = mode === '20' ? { ...FIELDS_18, rga: SYNTHETIC_RGA, academicReference: SYNTHETIC_RGA } : { ...FIELDS_18 };
          return { ok: true, validUntil: Date.now() + 60000, data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: authFields, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields } };
        }
        return { ok: false, message: 'UNEXPECTED_ROUTE' };
      },
      async apiPost() { return { ok: false }; }
    };

    const code = fs.readFileSync(path.join(ROOT, 'src/modules/admin-membros.js'), 'utf8');
    vm.runInNewContext(code, { window: dom.window, document: dom.window.document, console, setTimeout, clearTimeout, CustomEvent: dom.window.CustomEvent, Intl, JSON, Date, Number, String, Object, Array, Boolean, Error, Math, Promise });
    const flush = () => new Promise(r => setTimeout(r, 30));

    await flush();
    // 1. Open under 20-field mode
    dom.window.document.querySelector('[data-admin-member-detail="PES-SYN-P7B"]').click();
    await flush();
    dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
    await flush();
    assert.ok(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA));

    // 2. Switch backend to 18-field while modal is open — documents open-tab limit until close/revalidation
    mode = '18';
    assert.ok(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA));

    // 3. Close modal and reopen (revalidation) -> stale RGA disappears completely
    dom.window.document.querySelector('[data-admin-modal-close]').click();
    await flush();
    assert.equal(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA), false);

    dom.window.document.querySelector('[data-admin-member-detail="PES-SYN-P7B"]').click();
    await flush();
    dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
    await flush();
    const text18 = dom.window.document.querySelector('#membro-admin-modal-content').textContent;
    assert.equal(text18.includes(SYNTHETIC_RGA), false);
    assert.equal(text18.includes('Não autorizado'), false);
    assert.ok(text18.includes('Não incluído nesta ficha'));
    assert.ok(text18.includes('Cadastro completo'));

    // 4. User switch (portal:act-session-cleared) wipes DOM and in-memory state
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:act-session-cleared'));
    await flush();
    assert.equal(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA), false);
    assert.equal(dom.window.document.querySelector('#admin-membros-content').textContent.trim(), '');
  } finally {
    Object.assign(globalThis, prev);
    dom.window.close();
  }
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

  const disabledDetail = m.peopleDetail({
    idPessoa: 'SYN_EF_IN',
    displayLabel: 'Membro Ativo Sintético',
    state: 'MEMBRO_EFETIVO',
    categories: ['MEMBER'],
    rgaConsultationAvailable: false,
    rgaConsultationStatus: 'DISABLED',
    privateFieldsAvailable: true,
    academicSummary: { course: { name: 'Agronomia', academicIdLabel: 'Código de identificação acadêmica (RGA)' }, institutionEntrySemester: '2024/1', academicIdLabel: 'Código de identificação acadêmica (RGA)' },
    history: { links: [], functions: [], events: [] }
  });
  assert.ok(disabledDetail.includes('Consulta ao código acadêmico ainda indisponível.'));
  assert.equal(disabledDetail.includes('data-rga-consult'), false);
  assert.equal(disabledDetail.includes('data-person-rga-root'), false);

  const errTransient = m.renderRgaPanel({ status: 'error', errorKind: 'transient', message: 'Sem resposta do servidor.' });
  assert.ok(errTransient.includes('Falha temporária na consulta'));
  const errDenied = m.renderRgaPanel({ status: 'error', errorKind: 'denied', message: 'Acesso revogado.' });
  assert.ok(errDenied.includes('Consulta não autorizada'));
  assert.equal(m.personLabel('DIRETOR_FINANCEIRO'), 'Diretoria Financeira');
  assert.equal(m.personLabel('TESOUREIRO'), 'Diretoria Financeira');
});

test('RGA UX Portal JSDOM: Dados cadastrais -> Consultar código acadêmico alterna para Visão geral com foco acessível e limpa valor ao ocultar/encerrar', async () => {
  const ds = await loadDs();
  const pd = await loadPeople();
  const dom = new JSDOM('<!doctype html><html><body><div id="admin-membros-content"></div><div id="membro-admin-modal" hidden><h2 id="membro-admin-modal-title"></h2><div id="membro-admin-modal-content"></div><button type="button" data-admin-modal-close>Fechar</button></div></body></html>', { url: 'https://portal-geapa.web.app/membros.html' });
  const prev = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement, Element: globalThis.Element, CustomEvent: globalThis.CustomEvent, HTMLButtonElement: globalThis.HTMLButtonElement, HTMLFormElement: globalThis.HTMLFormElement };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, CustomEvent: dom.window.CustomEvent, HTMLButtonElement: dom.window.HTMLButtonElement, HTMLFormElement: dom.window.HTMLFormElement });
  try {
    dom.window.PortalDesign = ds;
    dom.window.PortalPeople = { cards: pd.peopleCards, detail: pd.peopleDetail, filters: pd.peopleFilters, accounts: () => {}, cadastral: pd.renderCadastralPanel, rga: pd.renderRgaPanel };
    dom.window.PortalDevContext = { members: { available: true, canReadPeople: true } };
    dom.window.PortalGeapaAuth = { hasPermissao: () => false, getUsuarioAtual: () => ({ idPessoa: 'PES-000001' }) };
    dom.window.PortalGeapaUi = { escaparHtml: s => ds.esc(s), formatarRotulo: s => String(s), montarLoadingLocal: m => `<p>${m}</p>` };
    dom.window.PortalGeapaNavigation = { getRotaAtual: () => 'admin-membros' };
    const mask18 = Object.keys(FIELDS_18);
    let rgaMode = 'ok';
    dom.window.PortalGeapaApi = {
      async apiGet(route) {
        if (route === '/admin/pessoas') {
          return { ok: true, data: { items: [{ idPessoa: 'PES-SYN-RGA', institutionalCode: 'GEAPA-990702', displayLabel: 'Lucas Sintético', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'] }], page: 1, pageSize: 25, total: 1, pages: 1, snapshot: 'b'.repeat(64), options: { states: ['MEMBRO_EFETIVO'], roles: [] } } };
        }
        if (route === '/admin/pessoas/detalhe') {
          return { ok: true, data: { idPessoa: 'PES-SYN-RGA', institutionalCode: 'GEAPA-990702', displayLabel: 'Lucas Sintético', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'], privateFieldsAvailable: true, rgaConsultationAvailable: true, rgaConsultationStatus: 'AVAILABLE', academicSummary: { academicIdLabel: 'Código de identificação acadêmica (RGA)', course: { name: 'Agronomia', academicIdLabel: 'Código de identificação acadêmica (RGA)' } }, history: { links: [], functions: [], events: [] } } };
        }
        if (route === '/admin/pessoas/dados-cadastrais') {
          return { ok: true, validUntil: Date.now() + 60000, data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-RGA', authorizedFields: mask18, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18 } } };
        }
        if (route === '/admin/pessoas/rga') {
          if (rgaMode === 'denied') return { ok: false, errorCode: 'ACCESS_REVOKED', message: 'Acesso revogado.' };
          if (rgaMode === 'transient') throw Object.assign(new Error('Falha de rede.'), { code: 'UNAVAILABLE' });
          return { ok: true, validUntil: Date.now() + 60000, data: { schemaVersion: 'people-rga-detail-v1', idPessoa: 'PES-SYN-RGA', rga: SYNTHETIC_RGA, rgaPurged: false, academicIdLabel: 'Código de identificação acadêmica (RGA)', purpose: 'ADMINISTRATIVE_OR_HR_DUTY' } };
        }
        return { ok: false, message: 'UNEXPECTED_ROUTE' };
      },
      async apiPost() { return { ok: false }; }
    };
    const code = fs.readFileSync(path.join(ROOT, 'src/modules/admin-membros.js'), 'utf8');
    vm.runInNewContext(code, { window: dom.window, document: dom.window.document, console, setTimeout, clearTimeout, CustomEvent: dom.window.CustomEvent, Intl, JSON, Date, Number, String, Object, Array, Boolean, Error, Math, Promise });
    const flush = () => new Promise(r => setTimeout(r, 30));

    await flush();
    dom.window.document.querySelector('[data-admin-member-detail="PES-SYN-RGA"]').click();
    await flush();
    dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
    await flush();
    const gotoBtn = dom.window.document.querySelector('[data-cadastral-goto-rga]');
    assert.ok(gotoBtn, 'Botão Consultar código acadêmico deve existir em Dados cadastrais');
    assert.equal(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes('Referência acadêmica'), false);
    assert.equal(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes('Não autorizado'), false);

    gotoBtn.click();
    await flush();
    assert.equal(dom.window.document.querySelector('[data-person-tab="overview"]').getAttribute('aria-selected'), 'true');
    assert.equal(dom.window.document.activeElement?.getAttribute('data-rga-purpose'), '');

    dom.window.document.querySelector('[data-rga-justification]').value = 'Conferência institucional sintética';
    dom.window.document.querySelector('[data-rga-consult]').click();
    await flush();
    assert.ok(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA));

    dom.window.document.querySelector('[data-rga-hide]').click();
    assert.equal(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes(SYNTHETIC_RGA), false);

    rgaMode = 'transient';
    dom.window.document.querySelector('[data-rga-justification]').value = 'Teste de falha temporária sintética';
    dom.window.document.querySelector('[data-rga-consult]').click();
    await flush();
    assert.ok(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes('Falha temporária na consulta'));

    rgaMode = 'denied';
    dom.window.document.querySelector('[data-rga-justification]').value = 'Teste de recusa efetiva sintética';
    dom.window.document.querySelector('[data-rga-consult]').click();
    await flush();
    assert.ok(dom.window.document.querySelector('#membro-admin-modal-content').textContent.includes('Consulta não autorizada'));
  } finally {
    Object.assign(globalThis, prev);
    dom.window.close();
  }
});

test('Lote 2 privacidade Portal: peopleDetail e peopleCards omitem origem e situação da revisão nos 4 cenários (inclusive payload legado)', async () => {
  const m = await loadPeople();
  const cases = [
    { name: 'regular', origin: 'DECLARED_ENTRY_ESTIMATE', originLabel: 'Estimativa com base em ingresso declarado/conferido e calendário letivo', reviewStatus: 'NONE' },
    { name: 'pendente', origin: 'DECLARED_ENTRY_ESTIMATE', originLabel: 'Estimativa', reviewStatus: 'PENDING_CONTESTATION' },
    { name: 'indeferido', origin: 'MASK_DERIVED_ENTRY_ESTIMATE', originLabel: 'Estimativa derivada de máscara', reviewStatus: 'REJECTED' },
    { name: 'deferido_com_progressao', origin: 'VERIFIED_CONTESTATION_PROGRESSION', originLabel: 'Semestre conferido por contestação deferida (com progressão automática)', reviewStatus: 'APPROVED_OVERRIDE' }
  ];
  for (const c of cases) {
    const academicSummary = {
      course: { name: 'Agronomia', institution: 'UFMT', campus: 'Sinop', academicIdLabel: 'Código de identificação acadêmica (RGA)' },
      institutionEntrySemester: '2023/1',
      academicIdLabel: 'Código de identificação acadêmica (RGA)',
      currentAcademicPeriod: {
        periodNumber: 7,
        label: '7º semestre',
        referenceSemester: '2026/2',
        origin: c.origin,
        originLabel: c.originLabel,
        reviewStatus: c.reviewStatus,
        isRegularEnrollmentProof: false
      }
    };
    const cardsHtml = m.peopleCards([{ idPessoa: 'SYN_1', displayLabel: 'Membro Sintético', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'], academicSummary }]);
    const detailHtml = m.peopleDetail({ idPessoa: 'SYN_1', displayLabel: 'Membro Sintético', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'], academicSummary, rgaConsultationAvailable: false, rgaConsultationStatus: 'DISABLED', privateFieldsAvailable: false, history: { links: [], functions: [], events: [] } });
    for (const html of [cardsHtml, detailHtml]) {
      for (const bad of ['Origem do cálculo', 'Situação da revisão', 'VERIFIED_CONTESTATION_PROGRESSION', 'contestação deferida', 'Contestação pendente', 'Contestação indeferida', '2024119901']) {
        assert.equal(html.toLowerCase().includes(bad.toLowerCase()), false, `${c.name} leaked ${bad}`);
      }
    }
    assert.ok(detailHtml.includes('7º semestre'), `${c.name} must keep applicable semester`);
    assert.ok(detailHtml.includes('2026/2'), `${c.name} must keep reference period`);
  }
});
