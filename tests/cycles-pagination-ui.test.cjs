'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('createCursorPaginationState manages cursor stack, filters, selection, and stale cursor recovery without pageSize overrides', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')).href);
  const pager = ds.createCursorPaginationState({ status: '', search: '', order: 'canonical' });

  a.deepEqual(pager.queryParams(), { order: 'canonical' });
  a.equal(Object.hasOwn(pager.queryParams(), 'pageSize'), false);

  pager.applyPage({ page: 1, pageSize: 15, hasMore: true, hasPrev: false, nextCursor: { afterId: 'CYC_15', page: 2 } });
  a.equal(pager.snapshot().pageSize, 15);
  a.equal(pager.snapshot().hasMore, true);
  a.equal(pager.snapshot().hasPrev, false);

  // Pending loading blocks overlapping transitions
  pager.setLoading(true);
  a.equal(pager.goNext(), false);
  pager.setLoading(false);

  a.equal(pager.goNext(), true);
  a.deepEqual(pager.queryParams(), { order: 'canonical', cursor: { afterId: 'CYC_15', page: 2 } });
  a.equal(Object.hasOwn(pager.queryParams(), 'pageSize'), false);

  pager.applyPage({ page: 2, pageSize: 15, hasMore: false, hasPrev: true, nextCursor: null });
  a.equal(pager.snapshot().hasMore, false);
  a.equal(pager.snapshot().hasPrev, true);

  // Selection persists across navigation
  pager.select('CYC_18');
  a.equal(pager.goPrev(), true);
  a.equal(pager.snapshot().page, 1);
  a.equal(pager.snapshot().selectedId, 'CYC_18');
  a.equal(pager.queryParams().cursor, undefined);

  // Filter change resets cursor to page 1
  pager.setFilters({ status: 'OPEN', search: '2026' });
  a.deepEqual(pager.queryParams(), { status: 'OPEN', search: '2026', order: 'canonical' });

  // Stale cursor error detection & recovery
  a.equal(pager.isStaleCursorError({ code: 'STALE_REVISION' }), true);
  a.equal(pager.isStaleCursorError({ reasonCode: 'PAGINATION_FENCE_CHANGED' }), true);
  pager.recoverFromStaleCursor('Parâmetro alterado.');
  a.equal(pager.snapshot().page, 1);
  a.equal(pager.snapshot().notice, 'Parâmetro alterado.');
});

test('cycleDashboard renders canonical cursorPagination, filters, institutional limit, selected cycle badge, and semester cycleLabel fallback', async () => {
  const panels = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/admin-panels.mjs')).href);
  const d = {
    canCreateCycle: true,
    canSaveSemester: false,
    policies: [],
    cycles: [
      { id: 'CYC_16', label: 'Ciclo 16', civilStart: '2026-01-01', civilEnd: '2026-12-31', status: 'OPEN', revision: 2 },
      { id: 'CYC_17', label: 'Ciclo 17', civilStart: '2026-06-01', civilEnd: '2027-05-31', status: 'DRAFT', revision: 1 }
    ],
    semesters: [
      { id: 'SEM_1', label: '2026/1', civilStart: '2026-01-01', civilEnd: '2026-06-30', status: 'ACTIVE', revision: 1, cycleId: 'CYC_01', cycleLabel: 'Ciclo 01 (Página 1)' }
    ],
    pagination: { page: 2, pageSize: 15, hasMore: true, hasPrev: true },
    paginationConfig: { parameterId: 'CICLOS_ITENS_POR_PAGINA', pageSize: 15 }
  };

  const html = panels.cycleDashboard(d, 'cycles', {
    filters: { status: 'OPEN', search: 'Ciclo', order: 'start-desc' },
    page: 2,
    hasPrev: true,
    selectedCycleId: 'CYC_16',
    notice: 'Parâmetro atualizado.'
  });
  a(html.includes('data-cycle-filters'));
  a(html.includes('data-cycles-page="prev"'));
  a(html.includes('data-cycles-page="next"'));
  a(html.includes('Página 2'));
  a(html.includes('Limite institucional: 15 por página'));
  a(html.includes('data-selected="true"'));
  a(html.includes('Selecionado'));
  a(html.includes('Parâmetro atualizado.'));

  const semHtml = panels.cycleDashboard(d, 'semesters');
  a(semHtml.includes('Ciclo: Ciclo 01 (Página 1)'));
});

test('functional-governance UI paginates on demand without prefetching or sending pageSize, preserves selection, and recovers from STALE_REVISION', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')).href);
  const panels = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/admin-panels.mjs')).href);
  const dom = new JSDOM('<!doctype html><html><body><div id="functional-governance-content"></div></body></html>');
  const { window } = dom;
  const { document } = window;
  globalThis.window = window;
  globalThis.document = document;
  globalThis.FormData = window.FormData;

  const calls = [];
  let failStaleOnce = false;
  let routeId = 'admin-ciclos-semestres';

  window.PortalGeapaUi = { escaparHtml: ds.esc };
  window.PortalDesign = {
    ...ds,
    openDetailDialog(m) { m.hidden = false; },
    closeDetailDialog(m) { if (m) m.hidden = true; }
  };
  window.PortalGeapaNavigation = { getRotaAtual: () => routeId };
  window.PortalGeapaApi = {
    isWriteRouteAvailable: () => true,
    isReadRouteBlocked: () => true,
    async apiGet(route, params = {}) {
      calls.push({ route, params });
      if (route === '/admin/ciclos-semestres') {
        a.equal(Object.hasOwn(params, 'pageSize'), false, 'Client must never override institutional pageSize');
        if (failStaleOnce) {
          failStaleOnce = false;
          return { ok: false, errorCode: 'STALE_REVISION', reasonCode: 'PAGINATION_FENCE_CHANGED', message: 'Os dados mudaram.' };
        }
        const page2 = params.cursor?.page === 2;
        return {
          ok: true,
          data: {
            cycles: [
              page2
                ? { id: 'CYC_2', label: 'Ciclo Página 2', civilStart: '2026-07-01', civilEnd: '2026-12-31', status: 'DRAFT', revision: 1 }
                : { id: 'CYC_1', label: 'Ciclo Página 1', civilStart: '2026-01-01', civilEnd: '2026-06-30', status: 'OPEN', revision: 2 }
            ],
            semesters: [],
            policies: [],
            frequencyPolicies: [],
            canCreateCycle: true,
            canSaveSemester: false,
            pagination: {
              page: page2 ? 2 : 1,
              pageSize: 10,
              hasMore: !page2,
              hasPrev: page2,
              nextCursor: page2 ? null : { scopeKey: 'cycles_governance', page: 2, pageSize: 10, afterId: 'CYC_1', direction: 'NEXT' }
            },
            paginationConfig: { parameterId: 'CICLOS_ITENS_POR_PAGINA', pageSize: 10 }
          }
        };
      }
      return { ok: true, data: {} };
    },
    async apiPost() { return { ok: true, data: {} }; }
  };

  // Load functional-governance logic by stripping ES module imports and binding panel helpers
  const govRaw = fs.readFileSync(path.join(root, 'dist/prod/assets/act-ui/functional-governance.mjs'), 'utf8');
  const stripped = govRaw
    .replace(/^import[\s\S]*?;\r?\n/gm, '')
    .replace('const esc=', 'const {cycleDashboard,cycleDetail,semesterCard,interval,statusLabel,cycleEditable}=globalThis.__panels;\nconst mountCycleParameters=()=>{};\nconst frequencySummary=()=>"";\nconst mountFrequencyPlan=()=>{};\nconst esc=');
  globalThis.__panels = panels;
  const fn = new Function(stripped);
  fn();

  try {
    document.dispatchEvent(new window.CustomEvent('portal:navigationchange', { detail: { rota: { id: 'admin-ciclos-semestres' } } }));
    await new Promise(r => setTimeout(r, 30));

    // Only page 1 loaded initially (no prefetch of page 2)
    a.equal(calls.length, 1);
    const host = document.getElementById('functional-governance-content');
    a(host.textContent.includes('Ciclo Página 1'));
    a(host.textContent.includes('Limite institucional: 10 por página'));

    // Select cycle 1, then advance to page 2
    host.querySelector('[data-cycle-detail="CYC_1"]').click();
    await new Promise(r => setTimeout(r, 10));
    a.equal(host.querySelector('[data-selected="true"] [data-cycle-detail]')?.dataset.cycleDetail, 'CYC_1');

    host.querySelector('[data-cycles-page="next"]').click();
    await new Promise(r => setTimeout(r, 30));
    a.equal(calls.length, 2);
    a(host.textContent.includes('Ciclo Página 2'));

    // Previous page restores selection of CYC_1
    host.querySelector('[data-cycles-page="prev"]').click();
    await new Promise(r => setTimeout(r, 30));
    a.equal(calls.length, 3);
    a(host.textContent.includes('Ciclo Página 1'));
    a.equal(host.querySelector('[data-selected="true"] [data-cycle-detail]')?.dataset.cycleDetail, 'CYC_1');

    // Stale cursor error on next page recovers cleanly to page 1 with notice
    failStaleOnce = true;
    host.querySelector('[data-cycles-page="next"]').click();
    await new Promise(r => setTimeout(r, 40));
    a.equal(calls.length, 5);
    a(host.textContent.includes('Ciclo Página 1'));
    a(host.textContent.includes('Exibindo a página 1'));

    // Parameter update event resets and reloads page 1
    document.dispatchEvent(new window.CustomEvent('portal:institutional-parameter-updated'));
    await new Promise(r => setTimeout(r, 30));
    a.equal(calls.length, 6);

    // Focus preservation & focus restoration on details modal
    const detailBtn = host.querySelector('[data-cycle-detail="CYC_1"]');
    a.ok(detailBtn);
    detailBtn.focus();
    a.equal(document.activeElement, detailBtn);
    detailBtn.click();
    await new Promise(r => setTimeout(r, 10));
    a.equal(detailBtn.isConnected, true);
    a.equal(host.querySelector('[data-selected="true"]')?.dataset.cycleId, 'CYC_1');
  } finally {
    delete globalThis.__panels;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.FormData;
  }
});

test('cursorPagination disables buttons while loading', async () => {
  const ds = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/design-system.mjs')).href);
  const html = ds.cursorPagination({ page: 2, hasPrev: true, hasMore: true, loading: true, attr: 'data-cycles-page', resetValue: 'refresh' });
  a(!html.includes('data-cycles-page="prev">'));
  a(!html.includes('data-cycles-page="next">'));
  a(html.includes('data-cycles-page="prev" disabled'));
  a(html.includes('data-cycles-page="next" disabled'));
  a(html.includes('data-cycles-page="refresh" disabled'));
});

test('atividades.js forwards selected cycleId, guards stale presenter lookups across cycle switches, and re-enables selector on cached switch', async () => {
  const vm = require('node:vm');
  const src = fs.readFileSync(path.join(root, 'src/modules/atividades.js'), 'utf8');
  a(src.includes("api.apiGet('/atividades/modelo/membros-apresentadores', Object.assign("));
  a(src.includes('cycleId ? { cycleId: cycleId } : {}'));

  const start = src.indexOf('  function carregarMembrosApresentadores(');
  const end = src.indexOf('  function preencherMembroApresentadorSelecionado(', start);
  const snippet = end > start ? src.slice(start, end) : src.slice(start, src.indexOf('  }', src.indexOf('  function aplicarMembro', start)) + 3);
  a(start > 0 && snippet.includes('aplicarMembrosApresentadoresNoFormulario'));

  const dom = new JSDOM('<form><input name="dataAtividade" value="2026-06-15"><select name="cycleId"><option value="CYC_A">A</option><option value="CYC_B">B</option></select><select data-modelo-membro-select></select><small data-modelo-membro-status></small></form>');
  const form = dom.window.document.querySelector('form');
  const pending = {};
  const ctx = vm.createContext({
    membrosApresentadoresCache: {},
    ui: { escaparHtml: s => String(s ?? '') },
    preencherMembroApresentadorSelecionado: () => {},
    criarErroAtividade: r => Error(r.message || 'ERR'),
    api: {
      apiGet(_route, params) {
        return new Promise(resolve => { pending[params.cycleId] = resolve; });
      }
    }
  });
  vm.runInContext(snippet, ctx);
  const modelo = { idConfig: 'TYP_1' };

  // 1) Seed CYC_B into cache cleanly
  form.elements.cycleId.value = 'CYC_B';
  const pB = ctx.carregarMembrosApresentadores(form, modelo, false);
  pending.CYC_B({ ok: true, data: { membros: [{ idPessoa: 'P_B', nomeExibicao: 'Membro B', elegivelApresentacao: true }] } });
  await pB;
  a.equal(form.querySelector('[data-modelo-membro-select]').disabled, false);
  a(form.querySelector('[data-modelo-membro-select]').innerHTML.includes('P_B'));

  // 2) Start slow lookup on CYC_A (disables selector), then switch to cached CYC_B before CYC_A resolves
  form.elements.cycleId.value = 'CYC_A';
  const pA = ctx.carregarMembrosApresentadores(form, modelo, false);
  a.equal(form.querySelector('[data-modelo-membro-select]').disabled, true);

  form.elements.cycleId.value = 'CYC_B';
  await ctx.carregarMembrosApresentadores(form, modelo, false);
  a.equal(form.querySelector('[data-modelo-membro-select]').disabled, false);
  a(form.querySelector('[data-modelo-membro-select]').innerHTML.includes('P_B'));

  // 3) Late resolution of CYC_A must NOT overwrite CYC_B or change disabled state
  pending.CYC_A({ ok: true, data: { membros: [{ idPessoa: 'P_A', nomeExibicao: 'Membro A', elegivelApresentacao: true }] } });
  await pA;
  a.equal(form.querySelector('[data-modelo-membro-select]').disabled, false);
  a(form.querySelector('[data-modelo-membro-select]').innerHTML.includes('P_B'));
  a(!form.querySelector('[data-modelo-membro-select]').innerHTML.includes('P_A'));
});
