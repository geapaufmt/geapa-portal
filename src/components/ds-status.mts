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
    REJECTED: 'Indeferido',
    CANCELLED: 'Cancelado',
    EXPIRED: 'Expirado',
    COMPLETED: 'Concluído',
    ARCHIVED: 'Arquivado',
    PUBLISHED: 'Publicado',
    REVOKED: 'Revogado'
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
