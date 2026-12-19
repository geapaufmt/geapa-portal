'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');

test('Canonical private file triggers render as <button type="button"> (no href="#") and support popup-blocked blob download fallback', async () => {
  const readonlySrc = fs.readFileSync(path.join(ROOT, 'src/modules/portal-v2-readonly.js'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(ROOT, 'src/modules/admin-atividades.js'), 'utf8');

  // Ensure no href="#" links remain for canonical file triggers in readonly or admin modules
  assert(!/href="#"[^>]*data-portal-v2-action="abrir-(material-canonico|foto-canonica|comprovante-canonico)"/.test(readonlySrc));
  assert(!/href="#"[^>]*data-portal-v2-action="abrir-(material-canonico|foto-canonica|comprovante-canonico)"/.test(adminSrc));
  assert(readonlySrc.includes('<button type="button" class="secondary-button compact-button presentation-material-link" data-portal-v2-action="abrir-material-canonico"'));
  assert(adminSrc.includes('<button type="button" class="secondary-button compact-button" data-portal-v2-action="abrir-material-canonico"'));

  // Execute popup-blocked fallback path on abrirArquivoCanonico
  const start = readonlySrc.indexOf('  function triggerArquivoDownload(');
  const end = readonlySrc.indexOf('\n  function renderizarMaterialApresentacao(', start);
  assert(start > 0 && end > start);

  const dom = new JSDOM('<!doctype html><html><body><button type="button" id="btn">Abrir slide</button></body></html>');
  const doc = dom.window.document;
  const toasts = [];
  const clickedLinks = [];
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'a') {
      el.click = () => clickedLinks.push({ href: el.getAttribute('href'), download: el.getAttribute('download') });
    }
    return el;
  };
  const b64 = Buffer.from('PDF-SYNTHETIC').toString('base64');
  const ctx = {
    document: doc,
    global: { open: () => null },
    ui: {
      escaparHtml: (s) => String(s ?? ''),
      mostrarToast: (t) => toasts.push(t)
    },
    api: {
      apiGet: async (route, params) => ({
        ok: true,
        data: { name: 'slide-sintetico.pdf', mime: 'application/pdf', contentBase64: b64, route, params }
      })
    },
    URL: {
      createObjectURL: () => 'blob:synthetic-1',
      revokeObjectURL: () => {}
    },
    Blob: dom.window.Blob,
    Uint8Array,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Intl
  };
  const prefix = 'var arquivosAbertos=[];function montarEstadoEntregavel(t,s){return t+":"+s;}function ehSuspensaoTransitoria(){return false;}\n';
  vm.createContext(ctx);
  vm.runInContext(prefix + readonlySrc.slice(start, end), ctx);

  const btn = doc.getElementById('btn');
  ctx.abrirMaterialCanonico('APR-1', null, btn);
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(btn.disabled, false);
  assert.equal(clickedLinks.length, 1);
  assert.equal(clickedLinks[0].download, 'slide-sintetico.pdf');
  assert.equal(clickedLinks[0].href, 'blob:synthetic-1');
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].type, 'success');
  assert.match(toasts[0].message, /slide-sintetico\.pdf/);
  dom.window.close();
});

test('Session app.mjs provides Atualizar acesso loading state and non-generic unbound account message', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/session/app.mjs'), 'utf8');
  assert(src.includes("UNBOUND_ACCOUNT:'Conta autenticada sem vínculo institucional associado ou sem autorização vigente."));
  assert(src.includes("labelNode.textContent='Atualizando acesso…'"));

  // Extract failure() and verify unbound vs transient error behavior
  const msgLine = src.slice(src.indexOf('const messages={'), src.indexOf('\n', src.indexOf('const messages={')) + 1);
  const failStart = src.indexOf('async function failure(');
  const failEnd = src.indexOf('\nasync function loadTenures(', failStart);
  assert(failStart > 0 && failEnd > failStart);

  const elements = new Map();
  const $ = (id) => {
    if (!elements.has(id)) {
      const el = {
        dataset: {},
        textContent: '',
        setAttribute(k, v) { el[k] = v; }
      };
      elements.set(id, el);
    }
    return elements.get(id);
  };

  let diagError = null;
  const ctx = {
    $,
    epoch: 1,
    routeEpoch: 1,
    current: () => true,
    safeCode: (e) => e.code || 'SERVICE_UNAVAILABLE',
    phase: (el, status, msg) => { el.dataset.state = status; el.textContent = msg; },
    clearViews: () => {},
    emitSessionState: () => {},
    deadline: (p) => p,
    portal: {
      auth: { uid: 'UID_UNBOUND' },
      repositories: {
        accessStatus: async () => {
          if (diagError) throw diagError;
          return { data: { status: 'ACTIVE' } };
        }
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(msgLine + src.slice(failStart, failEnd), ctx);

  // 1) Authenticated user without portalUsers/portalAccessStatus -> clear unbound guidance (not generic "Acesso negado")
  return (async () => {
    diagError = { code: 'FORBIDDEN' };
    await ctx.failure({ code: 'FORBIDDEN' }, $('estado-acesso'), 1, 1);
    assert.equal($('estado-acesso').dataset.accessState, 'sem vínculo');
    assert.match($('estado-acesso').textContent, /Conta autenticada sem vínculo institucional associado/);

    // 2) Transient service error -> ERROR phase, never "Acesso negado"
    diagError = null;
    await ctx.failure({ code: 'SERVICE_UNAVAILABLE' }, $('estado-acesso'), 1, 1);
    assert.equal($('estado-acesso').dataset.state, 'ERROR');
    assert.equal($('estado-acesso').dataset.accessState, 'consulta indisponível');
    assert(!/Acesso negado/.test($('estado-acesso').textContent));
  })();
});
