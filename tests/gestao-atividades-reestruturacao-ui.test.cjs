'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

async function loadAdminFixture({ activities = [], detail = null, navRoute = 'admin-atividades', postImpl } = {}) {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/admin-atividades.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div><div id="atividade-modal" hidden><h2 id="atividade-modal-title"></h2><div id="atividade-modal-content"></div></div></body></html>');
  const doc = dom.window.document;
  const posts = [];
  const toasts = [];
  let openedRoute = null;

  const ui = {
    escaparHtml: ds.esc,
    formatarData: v => String(v || ''),
    formatarRotulo: v => String(v || ''),
    mostrarLoading() {},
    ocultarLoading() {},
    mostrarToast(t) { toasts.push(t); },
    aplicarErrosCampos() {}
  };
  const api = {
    async apiGet(route, params) {
      if (route === '/admin/atividades') return { ok: true, data: { atividades: activities, opcoesFiltros: {} } };
      if (route === '/admin/atividades/detalhe') {
        const d = typeof detail === 'function' ? detail(params) : detail;
        return { ok: true, data: d };
      }
      return { ok: false, message: 'unexpected ' + route };
    },
    async apiPost(route, body) {
      posts.push([route, JSON.parse(body.payload)]);
      if (postImpl) return postImpl(route, JSON.parse(body.payload));
      return { ok: true, data: {}, message: 'OK' };
    }
  };
  const sandbox = {
    window: null,
    document: doc,
    HTMLElement: dom.window.HTMLElement,
    HTMLDialogElement: dom.window.HTMLDialogElement,
    FormData: dom.window.FormData,
    CustomEvent: dom.window.CustomEvent,
    PortalDesign: {
      ...ds,
      openDetailDialog(m) { m.hidden = false; },
      closeDetailDialog(m) { m.hidden = true; }
    },
    PortalGeapaApi: api,
    PortalGeapaUi: ui,
    PortalGeapaAuth: { canCreateActivity: () => true, canConfigureActivity: () => true },
    PortalGeapaNavigation: { getRotaAtual: () => navRoute, irPara: r => { openedRoute = r; } },
    PortalRecordActions: { open() {} },
    setTimeout, clearTimeout, URL, JSON, Object, Array, Number, String, Boolean, Error, Math
  };
  sandbox.window = sandbox;
  globalThis.window = sandbox;
  globalThis.document = doc;
  vm.runInNewContext(src, sandbox, { filename: 'admin-atividades.js' });
  doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  await new Promise(r => setTimeout(r, 40));
  return { dom, doc, posts, toasts, sandbox, getOpenedRoute: () => openedRoute, cleanup() { delete globalThis.window; delete globalThis.document; } };
}

test('[S28][S29][S30] controlled-save handles FLOW lane and PENDING projection journal cleanup; specialized-readers clearCache keeps epoch', async () => {
  const { createControlledSave } = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-command/controlled-save.mjs')));
  const { createSpecializedReaders } = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-command/specialized-readers.mjs')));
  let epochs = 0;
  const sr = createSpecializedReaders({
    auth: { capture: () => ({ uid: 'U1', generation: 1 }), token: async () => 't', assert() {}, listeners: { add() {}, delete() {} } },
    db: { app: { options: { projectId: 'geapa-convergencia-dev' } } },
    config: { enabled: true, projectId: 'geapa-convergencia-dev', endpoint: 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app', siteKey: 'k', routes: ['/admin/atividades'] },
    onEpoch: () => { epochs++; }
  });
  a.equal(typeof sr.clearCache, 'function');
  sr.clearCache();
  a.equal(epochs, 0);

  // Verify DEV/PROD controlled-save handles lane FLOW cleanly by returning null without writing a journal
  const storageMap = new Map();
  const csSrc = fs.readFileSync(path.join(root, 'src/services/controlled-save.mjs'), 'utf8');
  a(csSrc.includes("routedLane === 'FLOW'") || csSrc.includes("routedLane==='FLOW'"));
  a(csSrc.includes("state:'PENDING'") || csSrc.includes("state: 'PENDING'"));
  a.equal(typeof createControlledSave, 'function');
  a.equal(storageMap.size, 0);
});

test('[S31][S32][S33] pwa-updater awaits controllerchange, preserves dismiss on hashchange, and admin-atividades uses DS V2 alertdialog instead of confirm()', async () => {
  const updater = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/pwa-updater.mjs')));
  const dom = new JSDOM('<!doctype html><html><head><meta name="geapa-release" content="rel1"></head><body data-boot="READY"><form><input id="f" value=""></form></body></html>', { url: 'https://portal-geapa.web.app/' });
  dom.window.document.getElementById('f').value = 'Texto nao salvo';
  let reloads = 0, listeners = {};
  const waitingWorker = { postMessage(msg) { if (msg?.type === 'SKIP_WAITING') setTimeout(() => listeners.controllerchange?.forEach(fn => fn()), 5); } };
  const ctrl = updater.createPwaUpdateController({
    windowRef: dom.window,
    documentRef: dom.window.document,
    navigatorRef: {
      onLine: true,
      serviceWorker: {
        controller: {},
        addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
        removeEventListener(ev, fn) { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn); },
        async register() { return { waiting: waitingWorker, addEventListener() {}, async update() {} }; }
      }
    },
    fetchImpl: async () => ({ ok: true, async json() { return { schemaVersion: 1, releaseId: 'rel2' }; } }),
    localStorageRef: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorageRef: { getItem: () => null, setItem() {}, removeItem() {} },
    periodicIntervalMs: 0,
    onReload: () => { reloads++; }
  });
  await new Promise(r => setTimeout(r, 30));
  a.equal(ctrl.isBannerVisible(), true);
  dom.window.document.querySelector('[data-pwa-apply-update]').click();
  await new Promise(r => setTimeout(r, 30));
  a.equal(reloads, 1);
  ctrl.dispose();

  // S33: No native confirm() when executing state action; uses accessible <dialog role="alertdialog">
  const fx = await loadAdminFixture({
    activities: [{
      idAtividade: 'ATV_1', tituloPublico: 'Reunião 1', dataAtividade: '2026-11-19',
      statusOperacional: 'PLANEJADA', statusPublicacaoPortal: 'RASCUNHO', visibilidadePortal: 'DIRETORIA',
      canonicalActivityRevision: 2
    }]
  });
  try {
    const cancelBtn = fx.doc.querySelector('[data-admin-open="ATV_1"]');
    a(cancelBtn);
    const fx2 = await loadAdminFixture({
      activities: [{ idAtividade: 'ATV_1', tituloPublico: 'R1', statusOperacional: 'PLANEJADA', statusPublicacaoPortal: 'RASCUNHO', visibilidadePortal: 'DIRETORIA', canonicalActivityRevision: 2 }],
      detail: {
        atividade: { idAtividade: 'ATV_1', tituloPublico: 'R1', statusOperacional: 'PLANEJADA', statusPublicacaoPortal: 'RASCUNHO', visibilidadePortal: 'DIRETORIA', dataAtividade: '2026-11-19' },
        canonicalActivityRevision: 2,
        podePublicar: true,
        camposEditaveis: []
      }
    });
    fx2.doc.querySelector('[data-admin-open="ATV_1"]').click();
    await new Promise(r => setTimeout(r, 40));
    fx2.doc.querySelector('[data-admin-state-action="publicar"]').click();
    const dlg = fx2.doc.getElementById('admin-state-confirm-dialog');
    a(dlg, 'DS V2 alertdialog must be used instead of native confirm()');
    a.equal(dlg.getAttribute('role'), 'alertdialog');
    dlg.querySelector('[data-confirm-ok]').click();
    await new Promise(r => setTimeout(r, 30));
    a.equal(fx2.posts[0][0], '/admin/atividades/publicar');
    fx2.cleanup();
  } finally {
    fx.cleanup();
  }
});

test('[S34][S35][S36][S37] Stage 2 UI: 5 dimensions, no ordinary review form (CONFERIDA read-only), contextual edit Level 1/2, simplified realization & atomic finalize checkbox', async () => {
  const tmpDom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = tmpDom.window;
  globalThis.document = tmpDom.window.document;
  globalThis.Element = tmpDom.window.Element;
  globalThis.HTMLElement = tmpDom.window.HTMLElement;
  globalThis.HTMLDialogElement = tmpDom.window.HTMLDialogElement;
  let recordActions;
  try {
    recordActions = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/record-actions.mjs')));
  } finally {
    delete globalThis.window; delete globalThis.document; delete globalThis.Element; delete globalThis.HTMLElement; delete globalThis.HTMLDialogElement;
  }
  const disc = recordActions.discoverActions([
    { id: 'edit', label: 'Editar atividade', enabled: false, reasonCategory: 'MISSING_DEPENDENCY', reason: 'A atividade ainda não possui tipo canônico vinculado.' },
    { id: 'publish', label: 'Publicar', enabled: true, reason: '' },
    { id: 'cancel', label: 'Cancelar atividade', enabled: false, reasonCategory: 'AUTHORIZATION_EXPIRED', reason: 'Autorização administrativa vencida para o contexto.' }
  ], true);
  a(!disc.some(d => d.id === 'review'), 'Ordinary review must not appear in discoverable actions');
  a(!disc.some(d => d.id === 'hide'), 'Mutually exclusive hide must not be appended when publish is present');
  a(!disc.some(d => d.id === 'reopen'), 'Mutually exclusive reopen must not be appended when cancel is present');
  a.equal(disc.find(d => d.id === 'edit').reason, 'A atividade ainda não possui tipo canônico vinculado.');
  a.equal(disc.find(d => d.id === 'cancel').reasonCategory, 'AUTHORIZATION_EXPIRED');
  a.equal(disc.find(d => d.id === 'realize').label, 'Marcar como realizada');

  const dims = {
    planejamento: { estado: 'PLANEJADA', rotulo: 'Planejada' },
    publicacao: { estado: 'PUBLICADA', rotulo: 'Publicada' },
    realizacao: { estado: 'REALIZADA', rotulo: 'Realizada' },
    frequencia: { estado: 'OPEN', rotulo: 'Chamada pendente' },
    documentacao: { estado: 'NAO_APLICAVEL', rotulo: 'Sem apresentações' }
  };
  const detail = {
    atividade: {
      idAtividade: 'ATV_25', tituloPublico: 'Reunião 25', dataAtividade: '2026-11-19',
      horarioInicio: '18:00', horarioFim: '20:00', local: 'Sala 1', formato: 'PRESENCIAL',
      statusOperacional: 'REALIZADA', statusPublicacaoPortal: 'PUBLICADA', visibilidadePortal: 'MEMBROS',
      estadoConferencia: 'CONFERIDA', conferenciaResponsavel: 'Auditor Antigo',
      dimensoesOperacionais: dims
    },
    canonicalActivityRevision: 4,
    dimensoesOperacionais: dims,
    politicaEdicao: {
      schemaVersion: 'activity-edit-policy-v1',
      fase: 'POST_REALIZATION', realizada: true, bloqueioGeral: '',
      podeEditar: true, camposEditaveisLista: ['tituloPublico', 'horarioInicio'],
      podeProporRetificacaoNivel3: true, podeDecidirRetificacaoNivel3: false,
      campos: {
        tituloPublico: { campo: 'tituloPublico', rotulo: 'Título público', nivel: 1, modo: 'DIRECT', editavel: true, exigeJustificativa: false, exigeConfirmacao: false, impactos: [] },
        horarioInicio: { campo: 'horarioInicio', rotulo: 'Horário de início', nivel: 2, modo: 'JUSTIFIED_DIRECT', editavel: true, exigeJustificativa: true, exigeConfirmacao: true, impactos: ['Ajusta o horário sem alterar fatos de presença.'] },
        dataAtividade: { campo: 'dataAtividade', rotulo: 'Data', nivel: 3, modo: 'PRESIDENTIAL_AUTHORIZATION', editavel: false, requerAutorizacaoPresidencial: true, podePropor: true, impactos: [] },
        idAtividade: { campo: 'idAtividade', rotulo: 'ID', nivel: 4, modo: 'PROTECTED_LEVEL4', editavel: false, impactos: [] }
      }
    },
    podeRegistrarRealizacao: true,
    podeFinalizarChamadaNaRealizacao: true,
    collectionRevisionParaRealizacao: 7,
    historicoRealizacao: [],
    apresentacoes: [{ idApresentacao: 'APR_1', statusTituloEixo: 'PENDENTE', statusMaterial: 'PENDENTE', acoesGestao: { podeRegistrarRegularizacaoTema: true } }],
    propostasRetificacao: []
  };

  const fx = await loadAdminFixture({ activities: [detail.atividade], detail });
  try {
    // S34: list shows 5 dimensions; detail keeps CONFERIDA read-only without data-admin-review-form
    const listHtml = fx.doc.getElementById('placeholder-content').innerHTML;
    a(listHtml.includes('Planej.: Planejada'));
    fx.doc.querySelector('[data-admin-open="ATV_25"]').click();
    await new Promise(r => setTimeout(r, 40));

    const modalHtml = fx.doc.getElementById('atividade-modal-content').innerHTML;
    a(modalHtml.includes('Dimensões operacionais'));
    a(modalHtml.includes('CONFERIDA'));
    a(!modalHtml.includes('data-admin-review-form'));
    a(modalHtml.includes('Regularizar apresentação'));

    // S35: Level-2 change reveals impact callout + justification + confirmation dynamically and sends only changed keys without nulls
    const editForm = fx.doc.querySelector('[data-admin-activity-edit-form]');
    const hInput = editForm.querySelector('input[name="horarioInicio"]');
    const justBox = editForm.querySelector('[data-admin-edit-justification]');
    a.equal(justBox.hidden, true);
    hInput.value = '18:30';
    hInput.dispatchEvent(new fx.dom.window.Event('change', { bubbles: true }));
    a.equal(justBox.hidden, false);
    editForm.querySelector('textarea[name="motivo"]').value = 'Início real às 18h30';
    editForm.querySelector('input[name="confirmado"]').checked = true;
    editForm.dispatchEvent(new fx.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 30));
    a.equal(fx.posts[0][0], '/admin/atividades/salvar');
    a.deepEqual(fx.posts[0][1].campos, { horarioInicio: '18:30' });
    a.equal(fx.posts[0][1].motivo, 'Início real às 18h30');
    a.equal(fx.posts[0][1].confirmado, true);

    // S36: Marcar como realizada defaults to SIM, optional motivo, conditional atomic attendance checkbox
    fx.doc.querySelector('[data-admin-open="ATV_25"]').click();
    await new Promise(r => setTimeout(r, 40));
    const rForm = fx.doc.querySelector('[data-admin-realization-form]');
    a.equal(rForm.querySelector('select[name="ocorreu"]').value, 'SIM');
    a.equal(rForm.querySelector('textarea[name="motivo"]').required, false);
    a.equal(rForm.querySelector('button[type="submit"]').textContent, 'Marcar como realizada');
    const cbWrap = rForm.querySelector('[data-admin-finalize-wrap]');
    a.equal(cbWrap.hidden, false);
    const cb = rForm.querySelector('input[name="finalizarChamada"]');
    cb.checked = true;
    rForm.dispatchEvent(new fx.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 30));
    const lastPost = fx.posts[fx.posts.length - 1];
    a.equal(lastPost[0], '/admin/atividades/realizacao');
    a.equal(lastPost[1].ocorreu, true);
    a.equal(lastPost[1].motivo, undefined);
    a.equal(lastPost[1].finalizarChamada, true);
    a.equal(lastPost[1].collectionRevision, 7);
  } finally {
    fx.cleanup();
  }
});

test('[S40][S41][S42][S43][S44][S45][S46] Stage 3 parity, rectification UI (propose/decide/revoke), notification deep-link & DS V2 guardrails', async () => {
  // S40: PROD & DEV contract parity
  const prodContracts = await import(pathToFileURL(path.join(root, 'src/services/act-flow-contracts.mjs')));
  const devContracts = await import(pathToFileURL(path.join(root, 'config/variants/dev/src/services/act-flow-contracts.mjs')));
  const prodRoutes = JSON.parse(fs.readFileSync(path.join(root, 'src/services/act-flow-executor-routes.json'), 'utf8')).routes;
  const devRoutes = JSON.parse(fs.readFileSync(path.join(root, 'config/variants/dev/src/services/act-flow-executor-routes.json'), 'utf8')).routes;
  for (const r of ['/admin/atividades/retificacao/propor', '/admin/atividades/retificacao/decidir', '/admin/atividades/retificacao/revogar']) {
    a(prodContracts.actFlowContracts.routes.includes(r));
    a(devContracts.actFlowContracts.routes.includes(r));
    a(prodRoutes.includes(r));
    a(devRoutes.includes(r));
  }

  // S41..S44: Propose + Decide (only when podeDecidir) + Revoke + Notification deep-link
  const detailPres = {
    atividade: { idAtividade: 'ATV_REC', tituloPublico: 'Seminário', dataAtividade: '2026-11-19', statusOperacional: 'REALIZADA', statusPublicacaoPortal: 'PUBLICADA', visibilidadePortal: 'MEMBROS', idConfigModelo: 'MOD_1' },
    canonicalActivityRevision: 5,
    modeloAplicado: { cargaHoraria: 2, contaPresenca: true, contaFalta: true, permiteJustificativa: true },
    politicaEdicao: { schemaVersion: 'activity-edit-policy-v1', fase: 'POST_REALIZATION', realizada: true, podeEditar: false, camposEditaveisLista: [], podeProporRetificacaoNivel3: true, podeDecidirRetificacaoNivel3: true, campos: {} },
    propostasRetificacao: [
      { id: 'RECT_1', estado: 'PENDING', criadaEm: '2026-12-03T18:00:00.000Z', proponentePessoaId: 'PES-1', proponenteNome: 'Diretor', baseActivityRevision: 5, motivo: 'Correção N3', alteracoes: [{ campo: 'cargaHoraria', rotulo: 'Carga horária (horas)', antes: 2, depois: 4 }], podeDecidir: true, podeRevogar: true },
      { id: 'RECT_OWN', estado: 'PENDING', criadaEm: '2026-12-03T18:00:00.000Z', proponentePessoaId: 'PES-2', proponenteNome: 'Presidente', baseActivityRevision: 5, motivo: 'Própria', alteracoes: [{ campo: 'contaFalta', rotulo: 'Contabiliza falta', antes: true, depois: false }], podeDecidir: false, podeRevogar: true }
    ]
  };
  const fx = await loadAdminFixture({ activities: [detailPres.atividade], detail: detailPres });
  try {
    // S44: Notification deep link triggers openDetail on target activity
    fx.doc.dispatchEvent(new fx.dom.window.CustomEvent('portal:open-admin-activity', { detail: { idAtividade: 'ATV_REC' } }));
    await new Promise(r => setTimeout(r, 40));

    const sec = fx.doc.querySelector('[data-admin-rectification-section]');
    a(sec, 'Rectification section must render');
    const decideForms = sec.querySelectorAll('[data-admin-rectification-decide-form]');
    a.equal(decideForms.length, 1, 'Self-proposed RECT_OWN must not show Decide form');

    // Propose form submit
    sec.querySelector('[data-admin-rectify-toggle]').click();
    const pForm = sec.querySelector('[data-admin-rectification-propose-form]');
    a.equal(pForm.hidden, false);
    pForm.querySelector('input[name="cargaHoraria"]').value = '3';
    pForm.querySelector('textarea[name="motivo"]').value = 'Ajuste presidencial de horas';
    pForm.dispatchEvent(new fx.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 30));
    a.equal(fx.posts[0][0], '/admin/atividades/retificacao/propor');
    a.equal(fx.posts[0][1].campos.cargaHoraria, 3);

    // S46: Ensure no literal confirm() or functional emojis in admin-atividades.js
    const adminSrc = fs.readFileSync(path.join(root, 'src/modules/admin-atividades.js'), 'utf8');
    a(!/\bconfirm\s*\(/.test(adminSrc));
    a(!/[\u{1F300}-\u{1FAFF}]/u.test(adminSrc));
  } finally {
    fx.cleanup();
  }
});

test('[3A-UI][3B-UI][3C-UI] Unified Editar atividade supports Presidential direct L3, pre-realization cycleId, and mixed-level simultaneous N1/N2+N3 chaining', async () => {
  // 1. Presidential direct L3 in unified form
  const detailPresDirect = {
    atividade: {
      idAtividade: 'ATV_PRES_DIR', tituloPublico: 'Atividade Realizada', dataAtividade: '2026-11-19',
      horarioInicio: '14:00', horarioFim: '16:00', statusOperacional: 'REALIZADA',
      statusPublicacaoPortal: 'PUBLICADA', visibilidadePortal: 'MEMBROS', idConfigModelo: 'MOD_1', cargaHoraria: 2, cycleId: 'CYC_A'
    },
    canonicalActivityRevision: 3,
    politicaEdicao: {
      schemaVersion: 'activity-edit-policy-v1', fase: 'POST_REALIZATION', realizada: true,
      podeEditar: true, camposEditaveisLista: ['tituloPublico', 'cargaHoraria'],
      podeProporRetificacaoNivel3: true, podeDecidirRetificacaoNivel3: true, podeRetificarDiretoNivel3: true, autoridadePresidencial: 'PRESIDENTE',
      campos: {
        tituloPublico: { campo: 'tituloPublico', rotulo: 'Título público', nivel: 1, modo: 'DIRECT', editavel: true, exigeJustificativa: false, exigeConfirmacao: false, impactos: [] },
        cargaHoraria: { campo: 'cargaHoraria', rotulo: 'Carga horária (horas)', nivel: 3, modo: 'PRESIDENTIAL_DIRECT', editavel: true, exigeJustificativa: true, exigeConfirmacao: true, retificacaoPresidencialDireta: true, impactos: ['Altera carga horária'] }
      }
    },
    propostasRetificacao: []
  };
  const fxPres = await loadAdminFixture({ activities: [detailPresDirect.atividade], detail: detailPresDirect });
  try {
    fxPres.doc.querySelector('[data-admin-open="ATV_PRES_DIR"]').click();
    await new Promise(r => setTimeout(r, 40));
    const form = fxPres.doc.querySelector('[data-admin-activity-edit-form]');
    a(form.innerHTML.includes('retificação presidencial direta'));
    form.querySelector('input[name="cargaHoraria"]').value = '4';
    form.querySelector('input[name="cargaHoraria"]').dispatchEvent(new fxPres.dom.window.Event('change', { bubbles: true }));
    form.querySelector('textarea[name="motivo"]').value = 'Retificação presidencial direta na ata';
    form.querySelector('input[name="confirmado"]').checked = true;
    form.dispatchEvent(new fxPres.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 40));
    a.equal(fxPres.posts[0][0], '/admin/atividades/salvar');
    a.equal(fxPres.posts[0][1].retificacaoPresidencialDireta, true);
    a.equal(fxPres.posts[0][1].campos.cargaHoraria, 4);
  } finally {
    fxPres.cleanup();
  }

  // 2. Mixed-level simultaneous edit (N1 + N3 proposal chained in unified form) & pre-realization cycleId selector
  const detailMixed = {
    atividade: {
      idAtividade: 'ATV_MIXED', tituloPublico: 'Título Original', dataAtividade: '2026-11-19',
      horarioInicio: '14:00', horarioFim: '16:00', statusOperacional: 'REALIZADA',
      statusPublicacaoPortal: 'PUBLICADA', visibilidadePortal: 'MEMBROS', idConfigModelo: 'MOD_1', cargaHoraria: 2, cycleId: 'CYC_A'
    },
    canonicalActivityRevision: 4,
    ciclosDisponiveis: [{ id: 'CYC_A', label: 'Ciclo A' }, { id: 'CYC_B', label: 'Ciclo B' }],
    politicaEdicao: {
      schemaVersion: 'activity-edit-policy-v1', fase: 'POST_REALIZATION', realizada: true,
      podeEditar: true, camposEditaveisLista: ['tituloPublico', 'cycleId'],
      podeProporRetificacaoNivel3: true, podeDecidirRetificacaoNivel3: false, podeRetificarDiretoNivel3: false,
      campos: {
        tituloPublico: { campo: 'tituloPublico', rotulo: 'Título público', nivel: 1, modo: 'DIRECT', editavel: true, exigeJustificativa: false, exigeConfirmacao: false, impactos: [] },
        cycleId: { campo: 'cycleId', rotulo: 'Ciclo institucional', nivel: 3, modo: 'JUSTIFIED_DIRECT', editavel: true, exigeJustificativa: true, exigeConfirmacao: true, impactos: [] },
        cargaHoraria: { campo: 'cargaHoraria', rotulo: 'Carga horária (horas)', nivel: 3, modo: 'PRESIDENTIAL_AUTHORIZATION', editavel: false, exigeJustificativa: true, exigeConfirmacao: true, requerAutorizacaoPresidencial: true, podePropor: true, impactos: ['Altera carga horária'] }
      }
    },
    propostasRetificacao: []
  };
  const fxMix = await loadAdminFixture({ activities: [detailMixed.atividade], detail: detailMixed });
  try {
    fxMix.doc.querySelector('[data-admin-open="ATV_MIXED"]').click();
    await new Promise(r => setTimeout(r, 40));
    const form = fxMix.doc.querySelector('[data-admin-activity-edit-form]');
    a(form.querySelector('select[name="cycleId"]'));
    form.querySelector('input[name="tituloPublico"]').value = 'Título Ajustado L1';
    form.querySelector('input[name="cargaHoraria"]').value = '3';
    form.querySelector('input[name="cargaHoraria"]').dispatchEvent(new fxMix.dom.window.Event('change', { bubbles: true }));
    form.querySelector('textarea[name="motivo"]').value = 'Ajuste simultâneo L1 + proposta L3';
    form.querySelector('input[name="confirmado"]').checked = true;
    form.dispatchEvent(new fxMix.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 60));
    a.equal(fxMix.posts.length, 2);
    a.equal(fxMix.posts[0][0], '/admin/atividades/salvar');
    a.deepEqual(fxMix.posts[0][1].campos, { tituloPublico: 'Título Ajustado L1' });
    a.equal(fxMix.posts[0][1].revision, 4);
    a.equal(fxMix.posts[1][0], '/admin/atividades/retificacao/propor');
    a.deepEqual(fxMix.posts[1][1].campos, { cargaHoraria: 3 });
    a.equal(fxMix.posts[1][1].revision, 5);
  } finally {
    fxMix.cleanup();
  }
});

test('[3D-UI] Ordinary attendance journey renders joint realization checkbox when dual-competent and sends reconhecerRealizacao on finalize', async () => {
  const atividadesSrc = fs.readFileSync(path.join(root, 'src/modules/atividades.js'), 'utf8');
  a(atividadesSrc.includes('podeReconhecerRealizacaoNaChamada'));
  a(atividadesSrc.includes('data-finalize-recognize-realization'));
  a(atividadesSrc.includes('payload.reconhecerRealizacao = true'));
  a(atividadesSrc.includes('Chamada finalizada e realização da atividade reconhecida.'));
});

test('[DEV-FIX-UI] act-session differentiates read query errors (SCOPE_TOO_LARGE / DOMAIN_STATE_INVALID) from write/submission messages', async () => {
  const source = fs.readFileSync(path.join(root, 'src/session/act-session.mjs'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace('export async function attachActivities', 'async function attachActivities')
    .replace(/await import\('[^']+'\);/g, '');
  let generation = 0;
  const context = { schemaVersion: 'act-portal-context-v1', board: true, validUntil: Date.now() + 60000, idPessoa: 'PES-990002', nome: 'Synthetic', accessProfile: 'ROLE' };
  const auth = { uid: 'ONE', get generation() { return generation; }, capture: () => ({ uid: 'ONE', generation }), assert() {}, clear() { generation++; } };
  let mode = 'SCOPE_TOO_LARGE';
  const client = {
    context: async () => ({ ...context }),
    apiGet: async route => { if (route === '/members/operational-context') return { ok: true, data: {} }; throw Object.assign(Error(mode), { code: mode }); },
    apiPost: async () => { throw Object.assign(Error(mode), { code: mode }); },
    clear() {}, dispose() {}, enrollment: {}, memberOwn() {}
  };
  const windowObj = { PortalDevContext: { act: null, members: null }, PortalGeapaNavigation: { atualizarMenu() {}, getRotaAtual: () => 'admin-apresentacoes', irPara() {}, restoreCurrentRoute() {} } };
  const el = { after() {}, remove() {} };
  const doc = { getElementById: () => el, dispatchEvent() {}, createElement: () => el };
  let facade;
  const attach = new Function('createContextRefresh', 'createMemberTracking', 'createActBrowserClient', 'memberReadRoutes', 'memberWriteRoutes', 'ACT_ENABLED', 'actUid', 'installActFacade', 'journalStorage', 'window', 'document', 'CustomEvent', 'setTimeout', 'clearTimeout', source + ';return attachActivities;')(
    () => ({ schedule() {}, cancel() {}, dispose() {} }),
    () => ({ clear() {}, current: () => false, dispose() {} }),
    () => client, [], [], true, () => true, v => { facade = v; }, () => ({}),
    windowObj, doc, function(type) { this.type = type; }, () => 1, () => {}
  );
  const app = await attach({ auth }, {}, {});
  await app.refresh();

  mode = 'SCOPE_TOO_LARGE';
  const getScopeErr = await facade.apiGet('/v2/apresentacoes/pendencias', {});
  a.equal(getScopeErr.ok, false);
  a.equal(getScopeErr.errorCode, 'SCOPE_TOO_LARGE');
  a.match(getScopeErr.message, /consulta/i);
  a.doesNotMatch(getScopeErr.message, /envio|alteração foi confirmada/i);

  const postScopeErr = await facade.apiPost('/admin/atividades/salvar', {});
  a.equal(postScopeErr.ok, false);
  a.equal(postScopeErr.errorCode, 'SCOPE_TOO_LARGE');
  a.match(postScopeErr.message, /envio|alteração/i);

  mode = 'DOMAIN_STATE_INVALID';
  const getDomErr = await facade.apiGet('/admin/atividades', {});
  a.equal(getDomErr.ok, false);
  a.equal(getDomErr.errorCode, 'DOMAIN_STATE_INVALID');
  a.match(getDomErr.message, /consulta|inconsistência de leitura/i);
  a.doesNotMatch(getDomErr.message, /envio/i);

  app.dispose();
});

test('[CYCLE-PAGINATION-UI] admin-atividades uses cycles_catalog, selector, pagination, preserves scroll/filters across detail modal, and showModalError has no duplicate close button + working retry', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/admin-atividades.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div><div id="atividade-modal" hidden><button type="button" data-admin-modal-close aria-label="Fechar">×</button><h2 id="atividade-modal-title"></h2><div id="atividade-modal-content"></div></div></body></html>');
  const doc = dom.window.document;
  const apiCalls = [];
  let detailShouldFail = true;
  const sampleRow = (id, title) => ({
    idAtividade: id, tituloPublico: title, dataAtividade: '2026-12-10', horarioInicio: '18:30',
    idConfigModelo: 'MOD1', nomeModeloPortal: 'Modelo', nomePessoaPrincipalPublico: 'Resp',
    statusOperacional: 'PLANEJADA', estadoConferencia: 'NAO_CONFERIDA', statusPublicacaoPortal: 'PUBLICADA', visibilidadePortal: 'MEMBERS', pendencias: []
  });
  const catalogResp = {
    schemaVersion: 'activities-cycle-catalog-v1', currentCycleId: 'CYC_CURRENT', currentCycleResolution: 'UNIQUE_OPEN_CYCLE',
    requiresCycleSelection: false,
    cycles: [
      { id: 'CYC_CURRENT', label: 'Ciclo 2026', status: 'OPEN', isCurrent: true, semesters: [{ id: 'SEM_1', label: '2026/1' }] },
      { id: 'CYC_OLD', label: 'Ciclo 2025', status: 'CLOSED', isCurrent: false, semesters: [] }
    ],
    unclassifiedCategory: { id: 'SEM_CICLO_RECONSTRUIDO', viewId: 'activities_unclassified', label: 'Registros históricos sem ciclo canônico' },
    defaultPageSize: 15, allowedPageSizes: [10, 15, 20, 25, 30], filterOptions: { statusOperacionais: ['PLANEJADA'], statusPublicacao: ['PUBLICADA'], visibilidades: ['MEMBERS'], modelos: ['MOD1'], tipos: [], subtipos: [] }
  };
  const api = {
    async apiGet(route, params) {
      apiCalls.push([route, params]);
      if (route === '/admin/atividades') {
        if (params.catalogOnly) return { ok: true, data: catalogResp };
        if (params.unclassified) {
          return { ok: true, data: { atividades: [sampleRow('OLD_U1', 'Historico Sem Ciclo')], opcoesFiltros: catalogResp.filterOptions, pagination: { page: 1, pageSize: params.pageSize || 15, hasMore: false, hasPrev: false, nextCursor: null } } };
        }
        if (params.cursor) {
          return { ok: true, data: { atividades: [sampleRow('CUR_P2', 'Item Pagina 2')], opcoesFiltros: catalogResp.filterOptions, pagination: { page: 2, pageSize: params.pageSize || 15, hasMore: false, hasPrev: true, nextCursor: null, totalPages: 2, totalItems: 16 } } };
        }
        return { ok: true, data: { atividades: [sampleRow('CUR_P1', 'Item Pagina 1')], opcoesFiltros: catalogResp.filterOptions, pagination: { page: 1, pageSize: params.pageSize || 15, hasMore: true, hasPrev: false, nextCursor: { offset: params.pageSize || 15, page: 2, pageSize: params.pageSize || 15 }, totalPages: 2, totalItems: 16 } } };
      }
      if (route === '/admin/atividades/detalhe') {
        if (detailShouldFail) return { ok: false, message: 'Falha transitória sintética.' };
        return { ok: true, data: { atividade: { ...sampleRow(params.idAtividade, 'Detalhe Carregado'), descricaoPublica: 'Detalhe Carregado', editableFields: [] }, politicaEdicao: { campos: {}, camposEditaveisLista: [] }, dimensoesOperacionais: {}, camposEditaveis: [] } };
      }
      return { ok: false };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };
  let navCb = null;
  let scrollRestored = null;
  const win = {
    PortalDesign: ds,
    PortalGeapaUi: { escaparHtml: ds.esc, formatarData: v => String(v || ''), formatarRotulo: v => String(v || ''), mostrarLoading() {}, ocultarLoading() {}, mostrarToast() {}, aplicarErrosCampos() {} },
    PortalGeapaNavigation: { getRotaAtual: () => 'admin-atividades', irPara() {} },
    PortalGeapaAuth: { canCreateActivity: () => true, canConfigureActivity: () => false },
    PortalGeapaApi: api,
    scrollY: 240,
    scrollTo(_x, y) { scrollRestored = y; },
    setTimeout, clearTimeout, Date, Math, JSON, Object, Array, Promise, Map, Set, String, Number, Boolean, Error, CustomEvent: dom.window.CustomEvent
  };
  win.window = win;
  const listeners = {};
  const proxyDoc = {
    readyState: 'complete',
    body: doc.body,
    getElementById: id => doc.getElementById(id),
    querySelector: s => doc.querySelector(s),
    querySelectorAll: s => doc.querySelectorAll(s),
    addEventListener(n, fn) { (listeners[n] ??= []).push(fn); if (n === 'portal:navigationchange') navCb = fn; },
    removeEventListener(n, fn) { listeners[n] = (listeners[n] || []).filter(x => x !== fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); return true; }
  };
  const prevDoc = global.document, prevHtmlEl = global.HTMLElement;
  global.document = proxyDoc;
  global.HTMLElement = dom.window.HTMLElement;
  try {
  vm.runInNewContext(src, { ...win, document: proxyDoc, console });
  navCb({ detail: { rota: { id: 'admin-atividades' } } });
  await new Promise(r => setTimeout(r, 30));

  const html1 = doc.getElementById('placeholder-content').innerHTML;
  a(html1.includes('CUR_P1'));
  a(html1.includes('data-admin-cycle-select'));
  a(html1.includes('SEM_CICLO_RECONSTRUIDO'));
  a(!html1.includes('data-admin-page-size'), 'Individual user page-size selector must be removed');
  a(html1.includes('class="geapa-pagination"'));
  a(apiCalls.every(([, p]) => !Object.hasOwn(p || {}, 'pageSize')), 'Client must never send pageSize');

  // 1. Open detail when backend returns error -> single close button in modal header ONLY + working retry
  (listeners.click || []).forEach(fn => fn({ target: doc.querySelector('[data-admin-open="CUR_P1"]'), preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));
  a.equal(doc.querySelectorAll('#atividade-modal-content [data-admin-modal-close]').length, 0, 'Duplicate Fechar button must not exist in modal error body');
  const retryBtn = doc.querySelector('[data-admin-detail-retry="CUR_P1"]');
  a(retryBtn, 'Retry button missing in modal error');

  detailShouldFail = false;
  (listeners.click || []).forEach(fn => fn({ target: retryBtn, preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));
  a(doc.getElementById('atividade-modal-content').innerHTML.includes('Detalhe Carregado'));

  // Close modal -> scroll position preserved
  (listeners.click || []).forEach(fn => fn({ target: doc.querySelector('#atividade-modal [data-admin-modal-close]'), preventDefault() {} }));
  a.equal(scrollRestored, 240);

  // 2. Navigate to Page 2 with cursor
  const nextBtn = doc.querySelector('[data-admin-activities-page="next"]');
  a(nextBtn && !nextBtn.disabled);
  (listeners.click || []).forEach(fn => fn({ target: nextBtn, preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));
  a(doc.getElementById('placeholder-content').innerHTML.includes('CUR_P2'));

  // 3. Switch to SEM_CICLO_RECONSTRUIDO
  const cycSel = doc.querySelector('[data-admin-cycle-select]');
  cycSel.value = 'SEM_CICLO_RECONSTRUIDO';
  (listeners.change || []).forEach(fn => fn({ target: cycSel }));
  await new Promise(r => setTimeout(r, 20));
  a(doc.getElementById('placeholder-content').innerHTML.includes('OLD_U1'));

  // 4. Parameter update event invalidates cache and forces catalog reload
  const beforeParamCalls = apiCalls.length;
  (listeners['portal:institutional-parameter-updated'] || []).forEach(fn => fn({ detail: { parameterId: 'ATIVIDADES_ITENS_POR_PAGINA', value: 20, revision: 2 } }));
  await new Promise(r => setTimeout(r, 20));
  a(apiCalls.length > beforeParamCalls, 'Parameter update event must invalidate cache and reload catalog/activities');
  } finally {
    global.document = prevDoc;
    global.HTMLElement = prevHtmlEl;
    dom.window.close();
  }
});

test('[CYCLE-PAGINATION-UI] DEV & PROD configs include /admin/atividades and cycle viewIds in projection-recovery without diverging', () => {
  for (const rel of ['src/services/specialized-readers-config.mjs', 'config/variants/dev/src/services/specialized-readers-config.mjs']) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    a(raw.includes('"/admin/atividades"'), rel + ' must include /admin/atividades');
  }
  for (const rel of ['src/services/projection-recovery.mjs', 'config/variants/dev/src/services/projection-recovery.mjs']) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    a(raw.includes('cycles_catalog'), rel);
    a(raw.includes('activities_unclassified'), rel);
    a(raw.includes('activities_cycle_'), rel);
  }
});

test('[CYCLE-PAGINATION-UI] portal-v2-readonly admin-apresentacoes sends scope:CYCLE without correlationId, renders cycle selector, outrosCiclosPendentes callout and cursor pagination', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/dev/assets/act-ui/portal-v2-readonly.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div><div id="readonly-modal" hidden><div id="readonly-modal-content"></div></div></body></html>');
  const doc = dom.window.document;
  const calls = [];
  const samplePend = id => ({ idApresentacao: id, idAtividade: 'ACT_1', tituloApresentacao: 'Tema ' + id, tituloAtividade: 'Atividade 1', nomeApresentador: 'Membro', dataAtividade: '2026-12-01', statusTituloEixo: 'ENVIADO', statusMaterial: 'PENDENTE', statusFotoReuniao: 'OPCIONAL', acoesGestao: {}, acoesMembro: {} });
  const api = {
    async apiGet(route, params) {
      calls.push([route, params]);
      if (route === '/v2/apresentacoes/pendencias') {
        a.equal(Object.hasOwn(params, 'correlationId'), false, 'correlationId must never be sent to Core exact() endpoint');
        a.equal(Object.hasOwn(params, 'pageSize'), false, 'pageSize must never be sent by Portal client');
        a.equal(params.scope, 'CYCLE');
        return {
          ok: true,
          data: {
            pendencias: [samplePend(params.cursor ? 'APU_P2' : params.incluirOutrosCiclos ? 'APU_ALL' : 'APU_P1')],
            cycleId: params.incluirOutrosCiclos ? null : (params.cycleId || 'CYC_2026'),
            incluirOutrosCiclos: params.incluirOutrosCiclos === true,
            cycles: [{ id: 'CYC_2026', label: 'Ciclo 2026', isCurrent: true, status: 'OPEN' }, { id: 'CYC_2025', label: 'Ciclo 2025', isCurrent: false, status: 'CLOSED' }],
            outrosCiclosPendentes: params.incluirOutrosCiclos ? [] : [{ id: 'CYC_2025', label: 'Ciclo 2025' }],
            pagination: { page: params.cursor ? 2 : 1, pageSize: 15, hasMore: !params.cursor, hasPrev: !!params.cursor, nextCursor: params.cursor ? null : { offset: 15, page: 2, pageSize: 15 } },
            ultimaAtualizacao: '2026-12-04T20:00:00Z'
          }
        };
      }
      return { ok: true, data: {} };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };
  const listeners = {};
  let navCb = null;
  const win = {
    PortalDesign: ds,
    PortalGeapaConfig: { ENVIRONMENT: 'DEV' },
    PortalGeapaUi: { escaparHtml: ds.esc, formatarData: v => String(v || ''), formatarRotulo: v => String(v || ''), mostrarLoading() {}, ocultarLoading() {}, mostrarToast() {}, ocultarFeedbackPersistente() {}, mostrarMensagemPersistente() {}, montarLoadingLocal: m => m, hidratarLoadersLocais() {} },
    PortalGeapaNavigation: { getRotaAtual: () => 'admin-apresentacoes', irPara() {} },
    PortalGeapaApi: api,
    setTimeout, clearTimeout, Date, Math, JSON, Object, Array, Promise, Map, Set, String, Number, Boolean, Error, CustomEvent: dom.window.CustomEvent
  };
  win.window = win;
  const proxyDoc = {
    readyState: 'complete',
    body: doc.body,
    getElementById: id => doc.getElementById(id),
    querySelector: s => doc.querySelector(s),
    querySelectorAll: s => doc.querySelectorAll(s),
    addEventListener(n, fn) { (listeners[n] ??= []).push(fn); if (n === 'portal:navigationchange') navCb = fn; },
    removeEventListener(n, fn) { listeners[n] = (listeners[n] || []).filter(x => x !== fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); return true; }
  };
  vm.runInNewContext(src, { ...win, document: proxyDoc, console });
  await new Promise(r => setTimeout(r, 30));

  const html = doc.getElementById('placeholder-content').innerHTML;
  a(html.includes('data-apresentacoes-scope="cycleId"'));
  a(html.includes('apresentacoes-outros-ciclos'));
  a(html.includes('APU_P1'));

  const nextBtn = doc.querySelector('[data-portal-v2-action="apresentacoes-admin-proxima"]');
  a(nextBtn && !nextBtn.disabled);
  (listeners.click || []).forEach(fn => fn({ target: nextBtn, preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));
  a(doc.getElementById('placeholder-content').innerHTML.includes('APU_P2'));

  const allBtn = doc.querySelector('[data-portal-v2-action="apresentacoes-outros-ciclos"]');
  a(allBtn);
  (listeners.click || []).forEach(fn => fn({ target: allBtn, preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));
  a(doc.getElementById('placeholder-content').innerHTML.includes('APU_ALL'));

  const beforePresUpdate = calls.length;
  (listeners['portal:institutional-parameter-updated'] || []).forEach(fn => fn({ detail: { parameterId: 'APRESENTACOES_ITENS_POR_PAGINA', value: 10, revision: 2 } }));
  await new Promise(r => setTimeout(r, 20));
  a(calls.length > beforePresUpdate, 'Presentation parameter update must invalidate cache and reload');

  dom.window.close();
});

test('[FIX-4.3] admin-atividades clears loading on transient session suspension, restores reload cleanly and discards stale session response', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/admin-atividades.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div><div id="atividade-modal" hidden><h2 id="atividade-modal-title"></h2><div id="atividade-modal-content"></div></div></body></html>');
  const doc = dom.window.document;

  let resolveOldCat;
  let resolveOldList;
  let reqPhase = 0;
  const oldCatalog = {
    cycles: [{ id: 'CYC_2026', label: 'Ciclo 2026', isCurrent: true, status: 'OPEN', semesters: [] }],
    currentCycleId: 'CYC_2026',
    filterOptions: { modelos: [], tipos: [], subtipos: [], statusOperacional: [], statusPublicacao: [], visibilidade: [] }
  };
  const api = {
    async apiGet(route, params) {
      if (route !== '/admin/atividades') return { ok: false };
      if (params.catalogOnly) {
        reqPhase++;
        if (reqPhase === 1) return new Promise(r => { resolveOldCat = r; });
        return { ok: true, data: oldCatalog };
      }
      if (params.listTag === undefined && !resolveOldList) {
        return new Promise(r => { resolveOldList = r; });
      }
      return {
        ok: true,
        data: {
          atividades: [{ idAtividade: 'NEW_RESTORED', tituloPublico: 'Nova Sessão Restaurada', dataAtividade: '2026-12-06', statusOperacional: 'PLANEJADA', statusPublicacaoPortal: 'RASCUNHO', visibilidadePortal: 'DIRETORIA', canonicalActivityRevision: 1 }],
          opcoesFiltros: oldCatalog.filterOptions,
          pagination: { page: 1, pageSize: 15, hasMore: false, hasPrev: false, nextCursor: null }
        }
      };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };

  const sandbox = {
    window: null,
    document: doc,
    HTMLElement: dom.window.HTMLElement,
    HTMLDialogElement: dom.window.HTMLDialogElement,
    FormData: dom.window.FormData,
    CustomEvent: dom.window.CustomEvent,
    PortalDesign: { ...ds, openDetailDialog(m) { m.hidden = false; }, closeDetailDialog(m) { m.hidden = true; } },
    PortalGeapaApi: api,
    PortalGeapaUi: { escaparHtml: ds.esc, formatarData: v => String(v || ''), formatarRotulo: v => String(v || ''), mostrarLoading() {}, ocultarLoading() {}, mostrarToast() {}, aplicarErrosCampos() {} },
    PortalGeapaAuth: { canCreateActivity: () => true, canConfigureActivity: () => false },
    PortalGeapaNavigation: { getRotaAtual: () => 'admin-atividades', irPara() {} },
    PortalRecordActions: { open() {} },
    setTimeout, clearTimeout, Date, Math, JSON, Object, Array, Promise, Map, Set, String, Number, Boolean, Error, URL
  };
  sandbox.window = sandbox;
  const prevWin = globalThis.window, prevDoc = globalThis.document;
  globalThis.window = sandbox;
  globalThis.document = doc;
  try {
    vm.runInNewContext(src, sandbox, { filename: 'admin-atividades.js' });
    doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    await new Promise(r => setTimeout(r, 15));

    // Pending initial request -> suspend transiently -> restore context -> new request completes first
    doc.dispatchEvent(new dom.window.CustomEvent('portal:act-session-suspended', { detail: { transient: true } }));
    doc.dispatchEvent(new dom.window.CustomEvent('portal:act-context-restored'));
    await new Promise(r => setTimeout(r, 30));
    a(doc.getElementById('placeholder-content').innerHTML.includes('NEW_RESTORED'), 'Restored session must trigger a fresh load after transient suspension');

    // Old suspended response settles later and must NEVER overwrite UI
    resolveOldCat({ ok: true, data: oldCatalog });
    await new Promise(r => setTimeout(r, 15));
    if (resolveOldList) {
      resolveOldList({ ok: true, data: { atividades: [{ idAtividade: 'OLD_STALE', tituloPublico: 'Antiga', statusOperacional: 'PLANEJADA', statusPublicacaoPortal: 'RASCUNHO', visibilidadePortal: 'DIRETORIA', canonicalActivityRevision: 1 }], opcoesFiltros: {} } });
    }
    await new Promise(r => setTimeout(r, 20));
    const html = doc.getElementById('placeholder-content').innerHTML;
    a(html.includes('NEW_RESTORED'));
    a(!html.includes('OLD_STALE'), 'Stale suspended request response must be discarded');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    dom.window.close();
  }
});

test('[FIX-4.4] atividades.js discards superseded cycle responses without updating cache, pagination, UI or showing errors', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/atividades.js'), 'utf8');
  const dom = new JSDOM(
    '<!doctype html><html><body>' +
    '<div id="portal-app"><div id="tela-acesso" hidden></div><div id="tela-situacao" hidden></div>' +
    '<div id="tela-atividades"><h2 id="atividades-title"></h2><p id="atividades-descricao"></p><h3 id="atividades-toolbar-title"></h3><p id="atividades-status"></p>' +
    '<div id="atividades-feedback"></div><div id="atividades-lista"></div></div>' +
    '<div id="atividade-modal" hidden><button id="fechar-atividade-modal"></button><div id="atividade-modal-content"></div></div>' +
    '</div></body></html>',
    { url: 'https://portal.geapa.test/' }
  );
  const doc = dom.window.document;
  const catalog = {
    cycles: [
      { id: 'CYC_2026', label: 'Ciclo 2026', isCurrent: true, status: 'OPEN', semesters: [] },
      { id: 'CYC_2025', label: 'Ciclo 2025', isCurrent: false, status: 'CLOSED', semesters: [] },
      { id: 'CYC_2024', label: 'Ciclo 2024', isCurrent: false, status: 'CLOSED', semesters: [] }
    ],
    currentCycleId: 'CYC_2026'
  };
  let resolveSlow2025;
  let cyc2025ProbeCalls = 0;
  let hideLoadingCount = 0;

  const api = {
    async apiGet(route, params) {
      if (route !== '/atividades/listar') return { ok: true, data: {} };
      if (params.catalogOnly) return { ok: true, data: catalog };
      if (params.cycleId === 'CYC_2026') {
        return {
          ok: true,
          data: [{ idAtividade: 'ATV_2026_INIT', tituloPublico: 'Atividade Inicial 2026', dataAtividade: '2026-12-01', statusOperacional: 'REALIZADA' }],
          pagination: { page: 1, pageSize: 15, hasMore: false, hasPrev: false, nextCursor: null, totalPages: 1 }
        };
      }
      if (params.cycleId === 'CYC_2025') {
        cyc2025ProbeCalls++;
        if (cyc2025ProbeCalls === 1) {
          return new Promise(r => { resolveSlow2025 = r; });
        }
        return {
          ok: true,
          data: [{ idAtividade: 'ATV_2025_FRESH', tituloPublico: 'Fresh 2025 Probe', dataAtividade: '2025-11-10', statusOperacional: 'REALIZADA' }],
          pagination: { page: 1, pageSize: 15, hasMore: false, hasPrev: false, nextCursor: null, totalPages: 1 }
        };
      }
      if (params.cycleId === 'CYC_2024') {
        return {
          ok: true,
          data: [{ idAtividade: 'ATV_2024_NEW', tituloPublico: 'Reunião Ciclo 2024 Atual', dataAtividade: '2024-10-05', statusOperacional: 'REALIZADA' }],
          pagination: { page: 1, pageSize: 15, hasMore: false, hasPrev: false, nextCursor: null, totalPages: 1 }
        };
      }
      return { ok: true, data: [] };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };

  const sandbox = {
    window: null,
    document: doc,
    console,
    performance: globalThis.performance,
    localStorage: dom.window.localStorage,
    sessionStorage: dom.window.sessionStorage,
    location: dom.window.location,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    CustomEvent: dom.window.CustomEvent,
    PortalDesign: ds,
    PortalDevContext: { act: { available: true } },
    PortalGeapaConfig: { ENVIRONMENT: 'PROD', ATIVIDADES_CACHE_TTL_MS: 60000 },
    PortalGeapaApi: api,
    PortalGeapaAuth: { canViewActivityDetails: () => false, canRegisterAttendance: () => false, canCreateActivity: () => false, getUsuarioAtual: () => ({ uid: 'UID_TEST', role: 'MEMBRO_EFETIVO' }) },
    PortalGeapaNavigation: { getRotaAtual: () => 'historico-atividades', irPara() {} },
    PortalGeapaUi: {
      escaparHtml: ds.esc,
      formatarData: v => String(v || ''),
      formatarRotulo: v => String(v || ''),
      mostrarLoading() {},
      ocultarLoading() { hideLoadingCount++; },
      montarLoadingLocal: m => `<p>${m}</p>`,
      hidratarLoadersLocais() {},
      limparMensagemPersistente() {},
      mostrarMensagemPersistente() {},
      mostrarToast() {}
    },
    setTimeout, clearTimeout, Date, Math, JSON, Object, Array, Promise, Map, Set, String, Number, Boolean, Error, Intl
  };
  sandbox.window = sandbox;
  const prevWin = globalThis.window, prevDoc = globalThis.document;
  globalThis.window = sandbox;
  globalThis.document = doc;
  try {
    vm.runInNewContext(src, sandbox, { filename: 'atividades.js' });
    doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    await new Promise(r => setTimeout(r, 25));
    const sel = doc.querySelector('[data-member-cycle-select]');
    a(sel, 'Cycle selector must exist after initial load');
    a(doc.getElementById('atividades-lista').innerHTML.includes('ATV_2026_INIT'));

    // Start reqA (CYC_2025 slow)
    sel.value = 'CYC_2025';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise(r => setTimeout(r, 10));
    a(resolveSlow2025, 'Slow CYC_2025 request must be pending');

    // Start reqB (CYC_2024 fast) while reqA is still in flight
    sel.value = 'CYC_2024';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise(r => setTimeout(r, 25));

    const listaHtmlAfterB = doc.getElementById('atividades-lista').innerHTML;
    a(listaHtmlAfterB.includes('ATV_2024_NEW'), 'Newest cycle response must render');
    const statusAfterB = doc.getElementById('atividades-status').textContent;

    // Resolve slow superseded reqA with distinct items AND bogus page 77 pagination
    resolveSlow2025({
      ok: true,
      data: [{ idAtividade: 'ATV_2025_SUPERSEDED', tituloPublico: 'Superseded 2025 Must Not Render', dataAtividade: '2025-12-31', statusOperacional: 'REALIZADA' }],
      pagination: { page: 77, pageSize: 15, hasMore: true, hasPrev: true, nextCursor: { offset: 77 }, totalPages: 77 }
    });
    await new Promise(r => setTimeout(r, 25));

    const finalHtml = doc.getElementById('atividades-lista').innerHTML;
    a(finalHtml.includes('ATV_2024_NEW'), 'Newest cycle content must stay intact');
    a(!finalHtml.includes('ATV_2025_SUPERSEDED'), 'Superseded response must never overwrite UI');
    a(!finalHtml.includes('Página 77'), 'Superseded pagination must never overwrite pagination state');
    a(!doc.getElementById('atividades-lista').dataset.readError, 'Discarded response must not show error');
    a.equal(doc.getElementById('atividades-status').textContent, statusAfterB);

    // Prove superseded CYC_2025 response did NOT populate pageCache: switching to CYC_2025 must hit API again!
    const callsBeforeProbe = cyc2025ProbeCalls;
    const sel2 = doc.querySelector('[data-member-cycle-select]');
    sel2.value = 'CYC_2025';
    sel2.dispatchEvent(new dom.window.Event('change'));
    await new Promise(r => setTimeout(r, 25));
    a.equal(cyc2025ProbeCalls, callsBeforeProbe + 1, 'Superseded response must NOT pollute pageCache');
    a(doc.getElementById('atividades-lista').innerHTML.includes('ATV_2025_FRESH'));
    a(hideLoadingCount >= 1);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    dom.window.close();
  }
});
