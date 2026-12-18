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

const trackPrivacyInFlight = async <T,>(label: string, work: () => Promise<T>): Promise<T> => {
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

export type PrivacySelfSummary = {
  schemaVersion: 'member-privacy-self-summary-v1';
  generatedAt: string;
  subject: {
    idPessoa: string;
    institutionalCode?: string | null;
    state: 'MEMBRO_EFETIVO' | 'MEMBRO_INGRESSANTE' | 'EGRESSO';
    isEgress: boolean;
    activeMemberCommandsAllowed: boolean;
  };
  profileSnapshot: Record<string, unknown>;
  directoryPreferences: {
    schemaVersion: string;
    revision: number;
    publicKey: string;
    hidden: boolean;
    photoRevoked: boolean;
    isPubliclyProjected: boolean;
    eligibleByState: boolean;
    hasPhoto: boolean;
    legacyMetadataPreserved?: boolean;
  };
  imageAuthorization: {
    effectiveState: 'GRANTED' | 'DECLINED' | 'REVOKED' | 'NOT_RECORDED';
    currentSource: 'POST_ONBOARDING' | 'ONBOARDING' | 'NONE';
    canRevoke: boolean;
    canGrant: boolean;
    canDecline: boolean;
    revision: number;
    currentPostOnboardingId?: string | null;
    onboardingHistory: Array<{
      enrollmentId: string;
      at: string | null;
      state: string;
      termVersion?: string | null;
      purpose?: string | null;
    }>;
    postOnboardingHistory: Array<{
      id: string;
      revision: number;
      decision: 'GRANTED' | 'DECLINED' | 'REVOKED';
      meaning: string;
      purpose?: string | null;
      at: string | null;
    }>;
  };
  presentationAuthorizations: Array<{
    presentationId: string;
    submissionId: string;
    title: string;
    cycleId: string;
    cycleLabel?: string | null;
    submittedAt?: string | null;
    originalAuthorized: boolean;
    effectiveAuthorized: boolean;
    effectiveStatus: 'AUTHORIZED' | 'REVOKED' | 'DECLINED' | 'NOT_APPLICABLE';
    canRevoke: boolean;
    instrumentId?: string | null;
    versionId?: string | null;
    versionNumber?: string | null;
    recordedAt?: string | null;
    revokedAt?: string | null;
    revocationId?: string | null;
    revocationReason?: string | null;
    publicProjectionPresent?: boolean;
  }>;
  communicationPreferences: {
    revision: number;
    optionalEnabled: boolean;
    categories: {
      ACADEMIC_EVENTS: boolean;
      OPPORTUNITIES_AND_PARTNERSHIPS: boolean;
      INSTITUTIONAL_NEWS: boolean;
      ALUMNI_AND_RECOGNITION: boolean;
    };
    channels: {
      email: boolean;
      portal: boolean;
      phoneWhatsapp: boolean;
    };
    phonePresent: boolean;
    phoneConfirmationStatus: string | null;
    phoneAllowedForCommunications: boolean;
    essentialNotice: string;
  };
  transparency: {
    controller: string;
    officialChannel: string;
    legalBasesSummary: Array<{ id: string; title: string; detail: string }>;
    selfServiceRights: string[];
    administrativeRights: Array<{ right: string; route: string }>;
    automatedExportCoverage: string[];
    administrativeRequestOnly: string[];
    retentionSummary: string;
  };
};

export function createPrivacySelfClient({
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
  let writing = false;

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
    summary: () => {
      const t = auth.capture();
      return call<PrivacySelfSummary>('privacySelfSummary', {}, t);
    },
    updatePreferences: async (payload: {
      operationId: string;
      directoryPreferences?: { expectedRevision: number; hidden: boolean; photoRevoked: boolean };
      communicationPreferences?: {
        expectedRevision: number;
        optionalEnabled: boolean;
        categories: Record<string, boolean>;
        channels: Record<string, boolean>;
      };
      confirmPhone?: boolean;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await trackPrivacyInFlight('atualização de preferências de privacidade', () =>
          call('privacySelfPreferenceUpdate', payload, t)
        );
      } finally {
        writing = false;
      }
    },
    recordImageManifestation: async (payload: {
      operationId: string;
      decision: 'GRANTED' | 'DECLINED' | 'REVOKED';
      expectedRevision: number;
      purpose?: string;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await trackPrivacyInFlight('manifestação sobre autorização de imagem', () =>
          call('privacySelfImageManifestationRecord', payload, t)
        );
      } finally {
        writing = false;
      }
    },
    revokePresentationAvailability: async (payload: {
      operationId: string;
      presentationId: string;
      submissionId: string;
      reason?: string;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await trackPrivacyInFlight('revogação de disponibilização pública de material', () =>
          call('privacySelfPresentationAvailabilityRevoke', payload, t)
        );
      } finally {
        writing = false;
      }
    },
    exportData: () => {
      const t = auth.capture();
      return trackPrivacyInFlight('exportação segura dos próprios dados (Art. 18)', () =>
        call<Record<string, unknown>>('privacySelfExport', {}, t)
      );
    }
  };
}

export function downloadPrivacyExportJson(payload: Record<string, unknown>, filenamePrefix = 'geapa-meus-dados'): string {
  const json = JSON.stringify(payload, null, 2);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${filenamePrefix}-${stamp}.json`;
  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}
