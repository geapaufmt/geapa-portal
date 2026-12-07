'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function withDom(html, fn) {
  const dom = new JSDOM(html, { url: 'https://portal-geapa.web.app/#/admin/membros/solicitacoes-vinculo' });
  const keys = ['window', 'document', 'HTMLElement', 'Element', 'HTMLButtonElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'Node', 'Event', 'CustomEvent', 'FormData'];
  const prev = {};
  for (const k of keys) prev[k] = globalThis[k];
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  for (const k of keys.slice(2)) globalThis[k] = dom.window[k];
  return Promise.resolve()
    .then(() => fn(dom))
    .finally(() => {
      for (const k of keys) {
        if (prev[k] === undefined) delete globalThis[k];
        else globalThis[k] = prev[k];
      }
      dom.window.close();
    });
}

test('Frente B (PRB-03): voluntary exit form requires & displays justificativaAdministrativaReforcada (>= 10) even without pendencies, and member-operations accepts 10+ chars without extra fields', async () => {
  await withDom(
    '<div id="admin-solicitacoes-vinculo-content"></div><div id="admin-vinculo-modal" hidden><div id="admin-vinculo-modal-content"></div></div>',
    async (dom) => {
      const listeners = {};
      const requestWithoutPendencies = {
        ID_SOLICITACAO: 'a'.repeat(32),
        TIPO_SOLICITACAO: 'DESLIGAMENTO_VOLUNTARIO',
        MODALIDADE_SOLICITADA: 'DESLIGAMENTO_APOS_HOMOLOGACAO',
        STATUS_SOLICITACAO: 'EM_ANALISE',
        VALIDACAO_VINCULO_ATIVO: 'OK',
        VALIDACAO_SEMESTRE: 'OK',
        VALIDACAO_APRESENTACAO: 'REGULAR',
        VALIDACAO_ARQUIVOS_PENDENTES: 'REGULAR',
        VALIDACAO_OBRIGACOES: 'REGULAR',
        VALIDACAO_FUNCAO_ATIVA: 'REGULAR',
        RESULTADO_VALIDACAO: 'APTO'
      };
      const fakeDetail = {
        solicitacao: requestWithoutPendencies,
        pessoa: { nome: 'Membro Sintetico' },
        parametrosNormativos: {},
        requisitosDecisaoFinal: { exigeAta: false }
      };

      const win = dom.window;
      win.__PORTAL_VINCULO_TEST__ = true;
      win.PortalGeapaUi = {
        escaparHtml: v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
        mostrarToast() {}
      };
      win.PortalDesign = {
        statusToneFor: () => 'neutral',
        statusBadge: label => `<span>${label}</span>`,
        formatDatePtBr: v => v,
        techDetails: () => '',
        openDetailDialog(el) { el.hidden = false; },
        closeDetailDialog(el) { if (el) el.hidden = true; }
      };
      win.PortalGeapaNavigation = { getRotaAtual: () => 'other' };
      win.PortalGeapaApi = {
        apiGet: async () => ({ ok: true, data: fakeDetail }),
        apiPost: async () => ({ ok: true, message: 'OK' })
      };
      const origAdd = win.document.addEventListener.bind(win.document);
      win.document.addEventListener = (name, fn, opts) => {
        (listeners[name] ||= []).push(fn);
        return origAdd(name, fn, opts);
      };

      const src = read('src/modules/admin-solicitacoes-vinculo.js')
        .replace('})(window);', 'global.__Onda0rVinculo = { openDetail, renderDetail, syncFinalDecisionRequirements, validateManualReview, requestNeedsManualReview }; })(window);');
      vm.runInNewContext(src, {
        window: win,
        document: win.document,
        FormData: win.FormData,
        CustomEvent: win.CustomEvent,
        console
      });

      await win.__Onda0rVinculo.openDetail('a'.repeat(32));
      const form = win.document.querySelector('[data-admin-vinculo-action]');
      assert(form, 'Action form rendered');
      const reinforced = form.elements.justificativaAdministrativaReforcada;
      const reinforcedLabel = reinforced.closest('label');
      const select = form.elements.acao;

      // Voluntary exit without pendencies MUST show and require reinforced justification with minlength=10
      select.value = 'homologar-efetivar-desligamento';
      win.__Onda0rVinculo.syncFinalDecisionRequirements(form);
      assert.equal(reinforced.getAttribute('minlength'), '10');
      assert.equal(reinforced.required, true);
      assert.equal(reinforcedLabel.hidden, false);

      assert.throws(() => win.__Onda0rVinculo.validateManualReview(
        form,
        { acao: 'homologar-efetivar-desligamento', justificativaAdministrativaReforcada: 'curta' },
        requestWithoutPendencies
      ), /10 caracteres/);

      form.elements.confirmacaoReforcada.checked = true;
      assert.doesNotThrow(() => win.__Onda0rVinculo.validateManualReview(
        form,
        { acao: 'homologar-efetivar-desligamento', justificativaAdministrativaReforcada: 'Conferencia regular sem pendencias.' },
        requestWithoutPendencies
      ));

      // Non-final action keeps reinforced justification hidden/optional when no pendencies
      select.value = 'solicitar-complemento';
      win.__Onda0rVinculo.syncFinalDecisionRequirements(form);
      assert.equal(reinforced.required, false);
      assert.equal(reinforcedLabel.hidden, true);
    }
  );

  // Verify member-operations.mjs accepts >= 10 chars and trims basis without legacy flags
  const { createMemberOperations } = await import(pathToFileURL(path.join(ROOT, 'src/services/member-operations.mjs')).href);
  const posted = [];
  const fakeAuth = {
    capture: () => ({ uid: 'CF_ADMIN', generation: 1 }),
    assert() {},
    token: async () => 'tok',
    listeners: new Set()
  };
  const readDetail = async () => ({ ok: true, data: { solicitacao: { ID_SOLICITACAO: 'a'.repeat(32) }, revision: 2 } });
  const ops = createMemberOperations({
    auth: fakeAuth,
    read: readDetail,
    execute: async (_slot, req, _prepare) => { posted.push(req); return { receipt: { state: 'COMPLETED' }, operationId: 'b'.repeat(32) }; },
    request: async () => ({})
  });
  await ops.get('/admin/solicitacoes-vinculo/detalhe', { payload: JSON.stringify({ idSolicitacao: 'a'.repeat(32) }) });
  await ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32),
    observacao: 'Aprovado pela diretoria.',
    ataReferencia: '',
    confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: '  Sem pendencias registradas.  '
  });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].route, '/admin/solicitacoes-vinculo/acao');
  assert.deepEqual(posted[0].payload.externalReview, {
    presentations: 'REVIEWED',
    materials: 'REVIEWED',
    functions: 'REVIEWED',
    basis: 'Sem pendencias registradas.'
  });
  assert.equal('tratamentoTransicao' in posted[0].payload, false);
  assert.equal('confirmacaoFuncaoRegularizada' in posted[0].payload, false);
  await assert.rejects(ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32),
    observacao: 'Aprovado pela diretoria.',
    ataReferencia: '',
    confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: '123456789'
  }));
});

test('Frente E (PRB-04): route matrices reconcile contracts vs PROD/DEV and UI handles blocked reader routes cleanly', async () => {
  const { actFlowContracts } = await import(pathToFileURL(path.join(ROOT, 'src/services/act-flow-contracts.mjs')).href);
  const { specializedReadersConfig } = await import(pathToFileURL(path.join(ROOT, 'src/services/specialized-readers-config.mjs')).href);
  const prodRoutes = JSON.parse(read('src/services/act-flow-executor-routes.json')).routes;
  const devRoutes = JSON.parse(read('config/variants/dev/src/services/act-flow-executor-routes.json')).routes;

  assert.equal(actFlowContracts.routes.length, 59);
  assert.equal(prodRoutes.length, 48);
  assert.equal(devRoutes.length, 55);
  assert.deepEqual(specializedReadersConfig.blockedRoutes, ['/admin/apresentacoes/cotas', '/admin/apresentacoes/incidencia']);

  // Every enabled route belongs to contracts
  for (const r of [...prodRoutes, ...devRoutes]) {
    assert(actFlowContracts.routes.includes(r), `Route missing in contracts: ${r}`);
  }
  const devOnly = devRoutes.filter(r => !prodRoutes.includes(r));
  assert.equal(devOnly.length, 7);
  const contractOnly = actFlowContracts.routes.filter(r => !devRoutes.includes(r));
  assert.deepEqual(contractOnly.sort(), [
    '/admin/apresentacoes/configuracao/salvar',
    '/admin/apresentacoes/entrega-publicacao/salvar',
    '/admin/apresentacoes/regras/salvar',
    '/v2/apresentacoes/dinamica'
  ]);

  const readonly = read('src/modules/portal-v2-readonly.js');
  assert(readonly.includes('isBlockedReadRoute') || readonly.includes('blockedRoutes'), 'portal-v2-readonly must check blocked read routes before offering quota/incidence actions');
  const clientSrc = read('src/services/act-browser-client.mjs');
  assert(clientSrc.includes('CONTRACT_NOT_AVAILABLE:'), 'actDomainFailure must translate CONTRACT_NOT_AVAILABLE clearly');
});

test('Frente F (PRB-08 & PRB-09): institutional parameters route link/default tab fixed and DEV/Apps Script strings removed from PROD modules', () => {
  const paramsSrc = read('src/components/institutional-parameters.mts');
  assert(!paramsSrc.includes('#/admin/perfis-permissoes'), 'Broken permissions hash must not exist');
  assert(paramsSrc.includes('#/admin/pessoas/perfis-permissoes'), 'Canonical permissions link must be used');

  const dirSrc = read('src/components/institutional-directory.mts');
  assert(dirSrc.includes("let parameterTab:ParameterCategory='PORTAL';"), 'Initial parameterTab must default to PORTAL');

  const ativSrc = read('src/modules/atividades.js');
  assert(!ativSrc.includes('base DEV'), 'atividades.js must not mention base DEV to end users');

  const readonlySrc = read('src/modules/portal-v2-readonly.js');
  assert(!readonlySrc.includes('Destino privado DEV'), 'portal-v2-readonly must not mention Destino privado DEV');
  assert(!readonlySrc.includes('destino DEV'), 'portal-v2-readonly must not mention destino DEV');

  const adminAtivSrc = read('src/modules/admin-atividades.js');
  assert(!adminAtivSrc.includes('Atualize o Apps Script'), 'admin-atividades must not instruct users to update Apps Script');
});
