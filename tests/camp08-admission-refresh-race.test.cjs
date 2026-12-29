const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const flush = () => new Promise((r) => setTimeout(r, 0));

async function createPairedAdminDom({ apiGetImpl, apiPostImpl } = {}) {
  const html = `
    <!doctype html>
    <html>
      <body>
        <main id="admin-membros-content"></main>
        <div id="membro-admin-modal" class="modal-backdrop" hidden>
          <h2 id="membro-admin-modal-title"></h2>
          <div id="membro-admin-modal-content"></div>
        </div>
        <button type="button" data-member-registration-open>Registrar ingresso</button>
      </body>
    </html>`;
  const dom = new JSDOM(html, { url: 'https://test.invalid/#/admin/pessoas', runScripts: 'outside-only' });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return this.closest('[hidden]') ? [] : [{}]; };
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.eval(fs.readFileSync('dist/dev/assets/act-ui/design-system.mjs', 'utf8').replace(/^export /gm, ''));
  w.PortalMemberDesign = await import(pathToFileURL(path.resolve('dist/dev/assets/act-ui/admin-panels.mjs')));
  w.PortalGeapaConfig = { ENABLE_MEMBER_REGISTRATION: true };
  w.PortalDevContext = {
    members: {
      available: true,
      canReadPeople: true,
      canReadDirectory: true,
      canRegister: true,
      canConfirmAdmission: true,
      canSendInvitation: true,
      canSuperviseEnrollment: false,
      notificationMode: 'DRY_RUN'
    }
  };
  w.PortalGeapaAuth = {
    hasPermissao: (perm) => [
      'membros:cadastrar_novos_membros',
      'membros:confirmar_admissao',
      'membros:disponibilizar_convite'
    ].includes(perm),
    getUsuarioAtual: () => ({ idPessoa: 'PES-RH' })
  };
  w.PortalGeapaUi = {
    escaparHtml: (s) => String(s ?? ''),
    mostrarToast: () => {},
    hidratarLoadersLocais: () => {}
  };
  w.PortalPeople = {
    filters: () => '',
    cards: (items) => items.map((i) => `<div data-person="${i.idPessoa}">${i.displayLabel}</div>`).join('')
  };
  w.PortalGeapaNavigation = {
    getRotaAtual: () => 'admin-membros',
    irPara: () => {}
  };
  w.PortalGeapaApi = {
    apiGet: apiGetImpl || (async () => ({ ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {} } })),
    apiPost: apiPostImpl || (async () => ({ ok: true, data: {} }))
  };

  w.eval(fs.readFileSync('src/modules/admin-cadastro-membros.js', 'utf8'));
  w.eval(fs.readFileSync('src/modules/admin-membros.js', 'utf8'));
  await flush();
  return { w, d: w.document };
}

function fillAdmissionForm(d) {
  const form = d.querySelector('[data-member-registration-form]');
  form.elements.givenNames.value = 'Candidato';
  form.elements.familyNames.value = 'Corrida';
  form.elements.givenNames.dispatchEvent(new d.defaultView.Event('input', { bubbles: true }));
  form.elements.emailPrincipal.value = 'cand.race@example.invalid';
  form.elements.telefone.value = '66999990001';
  form.elements.rga.value = '202611801001';
  form.elements.admissionCategory.value = 'MEMBRO_INGRESSANTE';
  form.elements.admissionDate.value = '2026-12-20';
  form.elements.admissionReason.value = 'Admissão direta para teste de corrida';
  form.elements.admissionConfirmed.checked = true;
  return form;
}

test('Item 3: CONFIRM_AND_SEND does NOT trigger /admin/pessoas between steps 1-3 and refreshes once after completion', async () => {
  const events = [];
  const getCalls = [];
  const stepResolvers = {};
  const apiGetImpl = async (route) => {
    if (route === '/admin/pessoas') {
      getCalls.push(route);
      events.push('GET_PEOPLE');
      return { ok: true, data: { items: [{ idPessoa: 'P1', displayLabel: 'Pessoa 1' }], total: 1, page: 1, pages: 1, options: {} } };
    }
    return { ok: true, data: { cursos: [], semestres: [] } };
  };
  const apiPostImpl = (route, body) => {
    const p = JSON.parse(body.payload);
    if (route === '/admin/ingressos-membros/cadastrar') {
      events.push('POST_STEP1');
      return new Promise((r) => { stepResolvers.step1 = r; });
    }
    if (p.action === 'CONFIRM_ADMISSION') {
      events.push('POST_STEP2');
      return new Promise((r) => { stepResolvers.step2 = r; });
    }
    if (p.action === 'SEND') {
      events.push('POST_STEP3');
      return new Promise((r) => { stepResolvers.step3 = r; });
    }
    return Promise.resolve({ ok: true });
  };

  const { w, d } = await createPairedAdminDom({ apiGetImpl, apiPostImpl });
  const initialGetCount = getCalls.length;
  let memberRegisteredEvents = 0;
  d.addEventListener('portal:memberregistered', () => { memberRegisteredEvents++; events.push('EVENT_REGISTERED'); });

  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const form = fillAdmissionForm(d);
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();

  a.equal(events.includes('POST_STEP1'), true);
  stepResolvers.step1({ ok: true, data: { idIngresso: 'ENR_1', revision: 1 } });
  await flush();

  // After Step 1, Step 2 is running; NO premature refresh allowed!
  a.equal(memberRegisteredEvents, 0, 'portal:memberregistered must not fire between Step 1 and Step 2');
  a.equal(getCalls.length, initialGetCount, 'GET /admin/pessoas must not fire concurrently with Step 2');
  a.equal(d.getElementById('member-registration-modal').getAttribute('aria-busy'), 'true');

  stepResolvers.step2({ ok: true, data: { decisionRef: 'DEC_1' } });
  await flush();
  a.equal(memberRegisteredEvents, 0, 'portal:memberregistered must not fire between Step 2 and Step 3');
  a.equal(getCalls.length, initialGetCount, 'GET /admin/pessoas must not fire concurrently with Step 3');

  stepResolvers.step3({ ok: true, data: {} });
  await flush();

  a.equal(d.getElementById('member-registration-modal').getAttribute('aria-busy'), null);
  a.equal(memberRegisteredEvents, 1);
  a.equal(getCalls.length, initialGetCount + 1);
  a.equal(d.getElementById('admin-membros-content').textContent.includes('Seu acesso institucional mudou'), false);
  w.close();
});

test('Item 3: portal:members-session-ready is deferred while registration modal is aria-busy', async () => {
  let getCount = 0;
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') getCount++;
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {} } };
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const modal = d.getElementById('member-registration-modal');
  const before = getCount;

  modal.setAttribute('aria-busy', 'true');
  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  await flush();
  a.equal(getCount, before, 'must not trigger concurrent GET /admin/pessoas while registration modal is busy');

  modal.removeAttribute('aria-busy');
  d.dispatchEvent(new w.Event('portal:memberregistered'));
  await flush();
  a.equal(getCount, before + 1);
  w.close();
});

test('Item 3: legitimate ACCESS_REVOKED outside write race is NOT hidden', async () => {
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') {
        return { ok: false, errorCode: 'ACCESS_REVOKED', message: 'Seu acesso institucional mudou. Atualize a sessão.' };
      }
      return { ok: true, data: {} };
    }
  });
  await flush();
  const text = d.getElementById('admin-membros-content').textContent;
  a.match(text, /Falha ao carregar/);
  a.match(text, /Seu acesso institucional mudou\. Atualize a sessão\./);
  w.close();
});

test('Item 3: partial failure in Step 2 preserves Step 1 progress and refreshes only after aria-busy clears', async () => {
  let getCount = 0;
  let step2Resolver;
  const events = [];
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') {
        getCount++;
        events.push('GET_PEOPLE');
      }
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {}, cursos: [], semestres: [] } };
    },
    apiPostImpl: (route, body) => {
      const p = JSON.parse(body.payload);
      if (route === '/admin/ingressos-membros/cadastrar') return Promise.resolve({ ok: true, data: { idIngresso: 'ENR_PARTIAL', revision: 1 } });
      if (p.action === 'CONFIRM_ADMISSION') return new Promise((r) => { step2Resolver = r; });
      return Promise.resolve({ ok: true, data: {} });
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const before = getCount;
  const form = fillAdmissionForm(d);
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();

  a.equal(getCount, before, 'no GET while Step 2 is in flight');
  step2Resolver({ ok: false, errorCode: 'SERVICE_UNAVAILABLE', message: 'Falha transitória na etapa 2' });
  await flush();

  a.equal(d.getElementById('member-registration-modal').getAttribute('aria-busy'), null);
  a.equal(getCount, before + 1, 'refresh fires once after partial failure completes and aria-busy is cleared');
  a.match(d.querySelector('[data-registration-progress]').textContent, /ENR_PARTIAL/);
  w.close();
});

test('Item 3 (P2): portal:members-session-ready during successful Step 1 fires exactly 1 reload (no double GET)', async () => {
  let getCount = 0;
  let step1Resolver;
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') getCount++;
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {}, cursos: [], semestres: [] } };
    },
    apiPostImpl: (route, body) => {
      const p = JSON.parse(body.payload);
      if (route === '/admin/ingressos-membros/cadastrar') return new Promise((r) => { step1Resolver = r; });
      if (p.action === 'CONFIRM_ADMISSION') return Promise.resolve({ ok: true, data: { decisionRef: 'DEC_ONCE' } });
      if (p.action === 'SEND') return Promise.resolve({ ok: true, data: {} });
      return Promise.resolve({ ok: true, data: {} });
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const before = getCount;
  fillAdmissionForm(d).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();

  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  await flush();
  a.equal(getCount, before, 'no GET while busy');

  step1Resolver({ ok: true, data: { idIngresso: 'ENR_ONCE', revision: 1 } });
  await flush();
  await flush();
  a.equal(getCount, before + 1, 'must trigger exactly 1 reload, not 2');
  w.close();
});

test('Item 3 (P2): pendingSessionReload is consumed once when initial Step 1 fails', async () => {
  let getCount = 0;
  let step1Resolver;
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') getCount++;
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {}, cursos: [], semestres: [] } };
    },
    apiPostImpl: (route) => {
      if (route === '/admin/ingressos-membros/cadastrar') return new Promise((r) => { step1Resolver = r; });
      return Promise.resolve({ ok: true, data: {} });
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const before = getCount;
  fillAdmissionForm(d).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();

  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  await flush();
  a.equal(getCount, before, 'no GET while Step 1 is busy');

  step1Resolver({ ok: false, errorCode: 'SERVICE_UNAVAILABLE', message: 'Falha inicial' });
  await flush();
  a.equal(d.getElementById('member-registration-modal').getAttribute('aria-busy'), null);
  a.equal(getCount, before + 1, 'pending session reload must fire once after failed Step 1 settles');

  // Re-dispatching settle must not trigger an extra reload.
  d.dispatchEvent(new w.Event('portal:member-registration-write-settled'));
  await flush();
  a.equal(getCount, before + 1);
  w.close();
});

test('Item 3 (P2): pendingSessionReload is consumed once on resumed admission (preRegisteredInRun === false)', async () => {
  let getCount = 0;
  let step2Calls = 0;
  let step2Resolver;
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') getCount++;
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {}, cursos: [], semestres: [] } };
    },
    apiPostImpl: (route, body) => {
      const p = JSON.parse(body.payload);
      if (route === '/admin/ingressos-membros/cadastrar') return Promise.resolve({ ok: true, data: { idIngresso: 'ENR_RESUME', revision: 1 } });
      if (p.action === 'CONFIRM_ADMISSION') {
        step2Calls++;
        if (step2Calls === 1) return Promise.resolve({ ok: false, errorCode: 'SERVICE_UNAVAILABLE', message: 'Retry Step 2' });
        return new Promise((r) => { step2Resolver = r; });
      }
      if (p.action === 'SEND') return Promise.resolve({ ok: true, data: {} });
      return Promise.resolve({ ok: true, data: {} });
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const form = fillAdmissionForm(d);
  // First attempt completes Step 1, fails Step 2.
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();
  const afterFirstAttempt = getCount;

  // Resumed attempt skips Step 1 (preRegisteredInRun === false) and runs Step 2 + 3.
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();
  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  await flush();
  a.equal(getCount, afterFirstAttempt, 'no GET while resumed Step 2 is busy');

  step2Resolver({ ok: true, data: { decisionRef: 'DEC_RESUME' } });
  await flush();
  await flush();
  a.equal(d.getElementById('member-registration-modal').getAttribute('aria-busy'), null);
  a.equal(getCount, afterFirstAttempt + 1, 'pending session reload must fire once after resumed admission settles');
  w.close();
});

test('Item 3 (P2): pendingSessionReload is consumed once on invitationAction() success and error', async () => {
  for (const outcome of ['success', 'error']) {
    let getCount = 0;
    let inviteResolver;
    const { w, d } = await createPairedAdminDom({
      apiGetImpl: async (route) => {
        if (route === '/admin/pessoas') getCount++;
        if (route === '/admin/ingressos-membros') {
          return {
            ok: true,
            data: {
              items: [{
                enrollmentId: 'ENR_INV_1',
                revision: 2,
                status: 'PENDING_INVITATION',
                displayName: 'Candidato Convite',
                canSend: true,
                canResend: true
              }],
              nextCursor: null
            }
          };
        }
        return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {} } };
      },
      apiPostImpl: (route) => {
        if (route === '/admin/ingressos-membros/convite') {
          return new Promise((r) => { inviteResolver = r; });
        }
        return Promise.resolve({ ok: true, data: {} });
      }
    });
    w.PortalGeapaConfig.ENABLE_MEMBER_REGISTRATION = true;
    d.body.insertAdjacentHTML('beforeend', '<button type="button" data-member-invitations-open>Convites</button>');
    d.querySelector('[data-member-invitations-open]').click();
    await flush();
    await flush();

    const sendBtn = d.querySelector('[data-invitation-action="SEND"]');
    a.ok(sendBtn, `SEND button must exist for ${outcome}`);
    const before = getCount;
    sendBtn.click();
    await flush();

    d.dispatchEvent(new w.Event('portal:members-session-ready'));
    await flush();
    a.equal(getCount, before, `no GET while invitationAction (${outcome}) is busy`);

    if (outcome === 'success') {
      inviteResolver({ ok: true, message: 'Convite enviado.' });
    } else {
      inviteResolver({ ok: false, errorCode: 'SERVICE_UNAVAILABLE', message: 'Falha no convite.' });
    }
    await flush();
    await flush();
    a.equal(getCount, before + 1, `pending session reload must fire once after invitationAction (${outcome})`);
    w.close();
  }
});

test('Item 3 (P2): portal:act-session-cleared discards pendingSessionReload', async () => {
  let getCount = 0;
  let step1Resolver;
  const { w, d } = await createPairedAdminDom({
    apiGetImpl: async (route) => {
      if (route === '/admin/pessoas') getCount++;
      return { ok: true, data: { items: [], total: 0, page: 1, pages: 1, options: {}, cursos: [], semestres: [] } };
    },
    apiPostImpl: (route) => {
      if (route === '/admin/ingressos-membros/cadastrar') return new Promise((r) => { step1Resolver = r; });
      return Promise.resolve({ ok: true, data: {} });
    }
  });
  d.querySelector('[data-member-registration-open]').click();
  await flush();
  const before = getCount;
  fillAdmissionForm(d).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await flush();

  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  d.dispatchEvent(new w.Event('portal:act-session-cleared'));
  await flush();

  step1Resolver({ ok: false, errorCode: 'ACCESS_REVOKED', message: 'Sessão encerrada' });
  await flush();
  d.dispatchEvent(new w.Event('portal:member-registration-write-settled'));
  await flush();
  a.equal(getCount, before, 'cleared session must discard pendingSessionReload and trigger zero GETs');
  w.close();
});
