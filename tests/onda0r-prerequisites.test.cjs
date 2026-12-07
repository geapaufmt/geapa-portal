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

function withDom(html, fn, url = 'https://portal-geapa.web.app/#/admin/membros/solicitacoes-vinculo') {
  const dom = new JSDOM(html, { url });
  const keys = ['window', 'document', 'HTMLElement', 'Element', 'HTMLButtonElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'Node', 'Event', 'CustomEvent', 'FormData'];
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

function mountVinculoVm(dom, detailSupplier, posts) {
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
    apiGet: async () => ({ ok: true, data: detailSupplier() }),
    apiPost: async (route, args) => { posts.push({ route, args }); return { ok: true, message: 'OK' }; }
  };
  const src = read('src/modules/admin-solicitacoes-vinculo.js')
    .replace('})(window);', 'global.__Onda0rVinculo = { openDetail, renderDetail, syncFinalDecisionRequirements, validateManualReview, submitAction, requestNeedsManualReview, hasCanonicalMinutesDivergence }; })(window);');
  vm.runInNewContext(src, {
    window: win,
    document: win.document,
    FormData: win.FormData,
    CustomEvent: win.CustomEvent,
    console
  });
  return win.__Onda0rVinculo;
}

test('R0-05 & R0-06 (Frente B): scoped 10/20 mins, 4000 max, divergence blocking, active function notice, and member-operations contract', async () => {
  await withDom(
    '<div id="admin-solicitacoes-vinculo-content"></div><div id="admin-vinculo-modal" hidden><div id="admin-vinculo-modal-content"></div></div>',
    async (dom) => {
      const posts = [];
      let currentDetail = null;
      const hook = mountVinculoVm(dom, () => currentDetail, posts);
      const win = dom.window;

      const baseExit = {
        ID_SOLICITACAO: 'a'.repeat(32),
        TIPO_SOLICITACAO: 'DESLIGAMENTO_VOLUNTARIO',
        MODALIDADE_SOLICITADA: 'DESLIGAMENTO_APOS_HOMOLOGACAO',
        STATUS_SOLICITACAO: 'EM_ANALISE',
        VALIDACAO_VINCULO_ATIVO: 'ATIVO',
        VALIDACAO_SEMESTRE: 'NAO_APLICAVEL',
        VALIDACAO_APRESENTACAO: 'REGULAR',
        VALIDACAO_ARQUIVOS_PENDENTES: 'REGULAR',
        VALIDACAO_OBRIGACOES: 'REGULAR',
        VALIDACAO_FUNCAO_ATIVA: 'SEM_FUNCAO_ATIVA',
        RESULTADO_VALIDACAO: 'APTO'
      };

      // 1) Clean voluntary exit approval: 10 min trimmed, 4000 max, rejects 9 or 4001, preserves 20 on indeferir when NAO_VERIFICADO
      const canonicalExitWithManualFields = {
        ...baseExit,
        VALIDACAO_APRESENTACAO: 'NAO_VERIFICADO',
        VALIDACAO_ARQUIVOS_PENDENTES: 'NAO_VERIFICADO',
        VALIDACAO_OBRIGACOES: 'NAO_VERIFICADO'
      };
      currentDetail = {
        solicitacao: canonicalExitWithManualFields,
        pessoa: { nome: 'Membro Sintetico' },
        parametrosNormativos: {},
        requisitosDecisaoFinal: { exigeAta: false, possuiDivergencia: false, exigeTratamentoTransicao: false }
      };

      await hook.openDetail('a'.repeat(32));
      let form = win.document.querySelector('[data-admin-vinculo-action]');
      const reinforced = form.elements.justificativaAdministrativaReforcada;
      const select = form.elements.acao;

      // Clean exit case check separately
      currentDetail.solicitacao = baseExit;
      await hook.openDetail('a'.repeat(32));
      form = win.document.querySelector('[data-admin-vinculo-action]');
      form.elements.acao.value = 'homologar-efetivar-desligamento';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.elements.justificativaAdministrativaReforcada.getAttribute('minlength'), '10');
      assert.equal(form.elements.justificativaAdministrativaReforcada.getAttribute('maxlength'), '4000');
      assert.equal(form.elements.justificativaAdministrativaReforcada.required, true);
      assert.equal(form.elements.justificativaAdministrativaReforcada.closest('label').hidden, false);

      assert.throws(() => hook.validateManualReview(form, {
        acao: 'homologar-efetivar-desligamento',
        justificativaAdministrativaReforcada: '   123456789   '
      }, baseExit), /10 caracteres/);

      assert.throws(() => hook.validateManualReview(form, {
        acao: 'homologar-efetivar-desligamento',
        justificativaAdministrativaReforcada: 'x'.repeat(4001)
      }, baseExit), /4\.000 caracteres/);

      form.elements.confirmacaoReforcada.checked = true;
      assert.doesNotThrow(() => hook.validateManualReview(form, {
        acao: 'homologar-efetivar-desligamento',
        justificativaAdministrativaReforcada: '  1234567890  '
      }, baseExit));

      // Non-exit final actions (indeferir, homologar-suspensao) MUST retain 20-char minimum when pendencies exist
      currentDetail.solicitacao = canonicalExitWithManualFields;
      await hook.openDetail('a'.repeat(32));
      form = win.document.querySelector('[data-admin-vinculo-action]');
      form.elements.acao.value = 'indeferir';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.elements.justificativaAdministrativaReforcada.getAttribute('minlength'), '20');
      assert.throws(() => hook.validateManualReview(form, {
        acao: 'indeferir',
        justificativaAdministrativaReforcada: '123456789012345'
      }, canonicalExitWithManualFields), /20 caracteres/);
      assert.doesNotThrow(() => hook.validateManualReview(form, {
        acao: 'indeferir',
        justificativaAdministrativaReforcada: 'Justificativa com 20+'
      }, canonicalExitWithManualFields));

      const suspensionPending = {
        ...baseExit,
        TIPO_SOLICITACAO: 'SUSPENSAO_VOLUNTARIA',
        MODALIDADE_SOLICITADA: 'SUSPENSAO_TEMPORARIA',
        VALIDACAO_APRESENTACAO: 'PENDENTE'
      };
      currentDetail.solicitacao = suspensionPending;
      await hook.openDetail('a'.repeat(32));
      form = win.document.querySelector('[data-admin-vinculo-action]');
      form.elements.acao.value = 'homologar-suspensao';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.elements.justificativaAdministrativaReforcada.getAttribute('minlength'), '20');
      assert.throws(() => hook.validateManualReview(form, {
        acao: 'homologar-suspensao',
        justificativaAdministrativaReforcada: '1234567890'
      }, suspensionPending), /20 caracteres/);

      // Suspension without pendencies keeps reinforced justification optional/hidden
      const suspensionClean = { ...baseExit, TIPO_SOLICITACAO: 'SUSPENSAO_VOLUNTARIA', MODALIDADE_SOLICITADA: 'SUSPENSAO_TEMPORARIA' };
      currentDetail.solicitacao = suspensionClean;
      await hook.openDetail('a'.repeat(32));
      form = win.document.querySelector('[data-admin-vinculo-action]');
      form.elements.acao.value = 'homologar-suspensao';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.elements.justificativaAdministrativaReforcada.required, false);
      assert.equal(form.elements.justificativaAdministrativaReforcada.closest('label').hidden, true);

      // 2) R0-05: Normative divergence (ATA_RULE_CHANGED / possuiDivergencia: true without snapshot/vigente) blocks final decision without dead-end transition options
      currentDetail = {
        solicitacao: { ...canonicalExitWithManualFields, VALIDACAO_FUNCAO_ATIVA: 'ATIVA' },
        pessoa: { nome: 'Membro Divergencia' },
        parametrosNormativos: { divergencias: ['ATA_RULE_CHANGED'] },
        requisitosDecisaoFinal: { exigeAta: false, baseLegal: 'Regimento Art. 14', possuiDivergencia: true, exigeTratamentoTransicao: true }
      };
      await hook.openDetail('a'.repeat(32));
      form = win.document.querySelector('[data-admin-vinculo-action]');
      assert(win.document.querySelector('[data-admin-vinculo-divergence-block]'), 'Must render explicit normative divergence warning');
      assert(win.document.querySelector('[data-admin-vinculo-active-function-note]'), 'Must render active function warning');
      form.elements.acao.value = 'homologar-efetivar-desligamento';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.elements.tratamentoTransicao.disabled, true);
      assert.equal(form.elements.tratamentoTransicao.closest('label').hidden, true);
      assert.equal(form.querySelector('[type="submit"]').disabled, true);
      await assert.rejects(hook.submitAction({ preventDefault() {}, target: form }), /divergência normativa de ata/i);
      assert.equal(posts.length, 0, 'Blocked divergence must send zero API posts');

      // Non-final action (solicitar-complemento) remains available even during normative divergence
      form.elements.acao.value = 'solicitar-complemento';
      hook.syncFinalDecisionRequirements(form);
      assert.equal(form.querySelector('[type="submit"]').disabled, false);

      // Clean unused locals check
      assert.ok(reinforced && select);
    }
  );

  // Verify member-operations.mjs: >= 10 trimmed, <= 4000, rejects < 10 / > 4000 / stale revision / access denied
  const { createMemberOperations } = await import(pathToFileURL(path.join(ROOT, 'src/services/member-operations.mjs')).href);
  const posted = [];
  const fakeAuth = {
    capture: () => ({ uid: 'CF_ADMIN', generation: 1 }),
    assert() {},
    token: async () => 'tok',
    listeners: new Set()
  };
  let nextExecuteAnswer = { receipt: { state: 'COMPLETED' }, operationId: 'b'.repeat(32) };
  const ops = createMemberOperations({
    auth: fakeAuth,
    read: async () => ({ ok: true, data: { solicitacao: { ID_SOLICITACAO: 'a'.repeat(32) }, revision: 2 } }),
    execute: async (_slot, req) => { posted.push(req); return nextExecuteAnswer; },
    request: async () => ({})
  });

  // Unloaded detail -> STALE_REVISION
  await assert.rejects(ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32),
    observacao: 'OK',
    ataReferencia: '',
    confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: '1234567890'
  }), e => e.code === 'STALE_REVISION');

  await ops.get('/admin/solicitacoes-vinculo/detalhe', { payload: JSON.stringify({ idSolicitacao: 'a'.repeat(32) }) });
  await ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32),
    observacao: 'Aprovado pela diretoria.',
    ataReferencia: '',
    confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: '   1234567890   '
  });
  assert.equal(posted.length, 1);
  assert.deepEqual(posted[0].payload.externalReview, {
    presentations: 'REVIEWED',
    materials: 'REVIEWED',
    functions: 'REVIEWED',
    basis: '1234567890'
  });
  assert.equal('tratamentoTransicao' in posted[0].payload, false);
  assert.equal('confirmacaoFuncaoRegularizada' in posted[0].payload, false);

  await assert.rejects(ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32), observacao: 'OK', ataReferencia: '', confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: '   123456789   '
  }));
  await assert.rejects(ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32), observacao: 'OK', ataReferencia: '', confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: 'z'.repeat(4001)
  }));

  // Failed Core receipt propagates FORBIDDEN
  nextExecuteAnswer = { receipt: { state: 'FAILED', code: 'ACCESS_REVOKED' } };
  const denied = await ops.post('/admin/solicitacoes-vinculo/homologar-efetivar-desligamento', {
    idSolicitacao: 'a'.repeat(32), observacao: 'OK', ataReferencia: '', confirmacaoReforcada: true,
    justificativaAdministrativaReforcada: 'Conferencia regular 10+'
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.errorCode, 'FORBIDDEN');
});

test('R0-07 (Frente D): DOM tests prove unavailable write/blocked read actions dispatch ZERO requests while preserving reads and authorized paths', async () => {
  const prodRoutes = new Set(JSON.parse(read('src/services/act-flow-executor-routes.json')).routes);
  const devRoutes = new Set(JSON.parse(read('config/variants/dev/src/services/act-flow-executor-routes.json')).routes);
  const { specializedReadersConfig } = await import(pathToFileURL(path.join(ROOT, 'src/services/specialized-readers-config.mjs')).href);

  // 1) Verify portal-v2-readonly modals (planning quotas/incidence, themes rules, delivery/publication, dynamic)
  await withDom(
    '<main id="placeholder-content"></main><div id="modal-base" hidden><div id="modal-base-title"></div><div id="modal-base-content"></div></div>',
    async (dom) => {
      const win = dom.window;
      const apiGetCalls = [];
      const apiPostCalls = [];
      const blockedSet = new Set(specializedReadersConfig.blockedRoutes);
      const listeners = {};
      const origAdd = win.document.addEventListener.bind(win.document);
      win.document.addEventListener = (name, fn, opts) => {
        (listeners[name] ||= []).push(fn);
        return origAdd(name, fn, opts);
      };

      const ds = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/design-system.mjs')).href);
      win.PortalDesign = { ...ds, openDetailDialog(el) { if (el) el.hidden = false; }, closeDetailDialog(el) { if (el) el.hidden = true; } };
      win.PortalGeapaUi = {
        escaparHtml: ds.esc,
        formatarData: v => String(v || ''),
        mostrarModal({ titulo, conteudo }) {
          win.document.getElementById('modal-base').hidden = false;
          win.document.getElementById('modal-base-title').textContent = titulo || '';
          win.document.getElementById('modal-base-content').innerHTML = conteudo || '';
        },
        fecharModal() { win.document.getElementById('modal-base').hidden = true; },
        mostrarLoading() {},
        ocultarLoading() {},
        mostrarMensagem() {},
        mostrarToast() {}
      };
      win.PortalGeapaNavigation = { getRotaAtual: () => 'home', irPara() {} };
      win.PortalGeapaApi = {
        isReadRouteBlocked: r => blockedSet.has(r),
        isWriteRouteAvailable: r => prodRoutes.has(r),
        apiGet: async (route, params) => {
          apiGetCalls.push({ route, params });
          if (route === '/admin/apresentacoes/planejamento') {
            return {
              ok: true,
              data: {
                cycle: { id: 'CYC1', label: 'Ciclo 2026', start: '2026-01-01', end: '2026-12-31', status: 'DRAFT', revision: 1 },
                config: { parameters: { quota: true } },
                incidenceConfigured: true,
                sessions: [],
                activities: [],
                preagenda: [],
                continuity: []
              }
            };
          }
          if (route === '/admin/apresentacoes/regras') {
            return {
              ok: true,
              data: {
                cycleId: 'CYC1', cycleRevision: 1, label: 'Ciclo 2026', editable: true,
                axes: [{ code: 'E1', label: 'Eixo 1', description: '' }],
                analysisClock: { unit: 'DAYS', amount: 5, dayRule: 'CIVIL_END_INCLUSIVE', pauseDayRule: 'PRESERVE_REMAINING_CIVIL_DAYS' },
                compatibilityGuide: 'Guia'
              }
            };
          }
          if (route === '/admin/apresentacoes/entrega-publicacao') {
            return {
              ok: true,
              data: {
                cycleId: 'CYC1', cycleRevision: 1, label: 'Ciclo 2026', section: params.section, editable: true,
                checklist: [{ key: 'C1', label: 'Item 1' }], publicFields: ['title'],
                ordinaryItems: [], dynamicItems: [], operatingHours: 24, finalCivilDate: '2026-12-20',
                providers: [{ id: 'PROV1', label: 'Storage' }], providerPolicyId: 'PROV1', photoPolicies: [], explicitPortalNotice: true
              }
            };
          }
          if (route === '/v2/apresentacoes/dinamica') {
            return {
              ok: true,
              data: {
                unitRevision: 1, proposalRevision: 1, habilitada: true, materialConfigurado: true,
                materiaisObrigatorios: [], historico: [{ estado: 'DECIDED', decisao: 'APPROVE', motivo: 'Historico OK', elementos: new Array(9).fill('x') }],
                podeSolicitar: true, podeDecidir: true, podeCancelar: true
              }
            };
          }
          return { ok: true, data: {} };
        },
        apiPost: async (route, payload) => { apiPostCalls.push({ route, payload }); return { ok: true, data: {} }; }
      };

      const src = read('src/modules/portal-v2-readonly.js')
        .replace('})(window);', 'global.__Onda0rReadonly = { abrirPlanejamento, abrirRegrasTematicas, abrirDefinicoesEntrega, abrirDinamica }; })(window);');
      vm.runInNewContext(src, {
        window: win,
        document: win.document,
        FormData: win.FormData,
        CustomEvent: win.CustomEvent,
        Event: win.Event,
        Date,
        Intl,
        console,
        setTimeout,
        clearTimeout
      });

      const ro = win.__Onda0rReadonly;

      // Planning modal: quota & incidence disabled; clicks trigger zero apiGet
      ro.abrirPlanejamento('CYC1');
      await new Promise(r => setImmediate(r));
      const quotaBtn = win.document.querySelector('[data-planning-quota]');
      const incBtn = win.document.querySelector('[data-planning-incidence]');
      assert.equal(quotaBtn.disabled, true);
      assert.equal(incBtn.disabled, true);
      const countBeforeClick = apiGetCalls.length;
      quotaBtn.click();
      incBtn.click();
      assert.equal(apiGetCalls.length, countBeforeClick);

      // Theme rules in DRAFT: readable, but fieldset/submit disabled & submit handler fires 0 apiPost
      ro.abrirRegrasTematicas('CYC1');
      await new Promise(r => setImmediate(r));
      assert(win.document.querySelector('[data-route-unavailable-note]'));
      const themeForm = win.document.querySelector('[data-theme-policies-form]');
      assert.equal(themeForm.querySelector('fieldset').disabled, true);
      assert.equal(themeForm.querySelector('button[type="submit"]').disabled, true);
      themeForm.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
      assert.equal(apiPostCalls.length, 0);

      // Delivery/Publication in DRAFT: readable, disabled, 0 apiPost on submit
      ro.abrirDefinicoesEntrega('CYC1', 'PUBLICATION');
      await new Promise(r => setImmediate(r));
      assert(win.document.querySelector('[data-route-unavailable-note]'));
      const deliveryForm = win.document.querySelector('[data-delivery-policies-form]');
      assert.equal(deliveryForm.querySelector('fieldset').disabled, true);
      deliveryForm.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
      assert.equal(apiPostCalls.length, 0);

      // Dynamic modal: read-only history visible, no active forms, synthetic form submit fires 0 apiPost
      ro.abrirDinamica('APU_1');
      await new Promise(r => setImmediate(r));
      assert(win.document.body.textContent.includes('Historico OK'));
      assert.equal(win.document.querySelectorAll('[data-portal-v2-form="dinamica"]').length, 0);
      assert(win.document.querySelector('[data-route-unavailable-note]'));
      const fakeDynForm = win.document.createElement('form');
      fakeDynForm.setAttribute('data-portal-v2-form', 'dinamica');
      fakeDynForm.innerHTML = '<input name="idApresentacao" value="APU_1"><input name="unitRevision" value="1"><input name="acao" value="SOLICITAR">';
      win.document.body.append(fakeDynForm);
      fakeDynForm.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
      assert.equal(apiPostCalls.length, 0);
    }
  );

  // 2) Verify cycle-parameters.mts disables quotas button while keeping themes/publication/materials active
  await withDom('<div id="params"></div>', async () => {
    const mod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/cycle-parameters.mjs')).href);
    window.PortalGeapaApi = { isReadRouteBlocked: r => r === '/admin/apresentacoes/cotas' };
    const root = document.getElementById('params');
    mod.mountCycleParameters(root, {
      cycle: { id: 'C1', label: 'C1', civilStart: '2026-01-01', civilEnd: '2026-12-31', status: 'DRAFT', revision: 1 },
      fields: [], parameters: {}, normativeReference: 'N', normativeStatus: 'APPROVED',
      current: null, pending: null, draft: null,
      rights: { canDraft: false, canApprove: false, canActivate: false, canRecognize: false },
      recognitions: [], history: [], nextCursor: null
    }, async () => {}, async () => {});
    assert.equal(root.querySelector('[data-cycle-parameter-specialized="quotas"]').disabled, true);
    assert.equal(root.querySelector('[data-cycle-parameter-specialized="themes"]').disabled, false);
    assert.equal(root.querySelector('[data-cycle-parameter-specialized="publication"]').disabled, false);
    assert.equal(root.querySelector('[data-cycle-parameter-specialized="materials"]').disabled, false);
  });

  // 3) Verify PROD vs DEV in admin-panels & model-frequency-editor (recognition MUST remain active in PROD!)
  await withDom('<div id="freq"></div>', async () => {
    const panels = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/admin-panels.mjs')).href);
    const freqMod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/model-frequency-editor.mjs')).href);
    const sampleGovernance = { cycles: [], semesters: [], policies: [], canCreateCycle: false, canSaveSemester: true };
    const prodHtml = panels.cycleDashboard(sampleGovernance, 'semesters', { semesterWriteAvailable: prodRoutes.has('/admin/ciclos-semestres/semestre') });
    const devHtml = panels.cycleDashboard(sampleGovernance, 'semesters', { semesterWriteAvailable: devRoutes.has('/admin/ciclos-semestres/semestre') });
    document.body.innerHTML = prodHtml;
    assert.equal(document.querySelector('[data-semester-new]').disabled, true);
    document.body.innerHTML = devHtml;
    assert.equal(document.querySelector('[data-semester-new]').disabled, false);

    const cycleWithRecognitionAndDraft = {
      id: 'C1', revision: 1, label: 'Ciclo 1', status: 'DRAFT', civilStart: '2026-01-01', civilEnd: '2026-12-31',
      canPlanFrequency: true, canApproveFrequency: true,
      frequencyPlanning: { periods: [{ periodId: 'P1', state: 'DRAFT', definitionHash: 'def-1', policyRef: { kind: 'policy', id: 'POL1' }, nature: 'SEMESTER', classification: 'PLANNED_MEETINGS', civilStart: '2026-01-01', civilEnd: '2026-06-30', attendanceActivitiesCount: 10, normativeMeetingsCount: 10, absenceLimit: 2, rules: { minimumAttendanceBasisPoints: 8000, maxAbsenceBasisPoints: 2000, absenceNorm: 'N1', attendanceNorm: 'N2' }, approvalDate: '', approvingBody: '' }] },
      recognitions: [{ id: 'REC1', revision: 1, approvalEvidence: 'Ata 01', plan: { periodId: 'P0', state: 'APPROVED', civilStart: '2025-01-01', civilEnd: '2025-12-31', attendanceActivitiesCount: 12, normativeMeetingsCount: 12, absenceLimit: 2, rules: { minimumAttendanceBasisPoints: 8000, maxAbsenceBasisPoints: 2000, absenceNorm: 'N1', attendanceNorm: 'N2' }, approvalDate: '2025-02-01', approvingBody: 'Assembleia' } }]
    };

    const box = document.createElement('div');
    const prodSent = [];
    freqMod.mountFrequencyPlan(box, cycleWithRecognitionAndDraft, [{ id: 'POL1', label: 'Norma 1' }], async (r, p) => { prodSent.push({ r, p }); }, () => {}, r => prodRoutes.has(r));
    const prodForms = [...box.querySelectorAll('form')];
    assert.equal(prodForms.length, 1, 'PROD mounts ONLY recognition form');
    prodForms[0].elements.reason.value = 'Reconhecimento autorizado em PROD.';
    prodForms[0].elements.confirm.checked = true;
    prodForms[0].dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setImmediate(r));
    assert.equal(prodSent.length, 1);
    assert.equal(prodSent[0].r, '/admin/ciclos-semestres/frequencia/reconhecer');

    const devBox = document.createElement('div');
    freqMod.mountFrequencyPlan(devBox, cycleWithRecognitionAndDraft, [{ id: 'POL1', label: 'Norma 1' }], async () => {}, () => {}, r => devRoutes.has(r));
    assert.equal(devBox.querySelectorAll('form').length, 3, 'DEV mounts approve, recognize and draft save');
  });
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
