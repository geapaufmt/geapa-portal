import { sessionDiagnostic } from './session-diagnostics.mjs';

export type PrivacyGovernanceAction =
  | 'privacyGovSelfRequestList'
  | 'privacyGovSelfRequestSubmit'
  | 'privacyGovAdminSummary'
  | 'privacyGovRequestCreate'
  | 'privacyGovRequestUpdate'
  | 'privacyGovIncidentCreate'
  | 'privacyGovIncidentUpdate';

export type TitularRequestType =
  | 'ACCESS'
  | 'CORRECTION'
  | 'OPPOSITION'
  | 'REVOCATION'
  | 'TREATMENT_INFO'
  | 'BLOCK_OR_ANONYMIZATION'
  | 'ELIMINATION'
  | 'PORTABILITY_EXPORT'
  | 'OTHER_LGPD';

export type TitularRequestStatus =
  | 'RECEBIDA'
  | 'EM_TRIAGEM'
  | 'EM_ANALISE'
  | 'AGUARDANDO_COMPLEMENTO'
  | 'ENCAMINHADA_FLUXO_EXISTENTE'
  | 'RESPONDIDA'
  | 'ENCERRADA';

export type DecisionOutcome =
  | 'PENDENTE'
  | 'DEFERIDA'
  | 'PARCIALMENTE_DEFERIDA'
  | 'INDEFERIDA_FUNDAMENTADA'
  | 'REDIRECIONADA_AUTOGESTAO'
  | 'ARQUIVADA_SEM_IDENTIFICACAO';

export type RoutedAuthority =
  | 'DIRETOR_ADMINISTRATIVO'
  | 'DIRETOR_RECURSOS_HUMANOS'
  | 'PRESIDENCIA'
  | 'DIRETORIA_COLEGIADA';

export type IncidentSeverity = 'BAIXO' | 'MEDIO' | 'ALTO' | 'CRITICO';
export type IncidentStatus = 'DETECTADO' | 'EM_CONTENCAO' | 'EM_AVALIACAO' | 'COMUNICACAO_DECIDIDA' | 'ACOMPANHAMENTO' | 'ENCERRADO';
export type IncidentRisk = 'EM_AVALIACAO' | 'NAO_RELEVANTE' | 'RELEVANTE';
export type CommunicationDecision = 'PENDENTE' | 'DISPENSADA_FUNDAMENTADA' | 'COMUNICACAO_ANPD_E_TITULARES' | 'COMUNICACAO_INTERNA_DIRETORIA';

export interface TitularRequestRecord {
  id: string;
  protocolCode: string;
  revision: number;
  requesterType: 'PORTAL_USER' | 'EGRESSO' | 'DESLIGADO' | 'EXTERNAL_NO_ACCOUNT';
  intakeChannel: 'PORTAL_SELF' | 'EMAIL_SECRETARIA' | 'INSTITUTIONAL_CHANNEL';
  personId: string | null;
  institutionalCode: string | null;
  requesterName: string;
  contactChannel: string;
  verificationMethod: string;
  identityDocumentStored: boolean;
  requestType: TitularRequestType;
  reusedExistingFlow: 'NONE' | 'PRIVACY_SELF_HUB' | 'PROFILE_CORRECTION' | 'DOCUMENT_MANIFESTATION';
  linkedFlowRef: string | null;
  subjectSummary: string;
  status: TitularRequestStatus;
  routedAuthority: RoutedAuthority;
  deadlineMode: 'SIMPLIFIED_IMMEDIATE' | 'COMPLETE_15_DAYS' | 'OTHER_RIGHT_15_DAYS';
  deadlineAt: number;
  decisionOutcome: DecisionOutcome;
  legalBasisSummary: string;
  responseSummary: string;
  actionTakenSummary: string;
  receivedAt: number;
  updatedAt: number;
  respondedAt: number | null;
  closedAt: number | null;
  history: Array<{ at: number; action: string; status: string; actorRole?: string; routedAuthority?: string; note: string }>;
}

export interface IncidentCommunicationEntry {
  recipient: 'ANPD' | 'TITULARES' | 'UFMT' | 'DIRETORIA';
  kind: 'INICIAL' | 'COMPLEMENTAR' | 'INTERNA' | 'RETIFICACAO';
  recordedAt: number;
  protocolRef: string;
  summary: string;
  dispatchedAutomatically: boolean;
}

export interface SecurityIncidentRecord {
  id: string;
  incidentCode: string;
  revision: number;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  detectedAt: number;
  awarenessAt: number;
  initialDeadlineAt: number;
  initialCommunicationAt?: number | null;
  complementDeadlineAnchored?: boolean;
  complementDeadlineAt: number | null;
  complementDeadlineEstimatedMaxAt?: number | null;
  initialBusinessDays: number;
  complementBusinessDays: number;
  smallAgentApplied: boolean;
  deadlineBasis: string;
  affectedSystems: string[];
  affectedCategories: string[];
  estimatedAffectedCount: number;
  involvesSensitiveData: boolean;
  involvesMinorsOrElderlyUnknown: boolean;
  relevantRiskOrDamage: IncidentRisk;
  containmentMeasures: string[];
  responsibleRole: RoutedAuthority;
  actionsTaken: Array<{ at: number; actorRole: string; summary: string }>;
  communicationDecision: CommunicationDecision;
  decisionRationale: string;
  communicationsLog: IncidentCommunicationEntry[];
  preventiveMeasures: string;
  retentionUntil: number;
  createdAt: number;
  updatedAt: number;
  closedAt: number | null;
  history: Array<{ at: number; action: string; status: string; actorRole?: string; note: string }>;
}

export interface PrivacyGovernanceSelfResponse {
  schemaVersion: string;
  personId: string;
  state: string;
  officialChannel: string;
  existingFlows: {
    profileCorrectionHint: string;
    privacySelfHint: string;
  };
  requests: TitularRequestRecord[];
}

export interface PrivacyGovernanceAdminSummary {
  schemaVersion: string;
  actorRole: string;
  actorScope: string;
  permissions?: {
    canCreateRequests?: boolean;
    canManageIncidents?: boolean;
    canTriageAll?: boolean;
    visibleAuthorities?: RoutedAuthority[];
  };
  control: {
    revision: number;
    smallAgentFormalized: boolean;
    smallAgentDeclarationRef: string | null;
    officialChannel: string;
    autoDispatchEnabled: boolean;
  };
  stats: {
    totalRequests: number;
    openRequests: number;
    overdueRequests: number;
    totalIncidents: number;
    openIncidents: number;
  };
  requests: TitularRequestRecord[];
  incidents: SecurityIncidentRecord[];
}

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
type TransportError = Error & { code?: string };

function fail(code: string, message?: string): never {
  const err: TransportError = new Error(message || code);
  err.code = code;
  throw err;
}

export function createPrivacyGovernanceClient({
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

  async function call<T>(action: PrivacyGovernanceAction, request: Record<string, unknown>, ticket: Ticket): Promise<T> {
    if (config.projectId !== projectId || config.endpoint !== endpoint) fail('DESTINATION_INVALID');
    const token = await auth.token(ticket);
    const started = performance.now();
    let ac: string;
    try {
      ac = await attest();
      sessionDiagnostic('APP_CHECK', ticket.generation || 0, 'VERIFIED', performance.now() - started);
    } catch (error) {
      sessionDiagnostic('APP_CHECK', ticket.generation || 0, 'UNAVAILABLE', performance.now() - started);
      throw error;
    }
    auth.assert(ticket);
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), 45000);
    auth.pending?.add(c);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          'X-Firebase-AppCheck': ac
        },
        body: JSON.stringify({ action, request }),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: c.signal
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { code?: string; message?: string };
        errorCode?: string;
        code?: string;
        message?: string;
        result?: T;
      } | null;
      (auth.assertIdentity || auth.assert).call(auth, ticket);
      if (res.status === 401) auth.requestTokenRefresh?.(ticket);
      const code = payload?.error?.code || payload?.errorCode || payload?.code;
      const msg = payload?.error?.message || payload?.message;
      if (!res.ok || payload?.ok === false || payload?.error) {
        fail(code || 'RECONCILIATION_REQUIRED', msg);
      }
      if (payload?.result === undefined) return fail('SCHEMA_UNSUPPORTED');
      return payload.result as T;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') fail('REQUEST_TIMEOUT');
      const e = err as { code?: string };
      if (!e?.code) fail('COMMAND_RECONCILIATION_REQUIRED');
      throw err;
    } finally {
      clearTimeout(timer);
      auth.pending?.delete(c);
    }
  }

  return {
    selfList: () => {
      const t = auth.capture();
      return call<PrivacyGovernanceSelfResponse>('privacyGovSelfRequestList', {}, t);
    },
    selfSubmit: async (payload: {
      operationId: string;
      requestType: TitularRequestType;
      subjectSummary: string;
      preferredChannel: string;
      reusedExistingFlow: 'NONE' | 'PRIVACY_SELF_HUB' | 'PROFILE_CORRECTION' | 'DOCUMENT_MANIFESTATION';
      linkedFlowRef: string;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await call<{ replayed: boolean; request: TitularRequestRecord }>('privacyGovSelfRequestSubmit', payload, t);
      } finally {
        writing = false;
      }
    },
    adminSummary: () => {
      const t = auth.capture();
      return call<PrivacyGovernanceAdminSummary>('privacyGovAdminSummary', {}, t);
    },
    createRequest: async (payload: {
      operationId: string;
      requesterType: 'PORTAL_USER' | 'EGRESSO' | 'DESLIGADO' | 'EXTERNAL_NO_ACCOUNT';
      intakeChannel: 'PORTAL_SELF' | 'EMAIL_SECRETARIA' | 'INSTITUTIONAL_CHANNEL';
      requesterName: string;
      contactChannel: string;
      personId: string | null;
      institutionalCode: string | null;
      verificationMethod: string;
      requestType: TitularRequestType;
      reusedExistingFlow: 'NONE' | 'PRIVACY_SELF_HUB' | 'PROFILE_CORRECTION' | 'DOCUMENT_MANIFESTATION';
      linkedFlowRef: string;
      subjectSummary: string;
      routedAuthority: RoutedAuthority;
      deadlineMode: 'SIMPLIFIED_IMMEDIATE' | 'COMPLETE_15_DAYS' | 'OTHER_RIGHT_15_DAYS';
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await call<{ replayed: boolean; request: TitularRequestRecord }>('privacyGovRequestCreate', payload, t);
      } finally {
        writing = false;
      }
    },
    updateRequest: async (payload: {
      operationId: string;
      requestId: string;
      expectedRevision: number;
      status: TitularRequestStatus;
      routedAuthority: RoutedAuthority;
      reusedExistingFlow: 'NONE' | 'PRIVACY_SELF_HUB' | 'PROFILE_CORRECTION' | 'DOCUMENT_MANIFESTATION';
      linkedFlowRef: string;
      decisionOutcome: DecisionOutcome;
      legalBasisSummary: string;
      responseSummary: string;
      actionTakenSummary: string;
      note: string;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await call<{ replayed: boolean; request: TitularRequestRecord }>('privacyGovRequestUpdate', payload, t);
      } finally {
        writing = false;
      }
    },
    createIncident: async (payload: {
      operationId: string;
      title: string;
      summary: string;
      detectedAt: number;
      awarenessAt: number;
      severity: IncidentSeverity;
      affectedSystems: string[];
      affectedCategories: string[];
      estimatedAffectedCount: number;
      involvesSensitiveData: boolean;
      involvesMinorsOrElderlyUnknown: boolean;
      containmentMeasures: string[];
      responsibleRole: RoutedAuthority;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await call<{ replayed: boolean; incident: SecurityIncidentRecord }>('privacyGovIncidentCreate', payload, t);
      } finally {
        writing = false;
      }
    },
    updateIncident: async (payload: {
      operationId: string;
      incidentId: string;
      expectedRevision: number;
      status: IncidentStatus;
      severity: IncidentSeverity;
      relevantRiskOrDamage: IncidentRisk;
      containmentMeasures: string[];
      actionTaken: string;
      communicationDecision: CommunicationDecision;
      decisionRationale: string;
      communicationEntry: {
        recipient: 'ANPD' | 'TITULARES' | 'UFMT' | 'DIRETORIA';
        kind: 'INICIAL' | 'COMPLEMENTAR' | 'INTERNA' | 'RETIFICACAO';
        recordedAt: number;
        protocolRef: string;
        summary: string;
      } | null;
      preventiveMeasures: string;
      note: string;
    }) => {
      if (writing) fail('COMMAND_PENDING');
      writing = true;
      try {
        const t = auth.capture();
        return await call<{ replayed: boolean; incident: SecurityIncidentRecord }>('privacyGovIncidentUpdate', payload, t);
      } finally {
        writing = false;
      }
    }
  };
}
