'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

function sampleSummary(overrides = {}) {
  return {
    schemaVersion: 'member-privacy-self-summary-v1',
    evaluatedAt: '2026-12-18T10:00:00.000Z',
    subject: {
      idPessoa: 'PES_SYN_01',
      institutionalCode: 'GEAPA-000901',
      state: 'MEMBRO_EFETIVO',
      displayName: 'Titular Sintético',
      phone: '+5566999990001',
      ...(overrides.subject || {})
    },
    directoryPreferences: {
      configured: true,
      schemaVersion: 'member-directory-preferences-v1',
      revision: 1,
      publicKey: 'k'.repeat(32),
      hidden: false,
      photoUrl: 'https://example.invalid/photo.jpg',
      photoRevoked: false,
      publicListed: true,
      eligibleForPublicDirectory: true,
      approvedCategories: [],
      ...(overrides.directoryPreferences || {})
    },
    imageAuthorization: {
      effectiveState: 'GRANTED',
      currentSource: 'ONBOARDING',
      canRevoke: true,
      canGrant: false,
      canDecline: true,
      revision: 0,
      latestAt: '2026-03-01T14:00:00.000Z',
      onboardingHistory: [
        {
          enrollmentId: 'e'.repeat(32),
          at: '2026-03-01T14:00:00.000Z',
          state: 'GRANTED',
          termVersion: '2026.1',
          purpose: 'Uso facultativo institucional.'
        }
      ],
      postOnboardingHistory: [],
      ...(overrides.imageAuthorization || {})
    },
    presentationAuthorizations: overrides.presentationAuthorizations || [
      {
        presentationId: 'APR_SYN_1',
        unitId: 'APU_SYN_1',
        submissionId: 'SUB_SYN_1',
        cycleId: 'CYC_2026_1',
        title: 'Agricultura de Precisão em Milho',
        isCurrentSubmission: true,
        recordedAt: '2026-08-10T15:00:00.000Z',
        originalAuthorized: true,
        effectiveAuthorized: true,
        effectiveStatus: 'AUTHORIZED',
        meaning: 'PUBLIC_MATERIAL_AVAILABILITY_GRANTED',
        canRevoke: true,
        versionNumber: '1.0'
      },
      {
        presentationId: 'APR_SYN_2',
        unitId: 'APU_SYN_2',
        submissionId: 'SUB_SYN_2',
        cycleId: 'CYC_2026_1',
        title: 'Sensoriamento Remoto Aplicado',
        isCurrentSubmission: true,
        recordedAt: '2026-09-12T15:00:00.000Z',
        originalAuthorized: true,
        effectiveAuthorized: false,
        effectiveStatus: 'REVOKED',
        meaning: 'PUBLIC_MATERIAL_AVAILABILITY_REVOKED',
        canRevoke: false,
        revokedAt: '2026-10-01T12:00:00.000Z',
        revocationId: 'rev00001'
      }
    ],
    presentationAuthorizationsTruncated: Boolean(overrides.presentationAuthorizationsTruncated),
    communicationPreferences: {
      revision: 0,
      profileRevision: 1,
      optionalEnabled: false,
      categories: {
        ACADEMIC_EVENTS: false,
        OPPORTUNITIES_AND_PARTNERSHIPS: false,
        INSTITUTIONAL_NEWS: false,
        ALUMNI_AND_RECOGNITION: false
      },
      channels: {
        email: false,
        portal: false,
        phoneWhatsapp: false
      },
      phonePresent: true,
      phoneConfirmationStatus: 'HISTORICAL_UNCONFIRMED',
      phoneConfirmed: false,
      canUsePhoneWhatsapp: false,
      essentialNotice: 'Comunicações regimentais, prazos de atividades e segurança da conta permanecem sempre ativos.',
      ...(overrides.communicationPreferences || {})
    },
    transparency: {
      controller: 'GEAPA — Grupo de Estudos em Agricultura de Precisão e Aplicada (UFMT/Sinop, ente privado despersonalizado)',
      officialChannel: 'secretaria.geapaufmt@gmail.com',
      legalResponseNotice: 'Fornecimento imediato simplificado (Art. 19, I) ou declaração em até 15 dias (Art. 19, II LGPD).',
      automaticDeletionSupported: false,
      autoDeletionNotice: 'A eliminação física automática não ocorre pelo Portal; solicitações dependem de análise administrativa.',
      retentionSummary: [
        { code: 'RET-01', label: 'Atos e vínculos históricos', policy: 'Permanente' },
        { code: 'RET-02', label: 'Contatos de egressos e desligados', policy: 'Sem prazo automático de 2 anos; critérios de finalidade e oposição' }
      ],
      exportCoverage: {
        included: ['Identificação canônica e perfil privado', 'Vínculos, funções e relações institucionais'],
        administrativeHandlingRequired: ['Arquivos binários originais em armazenamento protegido', 'Pedidos de eliminação definitiva']
      }
    }
  };
}

test('3D.3 Portal UI: renderMemberPrivacyHtml aligns 100% with Core summary DTO, unlocks phoneWhatsapp only when confirmed, and supports EGRESSO badge', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/member-privacy-section.mjs')));
  const html = mod.renderMemberPrivacyHtml(sampleSummary(), 'privacidade');

  // 3D.3-01 Directory visibility + photo toggle
  a.ok(html.includes('data-privacy-dir-hidden'));
  a.ok(html.includes('data-privacy-dir-photo-revoked'));
  a.ok(html.includes('Visível no diretório público'));

  // 3D.3-02 Image onboarding history preserved + post-onboarding revocation control (formatted pt-BR date)
  a.ok(html.includes('Autorizado no ingresso'));
  a.ok(html.includes('data-privacy-img-decision="REVOKED"'));
  a.ok(!html.includes('2026-03-01T14:00:00.000Z'));

  // 3D.3-03 Granular presentation availability revocation vs already REVOKED item + formatted recordedAt
  a.ok(html.includes('Agricultura de Precisão em Milho'));
  a.ok(html.includes('data-privacy-pres-revoke="SUB_SYN_1"'));
  a.ok(html.includes('Revogada pelo titular'));
  a.ok(!html.includes('data-privacy-pres-revoke="SUB_SYN_2"'));
  a.ok(!html.includes('Manifestação em Data não informada'));

  // 3D.3-04 Optional comms + HISTORICAL_UNCONFIRMED phone lock vs unlocked after canUsePhoneWhatsapp: true
  a.ok(html.includes('data-privacy-phone-confirm'));
  a.ok(html.includes('(bloqueado até confirmação do número)'));

  const htmlConfirmed = mod.renderMemberPrivacyHtml(
    sampleSummary({
      subject: { state: 'EGRESSO' },
      communicationPreferences: {
        optionalEnabled: true,
        phoneConfirmationStatus: 'CONFIRMED',
        phoneConfirmed: true,
        canUsePhoneWhatsapp: true,
        channels: { email: true, portal: true, phoneWhatsapp: true }
      }
    }),
    'privacidade'
  );
  a.ok(htmlConfirmed.includes('Consulta de egresso (somente leitura cadastral)'));
  a.ok(!htmlConfirmed.includes('data-privacy-phone-confirm'));
  a.ok(!htmlConfirmed.includes('(bloqueado até confirmação do número)'));

  // 3D.3-05 Transparency + Art. 18 JSON export + no automatic physical deletion
  a.ok(html.includes('secretaria.geapaufmt@gmail.com'));
  a.ok(html.includes('eliminação física automática não ocorre pelo Portal'));
  a.ok(html.includes('data-privacy-export'));
  a.ok(html.includes('RET-02'));
});

test('3D.3-04 & 3D.3-06 Navigation & CTA gating: #/app/preferencias consolidates into meu-perfil, EGRESSO hides Próximas atividades, and ACTIVE keeps it', async () => {
  const historyCalls = [];
  const windowObj = {
    location: { hash: '#/app/preferencias', pathname: '/', search: '' },
    history: { replaceState: (_s, _t, u) => historyCalls.push(u) },
    addEventListener() {}
  };
  const ctx = {
    window: windowObj,
    global: undefined,
    CustomEvent: class CustomEvent { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
    document: { readyState: 'loading', addEventListener() {}, dispatchEvent() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null },
    accessIsPending: () => false
  };
  ctx.global = windowObj;
  windowObj.PortalDevContext = { authenticated: true, act: null, members: null };
  vm.createContext(ctx);
  vm.runInContext(
    fs.readFileSync(path.join(ROOT, 'src/session/navigation.mjs'), 'utf8').replace(/^import .*;\r?\n/, ''),
    ctx
  );
  const nav = windowObj.PortalGeapaNavigation;
  const prefRoute = nav.getRotas().find(r => r.id === 'preferencias');
  a.equal(prefRoute.mostrarNoMenu, false);

  windowObj.location.hash = '#/preferencias';
  a.equal(nav.getRequestedRoute(), 'configuracoes');
  windowObj.location.hash = '#/app/preferencias';
  a.equal(nav.getRequestedRoute(), 'configuracoes');

  nav.irPara('preferencias');
  a.ok(historyCalls.some(u => String(u).includes('#/configuracoes/notificacoes')));
  a.ok(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'meu-perfil')).ok);

  // EGRESSO (no act context): Próximas atividades & active-member routes denied
  const ativRoute = nav.getRotas().find(r => r.id === 'atividades');
  a.equal(nav.resolveRouteAccess({}, ativRoute).ok, false);
  a.equal(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'frequencia')).ok, false);
  a.equal(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'admin-membros')).ok, false);

  // ACTIVE member (act.available === true): resolveRouteAccess on 'atividades' succeeds even though mostrarNoMenu is false
  windowObj.PortalDevContext.act = { available: true, board: false, materialOnly: false };
  a.equal(nav.resolveRouteAccess({}, ativRoute).ok, true);
});

test('3D.3-06 & 3D.3-03 Profile EGRESSO read-only mode & DEV/PROD act-browser-client parity & readonly REVOKED text', async () => {
  const prodProfile = await import(pathToFileURL(path.join(ROOT, 'src/session/profile.mjs')));
  const egressHtml = prodProfile.renderProfile({
    idPessoa: 'PES_EG',
    displayLabel: 'Egressa Sintética',
    institutionalCode: 'GEAPA-000902',
    profileDetails: {
      cpf: '***.***.***-00',
      rga: '20201100001',
      courseLabel: 'Agronomia',
      courseInstitution: 'UFMT',
      courseCampus: 'Sinop',
      missing: [],
      completeness: { status: 'COMPLETE', essentialMissing: [], complementaryMissing: [] },
      editableFields: [],
      fields: { contactEmail: 'eg@example.invalid', phone: '+5566999990002', phoneConfirmationStatus: 'HISTORICAL_UNCONFIRMED' }
    }
  });
  a.ok(!egressHtml.includes('data-profile-edit'));
  a.ok(!egressHtml.includes('data-phone-confirm-oneclick'));

  for (const env of ['prod', 'dev']) {
    const clientPath = path.join(ROOT, `dist/${env}/assets/act-ui/privacy-self-client.mjs`);
    a.ok(fs.existsSync(clientPath), `${env} must include privacy-self-client.mjs`);
    const clientMod = await import(pathToFileURL(clientPath));
    const fetched = [];
    const client = clientMod.createPrivacySelfClient({
      auth: { capture: () => ({ uid: 'UID_TEST', generation: 1 }), assert() {}, token: async () => 'tok' },
      config: { projectId: 'demo-proj', endpoint: 'https://demo.invalid/cmd', siteKey: 'site' },
      projectId: 'demo-proj',
      endpoint: 'https://demo.invalid/cmd',
      attest: async () => 'appcheck',
      fetchImpl: async (_url, opts) => {
        fetched.push(JSON.parse(opts.body));
        return { ok: true, status: 200, json: async () => ({ result: { schemaVersion: 'member-privacy-self-summary-v1' } }) };
      }
    });
    const res = await client.summary();
    a.equal(res.schemaVersion, 'member-privacy-self-summary-v1');
    a.equal(fetched[0].action, 'privacySelfSummary');
  }

  for (const env of ['prod', 'dev']) {
    const ro = fs.readFileSync(path.join(ROOT, `dist/${env}/assets/act-ui/portal-v2-readonly.js`), 'utf8');
    a.ok(ro.includes('Disponibilização pública revogada pelo titular'));
    a.ok(ro.includes('portal:privacy-self-updated'));
  }

  const tsPrivacy = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  a.equal(/#[0-9a-fA-F]{3,8}\b/.test(tsPrivacy), false);
  a.equal(/[\u{1F300}-\u{1FAFF}]/u.test(tsPrivacy), false);

  // Verify canonical statusToneFor treats DECLINED as unavailable
  const dsMod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/design-system.mjs')));
  a.equal(dsMod.statusToneFor('DECLINED', 'privacy'), 'unavailable');
  a.equal(dsMod.statusToneFor('GRANTED', 'privacy'), 'completed');
  a.equal(dsMod.statusToneFor('REVOKED', 'privacy'), 'unavailable');

  // Verify privacy journal retains operationId across ambiguous REQUEST_TIMEOUT and replays exact same operationId on retry or reconciles before replacement
  const clientMod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/privacy-self-client.mjs')));
  const seenOps = [];
  const r1 = await clientMod.executePrivacyWriteWithJournal({
    scopeKey: 'proj:uid1:1',
    slot: 'directory',
    route: '/privacidade/preferencias',
    intentBody: { directoryPreferences: { expectedRevision: 1, hidden: true, photoRevoked: false } },
    generateOperationId: () => 'a'.repeat(32),
    invoke: async (_r, b) => {
      seenOps.push(b);
      return { ok: false, errorCode: 'REQUEST_TIMEOUT', message: 'Timeout' };
    }
  });
  a.equal(r1.ok, false);
  // Retrying same or even modified intent reconciles original operationId ('a'*32) first!
  const r2 = await clientMod.executePrivacyWriteWithJournal({
    scopeKey: 'proj:uid1:1',
    slot: 'directory',
    route: '/privacidade/preferencias',
    intentBody: { directoryPreferences: { expectedRevision: 1, hidden: true, photoRevoked: true } },
    generateOperationId: () => 'b'.repeat(32),
    invoke: async (_r, b) => {
      seenOps.push(b);
      return { ok: true, data: { idempotentReplay: true } };
    }
  });
  a.equal(seenOps.length, 2);
  a.equal(seenOps[0].operationId, 'a'.repeat(32));
  a.equal(seenOps[1].operationId, 'a'.repeat(32));
  a.equal(r2.reconciledPrior, true);

  // Fail closed with COMMAND_RECONCILIATION_REQUIRED if persistent localStorage write throws before dispatch
  const prevLS = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let invokedWhenStorageFailed = false;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => { throw new Error('QuotaExceededError'); },
      removeItem: () => {}
    }
  });
  try {
    await a.rejects(
      () => clientMod.executePrivacyWriteWithJournal({
        scopeKey: 'proj:uid1:1',
        slot: 'directory',
        route: '/privacidade/preferencias',
        intentBody: { directoryPreferences: { expectedRevision: 1, hidden: true, photoRevoked: false } },
        generateOperationId: () => 'c'.repeat(32),
        invoke: async () => { invokedWhenStorageFailed = true; return { ok: true }; }
      }),
      e => e && e.code === 'COMMAND_RECONCILIATION_REQUIRED'
    );
    a.equal(invokedWhenStorageFailed, false);
  } finally {
    if (prevLS) Object.defineProperty(globalThis, 'localStorage', prevLS);
    else delete globalThis.localStorage;
  }

  // Pending journal survives portal:act-session-cleared & generation change for same UID, isolated from other UIDs
  const storeMap = new Map();
  const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const listeners = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() { return storeMap.size; },
      key: i => Array.from(storeMap.keys())[i] ?? null,
      getItem: k => (storeMap.has(k) ? storeMap.get(k) : null),
      setItem: (k, v) => { storeMap.set(k, String(v)); },
      removeItem: k => { storeMap.delete(k); }
    }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatchEvent: ev => {
        for (const fn of listeners.get(ev?.type) || []) fn(ev);
      }
    }
  });
  try {
    const cacheMod = await import(pathToFileURL(path.join(ROOT, 'src/session/cache-policy.mjs')));
    const crossOps = [];
    const tOut = await clientMod.executePrivacyWriteWithJournal({
      scopeKey: 'proj:uidA:1',
      slot: 'comms',
      route: '/privacidade/preferencias',
      intentBody: { communicationPreferences: { expectedRevision: 0, optionalEnabled: true } },
      generateOperationId: () => 'd'.repeat(32),
      invoke: async (_r, b) => {
        crossOps.push({ who: 'A1', id: b.operationId });
        return { ok: false, errorCode: 'REQUEST_TIMEOUT', message: 'Timeout' };
      }
    });
    a.equal(tOut.ok, false);
    globalThis.document.dispatchEvent({ type: 'portal:act-session-cleared' });
    cacheMod.clearPrivateStorage();
    a.equal(storeMap.has('geapa.privacy.pending.v1.proj:uidA.comms'), true);

    // Other user B stays isolated with own operationId
    await clientMod.executePrivacyWriteWithJournal({
      scopeKey: 'proj:uidB:2',
      slot: 'comms',
      route: '/privacidade/preferencias',
      intentBody: { communicationPreferences: { expectedRevision: 0, optionalEnabled: false } },
      generateOperationId: () => 'e'.repeat(32),
      invoke: async (_r, b) => {
        crossOps.push({ who: 'B2', id: b.operationId });
        return { ok: true, data: {} };
      }
    });

    // Returning user A (generation 2) replays exact 'd'*32 operationId
    await clientMod.executePrivacyWriteWithJournal({
      scopeKey: 'proj:uidA:2',
      slot: 'comms',
      route: '/privacidade/preferencias',
      intentBody: { communicationPreferences: { expectedRevision: 0, optionalEnabled: true } },
      generateOperationId: () => 'f'.repeat(32),
      invoke: async (_r, b) => {
        crossOps.push({ who: 'A2', id: b.operationId });
        return { ok: true, data: { idempotentReplay: true } };
      }
    });
    a.deepEqual(crossOps, [
      { who: 'A1', id: 'd'.repeat(32) },
      { who: 'B2', id: 'e'.repeat(32) },
      { who: 'A2', id: 'd'.repeat(32) }
    ]);
  } finally {
    if (prevLS) Object.defineProperty(globalThis, 'localStorage', prevLS);
    else delete globalThis.localStorage;
    if (prevDoc) Object.defineProperty(globalThis, 'document', prevDoc);
    else delete globalThis.document;
  }

  // Verify privacy CSS stays balanced and enforces mobile containment (no horizontal overflow)
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/member-flows.css'), 'utf8');
  const opens = (css.match(/\{/g) || []).length;
  const closes = (css.match(/\}/g) || []).length;
  a.equal(opens, closes, 'member-flows.css braces must stay balanced');
  a.ok(css.includes('min-inline-size: 0;'));
  a.ok(css.includes('minmax(min(100%, 300px), 1fr)'));
});

test('3D.3-R Portal UX: single communications editor, bound phone confirmation, published submission labels & PILOT_DISABLED callout', async () => {
  const prodProfile = await import(pathToFileURL(path.join(ROOT, 'src/session/profile.mjs')));
  a.equal(
    fs.readFileSync(path.join(ROOT, 'config/variants/dev/src/session/profile.mjs'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src/session/profile.mjs'), 'utf8'),
    'PROD and DEV profile.mjs must remain byte-for-byte identical'
  );
  const baseProfile = {
    idPessoa: 'PES_EF',
    displayLabel: 'Membro Ativo',
    institutionalCode: 'GEAPA-000903',
    authEmail: 'ativo@example.invalid',
    profileDetails: {
      cpf: '***.***.***-00',
      rga: '20241100001',
      courseLabel: 'Agronomia',
      courseInstitution: 'UFMT',
      courseCampus: 'Sinop',
      missing: [],
      completeness: { status: 'COMPLETE', essentialMissing: [], complementaryMissing: [] },
      editableFields: ['contactEmail', 'phone', 'optionalCommunications'],
      fields: { contactEmail: 'ativo@example.invalid', phone: '+5566999990003', optionalCommunications: true }
    }
  };
  const viewHtml = prodProfile.renderProfile(baseProfile);
  a.ok(viewHtml.includes('data-route-target="configuracoes/notificacoes"'));
  a.ok(viewHtml.includes('data-route-target="configuracoes/privacidade"'));
  a.ok(viewHtml.includes('data-route-target="configuracoes/meus-dados"'));
  a.ok(viewHtml.includes('data-route-target="configuracoes/documentos-autorizacoes"'));
  a.equal(viewHtml.includes('Comunicações não essenciais'), false);

  const editHtml = prodProfile.profileEditHtml(baseProfile);
  a.equal(editHtml.includes('name="optionalCommunications"'), false);

  const patch = prodProfile.profilePatch([['optionalCommunications', 'true'], ['contactEmail', 'ativo@example.invalid']], baseProfile.profileDetails);
  a.equal(Object.hasOwn(patch, 'optionalCommunications'), false);

  const mod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/member-privacy-section.mjs')));
  const html = mod.renderMemberPrivacyHtml(sampleSummary({
    subject: { phone: '+5566999990003' },
    presentationAuthorizationsTruncated: true,
    presentationAuthorizations: [
      {
        presentationId: 'APR_PUB',
        unitId: 'APU_PUB',
        submissionId: 'SUB_PUB_1',
        cycleId: 'CYC_2026_1',
        title: 'Apresentacao Publicada',
        isCurrentSubmission: false,
        isPublishedSubmission: true,
        recordedAt: '2026-08-10T15:00:00.000Z',
        originalAuthorized: true,
        effectiveAuthorized: true,
        effectiveStatus: 'AUTHORIZED',
        meaning: 'PUBLIC_MATERIAL_AVAILABILITY_GRANTED',
        canRevoke: true
      }
    ]
  }));
  a.ok(html.includes('+5566999990003'));
  a.ok(html.includes('Confirmar +5566999990003 para comunicações'));
  a.ok(html.includes('Submissão publicada'));
  a.ok(html.includes('Listagem resumida de apresentações'));

  const clientMod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/privacy-self-client.mjs')));
  const sent = [];
  const client = clientMod.createPrivacySelfClient({
    auth: { capture: () => ({ uid: 'UID_1', generation: 1 }), assert() {}, token: async () => 'tok' },
    config: { projectId: 'demo-proj', endpoint: 'https://demo.invalid/cmd', siteKey: 'site' },
    projectId: 'demo-proj',
    endpoint: 'https://demo.invalid/cmd',
    attest: async () => 'appcheck',
    fetchImpl: async (_url, opts) => {
      sent.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => ({ result: { ok: true, phoneConfirmed: true } }) };
    }
  });
  await client.updatePreferences({
    operationId: 'a'.repeat(32),
    confirmPhone: { expectedPhone: '+5566999990003', expectedProfileRevision: 4 }
  });
  a.deepEqual(sent[0].request.confirmPhone, { expectedPhone: '+5566999990003', expectedProfileRevision: 4 });

  const tsPrivacy = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  a.ok(tsPrivacy.includes("answer?.errorCode === 'PILOT_DISABLED'"));
  a.ok(tsPrivacy.includes('Autogestão de privacidade desativada neste ambiente'));
});
