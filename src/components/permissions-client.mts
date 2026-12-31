import { sessionDiagnostic } from './session-diagnostics.mjs';

export type PermissionsAction =
  | 'GRANT_ISSUE'
  | 'GRANT_SUSPEND'
  | 'GRANT_RESTORE'
  | 'GRANT_REVOKE'
  | 'ADVISORY_TRANSITION_CONFIRM'
  | 'ADVISORY_TRANSITION_DECLINE'
  | 'ADVISORY_TRANSITION_EXPIRE'
  | 'CATALOG_PROPOSE'
  | 'CATALOG_ENACT'
  | 'CATALOG_ROLLBACK'
  | 'REQUEST_CREATE'
  | 'REQUEST_CANCEL'
  | 'REQUEST_DECIDE'
  | 'PREREG_DRAFT_CREATE'
  | 'PREREG_DRAFT_UPDATE'
  | 'PREREG_DRAFT_REVIEW'
  | 'PREREG_DRAFT_LINK'
  | 'PRESIDENCY_TASK_ASSIGN'
  | 'PRESIDENCY_TASK_ACK';

export type PermissionGrantSummary = {
  id: string;
  schemaVersion: string;
  revision: number;
  grantKind: string;
  origin: string;
  active: boolean;
  suspended: boolean;
  revokedAt: number | null;
  revokedReason: string | null;
  capabilities: string[];
  scopeKeys: string[];
  targets: {
    allowedResources: string[];
    allowedPersons: string[];
    allowedBoards: string[];
    targetScopeKeys: string[];
  } | null;
  grantScopeMode: string;
  singleUse: boolean;
  singleUseConsumedAt: number | null;
  grantorPersonId: string | null;
  grantorFunctionId: string | null;
  granteePersonId: string | null;
  granteeFunctionId: string | null;
  sourceGrantId: string | null;
  expiresAt: number;
  effectiveAuthorized: boolean;
  effectiveReason: string | null;
  effectiveExpiresAt: number | null;
};

export type PermissionRequestSummary = {
  requestId: string;
  revision: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | string;
  grantKind: string;
  requesterPersonId: string;
  requesterUid?: string;
  requesterDisplayName?: string;
  requesterInstitutionalCode?: string | null;
  requesterFunctionId: string;
  requesterRoleKey: string;
  boardId: string;
  targetAreaScopeKey: string;
  scopeKeys: string[];
  capabilities: string[];
  grantScopeMode: string;
  scopeRef: string | null;
  targets: {
    allowedResources: string[];
    allowedPersons: string[];
    allowedBoards: string[];
    targetScopeKeys: string[];
  } | null;
  resourceLabels?: string[];
  allowedActions: string[] | null;
  fieldMasks: Record<string, string[]> | null;
  singleUse: boolean;
  requestedExpiresAt: number;
  justification: string;
  createdAt: number;
  decidedAt: number | null;
  decidedByPersonId: string | null;
  decision: string | null;
  decisionReason: string | null;
  resultingGrantId: string | null;
};

export type EligibleResourceOption = {
  resource: string;
  title: string;
  kind: 'EDITORIAL' | 'MINUTE' | 'ACTIVITY' | string;
  date: string | null;
};

export type EligibleCapability = {
  capability: string;
  permId: string;
  areaScopeKey: string;
  grantKind: 'ADVISOR_DELEGATION' | 'ADDITIONAL_GRANT' | string;
  boardId: string;
  functionId: string;
  roleKey: string;
  allowedActions: string[];
  allowedFields: string[];
  requiresExplicitResource: boolean;
  eligibleResources?: EligibleResourceOption[];
};

export type AdvisoryTransitionSummary = {
  transitionId: string;
  revision: number;
  boardId: string;
  scopeKey: string | null;
  personId: string;
  functionId: string;
  state: 'AWAITING_SUCCESSOR' | 'CONFIRMATION_PENDING' | 'CONFIRMED' | 'DECLINED_ENDED' | 'EXPIRED_UNCONFIRMED' | 'ENDED_NOT_REACTIVATED' | string;
  linkPreserved: boolean;
  successorDirectorPersonId: string | null;
  outgoingDirectorPersonId: string | null;
  windowStartDate: string | null;
  windowEndDateExclusive: string | null;
  windowEndsAtExclusive: number | null;
  restoredPermissions: string[];
};

export type PermissionsHistoryEvent = {
  eventId?: string;
  operationId: string;
  action: string;
  targetId: string;
  areaScopeKey?: string;
  actorPersonId: string;
  reason: string | null;
  at: number;
};

export type PermissionsOptionBoard = {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
};

export type PermissionsOptionRecipient = {
  personId: string;
  displayName: string;
  institutionalCode: string | null;
  functionId: string;
  roleKey: string;
  group: string;
  scopeKey: string;
  boardId: string;
  endDate: string | null;
};

export type PermissionsOptionResource = {
  resource: string;
  title: string;
  kind: 'EDITORIAL' | 'MINUTE' | 'ACTIVITY' | string;
  date: string | null;
  areaScopeKey: string;
  capability: string;
};

export type PermissionsOptionCapability = {
  code: string;
  label: string;
  areaScopeKey: string;
  operationalTargetAvailable: boolean;
  unavailableReason?: string;
};

export type CatalogCollegialDecision = {
  schemaVersion: 'catalog-collegial-decision-v1' | string;
  action: 'CATALOG_ENACT' | 'CATALOG_ROLLBACK' | string;
  outcome: 'APPROVED' | 'AGENDA_ONLY' | 'REJECTED' | string;
  proposalId?: string;
  proposalRevision?: number;
  sourceVersionId?: string;
  rollbackToVersionId?: string;
  targetVersionId?: string;
  approvedContentHash?: string;
  effectiveFrom?: string;
  expiresAt?: number;
};

export type PermissionsCanonicalAct = {
  recordId: string;
  kind: 'ARCHIVED_MINUTE' | 'APPROVED_BOARD_PROCEDURE' | string;
  title: string;
  date: string | null;
  number: string | null;
  decision?: CatalogCollegialDecision | null;
};

export type PermissionsOptionMode = {
  code: string;
  label: string;
  requiresScopeRef: boolean;
  requiresResource: boolean;
};

export type SubdelegableGrantOption = {
  id: string;
  grantorPersonId: string;
  capabilities: string[];
  scopeKeys: string[];
  expiresAt: number;
  targets: {
    allowedResources: string[];
    allowedPersons: string[];
    allowedBoards: string[];
    targetScopeKeys: string[];
  } | null;
  suspended: boolean;
};

export type PresidencyTaskSummary = {
  taskId: string;
  revision: number;
  boardId: string;
  assigneePersonId: string;
  assigneeFunctionId: string;
  assignedByPersonId: string;
  title: string;
  scopeRef: string;
  status: 'ASSIGNED' | 'ACKNOWLEDGED' | string;
  grantsPresidentialPowers: boolean;
  createdAt: number;
  acknowledgedAt?: number | null;
};

export type PreregDraftSummary = {
  draftId: string;
  revision: number;
  boardId: string;
  preparedByPersonId: string;
  candidateDisplayName: string;
  candidateEmail: string;
  courseCode: string;
  notes: string;
  status: 'DRAFT_READY_FOR_RH' | 'CONFIRMED_BY_RH' | 'RETURNED_FOR_REVISION' | 'REJECTED' | string;
  createsMemberLink: boolean;
  sendsInvitation: boolean;
  linkedEnrollmentId?: string | null;
  linkedEnrollmentStatus?: string | null;
  linkedAdmissionConfirmed?: boolean;
  linkedInvitationSent?: boolean;
  linkedMemberActive?: boolean;
  legacyStatusIncompatible?: boolean;
  allowedActions?: string[];
  createdAt: number;
  reviewedAt?: number | null;
  reviewReason?: string | null;
};

export type PermissionsReadPreregDrafts = {
  schemaVersion: string;
  view: 'PREREG_DRAFTS';
  drafts: PreregDraftSummary[];
  canCreate?: boolean;
  canReview?: boolean;
  canDirectRegisterAdmission?: boolean;
};

export type PermissionsReadPresidencyTasks = {
  schemaVersion: string;
  view: 'PRESIDENCY_TASKS';
  tasks: PresidencyTaskSummary[];
};

export type PermissionsReadOptions = {
  schemaVersion: 'member-permissions-options-v1';
  view: 'OPTIONS';
  selectedBoardId: string | null;
  boards: PermissionsOptionBoard[];
  areas: string[];
  recipients: PermissionsOptionRecipient[];
  resources: PermissionsOptionResource[];
  capabilities: PermissionsOptionCapability[];
  institutionalActs: PermissionsCanonicalAct[];
  availableModes: PermissionsOptionMode[];
  canIntervene?: boolean;
  canAssignPresidencyTask?: boolean;
  subdelegableGrants?: SubdelegableGrantOption[];
  nextRecipientCursor?: string | null;
  hasMoreRecipients?: boolean;
  nextActivityCursor?: string | null;
  hasMoreActivities?: boolean;
};

export type CatalogRoleEntry = {
  group?: string;
  scopes?: string[];
  directoryActiveEnabled?: boolean;
  directoryActiveMask?: string[];
  p7aAllowed?: boolean;
  historicalMinimumEnabled?: boolean;
  historicalMinimumMask?: string[];
  [k: string]: unknown;
};

export type PermissionsCatalogVersion = {
  versionId: string;
  revision: number;
  active: boolean;
  issuedAt: number;
  expiresAt: number;
  approvalRef: string | null;
  normativeRef: string | null;
  roleCount: number;
  roles?: Record<string, CatalogRoleEntry>;
  isEffectiveNow: boolean;
};

export type CatalogAffectedHolder = {
  roleKey: string;
  personId: string;
  displayName: string;
  scopeKey: string;
  boardId: string;
};

export type PermissionsCatalogProposal = {
  proposalId: string;
  revision: number;
  status: string;
  sourceVersionId?: string | null;
  targetVersionId: string;
  normativeBasis: string;
  effectiveFrom: string;
  expiresAt: string | number;
  reason: string;
  approvedContentHash?: string | null;
  changeKind?: 'COMPETENCY_CHANGE' | 'VALIDITY_RENEWAL_NO_CONTENT_CHANGE' | string;
  hasMatchingApproval?: boolean;
  matchingDecisionRecordId?: string | null;
  affectedHolders?: CatalogAffectedHolder[];
  boardDecisionRef: string | null;
  verifiedDecisionKind: string | null;
  diff: {
    hasChanges?: boolean;
    addedRoles?: Array<string | { roleKey: string }>;
    removedRoles?: Array<string | { roleKey: string }>;
    changedRoles?: Array<string | { roleKey: string; before?: unknown; after?: unknown }>;
  } | null;
};

export type PermissionsReadCatalog = {
  schemaVersion: 'member-permissions-catalog-read-v1';
  view: 'CATALOG';
  effectiveVersionId: string | null;
  versions: PermissionsCatalogVersion[];
  proposals: PermissionsCatalogProposal[];
  canonicalDecisions: PermissionsCanonicalAct[];
  allowedActions: { canPropose: boolean; canEnact: boolean; canRollback: boolean };
};

export type PermissionsReadHistory = {
  schemaVersion: 'member-permissions-read-v1';
  view: 'HISTORY';
  events: PermissionsHistoryEvent[];
  nextCursor?: string | null;
  hasMore?: boolean;
};

export type PermissionsReadSelf = {
  schemaVersion: 'member-permissions-read-v1';
  view: 'SELF';
  personId: string;
  state: string;
  selfAccess: { origin: string; active: boolean };
  automaticFunctions: Array<{
    idVigencia: string;
    roleKey: string;
    group: string;
    scopeKey: string;
    boardId: string;
    endDate: string | null;
    origin: string;
  }>;
  grants: PermissionGrantSummary[];
  requests: PermissionRequestSummary[];
  eligibleCapabilities: EligibleCapability[];
  assignedPresidencyTasks?: PresidencyTaskSummary[];
  preregDrafts?: PreregDraftSummary[];
  canCreatePreregDraft?: boolean;
  canReviewPreregDraft?: boolean;
  canDirectRegisterAdmission?: boolean;
};

export type PermissionsReadPerson = {
  schemaVersion: 'member-permissions-read-v1';
  view: 'PERSON';
  personId: string;
  grants: PermissionGrantSummary[];
};

export type PermissionsReadQueue = {
  schemaVersion: 'member-permissions-read-v1';
  view: 'QUEUE';
  statusFilter: 'PENDING' | 'ALL';
  items: PermissionRequestSummary[];
};

export type PermissionsReadAdvisories = {
  schemaVersion: 'member-permissions-read-v1';
  view: 'ADVISORIES';
  transitions: AdvisoryTransitionSummary[];
};

export type PermissionsPreviewRequest = {
  operationId: string;
  input: Record<string, unknown>;
  documentHash: string;
  epoch: number;
  controlRevision: number;
  validUntil: number;
  digest: string;
};

export type PermissionsPreviewResult = {
  preview: {
    action: string;
    impact: Record<string, unknown>;
    documentHash: string;
    epoch: number;
    controlRevision: number;
    validUntil: number;
  };
  request: PermissionsPreviewRequest;
};

export type PermissionsExecuteResult = {
  state: string;
  operationId: string;
  action?: string;
  targetId?: string;
  at?: number;
  [k: string]: unknown;
};

export interface PermissionsClientPort {
  read(query: { view: 'SELF' }): Promise<PermissionsReadSelf>;
  read(query: { view: 'PERSON'; personId: string }): Promise<PermissionsReadPerson>;
  read(query: { view: 'QUEUE'; boardId?: string; statusFilter?: 'PENDING' | 'ALL' }): Promise<PermissionsReadQueue>;
  read(query: { view: 'ADVISORIES'; boardId?: string; transitionIds?: string[] }): Promise<PermissionsReadAdvisories>;
  read(query: {
    view: 'OPTIONS';
    boardId?: string;
    recipientSearch?: string;
    recipientCursor?: string | null;
    recipientLimit?: number;
    activitySearch?: string;
    activityCursor?: string | null;
    activityLimit?: number;
  }): Promise<PermissionsReadOptions>;
  read(query: { view: 'CATALOG' }): Promise<PermissionsReadCatalog>;
  read(query: { view: 'PREREG_DRAFTS'; boardId?: string }): Promise<PermissionsReadPreregDrafts>;
  read(query: { view: 'PRESIDENCY_TASKS'; boardId?: string }): Promise<PermissionsReadPresidencyTasks>;
  read(query: { view: 'HISTORY'; limit?: number; cursor?: string | null; areaScopeKey?: string; action?: string; targetId?: string }): Promise<PermissionsReadHistory>;
  read(query: Record<string, unknown>): Promise<Record<string, unknown>>;
  preview(input: Record<string, unknown>, operationId?: string): Promise<PermissionsPreviewResult>;
  execute(request: PermissionsPreviewRequest): Promise<PermissionsExecuteResult>;
  status(key: { operationId: string; digest: string }): Promise<PermissionsExecuteResult>;
}

export const CAPABILITY_LABELS: Record<string, string> = {
  INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED: 'Redigir minuta de ata comum atribuída',
  PUBLIC_CONTENT_DRAFT_EDIT: 'Editar rascunho de conteúdo público atribuído',
  COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED: 'Redigir e devolver rascunho de comunicado atribuído',
  ACTIVITY_EXTENSAO_LOGISTICS: 'Apoiar logística e pauta de atividade de Extensão',
  ACTIVITY_ATTENDANCE_ORDINARY_CALL: 'Registrar chamada ordinária em atividade atribuída',
  MEMBERS_RH_PREREGISTRATION_PREP: 'Apoiar pré-cadastro e integração de ingressantes',
  MEMBERS_RH_SELECTION_SUPPORT: 'Apoiar processo seletivo e relatórios de frequência',
  FINANCE_OPERATIONAL_PREP: 'Preparar registros e rascunhos financeiros',
  PRESIDENCY_ADVISORY_SUPPORT: 'Apoiar agenda, pautas e acompanhamento da Presidência'
};

export const ACTION_LABELS: Record<string, string> = {
  GRANT_ISSUE: 'Concessão ou delegação registrada',
  GRANT_SUSPEND: 'Suspensão temporária de permissão',
  GRANT_RESTORE: 'Restauração de permissão suspensa',
  GRANT_REVOKE: 'Revogação de permissão',
  ADVISORY_TRANSITION_CONFIRM: 'Confirmação de vínculo de assessoria',
  ADVISORY_TRANSITION_DECLINE: 'Recusa de continuidade de assessoria',
  ADVISORY_TRANSITION_EXPIRE: 'Encerramento por fim de prazo de confirmação',
  CATALOG_PROPOSE: 'Proposta de nova versão do catálogo',
  CATALOG_ENACT: 'Publicação colegiada de versão do catálogo',
  CATALOG_ROLLBACK: 'Reversão rastreável de versão do catálogo',
  REQUEST_CREATE: 'Solicitação de permissão enviada',
  REQUEST_CANCEL: 'Solicitação cancelada pelo titular',
  REQUEST_DECIDE: 'Decisão sobre solicitação de permissão',
  PREREG_DRAFT_CREATE: 'Pré-cadastro preparado pela assessoria de RH',
  PREREG_DRAFT_UPDATE: 'Pré-cadastro ajustado e reenviado ao RH',
  PREREG_DRAFT_REVIEW: 'Conferência de pré-cadastro pelo RH',
  PREREG_DRAFT_LINK: 'Pré-cadastro vinculado ao ingresso ordinário',
  PRESIDENCY_TASK_ASSIGN: 'Tarefa de apoio atribuída pela Presidência',
  PRESIDENCY_TASK_ACK: 'Confirmação de recebimento de tarefa'
};

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Aguardando decisão',
  APPROVED: 'Aprovada',
  REJECTED: 'Recusada',
  CANCELLED: 'Cancelada'
};

export const ADVISORY_STATE_LABELS: Record<string, string> = {
  AWAITING_SUCCESSOR: 'Aguardando responsável',
  CONFIRMATION_PENDING: 'Confirmação pendente',
  CONFIRMED: 'Vínculo confirmado (sem restaurar permissões)',
  DECLINED_ENDED: 'Vínculo encerrado',
  EXPIRED_UNCONFIRMED: 'Prazo expirado sem confirmação',
  ENDED_NOT_REACTIVATED: 'Encerrado anteriormente'
};

export const SCOPE_MODE_LABELS: Record<string, string> = {
  DATE: 'Por prazo determinado',
  CYCLE: 'Por ciclo',
  PROJECT: 'Por projeto',
  EVENT: 'Por evento',
  SUBSTITUTION: 'Por substituição',
  FUNCTION: 'Por função vigente',
  DOCUMENT: 'Por documento específico',
  SINGLE_USE: 'Uso único'
};

export const AREA_LABELS: Record<string, string> = {
  PRESIDENCIA: 'Presidência',
  ADMINISTRACAO: 'Administração',
  COMUNICACAO: 'Comunicação',
  EXTENSAO: 'Extensão',
  RECURSOS_HUMANOS: 'Recursos Humanos',
  FINANCAS: 'Finanças',
  GERAL: 'Geral'
};

export const GRANT_KIND_LABELS: Record<string, string> = {
  ADVISOR_DELEGATION: 'Delegação de assessoria',
  ADDITIONAL_GRANT: 'Concessão adicional da Presidência',
  EXPLICIT_V13: 'Concessão individual vigente',
  EXPLICIT_INDIVIDUAL_GRANT: 'Concessão individual vigente',
  ACTIVE_ROLE_FUNCTION: 'Função institucional ativa',
  SELF_ACCESS: 'Acesso próprio do membro'
};

export function humanCapability(code: string): string {
  return CAPABILITY_LABELS[code] || 'Operação institucional autorizada';
}

export function humanArea(scopeKey: string | null | undefined): string {
  if (!scopeKey) return 'Não especificada';
  return AREA_LABELS[scopeKey] || 'Área institucional';
}

export function humanAction(action: string): string {
  return ACTION_LABELS[action] || 'Registro operacional de permissão';
}

export function humanErrorMessage(code: unknown): string {
  const key = String(code || '').trim();
  const map: Record<string, string> = {
    PILOT_DISABLED: 'O módulo de gestão de permissões ainda não está habilitado neste ambiente.',
    AUTHORIZATION_DENIED: 'Seu acesso atual não permite realizar esta consulta ou ação.',
    ACCESS_REVOKED: 'Seu vínculo ou sessão mudou. Atualize a página para revalidar o acesso.',
    SELF_GRANT_FORBIDDEN: 'Não é permitido conceder ou aprovar permissões para a própria conta.',
    GRANT_DUPLICATE_ACTIVE: 'Já existe uma permissão ativa semelhante para esta pessoa e recurso.',
    GRANT_REVOKED: 'Esta permissão foi revogada e não pode ser reutilizada.',
    GRANT_SUSPENDED: 'Esta permissão está suspensa temporariamente.',
    GRANT_EXPIRED: 'O prazo desta permissão expirou.',
    GRANT_NOT_RESTORABLE: 'Permissões revogadas ou expiradas não podem ser restauradas; crie uma nova concessão.',
    REQUEST_DUPLICATE_ACTIVE: 'Já existe uma solicitação pendente para esta operação e recurso.',
    REQUEST_ALREADY_HANDLED: 'Esta solicitação já recebeu uma decisão anterior.',
    REQUEST_NOT_CANCELLABLE: 'Apenas solicitações pendentes podem ser canceladas pelo titular.',
    REQUEST_INELIGIBLE: 'Sua função vigente não permite solicitar esta permissão.',
    GRANTEE_FUNCTION_INACTIVE: 'A função ou conta do destinatário não está mais ativa.',
    GRANTEE_STATE_INELIGIBLE: 'A situação cadastral atual ou o grupo do destinatário não permite este tipo de concessão.',
    ADVISOR_SUBDELEGATION_FORBIDDEN: 'Delegações de assessoria não permitem repasse (subdelegação). Apenas concessões adicionais da Presidência podem autorizá-lo.',
    SUBDELEGATION_DEPTH_EXCEEDED: 'O limite de repasse foi excedido (máximo de um nível adicional).',
    DELEGATION_CYCLE_FORBIDDEN: 'Não é permitido criar vínculo circular entre delegações.',
    PARENT_GRANT_LOST: 'A concessão de origem não está mais ativa ou disponível para este repasse.',
    RESPONSIBLE_DIRECTOR_MISMATCH: 'Apenas o diretor responsável pela assessoria (ou intervenção presidencial justificada) pode conceder esta delegação.',
    TEMPORARY_BOARD_AUTHORIZATION_REQUIRED: 'Esta diretoria temporária exige referência explícita ao ato de criação com autorização de assessoria.',
    M13_AUTHZ_DENIED: 'Os dados da concessão não atendem aos requisitos regimentais de autorização. Confira tipo, escopo, recurso e justificativa.',
    PRESIDENTIAL_INTERVENTION_JUSTIFICATION_REQUIRED: 'Informe uma justificativa detalhada (mínimo 10 caracteres) para intervenção presidencial.',
    PRESIDENT_REQUIRED: 'Esta ação exige autoridade da Presidência (ou Vice-Presidência em substituição formal).',
    REVISION_CONFLICT: 'Os dados mudaram desde a prévia. Atualize a consulta e gere uma nova prévia antes de confirmar.',
    SCOPE_EXCEEDS_GRANTOR: 'O escopo solicitado excede o limite permitido para esta aprovação ou função.',
    COMMAND_PENDING: 'Já existe uma operação em andamento nesta aba. Aguarde a conclusão.',
    COMMAND_RECONCILIATION_REQUIRED: 'Não foi possível confirmar a operação anterior. Atualize para reconciliar o estado.',
    PROCEDURE_NOT_APPROVED: 'É necessário selecionar uma ata arquivada ou deliberação aprovada que referencie esta versão ou proposta.',
    RESOURCE_NOT_ASSIGNED: 'Este recurso não está atribuído à sua delegação atual.',
    INVALID_STATE_TRANSITION: 'O estado atual deste registro não permite a ação solicitada.',
    REQUEST_TIMEOUT: 'O tempo limite da consulta foi atingido. Tente novamente.',
    SERVICE_UNAVAILABLE: 'Serviço temporariamente indisponível. Nenhuma alteração foi assumida.'
  };
  return map[key] || 'Não foi possível concluir a operação. Atualize a tela e tente novamente.';
}

type Ticket = { uid: string; generation?: number };
type AuthPort = {
  capture: () => Ticket;
  assert: (t: Ticket) => void;
  assertIdentity?: (t: Ticket) => void;
  token: (t: Ticket) => Promise<string>;
  requestTokenRefresh?: (t: Ticket) => void;
  pending?: Set<AbortController>;
};
type ConfigPort = { projectId: string; endpoint: string; siteKey?: string };

const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(name: string, work: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(name, work);
  }
  const prior = locks.get(name) || Promise.resolve();
  const task = prior.catch(() => {}).then(work);
  locks.set(name, task);
  try {
    return await task;
  } finally {
    if (locks.get(name) === task) locks.delete(name);
  }
}

export function createPermissionsClient({
  auth,
  storage,
  config,
  projectId,
  endpoint,
  attest,
  fetchImpl = fetch
}: {
  auth: AuthPort;
  storage: Storage;
  config: ConfigPort;
  projectId: string;
  endpoint: string;
  attest: () => Promise<string>;
  fetchImpl?: typeof fetch;
}): PermissionsClientPort {
  let busy = false;
  const fail = (code: string): never => {
    throw Object.assign(Error(code), { code });
  };

  async function call<T>(action: string, request: unknown, t: Ticket): Promise<T> {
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

  async function journalKey(uid: string): Promise<string> {
    const encoded = new TextEncoder().encode(projectId + '|' + uid);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return 'geapa.permissions.pending.v1.' + [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  const client: PermissionsClientPort = {
    read: ((query: Record<string, unknown>) => {
      const t = auth.capture();
      return call<Record<string, unknown>>('permissionsRead', query, t);
    }) as PermissionsClientPort['read'],
    preview: (input: Record<string, unknown>, operationId = crypto.randomUUID().replaceAll('-', '')) => {
      const t = auth.capture();
      return call<PermissionsPreviewResult>('permissionsPreview', { operationId, input }, t);
    },
    status: (key: { operationId: string; digest: string }) => {
      const t = auth.capture();
      return call<PermissionsExecuteResult>('permissionsStatus', key, t);
    },
    execute: async (r: PermissionsPreviewRequest) => {
      if (busy) fail('COMMAND_PENDING');
      busy = true;
      try {
        const t = auth.capture();
        const name = await journalKey(t.uid);
        auth.assert(t);
        return await withLock(name, async () => {
          auth.assert(t);
          let pending: { operationId: string; digest: string } | null = null;
          try {
            pending = JSON.parse(storage.getItem(name) || 'null');
          } catch {
            fail('COMMAND_RECONCILIATION_REQUIRED');
          }
          if (pending && (!/^[a-f0-9]{32}$/.test(pending.operationId) || !/^[a-f0-9]{64}$/.test(pending.digest))) {
            fail('COMMAND_RECONCILIATION_REQUIRED');
          }
          if (pending) {
            const st = await call<PermissionsExecuteResult>('permissionsStatus', pending, t);
            if (st.state === 'COMPLETED' || st.state === 'NOT_ADMITTED') {
              storage.removeItem(name);
            }
            if (pending.operationId !== r.operationId || pending.digest !== r.digest) {
              fail(st.state === 'COMPLETED' ? 'REVISION_CONFLICT' : 'COMMAND_PENDING');
            }
            if (st.state === 'COMPLETED') return st;
          }
          if (!r || !/^[a-f0-9]{32}$/.test(r.operationId) || !/^[a-f0-9]{64}$/.test(r.digest) || r.validUntil <= Date.now()) {
            fail('REVISION_CONFLICT');
          }
          storage.setItem(name, JSON.stringify({ operationId: r.operationId, digest: r.digest }));
          auth.assert(t);
          try {
            const ans = await call<PermissionsExecuteResult>('permissionsExecute', r, t);
            if (ans.state === 'COMPLETED') {
              (auth.assertIdentity || auth.assert).call(auth, t);
              storage.removeItem(name);
            }
            return ans;
          } catch (err) {
            const code = (err as { code?: string })?.code;
            if (code === 'REVISION_CONFLICT' || code === 'AUTHORIZATION_DENIED' || code === 'SELF_GRANT_FORBIDDEN' || code === 'REQUEST_ALREADY_HANDLED' || code === 'GRANTEE_FUNCTION_INACTIVE') {
              const st = await call<PermissionsExecuteResult>('permissionsStatus', { operationId: r.operationId, digest: r.digest }, t).catch(() => null);
              if (st?.state === 'NOT_ADMITTED') storage.removeItem(name);
            }
            throw err;
          }
        });
      } finally {
        busy = false;
      }
    }
  };

  return client;
}

export function resolvePermissionsClientFromHost(): PermissionsClientPort | null {
  if (typeof globalThis === 'undefined') return null;
  const host = globalThis as unknown as { PortalPermissionsClient?: PermissionsClientPort };
  return host.PortalPermissionsClient || null;
}
