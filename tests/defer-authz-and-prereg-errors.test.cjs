'use strict';

const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const p = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

function makeAuth(uid = 'UID_NEW_BOUND_MEMBER') {
  return {
    uid,
    generation: 1,
    listeners: new Set(),
    capture() {
      return { uid: this.uid, generation: this.generation };
    },
    assert(t) {
      if (!t?.uid || t.uid !== this.uid || t.generation !== this.generation) {
        throw Object.assign(new Error('IDENTITY_CHANGED'), { code: 'IDENTITY_CHANGED' });
      }
    },
    token: async () => 'synthetic-id-token'
  };
}

function makeStorage() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) || null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k)
  };
}

for (const env of ['dev', 'prod']) {
  test(`member-node (${env}) delegates actor authorization to Core when deferActorAuthzToCore is true and keeps legacy allowlist when false`, async () => {
    const modPath = p.resolve(__dirname, `../dist/${env}/assets/act-command/member-node.mjs`);
    const { createMemberNode } = await import(pathToFileURL(modPath));
    const { memberNodeConfig } = await import(pathToFileURL(p.resolve(__dirname, `../dist/${env}/assets/act-command/member-node-config.mjs`)));

    a.equal(memberNodeConfig.deferActorAuthzToCore, true);

    const endpoint = memberNodeConfig.endpoint;
    const projectId = memberNodeConfig.projectId;
    const calls = [];
    const fetcher = async (_url, opts) => {
      const parsed = JSON.parse(opts.body);
      calls.push(parsed.action);
      if (parsed.action === 'memberPrepare') {
        const op = parsed.request.operationId;
        return {
          ok: true,
          json: async () => ({
            request: { schemaVersion: 'geapa-members-command-v13', operationId: op, commandType: 'members.self.update', target: { personId: 'PES-000200' }, payload: {}, evidenceRefs: [], decisionRef: null },
            key: { operationId: op, commandType: 'members.self.update', digest: 'a'.repeat(64) }
          })
        };
      }
      return {
        ok: true,
        json: async () => ({
          dto: { operationId: parsed.request.operationId, receipt: { state: 'COMPLETED', code: 'OK' } }
        })
      };
    };

    const baseConfig = {
      enabled: true,
      admissionsEnabled: true,
      projectId,
      endpoint,
      actorUids: ['STATIC_ONLY'],
      selfUids: ['STATIC_ONLY'],
      siteKey: 'synthetic-site',
      portalRoutes: ['/meu-perfil/salvar', '/meu-vinculo/solicitar-suspensao']
    };

    const dynamicClient = createMemberNode({
      auth: makeAuth('UID_NEW_BOUND_MEMBER'),
      db: { app: { options: { projectId } } },
      storage: makeStorage(),
      config: { ...baseConfig, deferActorAuthzToCore: true },
      attest: async () => 'synthetic-appcheck',
      fetchImpl: fetcher
    });

    a.equal(dynamicClient.scope({ route: '/meu-perfil/salvar' }), true);
    a.equal(dynamicClient.scope({ route: '/meu-vinculo/solicitar-suspensao' }), true);
    const out = await dynamicClient.execute('self:profile', { route: '/meu-perfil/salvar', payload: { patch: {} } });
    a.equal(out.receipt.state, 'COMPLETED');
    a.deepEqual(calls, ['memberPrepare', 'memberExecute']);

    // Unauthenticated user stays denied even with deferActorAuthzToCore
    const unauthClient = createMemberNode({
      auth: makeAuth(''),
      db: { app: { options: { projectId } } },
      storage: makeStorage(),
      config: { ...baseConfig, deferActorAuthzToCore: true },
      attest: async () => 'synthetic-appcheck',
      fetchImpl: fetcher
    });
    a.equal(unauthClient.scope({ route: '/meu-perfil/salvar' }), false);

    // Legacy mode without deferActorAuthzToCore preserves strict local allowlist
    const legacyClient = createMemberNode({
      auth: makeAuth('UID_NEW_BOUND_MEMBER'),
      db: { app: { options: { projectId } } },
      storage: makeStorage(),
      config: { ...baseConfig, deferActorAuthzToCore: false },
      attest: async () => 'synthetic-appcheck',
      fetchImpl: fetcher
    });
    a.equal(legacyClient.scope({ route: '/meu-perfil/salvar' }), false);
    a.equal(await legacyClient.execute('self:profile', { route: '/meu-perfil/salvar', payload: {} }), null);
  });

  test(`storage-client (${env}) delegates actor checks to Core when deferActorAuthzToCore is true and preserves legacy mode when false`, async () => {
    const modPath = p.resolve(__dirname, `../dist/${env}/assets/act-command/storage-client.mjs`);
    const { createStorageClient } = await import(pathToFileURL(modPath));
    const { storageConfig } = await import(pathToFileURL(p.resolve(__dirname, `../dist/${env}/assets/act-command/storage-config.mjs`)));

    a.equal(storageConfig.deferActorAuthzToCore, true);

    const projectId = storageConfig.projectId;
    const baseCfg = {
      enabled: true,
      projectId,
      endpoint: storageConfig.endpoint,
      siteKey: 'synthetic-site',
      resourceScope: 'CANONICAL_CYCLE',
      actorUids: ['STATIC_ONLY'],
      presentationIds: [],
      activityIds: []
    };

    const dynamicStorage = createStorageClient({
      auth: makeAuth('UID_NEW_BOUND_MEMBER'),
      db: { app: { options: { projectId } } },
      storage: makeStorage(),
      config: { ...baseCfg, deferActorAuthzToCore: true },
      attest: async () => 'synthetic-appcheck',
      fetchImpl: async () => ({ ok: true, json: async () => ({ state: 'LEGACY_DRIVE' }) })
    });
    a.equal(dynamicStorage.scope('presentationIds', 'APR_DYNAMIC_1'), true);
    a.equal(dynamicStorage.scopeDownload('/v2/apresentacoes/material/arquivo', { idApresentacao: 'APR_DYNAMIC_1' }), true);
    a.deepEqual(await dynamicStorage.download('/v2/apresentacoes/material/arquivo', { idApresentacao: 'APR_DYNAMIC_1' }), { legacyDrive: true });

    const legacyStorage = createStorageClient({
      auth: makeAuth('UID_NEW_BOUND_MEMBER'),
      db: { app: { options: { projectId } } },
      storage: makeStorage(),
      config: { ...baseCfg, deferActorAuthzToCore: false },
      attest: async () => 'synthetic-appcheck',
      fetchImpl: async () => ({ ok: true, json: async () => ({}) })
    });
    a.equal(legacyStorage.scope('presentationIds', 'APR_DYNAMIC_1'), false);
    a.equal(legacyStorage.scopeDownload('/v2/apresentacoes/material/arquivo', { idApresentacao: 'APR_DYNAMIC_1' }), false);
  });
}

test('admin-cadastro-membros maps all 5 admission prerequisite errors accurately without telling user to "atualize o acesso" and preserves entered data', async () => {
  const cases = [
    ['ADMISSION_APPROVAL_REQUIRED', /aprovação de admissão vinculada|fluxo sem aprovação prévia/i],
    ['HUMAN_DECISION_REQUIRED', /decisão humana de admissão/i],
    ['ADMISSION_APPROVAL_INACTIVE', /inativa ou revogada/i],
    ['ADMISSION_APPROVAL_AMBIGUOUS', /múltiplas aprovações compatíveis/i],
    ['ADMISSION_CATEGORY_INVALID', /categoria de ingresso/i]
  ];
  const src = fs.readFileSync(p.resolve(__dirname, '../src/modules/admin-cadastro-membros.js'), 'utf8');

  for (const [errorCode, expectedPattern] of cases) {
    const dom = new JSDOM('<button data-member-registration-open>Abrir</button>', {
      url: 'https://test.invalid',
      runScripts: 'outside-only'
    });
    const w = dom.window;
    w.PortalGeapaConfig = { ENABLE_MEMBER_REGISTRATION: true };
    w.PortalGeapaAuth = { hasPermissao: () => true };
    w.PortalGeapaUi = { escaparHtml: (s) => s, mostrarToast: () => {} };
    w.PortalDesign = { openDetailDialog: (n) => { n.hidden = false; }, closeDetailDialog: (n) => { n.hidden = true; } };
    w.PortalGeapaApi = {
      apiGet: async () => ({ ok: true, data: {} }),
      apiPost: async () => ({ ok: false, errorCode, message: errorCode })
    };
    w.eval(src);
    w.document.querySelector('button').click();
    const form = w.document.querySelector('form');
    const values = {
      nomeCompleto: 'Candidato Sintético',
      emailPrincipal: 'candidato.sintetico@example.invalid',
      rga: '202611809999',
      telefone: '66999990000'
    };
    for (const [k, v] of Object.entries(values)) form.elements[k].value = v;

    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setImmediate(r));

    const feedback = w.document.querySelector('.member-registration-feedback.is-error');
    a.ok(feedback, `missing error feedback for ${errorCode}`);
    a.match(feedback.textContent, expectedPattern);
    a.ok(!/atualize o acesso/i.test(feedback.textContent), `misleading "atualize o acesso" shown for ${errorCode}`);
    for (const [k, v] of Object.entries(values)) {
      a.equal(form.elements[k].value, v, `field ${k} was not preserved for ${errorCode}`);
    }
    w.close();
  }
});
