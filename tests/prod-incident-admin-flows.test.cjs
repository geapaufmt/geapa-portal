'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function createStorageMock() {
  const store = new Map();
  return {
    store,
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
  };
}

function createAuthMock(uid = 'UID_TEST_ADMIN') {
  return {
    capture: () => ({ uid, generation: 1 }),
    assert: () => {},
    token: async () => 'token-test',
    pending: new Set(),
    listeners: new Set(),
  };
}

test('Problem A Portal: flowPortalPrepare SCOPE_INVALID surfaces SCOPE_INVALID with zero journal written', async () => {
  const { createControlledSave } = await import('../dist/prod/assets/act-command/controlled-save.mjs');
  const { actDomainFailure } = await import('../dist/prod/assets/act-command/act-browser-client.mjs');
  const { actFlowContracts } = await import('../dist/prod/assets/act-command/act-flow-contracts.mjs');
  const config = JSON.parse(fs.readFileSync('dist/prod/assets/act-command/act-flow-executor-routes.json', 'utf8'));

  const storage = createStorageMock();
  const actions = [];
  const fetchImpl = async (url, init) => {
    if (!init?.body) return { ok: true, json: async () => config };
    const body = JSON.parse(init.body);
    actions.push(body.action);
    if (body.action === 'flowRoute') {
      return { ok: true, json: async () => ({ executor: 'CF_GEN2_PROD_V1', routeId: 'ACT_FLOW_THEME_REGULARIZE_ADMIN' }) };
    }
    if (body.action === 'flowPortalPrepare') {
      return { ok: false, status: 403, json: async () => ({ error: { code: 'SCOPE_INVALID' } }) };
    }
    throw new Error('Unexpected action: ' + body.action);
  };

  const flow = createControlledSave({
    auth: createAuthMock(),
    db: { app: { options: { projectId: config.projectId } } },
    storage,
    fetchImpl,
    attest: async () => 'app-check-test',
    flowOperations: actFlowContracts,
  });

  let caught = null;
  try {
    await flow.execute('/v2/apresentacoes/titulo-eixo/registrar', {
      idApresentacao: 'APR-2026-1-0005',
      tituloApresentacao: 'Titulo teste',
      observacoes: 'Resumo teste',
      eixoTematicoPrincipal: 'EIXO_03',
      motivo: 'Regularização administrativa teste',
      confirmed: true,
    }, { basis: { unitRevision: 1, thematicRevision: 0 } });
  } catch (err) {
    caught = err;
  }

  assert.ok(caught);
  assert.equal(caught.code, 'SCOPE_INVALID');
  assert.notEqual(caught.code, 'COMMAND_RECONCILIATION_REQUIRED');
  assert.deepEqual(actions, ['flowRoute', 'flowPortalPrepare']);
  assert.equal(storage.store.size, 0, 'no pending journal may be stored when preparation fails');

  const uiFailure = actDomainFailure(caught);
  assert.equal(uiFailure.errorCode, 'SCOPE_INVALID');
  assert.match(uiFailure.message, /escopo operacional/i);
  assert.doesNotMatch(uiFailure.message, /recuperar o mesmo envio/i);

  const actSessionSrc = fs.readFileSync('src/session/act-session.mjs', 'utf8');
  assert.match(actSessionSrc, /SCOPE_INVALID:/);
});

test('Problem A Portal: transient 500 or non-JSON during flowPortalPrepare maps to COMMAND_NOT_ADMITTED, never COMMAND_RECONCILIATION_REQUIRED', async () => {
  const { createControlledSave } = await import('../dist/dev/assets/act-command/controlled-save.mjs');
  const { actFlowContracts } = await import('../dist/dev/assets/act-command/act-flow-contracts.mjs');
  const config = JSON.parse(fs.readFileSync('dist/dev/assets/act-command/act-flow-executor-routes.json', 'utf8'));

  for (const mode of ['HTTP_500_JSON', 'BAD_JSON']) {
    const storage = createStorageMock();
    const fetchImpl = async (url, init) => {
      if (!init?.body) return { ok: true, json: async () => config };
      const body = JSON.parse(init.body);
      if (body.action === 'flowRoute') {
        return { ok: true, json: async () => ({ executor: 'CF_GEN2_DEV_EDIT_V1', routeId: 'ACT_FLOW_THEME_REGULARIZE_ADMIN' }) };
      }
      if (body.action === 'flowPortalPrepare') {
        if (mode === 'HTTP_500_JSON') {
          return { ok: false, status: 500, json: async () => ({ error: { code: 'INTERNAL_UNEXPECTED' } }) };
        }
        return { ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token <'); } };
      }
      throw new Error('Unexpected action: ' + body.action);
    };

    const flow = createControlledSave({
      auth: createAuthMock(),
      db: { app: { options: { projectId: config.projectId } } },
      storage,
      fetchImpl,
      attest: async () => 'app-check-test',
      flowOperations: actFlowContracts,
    });

    await assert.rejects(
      flow.execute('/v2/apresentacoes/titulo-eixo/registrar', {
        idApresentacao: 'APR-2026-1-0005',
        motivo: 'Motivo teste valido',
        confirmed: true,
      }, { basis: { unitRevision: 1, thematicRevision: 0 } }),
      (e) => e.code === 'COMMAND_NOT_ADMITTED'
    );
    assert.equal(storage.store.size, 0);
  }
});

test('Problem A Portal: post-admission execute loss recovers same operationId and digest cleanly without duplication across COMPLETED, REJECTED and PENDING', async () => {
  const { createControlledSave } = await import('../dist/prod/assets/act-command/controlled-save.mjs');
  const { actFlowContracts } = await import('../dist/prod/assets/act-command/act-flow-contracts.mjs');
  const config = JSON.parse(fs.readFileSync('dist/prod/assets/act-command/act-flow-executor-routes.json', 'utf8'));
  const crypto = require('node:crypto');

  for (const outcome of ['COMPLETED_COMMIT', 'COMPLETED_REJECTED', 'INGRESS_PENDING']) {
    const storage = createStorageMock();
    const calls = [];
    let preparedOpId = null;

    const fetchImpl = async (url, init) => {
      if (!init?.body) return { ok: true, json: async () => config };
      const body = JSON.parse(init.body);
      calls.push(body);
      if (body.action === 'flowRoute') {
        return { ok: true, json: async () => ({ executor: 'CF_GEN2_PROD_V1', routeId: 'ACT_FLOW_THEME_REGULARIZE_ADMIN' }) };
      }
      if (body.action === 'flowPortalPrepare') {
        preparedOpId = body.request.operationId;
        return {
          ok: true,
          json: async () => ({
            request: {
              schemaVersion: 'geapa-act-command-v13',
              operationId: preparedOpId,
              commandType: 'ACT.THEME_REGULARIZE_ADMIN',
              target: {
                scope: { targetRefs: [{ kind: 'presentation', id: 'APR-2026-1-0005' }] },
                expected: [],
                authorization: { kind: 'ROLE', sourceId: 'POL_1', functionId: 'FN_1', actorScope: 'ADMINISTRACAO' },
              },
              payload: { presentationRef: { kind: 'presentation', id: 'APR-2026-1-0005' }, confirmed: true },
              evidenceRefs: [],
              decisionRef: null,
            },
          }),
        };
      }
      if (body.action === 'execute') {
        // Simula perda de resposta após envio ao backend (HTTP 503 RECONCILIATION_REQUIRED)
        return { ok: false, status: 503, json: async () => ({ error: { code: 'RECONCILIATION_REQUIRED' } }) };
      }
      if (body.action === 'recover') {
        assert.equal(body.request.operationId, preparedOpId);
        assert.equal(body.request.commandType, 'ACT.THEME_REGULARIZE_ADMIN');
        if (outcome === 'INGRESS_PENDING') {
          return { ok: true, json: async () => ({ key: body.request, result: { state: 'INGRESS_PENDING' }, projection: { state: 'STALE' } }) };
        }
        const domainResult = outcome === 'COMPLETED_COMMIT'
          ? { schemaVersion: 'geapa-response-v2-candidate', operationId: preparedOpId, commandType: 'ACT.THEME_REGULARIZE_ADMIN', businessState: 'COMMIT_APPLIED', result: { recordRef: { kind: 'flow', id: 'rec_1' } } }
          : { schemaVersion: 'geapa-response-v2-candidate', operationId: preparedOpId, commandType: 'ACT.THEME_REGULARIZE_ADMIN', businessState: 'REJECTED', error: { code: 'DOMAIN_STATE_INVALID' } };
        return {
          ok: true,
          json: async () => ({
            key: body.request,
            result: {
              state: 'RECOVERED',
              result: {
                state: outcome === 'COMPLETED_COMMIT' ? 'COMPLETED' : 'FAILED',
                domainResult,
              },
            },
            projection: { state: 'CURRENT' },
          }),
        };
      }
      throw new Error('Unexpected action: ' + body.action);
    };

    const flow = createControlledSave({
      auth: createAuthMock(),
      db: { app: { options: { projectId: config.projectId } } },
      storage,
      fetchImpl,
      attest: async () => 'app-check-test',
      flowOperations: actFlowContracts,
    });

    const payload = { idApresentacao: 'APR-2026-1-0005', motivo: 'Regularização administrativa teste', confirmed: true };
    if (outcome === 'INGRESS_PENDING') {
      const firstPending = await flow.execute('/v2/apresentacoes/titulo-eixo/registrar', payload, { basis: { unitRevision: 1, thematicRevision: 0 } });
      assert.equal(firstPending.receipt?.state, 'INGRESS_PENDING');
      assert.equal(firstPending.canonical?.state, 'UNCONFIRMED');
      assert.equal(storage.store.size, 1, 'journal must stay persisted while operation is non-terminal');
      // Re-submit with same intent recovers without re-preparing a new operationId
      const retryCallsBefore = calls.length;
      const retryPending = await flow.execute('/v2/apresentacoes/titulo-eixo/registrar', payload, { basis: { unitRevision: 1, thematicRevision: 0 } });
      assert.equal(retryPending.receipt?.state, 'INGRESS_PENDING');
      const retryActions = calls.slice(retryCallsBefore).map((c) => c.action);
      assert.ok(!retryActions.includes('flowPortalPrepare'), 'recovery retry must reuse persisted operationId without flowPortalPrepare');
      assert.ok(retryActions.includes('execute'));
      assert.ok(retryActions.includes('recover'));
    } else {
      const answer = await flow.execute('/v2/apresentacoes/titulo-eixo/registrar', payload, { basis: { unitRevision: 1, thematicRevision: 0 } });
      assert.equal(answer.businessState, outcome === 'COMPLETED_COMMIT' ? 'COMMIT_APPLIED' : 'REJECTED');
      assert.equal(storage.store.size, 0, 'terminal recovered receipt must clean pending journal');
    }
  }
});

test('Problem B Portal: direct-readers readCyclePage reconstructs detalhesPorId from hyphenated calendario and reads admin view', async () => {
  const { createDirectReaders } = await import('../dist/prod/assets/act-command/direct-readers.mjs');
  const viewDoc = {
    schemaVersion: 'portal-reader-view-v1',
    viewId: 'activities_cycle_GEAPA_2026',
    basis: { ownerUid: 'UID_TEST', expiresAt: { toMillis: () => Date.now() + 60000 } },
    data: {
      bundle: {
        ok: true,
        data: {
          calendario: [
            { idAtividade: 'ATV-2026-1-0001', tituloPublico: 'Abertura' },
            { idAtividade: 'ATV-0000-0-0002', tituloPublico: 'Encerramento' },
          ],
          cycleId: 'GEAPA_2026',
          pagination: { page: 1, pageSize: 15, hasMore: false },
        },
      },
      admin: {
        ok: true,
        data: {
          atividades: [{ idAtividade: 'ATV-2026-1-0001' }, { idAtividade: 'ATV-0000-0-0002' }],
          cycleId: 'GEAPA_2026',
        },
      },
    },
  };

  let recoverCalls = 0;
  let serverAvailable = false;
  const reader = createDirectReaders({
    auth: createAuthMock('UID_TEST'),
    db: {},
    sdk: {
      doc: (_db, path) => ({ path }),
      getDocFromServer: async () => {
        if (!serverAvailable) return { exists: () => false, metadata: { fromCache: false } };
        return { exists: () => true, metadata: { fromCache: false }, data: () => viewDoc };
      },
    },
  });

  const recover = async () => {
    recoverCalls++;
    serverAvailable = true;
  };

  const adminRes = await reader.route('/admin/atividades', { cycleId: 'GEAPA_2026' }, recover);
  assert.equal(recoverCalls, 1);
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.data.atividades.length, 2);

  const bundleRes = await reader.route('/atividades/bundle', { cycleId: 'GEAPA_2026' }, recover);
  assert.equal(bundleRes.ok, true);
  assert.equal(bundleRes.data.detalhesPorId['ATV-2026-1-0001'].tituloPublico, 'Abertura');
  assert.equal(bundleRes.data.detalhesPorId['ATV-0000-0-0002'].tituloPublico, 'Encerramento');
});
