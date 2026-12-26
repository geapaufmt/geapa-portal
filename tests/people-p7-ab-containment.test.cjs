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
  assert.ok(html19.includes('<dt>RGA</dt><dd><span class="geapa-field-state">Não autorizado</span></dd>'));
  assert.ok(html19.includes(SYNTHETIC_RGA), '19 campos ainda expõe academicReference espelhado');

  const html18 = m.renderCadastralPanel({
    status: 'ready', revealedVisible: false,
    data: { schemaVersion: 'people-cadastral-detail-v1', idPessoa: 'PES-SYN-P7B', authorizedFields: mask18, canRevealCpf: false, cpfRevealed: false, demographicsDisclosed: false, fields: { ...FIELDS_18 } }
  });
  assert.equal(html18.includes(SYNTHETIC_RGA), false);
  assert.ok(html18.includes('<dt>RGA</dt><dd><span class="geapa-field-state">Não autorizado</span></dd>'));
  assert.ok(html18.includes('<dt>Referência acadêmica</dt><dd><span class="geapa-field-state">Não autorizado</span></dd>'));
  assert.ok(html18.includes('Marina Alves Sintética'));
  assert.ok(html18.includes('Agronomia'));
  assert.ok(html18.includes('Cadastro completo'));
  assert.ok(html18.includes('***.***.***-01'));
  assert.equal(html18.includes('data-cadastral-reveal-cpf'), false);
  assert.equal(html18.includes('Pendências essenciais'), false);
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
    assert.ok(text18.includes('Não autorizado'));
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
});
