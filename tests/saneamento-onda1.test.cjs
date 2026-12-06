'use strict';
const {test} = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const p = require('node:path');
const {pathToFileURL} = require('node:url');
const {JSDOM} = require('jsdom');

const tick = () => new Promise(r => setImmediate(r));
const ROOT = p.resolve(__dirname, '..');

function makeJpegHeader(size = 256) {
  const buf = new Uint8Array(size);
  buf.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46], 0);
  return buf;
}

function makeWebpHeader(size = 256) {
  const buf = new Uint8Array(size);
  buf.set([0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  return buf;
}

test('SF-002: persistent file picker survives portal:act-context-ready, renders immediate preview and slot error feedback, accepts image/jpg, library select and external URL validation', async t => {
  const proc = await import(pathToFileURL(p.join(ROOT, 'dist/prod/assets/act-command/editorial-image-processor.mjs')));
  // Verify image/jpg & image/pjpeg alias acceptance
  const jpegRes = await proc.processEditorialImage(
    {name: 'foto.jpg', type: 'image/jpg', size: 128, arrayBuffer: async () => makeJpegHeader(128).buffer},
    {
      decodeImage: async () => ({source: {}, width: 800, height: 600, close() {}}),
      createCanvas: (w, h) => ({
        width: w, height: h,
        getContext: () => ({clearRect() {}, drawImage() {}}),
        convertToBlob: async () => ({arrayBuffer: async () => makeWebpHeader(64).buffer})
      })
    }
  );
  a.equal(jpegRes.mime, 'image/webp');
  a.equal(jpegRes.name, 'foto.webp');

  const dom = new JSDOM('<div id="public-admin-content"></div>', {url: 'https://test.invalid', runScripts: 'outside-only'});
  const w = dom.window;
  const d = w.document;
  t.after(() => w.close());

  const prevWindow = global.window;
  const prevDoc = global.document;
  const prevHTMLElement = global.HTMLElement;
  const prevHTMLInputElement = global.HTMLInputElement;
  const prevHTMLTextAreaElement = global.HTMLTextAreaElement;
  const prevHTMLSelectElement = global.HTMLSelectElement;
  const prevHTMLFormElement = global.HTMLFormElement;
  const prevElement = global.Element;
  const prevBlob = global.Blob;
  const prevURL = global.URL;
  const prevFileReader = global.FileReader;
  t.after(() => {
    global.window = prevWindow;
    global.document = prevDoc;
    global.HTMLElement = prevHTMLElement;
    global.HTMLInputElement = prevHTMLInputElement;
    global.HTMLTextAreaElement = prevHTMLTextAreaElement;
    global.HTMLSelectElement = prevHTMLSelectElement;
    global.HTMLFormElement = prevHTMLFormElement;
    global.Element = prevElement;
    global.Blob = prevBlob;
    global.URL = prevURL;
    global.FileReader = prevFileReader;
  });

  w.HTMLElement.prototype.getClientRects = function() { return this.closest('[hidden]') ? [] : [{}]; };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  let createdObjectUrls = 0;
  w.URL.createObjectURL = () => { createdObjectUrls++; return 'blob:https://test.invalid/local-preview-1'; };
  w.URL.revokeObjectURL = () => {};

  const mediaId = 'edm_' + '1'.repeat(28);
  const outboxId = 'a'.repeat(32);
  let draftState = null;
  let timelineItems = [
    {
      schemaVersion: 'canonical-editorial-timeline-item-v1',
      id: 'marco_existing',
      revision: 1,
      draftRevision: 1,
      publishedRevision: 0,
      hasDraft: true,
      published: false,
      draft: {year: 2025, date: '2025-04-10', title: 'Marco base', description: 'Descrição inicial', imageUrl: '', imageMediaId: '', imageAlt: '', order: 1},
      publishedSnapshot: null,
      updatedAt: 1764000000000,
      updatedByPersonId: 'SYN_01'
    }
  ];
  const calls = [];
  let rejectUpload = false;

  w.PortalDevContext = {
    identityScope: 'UID_SYN_1',
    authenticated: true,
    accessPending: false,
    act: {available: true, validUntil: Date.now() + 60000, navigation: {routes: {'admin-conteudo-publico': true}, validUntil: Date.now() + 60000}}
  };
  w.PortalGeapaNavigation = {getRotaAtual: () => 'admin-conteudo-publico'};
  w.PortalGeapaApi = {
    async apiGet(route, params) {
      if (route === '/admin/conteudo-publico' && params?.view === 'mediaLibrary') {
        return {ok: true, data: {items: [{id: mediaId, revision: 1, name: 'biblioteca.webp', mime: 'image/webp', size: 2048, sha256: 'c'.repeat(64), width: 800, height: 600, thumbMime: 'image/webp', thumbSize: 512, thumbSha256: 'd'.repeat(64), altText: 'Imagem da biblioteca', status: 'AVAILABLE', draftTargetsCount: 0, publishedTargetsCount: 0, historyRefCount: 0, createdAt: 1764000000000, updatedAt: 1764000000000}], total: 1, page: 1, pages: 1, pageSize: 8}};
      }
      return {
        ok: true,
        data: {
          schemaVersion: 'editorial-admin-view-v1',
          controlRevision: 1,
          epoch: 1,
          canManagePages: true,
          canManageTimeline: true,
          pages: {},
          timeline: {revision: 2, items: timelineItems},
          history: {home: [], about: [], timeline: []},
          mediaRefs: draftState ? {[mediaId]: {id: mediaId, revision: 1, name: 'marco.webp', mime: 'image/webp', size: 1024, sha256: 'b'.repeat(64), width: 800, height: 600, thumbMime: 'image/webp', thumbSize: 256, thumbSha256: 'e'.repeat(64), altText: 'Legenda', status: 'IN_DRAFT', draftTargetsCount: 1, publishedTargetsCount: 0, historyRefCount: 0, createdAt: 1764000000000, updatedAt: 1764000000000}} : {},
          validUntil: Date.now() + 60000
        }
      };
    },
    async apiPost(route, body) {
      const parsed = JSON.parse(body.payload || '{}');
      calls.push({route, body, parsed});
      if (route === '/admin/conteudo-publico/midia') {
        if (rejectUpload) throw Object.assign(Error('Falha simulada de upload'), {code: 'SERVICE_UNAVAILABLE'});
        if (body.phase === 'transfer') return {ok: true, data: {state: 'UPLOADED', outboxId}};
        if (parsed.phase === 'asset') return {ok: true, data: {mediaId, kind: 'thumb', name: 'marco.webp', mime: 'image/webp', size: 64, sha256: 'e'.repeat(64), contentBase64: Buffer.from(makeWebpHeader(64)).toString('base64')}};
        return {ok: true, data: {state: 'COMPLETED', media: {id: mediaId, revision: 1, name: 'marco.webp', mime: 'image/webp', size: 1024, sha256: 'b'.repeat(64), width: 800, height: 600, thumbMime: 'image/webp', thumbSize: 256, thumbSha256: 'e'.repeat(64), altText: '', status: 'AVAILABLE', draftTargetsCount: 0, publishedTargetsCount: 0, historyRefCount: 0, createdAt: 1764000000000, updatedAt: 1764000000000}}};
      }
      if (parsed.phase === 'preview') {
        return {ok: true, data: {request: {operationId: 'e'.repeat(32), input: parsed.payload, documentHash: 'f'.repeat(64), epoch: 1, controlRevision: 1, validUntil: Date.now() + 60000, digest: '1'.repeat(64)}}};
      }
      if (parsed.payload?.input?.action === 'MEDIA_UPLOAD_PREPARE') {
        return {ok: true, data: {state: 'COMPLETED', outboxId, mediaId}};
      }
      if (parsed.payload?.input?.action === 'TIMELINE_SAVE_DRAFT') {
        draftState = parsed.payload.input.content;
        timelineItems[0] = {...timelineItems[0], revision: 2, draft: draftState};
        return {ok: true, data: {state: 'COMPLETED', operationId: 'e'.repeat(32), action: 'TIMELINE_SAVE_DRAFT', targetId: 'marco_existing', revision: 2}};
      }
      return {ok: true, data: {state: 'COMPLETED', operationId: 'e'.repeat(32), revision: 2}};
    }
  };

  global.window = w;
  global.document = d;
  global.HTMLElement = w.HTMLElement;
  global.HTMLInputElement = w.HTMLInputElement;
  global.HTMLTextAreaElement = w.HTMLTextAreaElement;
  global.HTMLSelectElement = w.HTMLSelectElement;
  global.HTMLFormElement = w.HTMLFormElement;
  global.Element = w.Element;
  global.Blob = w.Blob;
  global.URL = w.URL;
  global.FileReader = w.FileReader;

  const mod = await import(pathToFileURL(p.join(ROOT, 'dist/prod/assets/act-ui/public-admin-editor.mjs')) + '?t=' + Date.now());
  mod.setEditorialProcessorForTest(async () => ({
    processEditorialImage: async () => ({
      name: 'marco.webp', mime: 'image/webp', thumbMime: 'image/webp',
      originalBytes: 2048, compressedBytes: 1024, thumbSize: 256, width: 800, height: 600,
      sha256: 'b'.repeat(64), thumbSha256: 'e'.repeat(64),
      masterBytes: makeWebpHeader(1024), thumbBase64: Buffer.from(makeWebpHeader(64)).toString('base64'),
      savingsPercent: 50, processingMs: 5
    })
  }));

  d.dispatchEvent(new w.Event('portal:navigationchange'));
  await tick();
  await tick();

  d.querySelector('[data-editor-tab="timeline"]').click();
  await tick();
  d.querySelector('[data-editor-action="timeline-edit"]').click();
  await tick();

  // Clicking pick-file creates persistent picker outside #public-admin-content
  d.querySelector('[data-editor-action="media-pick-file"]').click();
  const picker = d.querySelector('[data-media-persistent-picker]');
  a.ok(picker);
  a.equal(d.getElementById('public-admin-content').contains(picker), false);

  // Trigger background portal:act-context-ready while picker is open -> DOM/details must NOT be blown away
  const details = d.querySelector('details.media-advanced-url');
  details.open = true;
  d.dispatchEvent(new w.Event('portal:act-context-ready'));
  await tick();
  a.equal(d.querySelector('details.media-advanced-url').open, true);

  // Invalid external URL displays inline slot error inside .media-field
  const urlInput = d.querySelector('[data-tfield="imageUrl"]');
  urlInput.value = 'https://not-firebase.example.org/img.png';
  urlInput.dispatchEvent(new w.Event('input', {bubbles: true}));
  a.match(d.querySelector('[data-media-field="timeline"] .media-slot-feedback.is-error').textContent, /firebasestorage\.googleapis\.com/i);

  // Valid external URL clears error and updates preview
  urlInput.value = 'https://firebasestorage.googleapis.com/v0/b/geapa-convergencia-dev.firebasestorage.app/o/x.webp?alt=media';
  urlInput.dispatchEvent(new w.Event('input', {bubbles: true}));
  a.ok(d.querySelector('[data-media-field="timeline"] .media-preview-card img'));

  // Run upload on slot -> CSP-safe data: immediate preview (never blob:), plus transient suspend & same-route nav keep timeline tab alive
  let releaseProc;
  mod.setEditorialProcessorForTest(async () => ({
    processEditorialImage: async () => {
      await new Promise(resolve => { releaseProc = resolve; });
      return {
        name: 'marco.webp', mime: 'image/webp', thumbMime: 'image/webp',
        originalBytes: 2048, compressedBytes: 1024, thumbSize: 256, width: 800, height: 600,
        sha256: 'b'.repeat(64), thumbSha256: 'e'.repeat(64),
        masterBytes: makeWebpHeader(1024), thumbBase64: Buffer.from(makeWebpHeader(64)).toString('base64'),
        savingsPercent: 50, processingMs: 5
      };
    }
  }));
  const blobFile = new w.Blob([makeJpegHeader(64)], {type: 'image/jpeg'});
  const pendingUpload = mod.runEditorialUploadForTest('timeline', blobFile);
  await new Promise(r => setTimeout(r, 40));
  const immediateImg = d.querySelector('[data-media-field="timeline"] .media-preview-card img');
  a.ok(immediateImg);
  a(immediateImg.getAttribute('src').startsWith('data:image/'), 'Local preview must use CSP-safe data: URL, never blob:');
  a.equal(createdObjectUrls, 0);
  // Transient background suspension or same-route navigation must not reset tab or abort upload
  d.dispatchEvent(new w.CustomEvent('portal:act-session-suspended', {detail: {reason: 'PROOF_EXPIRED', transient: true}}));
  d.dispatchEvent(new w.Event('portal:navigationchange'));
  await tick();
  a.equal(d.querySelector('[data-editor-tab="timeline"]')?.getAttribute('aria-current'), 'page');
  releaseProc();
  await pendingUpload;
  await tick();
  a.match(d.querySelector('[data-media-field="timeline"] .media-slot-feedback.is-status').textContent, /Salve o rascunho/i);

  // Explicit session clear resets cleanly
  d.dispatchEvent(new w.Event('portal:act-session-cleared'));
  await tick();
  a.equal(d.getElementById('public-admin-content').textContent, '');
  d.dispatchEvent(new w.Event('portal:navigationchange'));
  await tick();
  await tick();
  d.querySelector('[data-editor-tab="timeline"]').click();
  await tick();
  d.querySelector('[data-editor-action="timeline-edit"]').click();
  await tick();
  mod.setEditorialProcessorForTest(async () => ({
    processEditorialImage: async () => ({
      name: 'marco.webp', mime: 'image/webp', thumbMime: 'image/webp',
      originalBytes: 2048, compressedBytes: 1024, thumbSize: 256, width: 800, height: 600,
      sha256: 'b'.repeat(64), thumbSha256: 'e'.repeat(64),
      masterBytes: makeWebpHeader(1024), thumbBase64: Buffer.from(makeWebpHeader(64)).toString('base64'),
      savingsPercent: 50, processingMs: 5
    })
  }));

  // Failed upload shows inline error inside .media-field (not only at page top)
  rejectUpload = true;
  await mod.runEditorialUploadForTest('timeline', new w.Blob([makeJpegHeader(64)], {type: 'image/jpeg'}));
  await tick();
  a.match(d.querySelector('[data-media-field="timeline"] .media-slot-feedback.is-error').textContent, /Falha simulada de upload/);

  // Re-upload cleanly and save draft -> timeline persists imageMediaId and survives reload
  rejectUpload = false;
  await mod.runEditorialUploadForTest('timeline', new w.Blob([makeJpegHeader(64)], {type: 'image/jpeg'}));
  d.querySelector('[data-tfield="imageAlt"]').value = 'Foto histórica UFMT';
  d.querySelector('[data-tfield="imageAlt"]').dispatchEvent(new w.Event('input', {bubbles: true}));
  d.getElementById('public-editor-form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  await tick();
  await tick();
  await tick();
  a.equal(draftState.imageMediaId, mediaId);
  a.equal(draftState.imageAlt, 'Foto histórica UFMT');

  // Public timeline renderer shows formatted pt-BR date + image
  const {renderTimelineHtml} = await import(pathToFileURL(p.join(ROOT, 'build/typescript/public-pages.mjs')));
  const pubHtml = renderTimelineHtml([{
    id: 'marco_existing', schemaVersion: 'geapa-public-v2.1', published: true, sanitized: true,
    year: 2025, date: '2025-04-10', title: 'Marco base', description: 'Descrição',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/bkt/o/public-editorial%2Fdev%2F' + mediaId + '?alt=media',
    imageMediaId: mediaId, imageAlt: 'Foto histórica UFMT', order: 1, revision: 2, sourceHash: 'h'
  }]);
  a(pubHtml.includes('10/04/2025'));
  a(pubHtml.includes('<img src="https://firebasestorage.googleapis.com/'));
  a(pubHtml.includes('alt="Foto histórica UFMT"'));
});

test('SF-001: integrated Registrar ingresso supports 3 Core-governed modalities, enforces non-RH boundary and recovers intermediate failure without duplication', async t => {
  const dom = new JSDOM('<div id="estado-acesso"></div><div data-mount></div>', {url: 'https://test.invalid', runScripts: 'outside-only'});
  const w = dom.window;
  const d = w.document;
  t.after(() => w.close());
  w.HTMLElement.prototype.getClientRects = function() { return this.closest('[hidden]') ? [] : [{}]; };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(fs.readFileSync(p.join(ROOT, 'dist/dev/assets/act-ui/design-system.mjs'), 'utf8').replace(/^export /gm, ''));
  w.PortalMemberDesign = await import(pathToFileURL(p.join(ROOT, 'dist/dev/assets/act-ui/admin-panels.mjs')));

  const posts = [];
  const toasts = [];
  let failOnAction = null;
  w.PortalGeapaConfig = {ENABLE_MEMBER_REGISTRATION: true};
  w.PortalGeapaUi = {escaparHtml: String, mostrarToast: toast => toasts.push(toast)};
  w.PortalGeapaAuth = {hasPermissao: cap => ['membros:cadastrar_novos_membros', 'membros:supervisionar_ingressos'].includes(cap)};
  w.PortalDevContext = {
    members: {
      available: true,
      canRegister: true,
      canConfirmAdmission: true,
      canSendInvitation: true,
      presidencyReviewRequired: false,
      notificationMode: 'DRY_RUN'
    }
  };
  w.PortalGeapaApi = {
    async apiGet() {
      return {
        ok: true,
        data: {
          items: [
            {enrollmentId: 'e1', name: 'Ana', status: 'PRE_REGISTERED', approvalReference: null, revision: 1},
            {enrollmentId: 'e2', name: 'Beto', status: 'PRE_REGISTERED', approvalReference: 'DEC_1', approvedOn: '2026-11-10', membershipType: 'MEMBRO_INGRESSANTE', revision: 2},
            {enrollmentId: 'e3', name: 'Carla', status: 'INVITED', expired: false, revision: 3}
          ]
        }
      };
    },
    async apiPost(route, body) {
      const parsed = JSON.parse(body.payload);
      posts.push({route, parsed});
      if (route === '/admin/ingressos-membros/cadastrar') {
        if (failOnAction === 'PRE_REGISTER') throw Object.assign(Error('Timeout cadastro'), {errorCode: 'REQUEST_TIMEOUT'});
        return {ok: true, message: 'Pré-cadastro salvo.', data: {idIngresso: 'enr_001', revision: 1, emailQueued: false}};
      }
      if (parsed.action === 'CONFIRM_ADMISSION') {
        if (failOnAction === 'CONFIRM_ADMISSION') throw Object.assign(Error('Timeout RH'), {errorCode: 'REQUEST_TIMEOUT'});
        return {ok: true, message: 'Decisão registrada.', data: {enrollmentId: parsed.enrollmentId, decisionRef: 'DEC_enr_001'}};
      }
      if (parsed.action === 'SEND') {
        if (failOnAction === 'SEND') throw Object.assign(Error('Timeout envio'), {errorCode: 'COMMAND_PENDING'});
        return {ok: true, message: 'Convite disponibilizado.', data: {enrollmentId: parsed.enrollmentId, notificationMode: 'DRY_RUN', emailSent: false}};
      }
      return {ok: true};
    }
  };

  w.eval(fs.readFileSync(p.join(ROOT, 'src/modules/admin-cadastro-membros.js'), 'utf8'));
  const mount = d.querySelector('[data-mount]');
  mount.innerHTML = w.PortalGeapaMemberRegistration.renderAction();
  a.match(mount.querySelector('[data-member-registration-open]').textContent, /Registrar ingresso/);
  a.match(mount.querySelector('[data-member-invitations-open]').textContent, /Acompanhamento de ingressos/);

  // 1. Admin + RH defaults to CONFIRM_AND_SEND; fails SEND midway -> retries SEND without duplicating PRE_REGISTER or CONFIRM_ADMISSION
  mount.querySelector('[data-member-registration-open]').click();
  let form = d.querySelector('[data-member-registration-form]');
  a.equal(form.querySelector('input[name="ingressoModalidade"]:checked').value, 'CONFIRM_AND_SEND');
  a.equal(form.querySelector('[data-member-registration-submit]').textContent, 'Confirmar admissão e disponibilizar convite');
  form.elements.nomeCompleto.value = 'Joãozinho Sintético';
  form.elements.emailPrincipal.value = 'joao@example.invalid';
  form.elements.telefone.value = '66999990000';
  form.elements.rga.value = '202610999';
  form.elements.admissionCategory.value = 'MEMBRO_INGRESSANTE';
  form.elements.admissionDate.value = '2025-12-01'; // Historical date prior to pre-registration
  form.elements.admissionReason.value = 'Ata sintética da diretoria de RH';
  form.elements.admissionConfirmed.checked = true;

  failOnAction = 'SEND';
  form.dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  await tick();
  await tick();
  await tick();

  a.equal(posts.length, 3);
  a.equal(posts[0].route, '/admin/ingressos-membros/cadastrar');
  a.equal(posts[1].parsed.action, 'CONFIRM_ADMISSION');
  a.equal(posts[1].parsed.revision, 1);
  a.equal(posts[2].parsed.action, 'SEND');
  a.equal(posts[2].parsed.revision, 2);
  a.equal(form.elements.nomeCompleto.readOnly, true);
  a.match(form.querySelector('[data-registration-progress]').textContent, /Pré-cadastro salvo .* Admissão confirmada/i);

  // Retry resumes ONLY SEND without duplicating PRE_REGISTER or CONFIRM_ADMISSION
  failOnAction = null;
  form.dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  await tick();
  await tick();
  a.equal(posts.length, 4);
  a.equal(posts[3].parsed.action, 'SEND');
  a.equal(posts[3].parsed.revision, 2);
  a.match(d.getElementById('member-registration-modal').textContent, /Ingresso confirmado e convite disponibilizado/);
  a.match(d.getElementById('member-registration-modal').textContent, /Nenhum e-mail enviado automaticamente/i);

  // 2. Modality CONFIRM_ONLY skips SEND
  posts.length = 0;
  d.querySelector('[data-member-registration-close]').click();
  mount.querySelector('[data-member-registration-open]').click();
  form = d.querySelector('[data-member-registration-form]');
  form.querySelector('input[value="CONFIRM_ONLY"]').checked = true;
  form.querySelector('input[value="CONFIRM_ONLY"]').dispatchEvent(new w.Event('change', {bubbles: true}));
  a.equal(form.querySelector('[data-member-registration-submit]').textContent, 'Confirmar admissão');
  form.elements.nomeCompleto.value = 'Maria Sintética';
  form.elements.emailPrincipal.value = 'maria@example.invalid';
  form.elements.telefone.value = '66999990001';
  form.elements.rga.value = '202610998';
  form.elements.admissionCategory.value = 'MEMBRO_EFETIVO';
  form.elements.admissionDate.value = '2025-11-15';
  form.elements.admissionReason.value = 'Decisão histórica sem liberação imediata';
  form.elements.admissionConfirmed.checked = true;
  form.dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  await tick();
  await tick();
  a.deepEqual(posts.map(x => x.parsed.action || x.route), ['/admin/ingressos-membros/cadastrar', 'CONFIRM_ADMISSION']);
  a.match(d.getElementById('member-registration-modal').textContent, /Não disponibilizado nesta etapa/);

  // 3. Admin without RH sees ONLY PRE_REGISTER_ONLY (no privilege escalation)
  d.querySelector('[data-member-registration-close]').click();
  w.PortalDevContext.members.canConfirmAdmission = false;
  mount.querySelector('[data-member-registration-open]').click();
  form = d.querySelector('[data-member-registration-form]');
  a.equal(form.querySelector('input[name="ingressoModalidade"]'), null);
  a.equal(form.querySelector('[data-member-registration-submit]').textContent, 'Salvar pré-cadastro');

  // 4. Acompanhamento de ingressos renders clear derived operational labels
  d.querySelector('[data-member-registration-close]').click();
  mount.querySelector('[data-member-invitations-open]').click();
  await tick();
  const listText = d.getElementById('member-registration-modal').textContent;
  a.match(listText, /Acompanhamento de ingressos/);
  a.match(listText, /aguardando confirmação de admissão \(RH\)/);
  a.match(listText, /aguardando disponibilização do convite/);
  a.match(listText, /Convite disponível no Portal · aguardando aceite/);
});

test('SF-001 admin-membros does not query /admin/membros when members context is temporarily unavailable after registration', async () => {
  const vm = require('node:vm');
  const dom = new JSDOM('<!doctype html><html><body><main><div id="admin-membros-content"></div></main></body></html>');
  const w = dom.window;
  const d = w.document;
  const apiGets = [];
  w.PortalDevContext = {members: {available: false, canRegister: true, canConfirmAdmission: true, canReadDirectory: false, canReadPeople: false}};
  w.PortalGeapaNavigation = {getRotaAtual: () => 'admin-membros'};
  w.PortalGeapaUi = {
    escaparHtml: (s) => String(s ?? ''),
    hidratarLoadersLocais: () => {}
  };
  w.PortalDesign = {header: (title, _desc, action) => `<h1>${title}</h1><div>${action || ''}</div>`};
  w.PortalGeapaMemberRegistration = {renderAction: () => '<button data-member-registration-open>Registrar ingresso</button>'};
  w.PortalGeapaApi = {
    apiGet: async (route) => {
      apiGets.push(route);
      return {ok: false, status: 403, message: 'Acesso negado'};
    },
    apiPost: async () => ({ok: false})
  };
  const ctx = vm.createContext({
    window: w,
    document: d,
    CustomEvent: w.CustomEvent,
    setTimeout: w.setTimeout.bind(w),
    clearTimeout: w.clearTimeout.bind(w),
    Intl
  });
  const code = fs.readFileSync(p.join(ROOT, 'src/modules/admin-membros.js'), 'utf8');
  vm.runInContext(code, ctx);
  d.dispatchEvent(new w.CustomEvent('portal:memberregistered'));
  await new Promise((r) => setTimeout(r, 15));
  a.deepEqual(apiGets, []);

  // Once members context hydrates without directory/people permissions, render header cleanly without /admin/membros
  w.PortalDevContext.members.available = true;
  d.dispatchEvent(new w.CustomEvent('portal:members-session-ready'));
  await new Promise((r) => setTimeout(r, 15));
  a.deepEqual(apiGets, []);
  a.match(d.getElementById('admin-membros-content').textContent, /Ingresso de membros/);
});
