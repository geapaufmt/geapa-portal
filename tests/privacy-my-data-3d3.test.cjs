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
    generatedAt: '2026-12-18T10:00:00.000Z',
    subject: {
      idPessoa: 'PES_SYN_01',
      institutionalCode: 'GEAPA-000901',
      state: 'MEMBRO_EFETIVO',
      isEgress: false,
      activeMemberCommandsAllowed: true,
      ...(overrides.subject || {})
    },
    profileSnapshot: {},
    directoryPreferences: {
      schemaVersion: 'member-directory-preferences-v1',
      revision: 1,
      publicKey: 'k'.repeat(32),
      hidden: false,
      photoRevoked: false,
      isPubliclyProjected: true,
      eligibleByState: true,
      hasPhoto: true,
      ...(overrides.directoryPreferences || {})
    },
    imageAuthorization: {
      effectiveState: 'GRANTED',
      currentSource: 'ONBOARDING',
      canRevoke: true,
      canGrant: false,
      canDecline: true,
      revision: 0,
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
        submissionId: 'SUB_SYN_1',
        title: 'Agricultura de Precisão em Milho',
        cycleId: 'CYC_2026_1',
        cycleLabel: '2026/1',
        submittedAt: '2026-08-10T15:00:00.000Z',
        originalAuthorized: true,
        effectiveAuthorized: true,
        effectiveStatus: 'AUTHORIZED',
        canRevoke: true,
        versionNumber: '1.0'
      },
      {
        presentationId: 'APR_SYN_2',
        submissionId: 'SUB_SYN_2',
        title: 'Sensoriamento Remoto Aplicado',
        cycleId: 'CYC_2026_1',
        cycleLabel: '2026/1',
        submittedAt: '2026-09-12T15:00:00.000Z',
        originalAuthorized: true,
        effectiveAuthorized: false,
        effectiveStatus: 'REVOKED',
        canRevoke: false,
        revokedAt: '2026-10-01T12:00:00.000Z',
        revocationReason: 'Atualização solicitada pelo titular'
      }
    ],
    communicationPreferences: {
      revision: 0,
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
      phoneAllowedForCommunications: false,
      essentialNotice: 'Comunicações institucionais essenciais relacionadas a vínculos, frequência, prazos e defesa permanecem ativas conforme o Regimento.',
      ...(overrides.communicationPreferences || {})
    },
    transparency: {
      controller: 'GEAPA — Grupo de Estudos em Agricultura de Precisão e Aplicada (UFMT/Sinop)',
      officialChannel: 'secretaria.geapaufmt@gmail.com',
      legalBasesSummary: [
        { id: 'execucao', title: 'Execução de vínculo institucional', detail: 'Gestão cadastral, frequência e apresentações.' }
      ],
      selfServiceRights: ['Exportação segura JSON (Art. 18)'],
      administrativeRights: [{ right: 'Eliminação / oposição complexa', route: 'secretaria.geapaufmt@gmail.com' }],
      automatedExportCoverage: ['Identificação e perfil cadastral próprio', 'Vínculos e histórico institucional'],
      administrativeRequestOnly: ['Alterações de dados protegidos com análise humana', 'Solicitações de eliminação ou anonimização excepcional'],
      retentionSummary: 'Preservação histórica institucional conforme a Política Interna de Gestão de Dados.'
    }
  };
}

test('3D.3 Portal UI: renderMemberPrivacyHtml covers all 5 LGPD blocks, locks unconfirmed phone, and preserves onboarding image history', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'dist/prod/assets/act-ui/member-privacy-section.mjs')));
  const html = mod.renderMemberPrivacyHtml(sampleSummary(), 'privacidade');

  // 3D.3-01 Directory visibility + photo toggle
  a.ok(html.includes('data-privacy-dir-hidden'));
  a.ok(html.includes('data-privacy-dir-photo-revoked'));
  a.ok(html.includes('Visível no diretório público'));

  // 3D.3-02 Image onboarding history preserved + post-onboarding revocation control
  a.ok(html.includes('Autorizado no ingresso'));
  a.ok(html.includes('data-privacy-img-decision="REVOKED"'));
  a.ok(!html.includes('2026-03-01T14:00:00.000Z'), 'ISO timestamp must be formatted in pt-BR, never raw');

  // 3D.3-03 Granular presentation availability revocation vs already REVOKED item
  a.ok(html.includes('Agricultura de Precisão em Milho'));
  a.ok(html.includes('data-privacy-pres-revoke="SUB_SYN_1"'));
  a.ok(html.includes('Revogada pelo titular'));
  a.ok(!html.includes('data-privacy-pres-revoke="SUB_SYN_2"'));

  // 3D.3-04 Optional comms + HISTORICAL_UNCONFIRMED phone lock + explicit confirm button
  a.ok(html.includes('data-privacy-phone-confirm'));
  a.ok(html.includes('data-privacy-comm-chan="phoneWhatsapp"'));
  a.ok(html.includes('(bloqueado até confirmação do número)'));

  // 3D.3-05 Transparency + Art. 18 JSON export + no automatic physical deletion
  a.ok(html.includes('secretaria.geapaufmt@gmail.com'));
  a.ok(html.includes('exclusão física automática não ocorre pelo Portal'));
  a.ok(html.includes('data-privacy-export'));
});

test('3D.3-04 & 3D.3-06 Navigation & CTA gating: #/app/preferencias consolidates into meu-perfil and EGRESSO hides Próximas atividades', async () => {
  const focusValues = [];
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
  a.equal(prefRoute.mostrarNoMenu, false, 'preferencias placeholder must not appear as separate sidebar route');

  // Aliases normalize to meu-perfil
  windowObj.location.hash = '#/preferencias';
  a.equal(nav.getRequestedRoute(), 'meu-perfil');
  windowObj.location.hash = '#/app/preferencias';
  a.equal(nav.getRequestedRoute(), 'meu-perfil');

  // Triggering irPara('preferencias') sets focus hint and keeps EGRESSO allowed in meu-perfil while denying active-member routes
  nav.irPara('preferencias');
  a.equal(windowObj.__geapaFocusProfileSection || ctx.__geapaFocusProfileSection, 'privacidade');
  a.ok(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'meu-perfil')).ok);
  a.equal(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'atividades')).ok, false);
  a.equal(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'frequencia')).ok, false);
  a.equal(nav.resolveRouteAccess({}, nav.getRotas().find(r => r.id === 'admin-membros')).ok, false);

  // When authenticated as EGRESSO (no act context), dashboard CTA for Próximas atividades is suppressed
  const allowedIds = nav.getAllowedRoutes().map(r => r.id);
  a.equal(allowedIds.includes('atividades'), false);
  a.equal(allowedIds.includes('meu-perfil'), true);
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
  a.ok(!egressHtml.includes('data-profile-edit'), 'EGRESSO must not render active-member Edit profile button');
  a.ok(!egressHtml.includes('data-phone-confirm-oneclick'), 'EGRESSO uses privacy center phone confirm, not active-member MEMBERS_SELF_UPDATE');

  // Verify Portal privacy client works in both prod and dev bundles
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

  // Verify readonly REVOKED presentation message exists in both dist/prod & dist/dev
  for (const env of ['prod', 'dev']) {
    const ro = fs.readFileSync(path.join(ROOT, `dist/${env}/assets/act-ui/portal-v2-readonly.js`), 'utf8');
    a.ok(ro.includes('Disponibilização pública revogada pelo titular'));
    a.ok(ro.includes('portal:privacy-self-updated'));
  }

  // DS V2 compliance: zero literal hex or functional emojis inside new TS/CSS files
  const tsPrivacy = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  a.equal(/#[0-9a-fA-F]{3,8}\b/.test(tsPrivacy), false, 'member-privacy-section.mts must not declare literal hex colors');
  a.equal(/[\u{1F300}-\u{1FAFF}]/u.test(tsPrivacy), false, 'member-privacy-section.mts must not contain functional emojis');
});
