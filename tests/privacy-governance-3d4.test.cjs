'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

function makeAuth() {
  return {
    capture: () => ({ uid: 'UID_TEST_3D4', generation: 1 }),
    assert: () => {},
    assertIdentity: () => {},
    token: async () => 'id-token-3d4',
    requestTokenRefresh: () => {},
    pending: new Set()
  };
}

test('3D.4 routes, subtab, assets and essential SELF allowlist are wired coherently', () => {
  const adminNav = fs.readFileSync(path.join(ROOT, 'src/components/admin-navigation.mts'), 'utf8');
  a.ok(adminNav.includes("['institutional-privacy','Privacidade e LGPD']"));

  const navigation = fs.readFileSync(path.join(ROOT, 'src/session/navigation.mjs'), 'utf8');
  a.ok(navigation.includes("['privacy','Privacidade e LGPD']"));

  const actSession = fs.readFileSync(path.join(ROOT, 'src/session/act-session.mjs'), 'utf8');
  for (const r of [
    '/privacidade/solicitacoes',
    '/admin/gestao-institucional/privacidade/resumo',
    '/admin/gestao-institucional/privacidade/solicitacoes/criar',
    '/admin/gestao-institucional/privacidade/solicitacoes/atualizar',
    '/admin/gestao-institucional/privacidade/incidentes/criar',
    '/admin/gestao-institucional/privacidade/incidentes/atualizar'
  ]) {
    a.ok(actSession.includes(`'${r}'`) || actSession.includes(`"${r}"`), `missing route ${r} in act-session.mjs`);
  }
  a.ok(actSession.includes("await import('../act-ui/admin-privacy-governance.mjs');"));

  const essLine = actSession.split(/\r?\n/).find(l => l.includes('const ESSENTIAL_SELF_API_ROUTES='));
  a.ok(essLine && essLine.includes("'/privacidade/solicitacoes'"), 'SELF titration requests must stay accessible even under blocking Terms');

  const assets = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/assets.json'), 'utf8'));
  const urls = new Set((assets.assets || assets).map(e => e.url));
  a.ok(urls.has('/assets/act-ui/privacy-governance-client.mjs'));
  a.ok(urls.has('/assets/act-ui/admin-privacy-governance.mjs'));

  for (const variantRel of [
    'src/services/act-browser-client.mjs',
    'config/variants/dev/src/services/act-browser-client.mjs'
  ]) {
    const clientSrc = fs.readFileSync(path.join(ROOT, variantRel), 'utf8');
    for (const needle of [
      'createPrivacyGovernanceClient',
      '/privacidade/solicitacoes',
      '/admin/gestao-institucional/privacidade/resumo',
      '/admin/gestao-institucional/privacidade/solicitacoes/criar',
      '/admin/gestao-institucional/privacidade/solicitacoes/atualizar',
      '/admin/gestao-institucional/privacidade/incidentes/criar',
      '/admin/gestao-institucional/privacidade/incidentes/atualizar'
    ]) {
      a.ok(clientSrc.includes(needle), `${variantRel} missing ${needle}`);
    }
  }
});

test('createPrivacyGovernanceClient enforces project/endpoint pinning, App Check and error codes', async () => {
  const { createPrivacyGovernanceClient } = await import(
    pathToFileURL(path.join(ROOT, 'build/typescript/privacy-governance-client.mjs')).href
  );

  const calls = [];
  const cfg = { projectId: 'geapa-convergencia-dev', endpoint: 'https://api.example.invalid/cmd', siteKey: 'site-key' };
  const client = createPrivacyGovernanceClient({
    auth: makeAuth(),
    config: cfg,
    projectId: 'geapa-convergencia-dev',
    endpoint: 'https://api.example.invalid/cmd',
    attest: async () => 'appcheck-tok-3d4',
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
      if (calls[calls.length - 1].body.action === 'privacyGovAdminSummary') {
        return {
          ok: false,
          status: 403,
          json: async () => ({ error: { code: 'PILOT_DISABLED', message: 'Disabled' } })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: { schemaVersion: 'test-v1', requests: [] } })
      };
    }
  });

  const selfRes = await client.selfList();
  a.equal(selfRes.schemaVersion, 'test-v1');
  a.equal(calls[0].headers['X-Firebase-AppCheck'], 'appcheck-tok-3d4');
  a.equal(calls[0].body.action, 'privacyGovSelfRequestList');

  await a.rejects(
    () => client.adminSummary(),
    err => err.code === 'PILOT_DISABLED'
  );

  const pinnedMismatch = createPrivacyGovernanceClient({
    auth: makeAuth(),
    config: { ...cfg, projectId: 'other-project' },
    projectId: 'geapa-convergencia-dev',
    endpoint: 'https://api.example.invalid/cmd',
    attest: async () => 'tok',
    fetchImpl: async () => { throw new Error('must not fetch'); }
  });
  await a.rejects(() => pinnedMismatch.selfList(), err => err.code === 'DESTINATION_INVALID');
});

test('renderMemberPrivacyHtml Section 8 renders Art. 18 requests form, history and PILOT_DISABLED fallback', async () => {
  const { renderMemberPrivacyHtml } = await import(
    pathToFileURL(path.join(ROOT, 'build/typescript/member-privacy-section.mjs')).href
  );

  const baseSummary = {
    schemaVersion: 'member-privacy-self-summary-v1',
    evaluatedAt: '2026-12-18T10:00:00.000Z',
    subject: { idPessoa: 'PES_SYN_1', institutionalCode: 'GEAPA-000901', state: 'EGRESSO', displayName: 'Titular Sintético', phone: '' },
    directoryPreferences: { configured: true, revision: 1, hidden: false, photoRevoked: false, publicListed: false, eligibleForPublicDirectory: false },
    imageAuthorization: { effectiveState: 'NOT_RECORDED', canRevoke: false, canGrant: true, canDecline: true, onboardingHistory: [], postOnboardingHistory: [] },
    presentationAuthorizations: [],
    communicationPreferences: {
      configured: true,
      revision: 1,
      optionalEnabled: false,
      essentialNotice: 'Comunicações essenciais preservadas.',
      phonePresent: false,
      canUsePhoneWhatsapp: false,
      categories: { ACADEMIC_EVENTS: false, OPPORTUNITIES_AND_PARTNERSHIPS: false, INSTITUTIONAL_NEWS: false, ALUMNI_AND_RECOGNITION: false },
      channels: { email: false, portal: false, phoneWhatsapp: false }
    },
    transparency: {
      controller: 'GEAPA / UFMT',
      officialChannel: 'secretaria.geapaufmt@gmail.com',
      legalResponseNotice: '15 dias corridos (Art. 19 LGPD)',
      autoDeletionNotice: 'Sem exclusão física automática.',
      retentionSummary: [],
      exportCoverage: { included: ['Perfil próprio'], administrativeHandlingRequired: ['Justificativas'] }
    }
  };

  const disabledHtml = renderMemberPrivacyHtml(baseSummary, '', { errorCode: 'PILOT_DISABLED' });
  a.ok(disabledHtml.includes('data-privacy-block="requests"'));
  a.ok(disabledHtml.includes('secretaria.geapaufmt@gmail.com'));
  a.ok(!disabledHtml.includes('data-privacy-request-form'));

  const enabledHtml = renderMemberPrivacyHtml(baseSummary, '', {
    data: {
      schemaVersion: 'privacy-governance-self-requests-v1',
      personId: 'PES_SYN_1',
      state: 'EGRESSO',
      officialChannel: 'secretaria.geapaufmt@gmail.com',
      existingFlows: {
        profileCorrectionHint: 'Use Correção Cadastral quando aplicável.',
        privacySelfHint: 'Use Meu Perfil para revogações imediatas.'
      },
      requests: [
        {
          id: 'REQ_1',
          protocolCode: 'PRIV-2026-0001',
          revision: 1,
          requesterType: 'EGRESSO',
          intakeChannel: 'PORTAL_SELF',
          personId: 'PES_SYN_1',
          institutionalCode: 'GEAPA-000901',
          requesterName: 'Titular Sintético',
          contactChannel: 'titular@example.invalid',
          verificationMethod: 'Sessão Portal',
          identityDocumentStored: false,
          requestType: 'ACCESS',
          reusedExistingFlow: 'NONE',
          linkedFlowRef: null,
          subjectSummary: 'Pedido sintético de acesso.',
          status: 'RECEBIDA',
          routedAuthority: 'DIRETOR_ADMINISTRATIVO',
          deadlineMode: 'COMPLETE_15_DAYS',
          deadlineAt: Date.UTC(2027, 0, 2, 16, 0, 0),
          decisionOutcome: 'PENDENTE',
          legalBasisSummary: '',
          responseSummary: '',
          actionTakenSummary: '',
          receivedAt: Date.UTC(2026, 11, 18, 14, 0, 0),
          updatedAt: Date.UTC(2026, 11, 18, 14, 0, 0),
          respondedAt: null,
          closedAt: null,
          history: []
        }
      ]
    }
  });
  a.ok(enabledHtml.includes('data-privacy-request-form'));
  a.ok(enabledHtml.includes('PRIV-2026-0001'));
  a.ok(enabledHtml.includes('Correção Cadastral'));
});

test('3D.4 modules respect DS V2 token and icon discipline (no hex literals or functional emojis)', () => {
  const clientSrc = fs.readFileSync(path.join(ROOT, 'src/components/privacy-governance-client.mts'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(ROOT, 'src/components/admin-privacy-governance.mts'), 'utf8');
  const memberSrc = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/styles/member-flows.css'), 'utf8');
  const govCss = cssSrc.slice(cssSrc.indexOf('.privacy-gov-subtabs'));

  for (const [label, src] of [
    ['privacy-governance-client.mts', clientSrc],
    ['admin-privacy-governance.mts', adminSrc],
    ['member-privacy-section.mts', memberSrc],
    ['member-flows.css (.privacy-gov-*)', govCss]
  ]) {
    a.equal(/#[0-9a-fA-F]{3,8}\b/.test(src), false, `${label} must not declare literal hex colors`);
    a.equal(/[\u{1F300}-\u{1FAFF}]/u.test(src), false, `${label} must not contain emojis`);
  }
  a.ok(adminSrc.includes('statusToneFor('));
  a.ok(adminSrc.includes('executePrivacyWriteWithJournal('));
  a.ok(adminSrc.includes('name="commKind"'));
  a.ok(adminSrc.includes('modalEl = null;\n    closeDetailDialog(el, true);'));
  a.ok(adminSrc.includes('Art. 6º, § 3º'));
  a.ok(adminSrc.includes('complementDeadlineAnchored'));
  a.ok(memberSrc.includes("runWrite('titular-request', '/privacidade/solicitacoes'"));
  a.equal(adminSrc.includes('EMAIL_EXTERNAL'), false);
});
