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
  evaluatedAt: string;
  subject: {
    idPessoa: string;
    state: 'MEMBRO_EFETIVO' | 'MEMBRO_INGRESSANTE' | 'EGRESSO';
    institutionalCode?: string | null;
    displayName?: string | null;
    givenNames?: string | null;
    familyNames?: string | null;
    socialName?: string | null;
    nickname?: string | null;
    preferredName?: string | null;
    contactEmail?: string | null;
    phone?: string | null;
    phoneConfirmationStatus?: string | null;
    courseName?: string | null;
  };
  directoryPreferences: {
    configured: boolean;
    schemaVersion: string | null;
    revision: number;
    publicKey: string | null;
    hidden: boolean;
    photoUrl: string | null;
    photoRevoked: boolean;
    publicListed: boolean;
    eligibleForPublicDirectory: boolean;
    approvedCategories: string[];
  };
  imageAuthorization: {
    effectiveState: 'GRANTED' | 'DECLINED' | 'REVOKED' | 'NOT_RECORDED';
    currentSource: 'POST_ONBOARDING' | 'ONBOARDING' | 'NONE';
    revision: number;
    latestAt: string | null;
    canGrant: boolean;
    canDecline: boolean;
    canRevoke: boolean;
    onboardingHistory: Array<{
      enrollmentId: string;
      enrollmentStatus?: string | null;
      state: string;
      purpose?: string | null;
      termVersion?: string | null;
      text?: string | null;
      at: string | null;
    }>;
    postOnboardingHistory: Array<{
      id: string;
      revision: number;
      decision: 'GRANTED' | 'DECLINED' | 'REVOKED';
      meaning: string;
      purpose?: string | null;
      supersedesEnrollmentId?: string | null;
      previousManifestationId?: string | null;
      at: string | null;
    }>;
  };
  presentationAuthorizations: Array<{
    presentationId: string;
    unitId: string;
    submissionId: string;
    cycleId: string;
    title: string;
    isCurrentSubmission: boolean;
    isPublishedSubmission?: boolean;
    originalAuthorized: boolean;
    effectiveAuthorized: boolean;
    effectiveStatus: 'AUTHORIZED' | 'REVOKED' | 'DECLINED';
    meaning: string;
    instrumentId?: string | null;
    versionId?: string | null;
    versionNumber?: string | null;
    purposeId?: string | null;
    recordedAt?: string | null;
    revokedAt?: string | null;
    revocationId?: string | null;
    canRevoke: boolean;
    publicMaterialActive?: boolean;
  }>;
  presentationAuthorizationsTruncated?: boolean;
  communicationPreferences: {
    revision: number;
    profileRevision: number;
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
    phoneConfirmed: boolean;
    canUsePhoneWhatsapp: boolean;
    essentialNotice: string;
  };
  transparency: {
    controller: string;
    officialChannel: string;
    legalResponseNotice: string;
    automaticDeletionSupported: boolean;
    autoDeletionNotice: string;
    retentionSummary: Array<{
      code: string;
      label: string;
      policy: string;
    }>;
    exportCoverage: {
      included: string[];
      administrativeHandlingRequired: string[];
    };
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
      confirmPhone?: { expectedPhone: string; expectedProfileRevision: number };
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

const PRIVACY_JOURNAL_PREFIX = 'geapa.privacy.pending.v1.';
const memoryJournal = new Map<string, string>();
const journalUnavailableError = (): Error & { code: string } =>
  Object.assign(
    new Error('Armazenamento indisponível. Abra o Portal em um navegador com armazenamento permitido antes de enviar alterações.'),
    { code: 'COMMAND_RECONCILIATION_REQUIRED' }
  );

function getPrivacyJournalStore(): {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
} {
  if (typeof localStorage === 'undefined') {
    return {
      getItem: (k: string) => memoryJournal.get(k) || null,
      setItem: (k: string, v: string) => { memoryJournal.set(k, v); },
      removeItem: (k: string) => { memoryJournal.delete(k); }
    };
  }
  return {
    getItem: (k: string) => {
      try {
        return localStorage.getItem(k);
      } catch {
        throw journalUnavailableError();
      }
    },
    setItem: (k: string, v: string) => {
      try {
        localStorage.setItem(k, v);
      } catch {
        throw journalUnavailableError();
      }
    },
    removeItem: (k: string) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
  };
}
const TERMINAL_NON_AMBIGUOUS_CODES = new Set([
  'REVISION_CONFLICT',
  'COMMAND_PAYLOAD_INVALID',
  'SCHEMA_INVALID',
  'PHONE_CONFIRMATION_REQUIRED',
  'MANIFESTATION_NOT_REVOCABLE',
  'INVALID_STATE_TRANSITION',
  'OPERATION_CONFLICT',
  'ACCESS_REVOKED',
  'M13_AUTHZ_DENIED',
  'AUTHORIZATION_DENIED',
  'RESOURCE_NOT_FOUND',
  'PILOT_DISABLED',
  'APP_CHECK_REQUIRED',
  'APP_CHECK_INVALID',
  'DESTINATION_INVALID',
  'RATE_LIMIT_EXCEEDED',
  'FORBIDDEN',
  'CONFLICT'
]);

function isAmbiguousPrivacyCode(code: unknown): boolean {
  const text = String(code || '').trim();
  if (!text) return true;
  if (TERMINAL_NON_AMBIGUOUS_CODES.has(text)) return false;
  return true;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return '{' + entries.map(([k, v]) => JSON.stringify(k) + ':' + stableJson(v)).join(',') + '}';
  }
  return JSON.stringify(value);
}

function readJournal(key: string): { operationId: string; intentDigest: string; route: string; intentBody: Record<string, unknown> } | null {
  const raw = getPrivacyJournalStore().getItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { operationId?: unknown; intentDigest?: unknown; route?: unknown; intentBody?: unknown };
    if (
      typeof parsed?.operationId === 'string' &&
      /^[a-f0-9]{32}$/.test(parsed.operationId) &&
      typeof parsed?.intentDigest === 'string' &&
      typeof parsed?.route === 'string' &&
      parsed?.intentBody &&
      typeof parsed.intentBody === 'object'
    ) {
      return parsed as { operationId: string; intentDigest: string; route: string; intentBody: Record<string, unknown> };
    }
  } catch {}
  return null;
}

function writeJournal(key: string, entry: { operationId: string; intentDigest: string; route: string; intentBody: Record<string, unknown> }): void {
  const serialized = JSON.stringify(entry);
  getPrivacyJournalStore().setItem(key, serialized);
}

function removeJournal(key: string): void {
  memoryJournal.delete(key);
  getPrivacyJournalStore().removeItem(key);
}

export function clearPrivacyOperationJournals(): void {
  memoryJournal.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PRIVACY_JOURNAL_PREFIX)) localStorage.removeItem(k);
      }
    }
  } catch {}
}

// Pending privacy journals remain persisted and isolated by project/UID scope across session clears or re-authentication.

function normalizePrivacyJournalScope(scopeKey: string): string {
  const raw = String(scopeKey || 'session').trim() || 'session';
  const parts = raw.split(':');
  const stable = parts.length >= 3 && /^\d+$/.test(parts[parts.length - 1] || '') ? parts.slice(0, -1).join(':') : raw;
  return stable.replace(/[^A-Za-z0-9_.:-]/g, '_');
}

export type PrivacyApiAnswer = {
  ok: boolean;
  data?: unknown;
  message?: string;
  errorCode?: string;
  reconciledPrior?: boolean;
};

export async function executePrivacyWriteWithJournal({
  scopeKey,
  slot,
  route,
  intentBody,
  invoke,
  generateOperationId = () => crypto.randomUUID().replaceAll('-', '')
}: {
  scopeKey: string;
  slot: string;
  route: string;
  intentBody: Record<string, unknown>;
  invoke: (targetRoute: string, body: Record<string, unknown>) => Promise<PrivacyApiAnswer>;
  generateOperationId?: () => string;
}): Promise<PrivacyApiAnswer> {
  const safeScope = normalizePrivacyJournalScope(scopeKey);
  const key = `${PRIVACY_JOURNAL_PREFIX}${safeScope}.${slot}`;
  const intentDigest = stableJson({ route, intentBody });
  const existing = readJournal(key);

  if (existing && existing.intentDigest !== intentDigest) {
    try {
      const recon = await invoke(existing.route, { operationId: existing.operationId, ...existing.intentBody });
      if (recon?.ok) {
        removeJournal(key);
        return { ...recon, reconciledPrior: true };
      }
      if (!isAmbiguousPrivacyCode(recon?.errorCode)) {
        removeJournal(key);
      } else {
        return {
          ok: false,
          errorCode: recon?.errorCode || 'COMMAND_PENDING',
          message: recon?.message || 'A operação anterior ainda aguarda confirmação. Aguarde ou tente novamente antes de alterar esta seção.'
        };
      }
    } catch (err) {
      const code = (err as { code?: unknown })?.code;
      if (isAmbiguousPrivacyCode(code)) {
        return {
          ok: false,
          errorCode: String(code || 'COMMAND_PENDING'),
          message: 'Não foi possível reconciliar a operação anterior. Tente novamente para confirmar o estado atual.'
        };
      }
      removeJournal(key);
    }
  }

  const operationId = existing && existing.intentDigest === intentDigest ? existing.operationId : generateOperationId();
  writeJournal(key, { operationId, intentDigest, route, intentBody });
  try {
    const answer = await invoke(route, { operationId, ...intentBody });
    if (answer?.ok || !isAmbiguousPrivacyCode(answer?.errorCode)) {
      removeJournal(key);
    }
    return answer;
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    if (!isAmbiguousPrivacyCode(code)) {
      removeJournal(key);
    }
    throw err;
  }
}
