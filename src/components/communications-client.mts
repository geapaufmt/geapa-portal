type Ticket = { uid: string; generation?: number };
type Auth = {
  capture: () => Ticket;
  assert: (t: Ticket) => void;
  assertIdentity?: (t: Ticket) => void;
  token: (t: Ticket) => Promise<string>;
  pending?: Set<AbortController>;
  listeners?: Set<() => void>;
};
type Config = { projectId: string; endpoint: string; siteKey: string; enabled?: boolean };

export function createCommunicationsClient({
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
  const controllers = new Set<AbortController>();
  let epoch = 0;

  function clear(): void {
    epoch++;
    for (const c of controllers) {
      try { c.abort(); } catch {}
    }
    controllers.clear();
  }

  auth.listeners?.add(clear);

  async function invoke<T = unknown>(action: 'communicationQuery' | 'communicationCommand', request: Record<string, unknown>): Promise<{ ok: boolean; data: T }> {
    if (config?.enabled !== true || config.projectId !== projectId || config.endpoint !== endpoint || !config.siteKey) {
      throw Object.assign(new Error('CONTRACT_NOT_AVAILABLE'), { code: 'CONTRACT_NOT_AVAILABLE' });
    }
    const ticket = auth.capture();
    const myEpoch = epoch;
    const check = () => {
      if (action === 'communicationQuery') auth.assert(ticket);
      else (auth.assertIdentity || auth.assert).call(auth, ticket);
      if (myEpoch !== epoch) throw Object.assign(new Error('STALE_AUTHORIZATION'), { code: 'STALE_AUTHORIZATION' });
    };
    const [token, appToken] = await Promise.all([auth.token(ticket), attest()]);
    check();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 110000);
    controllers.add(controller);
    auth.pending?.add(controller);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          'X-Firebase-AppCheck': appToken
        },
        body: JSON.stringify({ action, request }),
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal
      });
      const json = await res.json();
      check();
      if (!res.ok || json?.error) {
        const code = typeof json?.error?.code === 'string' ? json.error.code : 'READ_UNAVAILABLE';
        throw Object.assign(new Error(code), { code });
      }
      if (json?.ok !== true || !('data' in json)) {
        throw Object.assign(new Error('SCHEMA_UNSUPPORTED'), { code: 'SCHEMA_UNSUPPORTED' });
      }
      return { ok: true, data: json.data as T };
    } finally {
      clearTimeout(timer);
      controllers.delete(controller);
      auth.pending?.delete(controller);
    }
  }

  return {
    query: <T = unknown,>(request: Record<string, unknown>) => invoke<T>('communicationQuery', request),
    command: <T = unknown,>(request: Record<string, unknown>) => invoke<T>('communicationCommand', request),
    clear
  };
}
