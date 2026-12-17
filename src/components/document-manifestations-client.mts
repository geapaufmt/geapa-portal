import { sessionDiagnostic } from './session-diagnostics.mjs';

type Ticket = { uid: string; generation?: number };
type Auth = {
  capture: () => Ticket;
  assert: (t: Ticket) => void;
  assertIdentity?: (t: Ticket) => void;
  token: (t: Ticket) => Promise<string>;
  requestTokenRefresh?: (t: Ticket) => void;
  pending?: Set<AbortController>;
};
type Config = { projectId: string; endpoint: string; siteKey: string };

const trackManifestationInFlight = async <T,>(label: string, work: () => Promise<T>): Promise<T> => {
  const g = globalThis as unknown as { __geapaInFlightOps?: Map<symbol, string> };
  const store = g.__geapaInFlightOps || (g.__geapaInFlightOps = new Map());
  const token = Symbol();
  store.set(token, label);
  try {
    return await work();
  } finally {
    store.delete(token);
  }
};

export function createDocumentManifestationsClient({
  auth,
  config,
  projectId,
  endpoint,
  attest,
  fetchImpl = fetch
}: {
  auth: Auth;
  config: Config;
  projectId: string;
  endpoint: string;
  attest: () => Promise<string>;
  fetchImpl?: typeof fetch;
}) {
  let recording = false;

  const fail = (code: string): never => {
    throw Object.assign(Error(code), { code });
  };

  async function call<T = Record<string, unknown>>(action: string, request: unknown, t: Ticket): Promise<T> {
    if (config.projectId !== projectId || config.endpoint !== endpoint) fail('DESTINATION_INVALID');
    const token = await auth.token(t);
    const started = performance.now();
    let check: string;
    try {
      check = await attest();
      sessionDiagnostic('APP_CHECK', t.generation || 0, 'VERIFIED', performance.now() - started);
    } catch (error) {
      sessionDiagnostic('APP_CHECK', t.generation || 0, 'UNAVAILABLE', performance.now() - started);
      throw error;
    }
    auth.assert(t);
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), 45000);
    auth.pending?.add(c);
    try {
      const r = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          'X-Firebase-AppCheck': check
        },
        body: JSON.stringify({ action, request }),
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: c.signal
      });
      const v = (await r.json()) as { error?: { code?: string }; result?: T };
      (auth.assertIdentity || auth.assert).call(auth, t);
      if (r.status === 401) auth.requestTokenRefresh?.(t);
      if (!r.ok || v.error) fail(v.error?.code || 'RECONCILIATION_REQUIRED');
      if (v.result === undefined) return fail('SCHEMA_UNSUPPORTED');
      return v.result as T;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') fail('REQUEST_TIMEOUT');
      throw err;
    } finally {
      clearTimeout(timer);
      auth.pending?.delete(c);
    }
  }

  return {
    status: () => {
      const t = auth.capture();
      return call('documentManifestationStatus', {}, t);
    },
    history: () => {
      const t = auth.capture();
      return call('documentManifestationHistory', {}, t);
    },
    summary: () => {
      const t = auth.capture();
      return call('documentManifestationSummary', {}, t);
    },
    attachment: (payload: { instrumentId: string; versionId: string; fileId: string }) => {
      const t = auth.capture();
      return call<{ name: string; mime: string; size: number; sha256: string; contentBase64: string }>('documentManifestationAttachment', payload, t);
    },
    record: async (payload: { operationId: string; items: unknown[]; subjectId?: string | null }) => {
      if (recording) fail('COMMAND_PENDING');
      recording = true;
      try {
        const t = auth.capture();
        return await trackManifestationInFlight('registro de manifestação documental', () =>
          call('documentManifestationRecord', payload, t)
        );
      } finally {
        recording = false;
      }
    }
  };
}
