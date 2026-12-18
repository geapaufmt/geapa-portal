/** Centralização de rótulos de apresentação e categorias semânticas. Não altera enums nem regras do Core. */
import { icon, type IconName } from './ds-icons.mjs';

export type StatusTone =
  | 'completed'
  | 'pending'
  | 'unauthorized'
  | 'ineligible'
  | 'unavailable'
  | 'info'
  | 'earth'
  | 'neutral';

export const esc = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

const STATUS_META: Record<StatusTone, { icon: IconName; cls: string }> = {
  completed:    { icon: 'checkCircle', cls: 'geapa-badge--completed' },
  pending:      { icon: 'clock', cls: 'geapa-badge--pending' },
  unauthorized: { icon: 'lock', cls: 'geapa-badge--unauthorized' },
  ineligible:   { icon: 'alertTriangle', cls: 'geapa-badge--ineligible' },
  unavailable:  { icon: 'xCircle', cls: 'geapa-badge--unavailable' },
  info:         { icon: 'info', cls: 'geapa-badge--info' },
  earth:        { icon: 'sprout', cls: 'geapa-badge--earth' },
  neutral:      { icon: 'info', cls: 'geapa-badge--neutral' }
};

const DOMAIN_LABELS: Record<string, Record<string, string>> = {
  common: {
    DRAFT: 'Rascunho',
    OPEN: 'Aberto',
    CLOSED: 'Encerrado',
    PLANNED: 'Planejado',
    ACTIVE: 'Ativo',
    INACTIVE: 'Inativo',
    PENDING: 'Pendente',
    APPROVED: 'Aprovado',
    CONFERIDO: 'Conferido',
    REJECTED: 'Indeferido',
    CANCELLED: 'Cancelado',
    EXPIRED: 'Expirado',
    COMPLETED: 'Concluído',
    ARCHIVED: 'Arquivado',
    PUBLISHED: 'Publicado',
    REVOKED: 'Revogado',
    AUTHORIZED: 'Autorizado',
    GRANTED: 'Concedido',
    VISIBLE: 'Visível',
    OPT_IN: 'Ativo'
  },
  norm: {
    VIGENTE: 'Vigente',
    VIGENCIA_FUTURA: 'Vigência futura',
    HISTORICA: 'Histórica',
    REVOGADA: 'Revogada',
    SUBSTITUIDA: 'Substituída',
    IN_CONFERENCE: 'Em conferência',
    CONTESTED: 'Contestada',
    READY_TO_PUBLISH: 'Pronta para publicação',
    INITIAL_REGISTRATION: 'Registro inicial',
    REPLACEMENT: 'Substituição',
    REVISE_CONTENT: 'Revisão documental',
    REVOCATION: 'Revogação'
  },
  membership: {
    DESLIGAMENTO_VOLUNTARIO: 'Desligamento voluntário',
    SUSPENSAO_VOLUNTARIA: 'Suspensão voluntária',
    SUSPENSAO_TEMPORARIA: 'Suspensão temporária',
    DESLIGAMENTO_FIM_SEMESTRE: 'Desligamento no fim do semestre',
    DESLIGAMENTO_APOS_HOMOLOGACAO: 'Desligamento após homologação',
    EM_ANALISE: 'Em análise',
    PRE_REGISTERED: 'Aguardando convite',
    INVITED: 'Convite disponível no Portal',
    ACCEPTED: 'Aguardando conclusão cadastral',
    DECLINED: 'Recusado',
    COMPLETED: 'Ingresso concluído',
    ACKNOWLEDGED: 'Ciência registrada',
    CORRECTION_REQUESTED: 'Correção solicitada',
    RESOLVED: 'Correção informada',
    MEMBRO_EFETIVO: 'Membro efetivo',
    MEMBRO_INGRESSANTE: 'Membro ingressante'
  },
  activity: {
    SCHEDULED: 'Agendada',
    OCCURRED: 'Realizada',
    REALIZADA: 'Realizada',
    HISTORICAL_PARTIAL: 'Registro histórico parcial',
    NEW_V2: 'Registro atual'
  }
};

/** Traduz um estado/enum para rótulo de apresentação PT-BR considerando domínio e contexto. */
export function stateLabel(value: unknown, domain: keyof typeof DOMAIN_LABELS = 'common'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'Não informado';
  const map = DOMAIN_LABELS[domain];
  const common = DOMAIN_LABELS.common;
  return map?.[raw] ?? common?.[raw] ?? raw.replaceAll('_', ' ');
}

/** Indicador de situação acessível (combina cor, ícone SVG e rótulo). */
export function statusBadge(label: unknown, tone: StatusTone = 'neutral', showIcon = true): string {
  const text = String(label ?? '').trim();
  if (!text) return '';
  const meta = STATUS_META[tone] ?? STATUS_META.neutral;
  return `<span class="geapa-badge ${meta.cls}">${showIcon ? icon(meta.icon, 13) : ''}<span>${esc(text)}</span></span>`;
}

const COMPLETED_TOKENS = new Set([
  'VIGENTE', 'ACTIVE', 'ATIVO', 'ATIVA', 'APPROVED', 'APROVADO', 'APROVADA',
  'CONFERIDO', 'DOCUMENTO_CONFERIDO', 'FOTO_CONFERIDA',
  'COMPLETED', 'CONCLUIDO', 'CONCLUIDA', 'PUBLISHED', 'PUBLICADA', 'PUBLICADO',
  'REALIZADA', 'REALIZADO', 'OCCURRED', 'ENACTED', 'EFETIVADA', 'EFETIVADO',
  'CADASTRO_COMPLETO', 'EM_EXERCICIO', 'MEMBRO_EFETIVO', 'INTEGRATED', 'INTEGRADO',
  'PRESENTE', 'PRESENTE_PRESENCIAL', 'PRESENTE_REMOTO', 'REGULAR', 'APLICADA',
  'DISPONIVEL', 'COMPLETO', 'PUBLICACAO_EM_VIGOR', 'PUBLICACAO_NO_PRAZO',
  'AUTHORIZED', 'GRANTED', 'CONFIRMED', 'VISIBLE', 'OPT_IN'
]);

const PENDING_TOKENS = new Set([
  'PENDING', 'PENDENTE', 'CADASTRO_INCOMPLETO', 'INCOMPLETE', 'INCOMPLETO',
  'IN_CONFERENCE', 'EM_CONFERENCIA', 'EM_CONFERENCIA_ADMINISTRATIVA',
  'CONTESTED', 'CONTESTADO', 'CONTESTADA', 'AJUSTE_SOLICITADO',
  'COMPLEMENTO_SOLICITADO', 'AGUARDANDO_COMPLEMENTO', 'ATUALIZACAO_VIGENTE_PENDENTE',
  'CONSENT_PENDING', 'DEFENSE_PENDING', 'FORA_DO_PRAZO', 'SUSPENSO', 'SUSPENSAO',
  'SUSPENSAO_VOLUNTARIA', 'SUSPENSAO_TEMPORARIA', 'MEMBRO_EM_ESPERA', 'VACANT', 'VAGO',
  'CONFERIR_REGISTROS', 'PENDENCIA', 'CORRECTIONS_REQUESTED', 'CORRECOES_SOLICITADAS',
  'EVIDENCE_PENDING', 'AGUARDANDO_EVIDENCIAS', 'AGUARDANDO_MANIFESTACAO_DO_INTERESSADO',
  'AGUARDANDO_ACEITE', 'CONFERIR', 'HISTORICAL_UNCONFIRMED', 'NOT_RECORDED'
]);

const INFO_TOKENS = new Set([
  'OPEN', 'ABERTO', 'ABERTA', 'EM_ANALISE', 'EM_DELIBERACAO', 'SCHEDULED', 'AGENDADA',
  'AGENDADO', 'VIGENCIA_FUTURA', 'MEMBRO_INGRESSANTE', 'PREVISTO', 'PREVISTA',
  'FUTURE', 'READY_TO_PUBLISH', 'READY_FOR_ENACTMENT', 'PLANNED', 'PLANEJADO',
  'PLANEJADA', 'INVITED', 'ACCEPTED', 'RECEBIDO', 'IN_REVIEW', 'UNDER_REVIEW',
  'RASCUNHO_EM_EDICAO', 'CONDITIONAL', 'HABILITADA_SOB_CONDICOES'
]);

const UNAVAILABLE_TOKENS = new Set([
  'REJECTED', 'INDEFERIDA', 'INDEFERIDO', 'CANCELLED', 'CANCELADA', 'CANCELADO',
  'REVOKED', 'REVOGADA', 'REVOGADO', 'EXPIRED', 'EXPIRADO', 'EXPIRADA', 'FALTA',
  'AUSENTE', 'DESLIGADO', 'DESLIGADA', 'DESLIGAMENTO', 'DECLINED', 'RECUSADO',
  'RECUSADA', 'ERROR', 'BLOCKED', 'INSUFFICIENT_MANIFESTATIONS', 'SUSPENDED_COMPOSITION',
  'REPROVADO', 'REPROVADA'
]);

/** Resolve o tom semântico considerando o domínio e o significado institucional (nunca cegamente). */
export function statusToneFor(value: unknown, domain = 'common'): StatusTone {
  const norm = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  if (!norm) return 'neutral';
  if (domain === 'profile' && norm.includes('INCOMPLETO')) return 'pending';
  if (domain === 'profile' && norm.includes('COMPLETO')) return 'completed';
  if (domain === 'board' && norm === 'SEM_OCUPANTE_INFORMADO') return 'neutral';
  if (domain === 'board' && norm === 'VAGO') return 'pending';
  if (domain === 'norm' && norm.includes('ATUALIZACAO_JA_VIGENTE')) return 'pending';
  if (domain === 'privacy') {
    if (['AUTHORIZED', 'GRANTED', 'VISIBLE', 'OPT_IN', 'ELIGIBLE', 'RESPONDIDA', 'ENCERRADA', 'DEFERIDA', 'ENCERRADO', 'DISPENSADA_FUNDAMENTADA', 'NAO_RELEVANTE'].includes(norm)) return 'completed';
    if (['DECLINED', 'REVOKED', 'INDEFERIDA_FUNDAMENTADA', 'CRITICO', 'RELEVANTE'].includes(norm)) return 'unavailable';
    if (['NOT_RECORDED', 'HISTORICAL_UNCONFIRMED', 'EM_TRIAGEM', 'AGUARDANDO_COMPLEMENTO', 'PARCIALMENTE_DEFERIDA', 'EM_CONTENCAO', 'EM_AVALIACAO', 'ALTO', 'MEDIO', 'COMUNICACAO_ANPD_E_TITULARES'].includes(norm)) return 'pending';
    if (['RECEBIDA', 'EM_ANALISE', 'ENCAMINHADA_FLUXO_EXISTENTE', 'REDIRECIONADA_AUTOGESTAO', 'DETECTADO', 'COMUNICACAO_DECIDIDA', 'ACOMPANHAMENTO', 'COMUNICACAO_INTERNA_DIRETORIA', 'BAIXO'].includes(norm)) return 'info';
    if (['HIDDEN', 'NOT_PROJECTED', 'ESSENTIAL_ONLY', 'NOT_APPLICABLE', 'ARQUIVADA_SEM_IDENTIFICACAO'].includes(norm)) return 'neutral';
  }
  if (COMPLETED_TOKENS.has(norm)) return 'completed';
  if (PENDING_TOKENS.has(norm)) return 'pending';
  if (UNAVAILABLE_TOKENS.has(norm)) return 'unavailable';
  if (INFO_TOKENS.has(norm)) return 'info';
  if (norm.includes('PENDENT') || norm.includes('AJUSTE') || norm.includes('ATRAS') || norm.includes('CONTEST')) return 'pending';
  if (norm.includes('ERRO') || norm.includes('CANCEL') || norm.includes('INDEFER') || norm.includes('REVOG') || norm.includes('REPROV')) return 'unavailable';
  if (norm.includes('APROV') || norm.includes('VIGENT') || norm.includes('ATIV') || norm.includes('CONCLU') || norm.includes('PUBLICAD')) return 'completed';
  return 'neutral';
}

/** Formata data civil (YYYY-MM-DD) ou timestamp/ISO como DD/MM/AAAA em fuso Cuiabá. */
export function formatDatePtBr(value: unknown, emptyLabel = 'Não informada'): string {
  if (value === null || value === undefined || value === '' || value === 0 || value === '0') return emptyLabel;
  const raw = String(value).trim();
  if (/^\d{2}\/\d{2}\/\d{4}/.test(raw)) return raw.slice(0, 10);
  const civil = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (civil) return `${civil[3]}/${civil[2]}/${civil[1]}`;
  const parsed = typeof value === 'number' ? value : (/^\d+$/.test(raw) ? Number(raw) : Date.parse(raw));
  if (!Number.isFinite(parsed) || parsed <= 0) return emptyLabel;
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Cuiaba',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(new Date(parsed));
  } catch {
    return emptyLabel;
  }
}

/** Formata data e hora em pt-BR (Cuiabá) sem exibir timestamps ISO brutos. */
export function formatDateTimePtBr(value: unknown, emptyLabel = 'Não informada'): string {
  if (value === null || value === undefined || value === '' || value === 0 || value === '0') return emptyLabel;
  const raw = String(value).trim();
  if (/^(\d{4})-(\d{2})-(\d{2})$/.test(raw)) return formatDatePtBr(raw, emptyLabel);
  const parsed = typeof value === 'number' ? value : (/^\d+$/.test(raw) ? Number(raw) : Date.parse(raw));
  if (!Number.isFinite(parsed) || parsed <= 0) return emptyLabel;
  try {
    return new Date(parsed).toLocaleString('pt-BR', {
      timeZone: 'America/Cuiaba',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' (Cuiabá)';
  } catch {
    return emptyLabel;
  }
}

/** Formata data civil YYYY-MM-DD em DD/MM/AAAA sem deriva de fuso. */
export function formatCivilDatePt(iso: string | null | undefined): string {
  if (!iso) return 'Não informada';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/**
 * Formata timestamp em horário de Cuiabá.
 * Trata `publishedAt: 0` (ausência determinística de data eletrônica comprovada)
 * sem nunca exibir 31/12/1969 ou 01/01/1970.
 */
export function formatInstitutionalTimestamp(
  ms: number | string | null | undefined,
  emptyLabel = 'Não comprovada eletronicamente'
): string {
  if (ms === null || ms === undefined || ms === '' || ms === 0 || ms === '0') return emptyLabel;
  const parsed = typeof ms === 'number' ? ms : (typeof ms === 'string' && /^\d+$/.test(ms.trim()) ? Number(ms.trim()) : Date.parse(ms));
  if (!Number.isFinite(parsed) || parsed <= 0) return emptyLabel;
  try {
    return new Date(parsed).toLocaleString('pt-BR', {
      timeZone: 'America/Cuiaba',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' (Cuiabá)';
  } catch {
    return emptyLabel;
  }
}
