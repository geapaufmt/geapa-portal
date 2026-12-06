'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('theme-extraordinary translates statuses and keeps placeholder titles editable while protecting real titles', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const mod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/theme-extraordinary.mjs')));
  const html = mod.administrativeForm(
    'APR-SYN-0016',
    'Apresentador Sintético',
    { tema: true, material: true, foto: false },
    { tema: 'NAO_RECONSTRUIDO', material: 'PENDENTE', foto: 'OPCIONAL' },
    '<input name="tituloApresentacao" value=""><textarea name="observacoes"></textarea><select name="eixoTematicoPrincipal"><option value="">Sel</option></select>',
    true,
    ds.esc
  );
  a(html.includes('Não reconstruído no histórico'));
  a(html.includes('Pendência documental'));
  a(html.includes('Opcional neste ciclo'));

  const dom = new JSDOM('<!doctype html><html><body>' + html + '</body></html>');
  const form = dom.window.document.querySelector('[data-administrative-registration]');
  form.querySelector('[name="tituloApresentacao"]').value = 'Apresentação de Membro';
  mod.protectExistingTheme(form, { tema: 'Apresentação de Membro', tituloPlaceholder: true, resumoTema: '' });
  a.equal(form.elements.namedItem('tituloApresentacao').disabled, false, 'placeholder title must remain editable');

  form.querySelector('[name="tituloApresentacao"]').value = 'Título Real Preservado';
  mod.protectExistingTheme(form, { tema: 'Título Real Preservado', tituloPlaceholder: false, resumoTema: '' });
  a.equal(form.elements.namedItem('tituloApresentacao').disabled, true, 'real title must stay protected');
});

test('portal-v2-readonly renders DS V2 diagnostic, optional photo neutrality and direct realize navigation when blocked', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/portal-v2-readonly.js'), 'utf8');
  const themeExtra = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/theme-extraordinary.mjs')));
  const dom = new JSDOM('<!doctype html><html><body><main id="placeholder-content"></main></body></html>');
  const doc = dom.window.document;
  const dispatched = [];
  const origDispatch = doc.dispatchEvent.bind(doc);
  doc.dispatchEvent = ev => {
    dispatched.push(ev.type + ':' + JSON.stringify(ev.detail || null));
    return origDispatch(ev);
  };

  const blockedItem = {
    idApresentacao: 'APR-SYN-0025',
    idAtividade: 'ATV-SYN-0025',
    recordMode: 'HISTORICAL_PARTIAL',
    nomeApresentador: 'Apresentador Sintético A',
    tema: 'Apresentação de Membro',
    tituloPlaceholder: true,
    statusApresentacao: 'PLANEJADA',
    statusTituloEixo: 'PENDENTE',
    statusMaterial: 'PENDENTE',
    statusFotoReuniao: 'OPCIONAL',
    fotoReuniaoObrigatoria: false,
    realizacaoAtividadePendente: true,
    acoesGestao: { podeRegistrarRegularizacaoTema: false },
    diagnosticoRegularizacao: {
      elegivel: false,
      estadoDocumental: 'BLOQUEADA',
      tituloPlaceholder: true,
      realizacaoAtividadePendente: true,
      pendencias: ['Título real da apresentação pendente (registro com marcador genérico "Apresentação de Membro")', 'Slide/material pendente'],
      complementares: ['Resumo do tema complementar ainda não informado'],
      naoReconstruidos: [],
      opcionais: ['Foto da reunião opcional neste ciclo (ainda não enviada)'],
      regularizados: [],
      impedimentos: [{
        codigo: 'REALIZACAO_ATIVIDADE_PENDENTE',
        titulo: 'Realização da atividade ainda não reconhecida',
        motivo: 'A atividade está planejada para 2026-11-19 (com chamada finalizada), mas ainda não possui reconhecimento de realização.',
        procedimento: 'Execute "Marcar como realizada" na atividade para liberar a regularização da apresentação.',
        competencia: 'Presidente, Vice-Presidente ou Diretor Administrativo',
        acaoDireta: 'realize'
      }]
    }
  };

  const api = {
    async apiGet(route) {
      if (route === '/admin/atividades/detalhe') return { ok: true, data: { apresentacoes: [blockedItem] } };
      if (route === '/v2/apresentacoes/pendencias') return { ok: true, data: { pendencias: [blockedItem] } };
      return { ok: false, message: 'unexpected ' + route };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };
  const ui = {
    escaparHtml: ds.esc,
    mostrarLoading() {},
    ocultarLoading() {},
    mostrarToast() {},
    atualizarToast() {},
    formatarRotulo: v => String(v || ''),
    formatarData: v => String(v || ''),
    obterMensagemErroAmigavel: (_e, fallback) => fallback
  };
  const sandboxWindow = {
    PortalDesign: {
      ...ds,
      openDetailDialog(el) { el.hidden = false; },
      closeDetailDialog(el) { el?.remove(); },
      header: () => '',
      mountCollectionSearch: () => {},
      emptyState: (_c, t) => '<div>' + ds.esc(t || '') + '</div>',
      section: (t, b) => '<section><h3>' + ds.esc(t || '') + '</h3>' + (b || '') + '</section>'
    },
    PortalGeapaUi: ui,
    PortalGeapaApi: api,
    PortalGeapaNavigation: { getRotaAtual: () => 'admin-apresentacoes' },
    document: doc,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    FormData: dom.window.FormData,
    navigator: dom.window.navigator
  };
  globalThis.window = sandboxWindow;
  globalThis.document = doc;
  try {
    const testSrc = src.replaceAll("import('/assets/act-ui/theme-extraordinary.mjs')", 'Promise.resolve(__themeExtra)');
    new vm.Script(testSrc).runInNewContext({
      window: sandboxWindow,
      document: doc,
      __themeExtra: themeExtra,
      console, Date, Intl, setTimeout, clearTimeout,
      FormData: dom.window.FormData,
      CustomEvent: dom.window.CustomEvent
    });
    doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    await new Promise(r => setTimeout(r, 40));

    const boardText = doc.getElementById('placeholder-content').textContent;
    a(boardText.includes('Opcional neste ciclo'), 'optional photo must show clean PT-BR label');
    a(boardText.includes('Título ainda não informado (marcador genérico)'));
    a(!boardText.includes('Foto da reuniao ainda nao enviada'), 'optional photo must not show pending error bullet');

    doc.dispatchEvent(new dom.window.CustomEvent('portal:open-presentation-regularize', { detail: { idAtividade: 'ATV-SYN-0025' } }));
    await new Promise(r => setTimeout(r, 80));

    const modal = doc.body.textContent;
    a(!modal.includes('Nenhuma apresentação elegível com pendência documental'), 'must not show generic ineligibility message');
    a(modal.includes('Realização da atividade ainda não reconhecida'));
    a(modal.includes('Informações complementares ausentes'));
    a(modal.includes('Presidente, Vice-Presidente ou Diretor Administrativo'));
    const realizeBtn = doc.querySelector('[data-portal-v2-action="ir-realizacao-atividade"]');
    a(realizeBtn, 'must offer direct realize button');
    realizeBtn.click();
    a(dispatched.some(d => d.startsWith('portal:open-activity-realize:') && d.includes('ATV-SYN-0025')));
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('admin-atividades preserves DS V2 badges, translates CONTINUIDADE BLOCKED and renders diagnostic + direct actions', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')));
  const src = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/admin-atividades.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><main id="placeholder-content"></main><dialog id="atividade-modal" hidden><h2 id="atividade-modal-title"></h2><div id="atividade-modal-content"></div></dialog></body></html>');
  const doc = dom.window.document;
  let route = 'admin-atividades';
  const dispatched = [];
  const origDispatch = doc.dispatchEvent.bind(doc);
  doc.dispatchEvent = ev => { dispatched.push(ev.type); return origDispatch(ev); };

  const api = {
    async apiGet(endpoint) {
      if (endpoint === '/admin/atividades') {
        return {
          ok: true,
          data: {
            atividades: [{
              idAtividade: 'ATV-SYN-0025',
              tituloPublico: 'Apresentação de Membro',
              dataAtividade: '2026-11-19',
              statusOperacional: 'PLANEJADA',
              statusPublicacaoPortal: 'PUBLICADA',
              visibilidadePortal: 'MEMBROS',
              pendencias: [{ idApresentacao: 'APR-SYN-0025', tipo: 'CONTINUIDADE', status: 'BLOCKED' }]
            }],
            opcoesFiltros: {}
          }
        };
      }
      if (endpoint === '/admin/atividades/detalhe') {
        return {
          ok: true,
          data: {
            canonicalActivityRevision: 6,
            podeRegistrarRealizacao: true,
            atividade: { idAtividade: 'ATV-SYN-0025', tituloPublico: 'Apresentação de Membro', dataAtividade: '2026-11-19', statusOperacional: 'PLANEJADA' },
            apresentacoes: [{
              idApresentacao: 'APR-SYN-0025',
              nomeApresentador: 'Apresentador Sintético A',
              tema: 'Apresentação de Membro',
              tituloPlaceholder: true,
              statusTituloEixo: 'PENDENTE',
              statusMaterial: 'PENDENTE',
              statusFotoReuniao: 'OPCIONAL',
              acoesGestao: { podeRegistrarRegularizacaoTema: false },
              diagnosticoRegularizacao: {
                elegivel: false,
                pendencias: ['Slide/material pendente'],
                complementares: ['Resumo do tema complementar ainda não informado'],
                naoReconstruidos: [],
                opcionais: ['Foto da reunião opcional neste ciclo'],
                regularizados: [],
                impedimentos: [{
                  codigo: 'REALIZACAO_ATIVIDADE_PENDENTE',
                  titulo: 'Realização da atividade ainda não reconhecida',
                  motivo: 'Atividade passada ainda planejada.',
                  procedimento: 'Execute "Registrar realização".',
                  competencia: 'Diretor Administrativo',
                  acaoDireta: 'realize'
                }]
              }
            }],
            envolvidos: [],
            pendencias: [{
              idApresentacao: 'APR-SYN-0025',
              tipo: 'CONTINUIDADE',
              status: 'BLOCKED',
              statusRotulo: 'Continuidade pré-realização bloqueada',
              motivosDescritos: [{ code: 'FUTURE_SCHEDULED_ACTIVITY_REQUIRED', label: 'Atividade planejada com data já ocorrida' }]
            }]
          }
        };
      }
      return { ok: false };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };

  const sandboxWindow = {
    PortalDesign: {
      ...ds,
      openDetailDialog(el) { el.hidden = false; },
      closeDetailDialog(el) { if (el) el.hidden = true; }
    },
    PortalGeapaUi: {
      escaparHtml: ds.esc,
      mostrarLoading() {},
      ocultarLoading() {},
      mostrarToast() {},
      formatarRotulo: v => String(v || ''),
      formatarData: v => String(v || '')
    },
    PortalGeapaApi: api,
    PortalGeapaNavigation: {
      getRotaAtual: () => route,
      irPara: r => { route = r; }
    },
    document: doc
  };
  globalThis.window = sandboxWindow;
  globalThis.document = doc;
  try {
    new vm.Script(src).runInNewContext({
      window: sandboxWindow,
      document: doc,
      console, Date, Intl,
      CustomEvent: dom.window.CustomEvent,
      FormData: dom.window.FormData
    });
    doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    await new Promise(r => setTimeout(r, 40));

    const listText = doc.getElementById('placeholder-content').textContent;
    a(!listText.includes('Blocked'), 'raw "Blocked" must not appear in card list');
    a(listText.includes('Continuidade pré-realização bloqueada'));
    a(doc.querySelectorAll('.geapa-badge').length >= 1, 'DS V2 badges must remain preserved');

    doc.querySelector('[data-admin-open="ATV-SYN-0025"]').click();
    await new Promise(r => setTimeout(r, 40));
    const modalText = doc.getElementById('atividade-modal-content').textContent;
    a(!modalText.includes('Blocked'), 'raw "Blocked" must not appear in detail modal');
    a(modalText.includes('Continuidade pré-realização bloqueada'));
    a(modalText.includes('Opcional neste ciclo (sem obrigatoriedade)'));
    a(modalText.includes('Informações complementares ausentes'));
    a(modalText.includes('Realização da atividade ainda não reconhecida'));
    const focusBtn = doc.querySelector('[data-admin-focus-realize]');
    a(focusBtn, 'direct focus realize button must exist');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('[CLOSURE] createMaterialReviewNode replaces unadmitted stale-basis state while preserving admitted journals (DEV & PROD)', async () => {
  for (const env of ['dev', 'prod']) {
    const { createMaterialReviewNode } = await import(pathToFileURL(path.join(root, 'dist', env, 'assets/act-command/material-review-node.mjs')));
    const map = new Map();
    const storage = {
      getItem: k => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
      removeItem: k => map.delete(k)
    };
    const auth = { capture: () => ({ uid: 'SYN_ACTOR_1', generation: 1 }), assert() {} };
    const seenRevisions = [];
    let shouldFailPreAdmit = true;
    const node = createMaterialReviewNode({
      auth,
      db: {},
      storage,
      fetchImpl: async () => ({}),
      clientFactory: ({ storage: stageStorage }) => ({
        async execute(_route, input) {
          seenRevisions.push({ stage: input.stage, reqRev: input.basis?.requirementRevision });
          if (shouldFailPreAdmit) throw Object.assign(new Error('STALE_REVISION'), { code: 'STALE_REVISION' });
          const opId = '1234567890abcdef1234567890abcdef';
          stageStorage.setItem('journal', JSON.stringify({ key: { operationId: opId } }));
          return { businessState: 'COMMIT_APPLIED', operationId: opId };
        }
      })
    });
    const payload = { idApresentacao: 'SYN_PR_1', decisao: 'APROVAR', observacaoPublica: '', observacaoInterna: '' };
    await a.rejects(
      node.execute(payload, { basis: { requirementRevision: 2 } }),
      e => e.code === 'STALE_REVISION'
    );
    shouldFailPreAdmit = false;
    const ans = await node.execute(payload, { basis: { requirementRevision: 3 } });
    a.equal(ans.businessState, 'COMMIT_APPLIED', env + ': retry after revision bump must succeed');
    a.deepEqual(seenRevisions, [
      { stage: 'REVIEW', reqRev: 2 },
      { stage: 'REVIEW', reqRev: 3 },
      { stage: 'RECEIVE', reqRev: 3 },
      { stage: 'EVALUATE', reqRev: 3 }
    ]);
    a.equal(map.size, 0, env + ': completed workflow must clear storage key');

    // Admitted state (journals.REVIEW non-empty) must NOT be discarded or allow silent intent swap
    let failReceive = true;
    const nodeAdmitted = createMaterialReviewNode({
      auth,
      db: {},
      storage,
      fetchImpl: async () => ({}),
      clientFactory: ({ storage: stageStorage }) => ({
        async execute(_route, input) {
          if (input.stage === 'REVIEW' && !stageStorage.getItem('journal')) {
            const opId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
            stageStorage.setItem('journal', JSON.stringify({ key: { operationId: opId } }));
            return { businessState: 'COMMIT_APPLIED', operationId: opId };
          }
          if (input.stage === 'RECEIVE' && failReceive) {
            throw Object.assign(new Error('TRANSIENT'), { code: 'COMMAND_PENDING' });
          }
          const opId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
          stageStorage.setItem('journal', JSON.stringify({ key: { operationId: opId } }));
          return { businessState: 'COMMIT_APPLIED', operationId: opId };
        }
      })
    });
    await a.rejects(
      nodeAdmitted.execute(payload, { basis: { requirementRevision: 3 } }),
      e => e.code === 'COMMAND_PENDING'
    );
    await a.rejects(
      nodeAdmitted.execute({ ...payload, decisao: 'DISPENSAR' }, { basis: { requirementRevision: 4 } }),
      e => e.code === 'SCHEMA_UNSUPPORTED'
    );
  }
});

test('[CLOSURE] DEV storage-client supports CANONICAL_CYCLE scope parity with PROD and rejects unlisted actors or malformed IDs', async () => {
  const { createStorageClient } = await import(pathToFileURL(path.join(root, 'dist/dev/assets/act-command/storage-client.mjs')));
  const cfgTpl = fs.readFileSync(path.join(root, 'config/variants/dev/src/services/storage-config.mjs.template'), 'utf8');
  a(cfgTpl.includes('"resourceScope":"CANONICAL_CYCLE"'), 'DEV storage-config template must include CANONICAL_CYCLE');

  let currentUid = 'SYN_UID_ALLOWED';
  const client = createStorageClient({
    auth: { capture: () => ({ uid: currentUid }), assert() {}, token: async () => 't', pending: new Set(), listeners: new Set() },
    db: { app: { options: { projectId: 'geapa-convergencia-dev' } } },
    config: {
      enabled: true,
      projectId: 'geapa-convergencia-dev',
      endpoint: 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app',
      resourceScope: 'CANONICAL_CYCLE',
      actorUids: ['SYN_UID_ALLOWED'],
      presentationIds: [],
      activityIds: [],
      justificationIds: []
    },
    attest: async () => 'att'
  });
  a.equal(client.scope('presentationIds', 'SYN_THEX_B1_1_PR'), true);
  a.equal(client.scope('activityIds', 'SYN_ATV_1'), true);
  a.equal(client.scope('justificationIds', 'JUST_1'), false);
  a.equal(client.scope('presentationIds', '../bad/id'), false);

  currentUid = 'SYN_UID_UNLISTED';
  a.equal(client.scope('presentationIds', 'SYN_THEX_B1_1_PR'), false);
});
