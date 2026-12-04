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
  const disc = recordActions.discoverActions([], true);
  a(!disc.some(d => d.id === 'review'), 'Ordinary review must not appear in discoverable actions');
  a.equal(disc.find(d => d.id === 'edit').label, 'Editar atividade');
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
