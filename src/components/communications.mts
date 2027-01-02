import { confirmAdministrative, esc, formatDateTimePtBr, icon, statusBadge } from './design-system.mjs';
import { queueAccessCatalogFocus } from './access-catalog.mjs';

let pendingDraftFocusId = '';
export function queueCommunicationsDraftFocus(draftId: string): void {
  pendingDraftFocusId = draftId || '';
}

type SemanticToken = { key: string; label: string; group: string; visibility: string };
type ChannelCatalogItem = { ref: string; label: string; visibility: string; status: string };
type ResolvedChannel = { ref: string; label: string; visibility: string; status: string; value: string | null };
type CategoryOption = { key: string; label: string };
type AudienceOption = { key: string; label: string };
type WelcomeRuleContent = { greeting: string; complementaryGuidance: string; template?: string };
type RuleItem = {
  id: string;
  revision: number;
  classification: string;
  nature: string;
  enabled: boolean;
  delayMinutes: number;
  requiredChannels: string[];
  lockedFields: string[];
  content: WelcomeRuleContent | { title: string; body: string; template: string };
  updatedAt: number | null;
};
type CatalogEntry = {
  id: string;
  domain: string;
  label: string;
  classification: string;
  nature: string;
  trigger: string;
  recipientDesc: string;
  confidential: boolean;
  postActivationOnly: boolean;
  rule?: RuleItem;
};
type AnnouncementContent = { title: string; body: string; template: string; channels: string[]; channelRefs?: string[] };
type AnnouncementInput = { category: string; audiences: string[]; content: AnnouncementContent };
type Summary = {
  portalDelivered?: number;
  emailSimulated?: number;
  excluded?: number;
  optOutOrCategory?: number;
  channelDisabled?: number;
  missingEmail?: number;
  ineligibleState?: number;
  totalBatches?: number;
  completedBatches?: number;
  executionMode?: string;
};
type AnnouncementRecord = {
  id: string;
  revision: number;
  state: string;
  input?: AnnouncementInput;
  content?: { title: string; body: string; template: string };
  assignedAdvisorPersonId?: string | null;
  assignedAdvisorName?: string | null;
  assignedGrantId?: string | null;
  returnedRevision?: number | null;
  returnedAt?: number | null;
  communicationDue?: number | null;
  blockReason?: string | null;
  summary?: Summary | null;
  createdAt?: number;
  updatedAt?: number;
};
type SentItem = {
  id: string;
  title: string;
  body: string;
  category: string;
  categoryLabel: string;
  template: string;
  audiences: string[];
  channels: string[];
  state: string;
  at: number;
  summary: Summary | null;
  blockReason: string | null;
};
type DraftDelegateOption = {
  grantId: string;
  advisorPersonId: string;
  advisorName: string;
  expiresAt: number;
};
type DraftDelegatesState = {
  id: string;
  delegatedGrantsEnabled: boolean;
  assignedAdvisorPersonId: string | null;
  assignedAdvisorName: string | null;
  assignedGrantId: string | null;
  eligibleGrants: DraftDelegateOption[];
};
type OpenContext = {
  roles: string[];
  capabilities: { canManage: boolean; canTechRead: boolean; canInstRead: boolean; canDelegatedDraft: boolean };
  categories: CategoryOption[];
  audiences: AudienceOption[];
  templates: string[];
  channelCatalog: ChannelCatalogItem[];
  semanticTokens: SemanticToken[];
  identityProvider: { source: string; revision: number | null; contract: string };
  rulesCatalog: CatalogEntry[];
  mode: string;
  delegatedGrantsEnabled?: boolean;
  controlRevision: number;
  validUntil: number;
};
type PreviewData = {
  portal?: { title: string; body: string } | null;
  email?: { subject: string; html: string } | null;
  identitySource?: string;
  identityRevision?: number | null;
  resolvedChannels?: ResolvedChannel[];
  totals?: {
    candidates: number;
    eligibleAnyChannel: number;
    portalEligible: number;
    emailEligible: number;
    bothChannels: number;
    portalOnly: number;
    emailOnly: number;
    overlapCount: number;
  };
  exclusions?: {
    ineligibleState: number;
    optOutOrCategory: number;
    channelDisabled: number;
    missingEmail: number;
  };
  redundantSelectors?: string[];
  canConfirm?: boolean;
  emptyReason?: string | null;
  digest?: string;
};
type TechDiagnostics = {
  control: {
    schemaVersion: string;
    enabled: boolean;
    mode: string;
    revision: number;
    epoch: number;
    startsAt: number;
    expiresAt: number;
    delegatedGrantsEnabled: boolean;
    governedEvents: string[];
    policyCount: number;
  };
  rosterCount: number;
  rulesCount: number;
  activeGovernableCount: number;
  editableCount: number;
  deliveryMode: string;
  externalEmailSent: boolean;
};
type AuditItem = {
  id: string;
  state: string;
  category: string;
  audiences: string[];
  at: number;
  summary: Summary | null;
  blockReason: string | null;
};
type Host = Window & {
  PortalGeapaNavigation?: { getRotaAtual(): string };
  PortalGeapaApi?: {
    apiGet(route: string, body: object): Promise<{ ok: boolean; data: unknown; message?: string; errorCode?: string }>;
    apiPost(route: string, body: object): Promise<{ ok: boolean; data: unknown; message?: string; errorCode?: string }>;
  };
};

const TEMPLATE_LABELS: Record<string, string> = {
  GEAPA_CLASSICO: 'Clássico',
  GEAPA_COMEMORATIVO: 'Comemorativo',
  GEAPA_OPERACIONAL: 'Operacional'
};
const STATE_LABELS: Record<string, string> = {
  DRAFT: 'Rascunho privado',
  ASSIGNED_TO_ADVISOR: 'Atribuído a assessor',
  RETURNED_FOR_REVIEW: 'Devolvido para revisão',
  SCHEDULED: 'Agendado',
  IN_PROGRESS: 'Em processamento',
  COMPLETED: 'Concluído',
  COMPLETED_NO_RECIPIENTS: 'Concluído sem entregas',
  PARTIALLY_COMPLETED_CANCELLED: 'Parcial (cancelado)',
  PARTIALLY_COMPLETED_BLOCKED: 'Parcial (bloqueado)',
  BLOCKED: 'Bloqueado',
  CANCELLED: 'Cancelado',
  FAILED_ISOLATED: 'Falha isolada'
};
const CLASS_LABELS: Record<string, string> = {
  GOVERNABLE_EDITABLE: 'Governável (edição limitada)',
  GOVERNABLE_PROTECTED: 'Governável (protegido)',
  ACTIVE_IN_DOMAIN_READONLY: 'Ativa no módulo de origem',
  LEGACY_INACTIVE: 'Legado inativo',
  TEST_ONLY: 'Somente ensaio',
  MANUAL_DELIVERY: 'Comunicado manual'
};
const CHANNEL_STATUS_LABELS: Record<string, string> = {
  RESOLVED: 'Disponível no registro oficial',
  PENDING_PROVIDER: 'Aguardando registro institucional',
  UNAVAILABLE: 'Não cadastrado'
};

function stateTone(state: string): 'neutral' | 'info' | 'completed' | 'pending' | 'unavailable' {
  if (state === 'COMPLETED') return 'completed';
  if (['SCHEDULED', 'IN_PROGRESS', 'RETURNED_FOR_REVIEW'].includes(state)) return 'info';
  if (['ASSIGNED_TO_ADVISOR', 'COMPLETED_NO_RECIPIENTS', 'PARTIALLY_COMPLETED_CANCELLED', 'PARTIALLY_COMPLETED_BLOCKED'].includes(state)) return 'pending';
  if (['BLOCKED', 'FAILED_ISOLATED'].includes(state)) return 'unavailable';
  return 'neutral';
}

function fmtDate(n: number | null | undefined): string {
  if (!n || !Number.isFinite(n)) return '—';
  return formatDateTimePtBr(n);
}

function randomId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function renderSummaryLine(summary: Summary | null | undefined): string {
  if (!summary) return '';
  const parts: string[] = [];
  if (typeof summary.portalDelivered === 'number') parts.push(`${summary.portalDelivered} no Portal`);
  if (typeof summary.emailSimulated === 'number') parts.push(`${summary.emailSimulated} simulação(ões) DRY_RUN (sent: false)`);
  if (typeof summary.excluded === 'number' && summary.excluded > 0) parts.push(`${summary.excluded} excluído(s)`);
  if (summary.executionMode) parts.push(`modo ${summary.executionMode}`);
  return parts.join(' · ');
}

export function renderEmailPreviewIframe(container: HTMLElement, html: string): void {
  const safeHtml = html.replace(/<img\b[^>]*src=["']cid:geapa_logo["'][^>]*>/gi, '<div class="geapa-email-logo">GEAPA</div>');
  const frame = document.createElement('iframe');
  frame.className = 'geapa-comm-iframe';
  frame.setAttribute('sandbox', '');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.setAttribute('title', 'Prévia isolada do e-mail simulado');
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;padding:0;background:white;color-scheme:light;}.geapa-email-logo{font-size:18px;font-weight:700;letter-spacing:0.06em;}</style></head><body>${safeHtml}</body></html>`;
  container.replaceChildren(frame);
}

export function mountCommunications(root: HTMLElement, host: Host): () => void {
  let active = true;
  let epoch = 0;
  let busy = false;
  let tab: 'ANNOUNCE' | 'RULES' = 'ANNOUNCE';
  let ctx: OpenContext | null = null;
  let selected: AnnouncementRecord | null = null;
  let composerDraft: { category: string; audiences: string[]; content: AnnouncementContent; when: string } | null = null;
  let welcomeDraft: WelcomeRuleContent | null = null;
  let draftId = randomId();
  let lastPreview: PreviewData | null = null;
  let lastIntentKey = '';
  let operationId = '';
  let myList: AnnouncementRecord[] = [];
  let myNext: string | null = null;
  let assignedList: AnnouncementRecord[] = [];
  let draftDelegates: DraftDelegatesState | null = null;
  let sentAudience = 'ALL_ACTIVE_MEMBERS';
  let sentList: SentItem[] = [];
  let sentNext: string | null = null;
  let techDiag: TechDiagnostics | null = null;
  let auditList: AuditItem[] = [];
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let renewTimer: ReturnType<typeof setTimeout> | undefined;
  let renewing: Promise<void> | undefined;

  const isLive = (stamp: number) => active && stamp === epoch;
  const REVOKED_CODES = new Set([
    'AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED', 'ACCESS_REVOKED', 'PILOT_DISABLED',
    'GRANT_REVOKED', 'GRANT_SUSPENDED', 'GRANT_EXPIRED', 'STALE_AUTHORIZATION', 'AUTH_REFRESH_REQUIRED'
  ]);

  async function api<T>(write: boolean, request: Record<string, unknown>): Promise<T> {
    const method = write ? 'apiPost' : 'apiGet';
    const route = write ? '/admin/comunicacoes/executar' : '/admin/comunicacoes';
    const res = await host.PortalGeapaApi?.[method](route, request);
    if (!res?.ok) throw Object.assign(new Error(res?.message || res?.errorCode || 'Operação indisponível.'), { code: res?.errorCode || '' });
    return res.data as T;
  }

  function setStatus(text: string, tone: 'info' | 'success' | 'warning' | 'danger' = 'info'): void {
    const el = root.querySelector<HTMLElement>('[data-comm-status]');
    if (!el) return;
    el.dataset.tone = tone;
    el.textContent = text;
    el.hidden = !text;
  }

  function readComposerForm(): { category: string; audiences: string[]; content: AnnouncementContent; when: string } | null {
    const form = root.querySelector<HTMLFormElement>('[data-comm-form]');
    if (!form) return null;
    const category = (form.elements.namedItem('category') as HTMLSelectElement | null)?.value || 'ACADEMIC_EVENTS';
    const title = (form.elements.namedItem('title') as HTMLInputElement | null)?.value || '';
    const body = (form.elements.namedItem('body') as HTMLTextAreaElement | null)?.value || '';
    const template = (form.elements.namedItem('template') as HTMLSelectElement | null)?.value || 'GEAPA_CLASSICO';
    const audiences = [...form.querySelectorAll<HTMLInputElement>('input[name="audience"]:checked')].map((el) => el.value);
    const channels = [...form.querySelectorAll<HTMLInputElement>('input[name="channel"]:checked')].map((el) => el.value);
    const channelRefs = [...form.querySelectorAll<HTMLInputElement>('input[name="channelRef"]:checked')].map((el) => el.value);
    const when = (form.elements.namedItem('when') as HTMLInputElement | null)?.value || '';
    return { category, audiences, content: { title, body, template, channels, channelRefs }, when };
  }

  function renderPreviewPanel(preview: PreviewData | null): string {
    if (!preview) {
      return `<aside class="geapa-comm-card" aria-label="Prévia e alcance"><h3>${icon('inbox')} Prévia dupla</h3><p class="geapa-comm-help">Clique em <strong>Atualizar prévia</strong> para conferir a aparência no sininho e no e-mail simulado, além dos totais elegíveis por canal e exclusões agregadas (sem expor preferências individuais).</p></aside>`;
    }
    const totals = preview.totals;
    const excl = preview.exclusions;
    const metricsHtml = totals
      ? `<div class="geapa-comm-metrics">
          <div class="geapa-comm-metric"><span>Elegíveis (total)</span><strong>${totals.eligibleAnyChannel}</strong></div>
          <div class="geapa-comm-metric"><span>Portal (sininho)</span><strong>${totals.portalEligible}</strong></div>
          <div class="geapa-comm-metric"><span>E-mail simulado</span><strong>${totals.emailEligible}</strong></div>
          <div class="geapa-comm-metric"><span>Ambos canais</span><strong>${totals.bothChannels}</strong></div>
          <div class="geapa-comm-metric"><span>Somente Portal</span><strong>${totals.portalOnly}</strong></div>
          <div class="geapa-comm-metric"><span>Somente E-mail</span><strong>${totals.emailOnly}</strong></div>
        </div>
        ${totals.overlapCount > 0 ? `<p class="geapa-comm-help">${icon('info')} ${totals.overlapCount} pessoa(s) estavam em mais de um seletor e serão atendidas uma única vez.</p>` : ''}`
      : '';
    const exclHtml = excl
      ? `<p class="geapa-comm-help">Exclusões agregadas (sigilo individual preservado): opt-out/categoria: <strong>${excl.optOutOrCategory}</strong> · canal desativado: <strong>${excl.channelDisabled}</strong> · sem e-mail válido: <strong>${excl.missingEmail}</strong> · fora do vínculo: <strong>${excl.ineligibleState}</strong>.</p>`
      : '';
    const redHtml = (preview.redundantSelectors || []).map((r) => `<p class="geapa-comm-status" data-tone="warning">${esc(r)}</p>`).join('');
    const emptyHtml = preview.emptyReason ? `<p class="geapa-comm-status" data-tone="warning">${esc(preview.emptyReason)}</p>` : '';
    const bellHtml = preview.portal
      ? `<div class="geapa-comm-bell-preview"><strong>${icon('bell')} ${esc(preview.portal.title)}</strong><p>${esc(preview.portal.body)}</p></div>`
      : '';
    const idNote = preview.identitySource
      ? `<p class="geapa-comm-help">Identidade: ${esc(preview.identitySource)} (rev. ${esc(String(preview.identityRevision ?? '—'))}) · E-mail: <strong>SIMULATED_EMAIL / DRY_RUN / sent: false</strong></p>`
      : '';
    return `<aside class="geapa-comm-card" data-preview-panel aria-label="Prévia e alcance">
      <h3>${icon('inbox')} Prévia dupla</h3>
      ${redHtml}${emptyHtml}${metricsHtml}${exclHtml}${idNote}${bellHtml}
      ${preview.email ? `<div data-email-frame-host></div>` : ''}
    </aside>`;
  }

  function hydratePreviewIframe(): void {
    const hostEl = root.querySelector<HTMLElement>('[data-email-frame-host]');
    if (hostEl && lastPreview?.email?.html) {
      renderEmailPreviewIframe(hostEl, lastPreview.email.html);
    }
  }

  function renderAnnounceTab(c: OpenContext): string {
    const { canManage, canDelegatedDraft, canTechRead, canInstRead } = c.capabilities;
    if (canDelegatedDraft && !canManage && !canTechRead && !canInstRead) {
      const activeDraft = selected || assignedList[0] || null;
      const content = activeDraft?.content || { title: '', body: '', template: 'GEAPA_CLASSICO' };
      const editable = activeDraft?.state === 'ASSIGNED_TO_ADVISOR';
      return `<div class="geapa-comm-layout">
        <section class="geapa-comm-card">
          <h3>${icon('edit')} Rascunho atribuído a você</h3>
          <p class="geapa-comm-help">Você possui delegação restrita para editar e devolver o texto atribuído. Escolha de público, envio, agendamento, cancelamento e regras não estão disponíveis.</p>
          ${assignedList.length === 0 ? '<p class="geapa-comm-help">Nenhum rascunho atribuído no momento.</p>' : `<div class="geapa-comm-list">${assignedList.map((m) => `<div class="geapa-comm-row"><div class="geapa-comm-row-main"><span class="geapa-comm-row-title">${esc(m.content?.title || 'Sem título')}</span><span class="geapa-comm-row-meta">${statusBadge(STATE_LABELS[m.state] || m.state, stateTone(m.state))} · rev. ${m.revision}</span></div><button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-open-assigned="${esc(m.id)}">Abrir</button></div>`).join('')}</div>`}
          ${activeDraft ? `<form class="geapa-comm-form" data-advisor-form>
            <fieldset class="geapa-comm-fieldset" ${editable ? '' : 'disabled'}>
              <legend>${esc(STATE_LABELS[activeDraft.state] || activeDraft.state)} (rev. ${activeDraft.revision})</legend>
              <label class="geapa-comm-field"><span>Título</span><input type="text" name="title" maxlength="120" required value="${esc(content.title)}"></label>
              <label class="geapa-comm-field"><span>Mensagem</span><textarea name="body" maxlength="2000" required>${esc(content.body)}</textarea></label>
              <label class="geapa-comm-field"><span>Modelo visual</span><select name="template">${c.templates.map((t) => `<option value="${esc(t)}"${t === content.template ? ' selected' : ''}>${esc(TEMPLATE_LABELS[t] || t)}</option>`).join('')}</select></label>
            </fieldset>
            ${editable ? `<div class="geapa-comm-actions">
              <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="saveAdvisorDraft">${icon('edit')} Salvar revisão</button>
              <button type="button" class="geapa-comm-btn geapa-comm-btn-primary" data-action="returnAdvisorDraft">${icon('check')} Devolver revisão ao Diretor</button>
            </div>` : '<p class="geapa-comm-help">Este rascunho já foi devolvido para revisão do diretor.</p>'}
          </form>` : ''}
        </section>
      </div>`;
    }

    if (!canManage) {
      const diagHtml = techDiag ? `<section class="geapa-comm-card">
        <h3>${icon('sliders')} Diagnóstico técnico (somente leitura)</h3>
        <div class="geapa-comm-metrics">
          <div class="geapa-comm-metric"><span>Controle</span><strong>${techDiag.control.enabled ? 'Ativo' : 'Fechado'}</strong></div>
          <div class="geapa-comm-metric"><span>Modo</span><strong>${esc(techDiag.deliveryMode)}</strong></div>
          <div class="geapa-comm-metric"><span>E-mail real</span><strong>${techDiag.externalEmailSent ? 'Sim' : 'Não'}</strong></div>
          <div class="geapa-comm-metric"><span>Roster</span><strong>${techDiag.rosterCount}</strong></div>
          <div class="geapa-comm-metric"><span>Políticas</span><strong>${techDiag.control.policyCount}</strong></div>
          <div class="geapa-comm-metric"><span>Chaves no catálogo</span><strong>${techDiag.rulesCount}</strong></div>
        </div>
        <p class="geapa-comm-help">Perfil sem permissão para redigir, acessar rascunhos privados, enviar comunicados ou alterar regras essenciais.</p>
      </section>` : '';
      const auditHtml = `<section class="geapa-comm-card">
        <h3>${icon('history')} Resultados agregados recentes</h3>
        ${auditList.length === 0 ? '<p class="geapa-comm-help">Nenhum comunicado concluído ou agendado encontrado.</p>' : `<div class="geapa-comm-list">${auditList.map((it) => `<div class="geapa-comm-row"><div class="geapa-comm-row-main"><span class="geapa-comm-row-title">${statusBadge(STATE_LABELS[it.state] || it.state, stateTone(it.state))} · ${esc(fmtDate(it.at))}</span><span class="geapa-comm-row-meta">${esc(renderSummaryLine(it.summary) || it.blockReason || '—')}</span></div></div>`).join('')}</div>`}
      </section>`;
      const sentHtml = canInstRead ? renderSentHistorySection(c) : '';
      return `<div class="geapa-comm">${diagHtml}${auditHtml}${sentHtml}</div>`;
    }

    const v = composerDraft || selected?.input;
    const content = v?.content || { title: '', body: '', template: 'GEAPA_CLASSICO', channels: ['PORTAL', 'EMAIL'], channelRefs: [] };
    const whenVal = composerDraft?.when || '';
    const editable = !selected || ['DRAFT', 'RETURNED_FOR_REVIEW', 'BLOCKED'].includes(selected.state);
    const canConfirmAction = Boolean(lastPreview?.digest && lastPreview.canConfirm);

    return `<div class="geapa-comm-layout">
      <form class="geapa-comm-card geapa-comm-form" data-comm-form>
        <div class="geapa-comm-header">
          <h3>${icon('edit')} ${selected ? `${esc(STATE_LABELS[selected.state] || selected.state)} · rev. ${selected.revision}` : 'Novo comunicado'}</h3>
          <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="newDraft">${icon('plus')} Novo</button>
        </div>
        <fieldset class="geapa-comm-fieldset" ${editable ? '' : 'disabled'}>
          <legend>Conteúdo e classificação</legend>
          <label class="geapa-comm-field">
            <span>Categoria facultativa (preferência do membro)</span>
            <select name="category">${c.categories.map((cat) => `<option value="${esc(cat.key)}"${cat.key === (v?.category || 'ACADEMIC_EVENTS') ? ' selected' : ''}>${esc(cat.label)}</option>`).join('')}</select>
            <small>A categoria define quem autorizou receber. “Relacionamento e notícias para egressos” não inclui egressos automaticamente neste ensaio.</small>
          </label>
          <label class="geapa-comm-field">
            <span>Modelo visual</span>
            <select name="template">${c.templates.map((t) => `<option value="${esc(t)}"${t === content.template ? ' selected' : ''}>${esc(TEMPLATE_LABELS[t] || t)}</option>`).join('')}</select>
            <small>O modelo altera apenas a apresentação visual. Nenhum modelo transforma envio facultativo em essencial.</small>
          </label>
          <label class="geapa-comm-field"><span>Título</span><input type="text" name="title" maxlength="120" required value="${esc(content.title)}"></label>
          <label class="geapa-comm-field"><span>Mensagem</span><textarea name="body" maxlength="2000" required>${esc(content.body)}</textarea></label>
          <details class="geapa-comm-details">
            <summary>Variáveis semânticas disponíveis</summary>
            <ul class="geapa-comm-tokens">${c.semanticTokens.map((t) => `<li><code>{{${esc(t.key)}}}</code> — ${esc(t.label)}</li>`).join('')}</ul>
          </details>
        </fieldset>
        <fieldset class="geapa-comm-fieldset" ${editable ? '' : 'disabled'}>
          <legend>Público-alvo (união sem duplicação)</legend>
          <div class="geapa-comm-check-grid">${c.audiences.map((aud) => `<label class="geapa-comm-check"><input type="checkbox" name="audience" value="${esc(aud.key)}"${(v?.audiences || ['ALL_ACTIVE_MEMBERS']).includes(aud.key) ? ' checked' : ''}><span>${esc(aud.label)}</span></label>`).join('')}</div>
          <small>Exclui egressos, desligados, suspensos, contas técnicas e contas sem vínculo elegível.</small>
        </fieldset>
        <fieldset class="geapa-comm-fieldset" ${editable ? '' : 'disabled'}>
          <legend>Canais de entrega e referências institucionais</legend>
          <div class="geapa-comm-check-grid">
            <label class="geapa-comm-check"><input type="checkbox" name="channel" value="PORTAL"${content.channels.includes('PORTAL') ? ' checked' : ''}><span>Portal (sininho)</span></label>
            <label class="geapa-comm-check"><input type="checkbox" name="channel" value="EMAIL"${content.channels.includes('EMAIL') ? ' checked' : ''}><span>E-mail simulado (DRY_RUN)</span></label>
          </div>
          <div class="geapa-comm-check-grid">${c.channelCatalog.map((ch) => `<label class="geapa-comm-check"><input type="checkbox" name="channelRef" value="${esc(ch.ref)}"${(content.channelRefs || []).includes(ch.ref) ? ' checked' : ''}><span>${esc(ch.label)} <small>(${esc(CHANNEL_STATUS_LABELS[ch.status] || ch.status)})</small></span></label>`).join('')}</div>
        </fieldset>
        <fieldset class="geapa-comm-fieldset" ${editable ? '' : 'disabled'}>
          <legend>Agendamento (horário de Cuiabá, UTC−04:00)</legend>
          <label class="geapa-comm-field"><span>Data e hora para disparo agendado</span><input type="datetime-local" name="when" value="${esc(whenVal)}"></label>
        </fieldset>
        <div class="geapa-comm-actions">
          <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="preview" ${editable ? '' : 'disabled'}>${icon('search')} Atualizar prévia</button>
          <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="saveDraft" ${editable ? '' : 'disabled'}>${icon('edit')} Salvar rascunho</button>
          <button type="button" class="geapa-comm-btn geapa-comm-btn-primary" data-action="sendNow" ${editable && canConfirmAction ? '' : 'disabled'}>${icon('checkCircle')} Enviar agora</button>
          <button type="button" class="geapa-comm-btn geapa-comm-btn-primary" data-action="schedule" ${editable && canConfirmAction ? '' : 'disabled'}>${icon('calendar')} Agendar</button>
          ${selected && ['DRAFT', 'ASSIGNED_TO_ADVISOR', 'RETURNED_FOR_REVIEW', 'SCHEDULED', 'IN_PROGRESS', 'BLOCKED'].includes(selected.state) ? `<button type="button" class="geapa-comm-btn geapa-comm-btn-danger" data-action="cancel">${icon('xCircle')} Cancelar</button>` : ''}
        </div>
        ${selected?.summary ? `<p class="geapa-comm-help">${esc(renderSummaryLine(selected.summary))}</p>` : ''}
        ${selected?.communicationDue ? `<p class="geapa-comm-help">Agendado para: <strong>${esc(fmtDate(selected.communicationDue))}</strong> (Cuiabá)</p>` : ''}
        ${selected?.blockReason ? `<p class="geapa-comm-status" data-tone="danger">Bloqueado: ${esc(selected.blockReason)}</p>` : ''}
      </form>
      ${renderPreviewPanel(lastPreview)}
    </div>
    ${selected && ['DRAFT', 'ASSIGNED_TO_ADVISOR', 'RETURNED_FOR_REVIEW'].includes(selected.state) ? renderDirectorDelegationPanel(c, selected) : ''}
    <section class="geapa-comm-card">
      <h3>${icon('folderOpen')} Meus comunicados</h3>
      ${myList.length === 0 ? '<p class="geapa-comm-help">Nenhum comunicado salvo ainda.</p>' : `<div class="geapa-comm-list">${myList.map((m) => `<div class="geapa-comm-row"><div class="geapa-comm-row-main"><span class="geapa-comm-row-title">${esc(m.input?.content.title || m.content?.title || 'Sem título')}</span><span class="geapa-comm-row-meta">${statusBadge(STATE_LABELS[m.state] || m.state, stateTone(m.state))} · rev. ${m.revision}${m.assignedAdvisorName ? ` · Responsável: ${esc(m.assignedAdvisorName)}` : ''}${m.summary ? ` · ${esc(renderSummaryLine(m.summary))}` : ''}</span></div><button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-open-draft="${esc(m.id)}">Abrir</button></div>`).join('')}</div>`}
      ${myNext ? `<div class="geapa-comm-actions"><button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="moreDrafts">Carregar mais</button></div>` : ''}
    </section>
    ${renderSentHistorySection(c)}`;
  }

  function renderDirectorDelegationPanel(c: OpenContext, doc: AnnouncementRecord): string {
    const enabled = c.delegatedGrantsEnabled === true;
    const del = draftDelegates && draftDelegates.id === doc.id ? draftDelegates : null;
    const assignedName = del?.assignedAdvisorName || doc.assignedAdvisorName || null;
    const assignedPid = del?.assignedAdvisorPersonId || doc.assignedAdvisorPersonId || null;
    const eligible = del?.eligibleGrants || [];
    if (!enabled) {
      return `<section class="geapa-comm-card" data-comm-delegation-panel>
        <h3>${icon('users')} Colaboração por assessoria</h3>
        <p class="geapa-comm-help">A delegação de rascunhos está fechada neste ambiente. O fluxo direto do Diretor continua disponível normalmente sem assessor.</p>
      </section>`;
    }
    return `<section class="geapa-comm-card" data-comm-delegation-panel>
      <h3>${icon('users')} Colaboração neste rascunho</h3>
      <p class="geapa-comm-help">Atribuir ou retirar a tarefa altera apenas o responsável pelo texto — <strong>não</strong> concede envio, agendamento, cancelamento nem subdelegação. Para revogar uma permissão, use Perfis e permissões.</p>
      <p class="geapa-comm-help"><strong>Situação da atribuição:</strong> ${assignedName ? esc(`Atribuído a ${assignedName}`) : 'Nenhum assessor atribuído (fluxo direto do Diretor).'}</p>
      ${eligible.length > 0 ? `<div class="geapa-comm-actions">
        <label class="geapa-comm-field">
          <span>Assessor com permissão vigente para este rascunho</span>
          <select name="delegateGrant" data-delegate-select>${eligible.map((g) => `<option value="${esc(g.grantId)}|${esc(g.advisorPersonId)}"${g.grantId === (del?.assignedGrantId || doc.assignedGrantId) ? ' selected' : ''}>${esc(g.advisorName)} (válida até ${esc(fmtDate(g.expiresAt))})</option>`).join('')}</select>
        </label>
        <button type="button" class="geapa-comm-btn geapa-comm-btn-primary" data-action="assignDraft">${icon('check')} Atribuir rascunho ao assessor</button>
      </div>` : `<p class="geapa-comm-help">Nenhum assessor possui permissão ativa especificamente para este rascunho ainda.</p>`}
      <div class="geapa-comm-actions">
        <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="grantDraftPermission">${icon('shield')} Conceder permissão para este rascunho</button>
        ${assignedPid && ['ASSIGNED_TO_ADVISOR', 'RETURNED_FOR_REVIEW'].includes(doc.state) ? `<button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="unassignDraft">${icon('xCircle')} Retirar atribuição da tarefa</button>` : ''}
        ${assignedPid ? `<button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="manageDraftPermissions">${icon('sliders')} Gerenciar ou revogar permissão</button>` : ''}
      </div>
    </section>`;
  }

  function renderSentHistorySection(c: OpenContext): string {
    return `<section class="geapa-comm-card">
      <h3>${icon('history')} Histórico de envios por público</h3>
      <div class="geapa-comm-actions">
        <select data-sent-audience aria-label="Público do histórico">${c.audiences.map((a) => `<option value="${esc(a.key)}"${a.key === sentAudience ? ' selected' : ''}>${esc(a.label)}</option>`).join('')}</select>
        <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="loadSent">${icon('search')} Consultar histórico</button>
      </div>
      ${sentList.length === 0 ? '<p class="geapa-comm-help">Nenhum envio concluído registrado para este público.</p>' : `<div class="geapa-comm-list">${sentList.map((s) => `<details class="geapa-comm-details"><summary>${esc(fmtDate(s.at))} · ${esc(s.title)} — ${statusBadge(STATE_LABELS[s.state] || s.state, stateTone(s.state))}</summary><p class="geapa-comm-help">${esc(s.categoryLabel)} · Modelo: ${esc(TEMPLATE_LABELS[s.template] || s.template)}</p><p>${esc(s.body)}</p><p class="geapa-comm-help">${esc(renderSummaryLine(s.summary) || s.blockReason || '—')}</p></details>`).join('')}</div>`}
      ${sentNext ? `<div class="geapa-comm-actions"><button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="moreSent">Envios anteriores</button></div>` : ''}
    </section>`;
  }

  function renderRulesTab(c: OpenContext): string {
    const welcome = c.rulesCatalog.find((x) => x.id === 'ENROLLMENT_COMPLETED')?.rule;
    const wc = (welcomeDraft || welcome?.content || { greeting: '', complementaryGuidance: '', template: 'GEAPA_COMEMORATIVO' }) as WelcomeRuleContent;
    const groups = [...new Set(c.rulesCatalog.map((i) => i.classification))];
    const editableWelcome = c.capabilities.canManage && Boolean(welcome);

    return `<div class="geapa-comm">
      ${editableWelcome ? `<div class="geapa-comm-layout">
        <form class="geapa-comm-card geapa-comm-form" data-welcome-form>
          <h3>${icon('award')} Boas-vindas ao ingresso confirmado (ENROLLMENT_COMPLETED)</h3>
          <p class="geapa-comm-help">Apenas a saudação e a orientação complementar podem ser editadas. O modelo visual (Comemorativo), ato de ingresso, destinatário, prazo (imediato), canais mínimos (Portal + E-mail simulado) e links oficiais permanecem protegidos e ativos.</p>
          <label class="geapa-comm-field"><span>Saudação</span><input type="text" name="greeting" maxlength="240" required value="${esc(wc.greeting)}"></label>
          <label class="geapa-comm-field"><span>Orientação complementar</span><textarea name="complementaryGuidance" maxlength="800" required>${esc(wc.complementaryGuidance)}</textarea></label>
          <label class="geapa-comm-field"><span>Modelo visual (protegido)</span><input type="text" readonly value="${esc(TEMPLATE_LABELS[wc.template || 'GEAPA_COMEMORATIVO'] || 'Comemorativo')}"></label>
          <div class="geapa-comm-actions">
            <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-action="previewWelcome">${icon('search')} Prévia das boas-vindas</button>
            <button type="button" class="geapa-comm-btn geapa-comm-btn-primary" data-action="saveWelcome">${icon('check')} Salvar boas-vindas (rev. ${welcome!.revision})</button>
          </div>
          <div data-welcome-history></div>
        </form>
        ${renderPreviewPanel(lastPreview)}
      </div>` : ''}
      <section class="geapa-comm-card">
        <h3>${icon('layers')} Catálogo real das 36 chaves de notificação</h3>
        <p class="geapa-comm-help">O catálogo separa regras governáveis, regras ativas no módulo de origem (somente leitura aqui), chaves legadas inativas e ensaios. Nem todas as chaves são editáveis na Central.</p>
        ${groups.map((grp) => {
          const items = c.rulesCatalog.filter((x) => x.classification === grp);
          return `<div class="geapa-comm-catalog-group"><h4>${esc(CLASS_LABELS[grp] || grp)} (${items.length})</h4><div class="geapa-comm-list">${items.map((it) => `<div class="geapa-comm-row"><div class="geapa-comm-row-main"><span class="geapa-comm-row-title">${esc(it.label)} ${it.confidential ? statusBadge('Sigiloso', 'pending') : ''}</span><span class="geapa-comm-row-meta">${esc(it.domain)} · ${esc(it.trigger)} · Destinatário: ${esc(it.recipientDesc)}</span></div>${statusBadge(it.nature, it.nature === 'ESSENCIAL' ? 'info' : 'neutral')}</div>`).join('')}</div></div>`;
        }).join('')}
      </section>
    </div>`;
  }

  function render(): void {
    if (!ctx) return;
    const body = tab === 'ANNOUNCE' ? renderAnnounceTab(ctx) : renderRulesTab(ctx);
    root.innerHTML = `<section class="portal-shell geapa-comm" aria-label="Central de Comunicações">
      <header class="geapa-comm-header">
        <div>
          <h2>${icon('bell')} Comunicações</h2>
          <p class="geapa-comm-subtitle">Redação institucional, agendamento em horário de Cuiabá e gestão controlada das boas-vindas. Todos os e-mails operam em modo de simulação (DRY_RUN, sent: false).</p>
        </div>
        ${statusBadge('Simulação DRY_RUN', 'pending')}
      </header>
      <nav class="geapa-comm-tabs" role="tablist" aria-label="Áreas da Central de Comunicações">
        <button type="button" role="tab" class="geapa-comm-tab" data-tab="ANNOUNCE" aria-selected="${tab === 'ANNOUNCE'}">${icon('fileText')} Comunicados</button>
        <button type="button" role="tab" class="geapa-comm-tab" data-tab="RULES" aria-selected="${tab === 'RULES'}">${icon('sliders')} Comunicações automáticas</button>
      </nav>
      <p class="geapa-comm-status" data-comm-status role="status" aria-live="polite" hidden></p>
      ${body}
    </section>`;
    hydratePreviewIframe();
  }

  function scheduleSessionRenewal(open: OpenContext, stamp: number): void {
    clearTimeout(expiryTimer);
    clearTimeout(renewTimer);
    const rawRemaining = Number.isFinite(open.validUntil) ? open.validUntil - Date.now() : 60000;
    // Server grants up to 60s per OPEN; guard small positive clock skew on client PCs
    // while keeping strict bounded re-check (<= 60s) and immediate fail-closed on revocation.
    const effectiveRemaining = rawRemaining > 5000 ? Math.min(60000, rawRemaining) : 45000;
    const renewDelay = Math.max(5000, effectiveRemaining - Math.min(30000, Math.floor(effectiveRemaining / 2)));
    renewTimer = setTimeout(() => {
      if (isLive(stamp)) void renewSession(stamp);
    }, renewDelay);
    expiryTimer = setTimeout(() => {
      if (!isLive(stamp)) return;
      dispose();
      root.textContent = 'A sessão da Central de Comunicações expirou. Reabra a área.';
    }, effectiveRemaining);
  }

  function renewSession(stamp: number): void {
    if (renewing || !isLive(stamp)) return;
    let task: Promise<void> | undefined;
    task = (async () => {
      try {
        const fresh = await api<OpenContext>(false, { action: 'OPEN' });
        if (!isLive(stamp)) return;
        const capsChanged = !ctx ||
          JSON.stringify(ctx.capabilities) !== JSON.stringify(fresh.capabilities) ||
          ctx.delegatedGrantsEnabled !== fresh.delegatedGrantsEnabled ||
          ctx.mode !== fresh.mode;
        ctx = fresh;
        scheduleSessionRenewal(fresh, stamp);
        // Preserve active composer/form state during silent renewal unless capabilities changed.
        if (capsChanged) render();
      } catch (err) {
        if (!isLive(stamp)) return;
        const code = String((err as { code?: string })?.code || '');
        if (REVOKED_CODES.has(code)) {
          dispose();
          root.textContent = 'O acesso à Central de Comunicações foi encerrado ou revogado.';
        } else {
          clearTimeout(renewTimer);
          renewTimer = setTimeout(() => {
            if (isLive(stamp)) void renewSession(stamp);
          }, 10000);
        }
      } finally {
        if (renewing === task) renewing = undefined;
      }
    })();
    renewing = task;
  }

  async function refreshAll(stamp: number): Promise<void> {
    const open = await api<OpenContext>(false, { action: 'OPEN' });
    if (!isLive(stamp)) return;
    ctx = open;
    scheduleSessionRenewal(open, stamp);

    if (open.capabilities.canManage) {
      const list = await api<{ items: AnnouncementRecord[]; next: string | null }>(false, { action: 'LIST', cursor: null });
      if (!isLive(stamp)) return;
      myList = list.items;
      myNext = list.next;
      if (!selected && pendingDraftFocusId) {
        const focusId = pendingDraftFocusId;
        pendingDraftFocusId = '';
        const found = myList.find((x) => x.id === focusId);
        if (found) selected = found;
        else {
          try {
            selected = await api<AnnouncementRecord>(false, { action: 'GET_ANNOUNCEMENT', id: focusId });
          } catch { /* ignore */ }
        }
        if (!isLive(stamp)) return;
      }
      if (selected) {
        const hit = myList.find((x) => x.id === selected!.id);
        if (hit) selected = hit;
        else {
          const hist = await api<{ items: AnnouncementRecord[] }>(false, { action: 'HISTORY', kind: 'ANNOUNCEMENT', id: selected.id, before: 0 });
          if (!isLive(stamp)) return;
          if (hist.items[0]) selected = hist.items[0];
        }
      }
      if (selected && open.delegatedGrantsEnabled && ['DRAFT', 'ASSIGNED_TO_ADVISOR', 'RETURNED_FOR_REVIEW'].includes(selected.state)) {
        try {
          draftDelegates = await api<DraftDelegatesState>(false, { action: 'DRAFT_DELEGATES', id: selected.id });
        } catch { draftDelegates = null; }
        if (!isLive(stamp)) return;
      } else {
        draftDelegates = null;
      }
      const sent = await api<{ items: SentItem[]; next: string | null }>(false, { action: 'SENT', audience: sentAudience, cursor: null });
      if (!isLive(stamp)) return;
      sentList = sent.items;
      sentNext = sent.next;
    } else if (open.capabilities.canDelegatedDraft) {
      const assigned = await api<{ items: AnnouncementRecord[] }>(false, { action: 'LIST_ASSIGNED', cursor: null });
      if (!isLive(stamp)) return;
      assignedList = assigned.items;
      if (selected) selected = assignedList.find((x) => x.id === selected!.id) || null;
    } else {
      if (open.capabilities.canTechRead || open.capabilities.canInstRead) {
        techDiag = await api<TechDiagnostics>(false, { action: 'TECH_DIAGNOSTICS' });
        if (!isLive(stamp)) return;
        const aud = await api<{ items: AuditItem[] }>(false, { action: 'AUDIT_AGGREGATE', cursor: null });
        if (!isLive(stamp)) return;
        auditList = aud.items;
      }
      if (open.capabilities.canInstRead) {
        const sent = await api<{ items: SentItem[]; next: string | null }>(false, { action: 'SENT', audience: sentAudience, cursor: null });
        if (!isLive(stamp)) return;
        sentList = sent.items;
        sentNext = sent.next;
      }
    }
    if (isLive(stamp)) render();
  }

  function nextOpId(payload: Record<string, unknown>): string {
    const key = JSON.stringify(payload);
    if (lastIntentKey !== key) {
      lastIntentKey = key;
      operationId = randomId();
    }
    return operationId;
  }

  async function handleAction(action: string, stamp: number): Promise<void> {
    if (!ctx) return;
    if (action === 'newDraft') {
      selected = null;
      draftDelegates = null;
      composerDraft = null;
      draftId = randomId();
      lastPreview = null;
      render();
      return;
    }
    if (action === 'grantDraftPermission' && selected) {
      queueCommunicationsDraftFocus(selected.id);
      queueAccessCatalogFocus({
        tab: 'individuais',
        areaScopeKey: 'COMUNICACAO',
        capability: 'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED',
        mode: 'DOCUMENT',
        resourcePath: 'communicationAnnouncements/' + selected.id,
        returnHash: '/admin/comunicacoes',
        returnLabel: 'Voltar para Comunicações'
      });
      location.hash = '/admin/pessoas/perfis-permissoes';
      return;
    }
    if (action === 'manageDraftPermissions' && selected) {
      const pid = draftDelegates?.assignedAdvisorPersonId || selected.assignedAdvisorPersonId || '';
      queueCommunicationsDraftFocus(selected.id);
      queueAccessCatalogFocus({
        tab: 'individuais',
        ...(pid ? { personId: pid } : {}),
        areaScopeKey: 'COMUNICACAO',
        capability: 'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED',
        mode: 'DOCUMENT',
        resourcePath: 'communicationAnnouncements/' + selected.id,
        returnHash: '/admin/comunicacoes',
        returnLabel: 'Voltar para Comunicações'
      });
      location.hash = '/admin/pessoas/perfis-permissoes';
      return;
    }
    if (action === 'assignDraft' && selected) {
      const sel = root.querySelector<HTMLSelectElement>('[data-delegate-select]');
      const [grantId, advisorPersonId] = (sel?.value || '').split('|');
      if (!grantId || !advisorPersonId) {
        setStatus('Selecione um assessor com permissão ativa para este rascunho.', 'warning');
        return;
      }
      const q = { action: 'ASSIGN_DRAFT', id: selected.id, expectedRevision: selected.revision, advisorPersonId, grantId };
      await api(true, { ...q, operationId: nextOpId(q) });
      if (!isLive(stamp)) return;
      await refreshAll(stamp);
      setStatus('Rascunho atribuído ao assessor selecionado.', 'success');
      return;
    }
    if (action === 'unassignDraft' && selected) {
      const q = { action: 'UNASSIGN_DRAFT', id: selected.id, expectedRevision: selected.revision };
      await api(true, { ...q, operationId: nextOpId(q) });
      if (!isLive(stamp)) return;
      await refreshAll(stamp);
      setStatus('Atribuição da tarefa retirada. A permissão individual só é removida em Perfis e permissões.', 'success');
      return;
    }
    if (action === 'moreDrafts' && myNext) {
      const res = await api<{ items: AnnouncementRecord[]; next: string | null }>(false, { action: 'LIST', cursor: myNext });
      if (!isLive(stamp)) return;
      myList = [...myList, ...res.items];
      myNext = res.next;
      render();
      return;
    }
    if (action === 'loadSent' || action === 'moreSent') {
      const sel = root.querySelector<HTMLSelectElement>('[data-sent-audience]');
      if (sel) sentAudience = sel.value;
      const res = await api<{ items: SentItem[]; next: string | null }>(false, {
        action: 'SENT',
        audience: sentAudience,
        cursor: action === 'moreSent' ? sentNext : null
      });
      if (!isLive(stamp)) return;
      sentList = action === 'moreSent' ? [...sentList, ...res.items] : res.items;
      sentNext = res.next;
      render();
      return;
    }
    if (action === 'preview' || action === 'saveDraft' || action === 'sendNow' || action === 'schedule') {
      const vals = readComposerForm();
      if (!vals) return;
      const input = { category: vals.category, audiences: vals.audiences, content: vals.content };
      if (action === 'preview') {
        composerDraft = vals;
        lastPreview = await api<PreviewData>(false, { action: 'PREVIEW', input });
        if (!isLive(stamp)) return;
        render();
        setStatus(lastPreview.canConfirm ? 'Prévia atualizada. Confira os totais antes de confirmar.' : (lastPreview.emptyReason || 'Sem destinatários elegíveis.'), lastPreview.canConfirm ? 'info' : 'warning');
        return;
      }
      const id = selected?.id || draftId;
      const expectedRevision = selected?.revision || 0;
      if (action === 'saveDraft') {
        const q = { action: 'SAVE', id, expectedRevision, input };
        const res = await api<{ id: string; revision: number; state: string }>(true, { ...q, operationId: nextOpId(q) });
        if (!isLive(stamp)) return;
        selected = { id: res.id, revision: res.revision, state: res.state, input };
        composerDraft = null;
        await refreshAll(stamp);
        setStatus('Rascunho salvo com segurança.', 'success');
        return;
      }
      const freshPreview = await api<PreviewData>(false, { action: 'PREVIEW', input });
      if (!isLive(stamp)) return;
      lastPreview = freshPreview;
      if (!freshPreview.canConfirm || !freshPreview.digest) {
        render();
        setStatus(freshPreview.emptyReason || 'Nenhum destinatário elegível.', 'warning');
        return;
      }
      let scheduledFor = 0;
      if (action === 'schedule') {
        if (!vals.when) { setStatus('Informe a data e hora em Cuiabá para agendar.', 'warning'); return; }
        scheduledFor = Date.parse(vals.when + '-04:00');
        if (!Number.isFinite(scheduledFor) || scheduledFor <= Date.now()) {
          setStatus('Escolha uma data e hora futura no fuso de Cuiabá.', 'warning');
          return;
        }
      }
      const t = freshPreview.totals!;
      const confirmed = await confirmWithDialog({
        parent: root,
        title: action === 'schedule' ? 'Confirmar agendamento' : 'Confirmar envio agora',
        message: `${action === 'schedule' ? 'Agendar' : 'Enviar'} "${vals.content.title}"${action === 'schedule' ? ` para ${fmtDate(scheduledFor)} (Cuiabá)` : ''} para ${t.eligibleAnyChannel} destinatário(s) (${t.portalEligible} no Portal, ${t.emailEligible} por e-mail simulado DRY_RUN / sent: false)?`,
        confirmLabel: action === 'schedule' ? 'Confirmar agendamento' : 'Confirmar envio'
      });
      if (!confirmed || !isLive(stamp)) return;
      const q: Record<string, unknown> = action === 'schedule'
        ? { action: 'SCHEDULE', id, expectedRevision, input, digest: freshPreview.digest, scheduledFor }
        : { action: 'SEND', id, expectedRevision, input, digest: freshPreview.digest };
      const res = await api<{ id: string; revision: number; state: string }>(true, { ...q, operationId: nextOpId(q) });
      if (!isLive(stamp)) return;
      selected = { id: res.id, revision: res.revision, state: res.state, input };
      composerDraft = null;
      lastPreview = null;
      await refreshAll(stamp);
      setStatus(action === 'schedule' ? 'Comunicado agendado.' : 'Comunicado processado em modo DRY_RUN.', 'success');
      return;
    }
    if (action === 'cancel' && selected) {
      const ok = await confirmWithDialog({
        parent: root,
        title: 'Cancelar comunicado',
        message: 'Confirmar o cancelamento deste comunicado? Entregas já concluídas em lotes anteriores serão preservadas.',
        confirmLabel: 'Confirmar cancelamento'
      });
      if (!ok || !isLive(stamp)) return;
      const q = { action: 'CANCEL', id: selected.id, expectedRevision: selected.revision };
      await api(true, { ...q, operationId: nextOpId(q) });
      if (!isLive(stamp)) return;
      lastPreview = null;
      await refreshAll(stamp);
      setStatus('Comunicado cancelado.', 'success');
      return;
    }
    if (action === 'saveAdvisorDraft' || action === 'returnAdvisorDraft') {
      const active = selected || assignedList[0];
      if (!active) return;
      const form = root.querySelector<HTMLFormElement>('[data-advisor-form]');
      if (!form) return;
      if (action === 'saveAdvisorDraft') {
        const input = {
          title: (form.elements.namedItem('title') as HTMLInputElement).value,
          body: (form.elements.namedItem('body') as HTMLTextAreaElement).value,
          template: (form.elements.namedItem('template') as HTMLSelectElement).value
        };
        const q = { action: 'EDIT_ASSIGNED_DRAFT', id: active.id, expectedRevision: active.revision, input };
        await api(true, { ...q, operationId: nextOpId(q) });
        if (!isLive(stamp)) return;
        await refreshAll(stamp);
        setStatus('Revisão do rascunho atribuído salva.', 'success');
      } else {
        const input = {
          title: (form.elements.namedItem('title') as HTMLInputElement).value,
          body: (form.elements.namedItem('body') as HTMLTextAreaElement).value,
          template: (form.elements.namedItem('template') as HTMLSelectElement).value
        };
        const orig = active.content || active.input?.content;
        const isDirty =
          input.title !== (orig?.title ?? '') ||
          input.body !== (orig?.body ?? '') ||
          input.template !== (orig?.template ?? '');
        let expectedRevision = active.revision;
        if (isDirty) {
          const saveQ = { action: 'EDIT_ASSIGNED_DRAFT', id: active.id, expectedRevision, input };
          const saved = await api<{ revision: number }>(true, { ...saveQ, operationId: nextOpId(saveQ) });
          if (!isLive(stamp)) return;
          expectedRevision = saved.revision;
        }
        const q = { action: 'RETURN_ASSIGNED_DRAFT', id: active.id, expectedRevision };
        await api(true, { ...q, operationId: nextOpId(q) });
        if (!isLive(stamp)) return;
        await refreshAll(stamp);
        setStatus(isDirty ? 'Alterações salvas e texto devolvido para revisão do diretor.' : 'Texto devolvido para revisão do diretor.', 'success');
      }
      return;
    }
    if (action === 'previewWelcome' || action === 'saveWelcome') {
      const form = root.querySelector<HTMLFormElement>('[data-welcome-form]');
      const rule = ctx.rulesCatalog.find((x) => x.id === 'ENROLLMENT_COMPLETED')?.rule;
      if (!form || !rule) return;
      const input = {
        greeting: (form.elements.namedItem('greeting') as HTMLInputElement).value,
        complementaryGuidance: (form.elements.namedItem('complementaryGuidance') as HTMLTextAreaElement).value
      };
      if (action === 'previewWelcome') {
        welcomeDraft = input;
        lastPreview = await api<PreviewData>(false, { action: 'RULE_PREVIEW', id: 'ENROLLMENT_COMPLETED', input });
        if (!isLive(stamp)) return;
        render();
        setStatus('Prévia das boas-vindas atualizada.', 'info');
      } else {
        const q = { action: 'SAVE_RULE', id: 'ENROLLMENT_COMPLETED', expectedRevision: rule.revision, input };
        await api(true, { ...q, operationId: nextOpId(q) });
        if (!isLive(stamp)) return;
        welcomeDraft = null;
        await refreshAll(stamp);
        setStatus('Texto complementar de boas-vindas salvo.', 'success');
      }
    }
  }

  async function confirmWithDialog(opts: Parameters<typeof confirmAdministrative>[0]): Promise<boolean> {
    // ds-dialogs rejects confirmation clicks while parent has aria-busy="true".
    // Keep the local `busy` boolean true to prevent duplicate action clicks.
    root.removeAttribute('aria-busy');
    try {
      return await confirmAdministrative(opts);
    } finally {
      if (busy) root.setAttribute('aria-busy', 'true');
    }
  }

  async function onClick(e: Event): Promise<void> {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!btn || busy) return;
    if (btn.dataset.tab === 'ANNOUNCE' || btn.dataset.tab === 'RULES') {
      tab = btn.dataset.tab;
      lastPreview = null;
      render();
      return;
    }
    if (btn.dataset.openDraft) {
      selected = myList.find((x) => x.id === btn.dataset.openDraft) || null;
      draftDelegates = null;
      composerDraft = null;
      lastPreview = null;
      render();
      if (selected && ctx?.delegatedGrantsEnabled && ['DRAFT', 'ASSIGNED_TO_ADVISOR', 'RETURNED_FOR_REVIEW'].includes(selected.state)) {
        const stamp = epoch;
        const targetId = selected.id;
        void api<DraftDelegatesState>(false, { action: 'DRAFT_DELEGATES', id: targetId })
          .then((res) => { if (isLive(stamp) && selected?.id === targetId) { draftDelegates = res; render(); } })
          .catch(() => {});
      }
      return;
    }
    if (btn.dataset.openAssigned) {
      selected = assignedList.find((x) => x.id === btn.dataset.openAssigned) || null;
      render();
      return;
    }
    const action = btn.dataset.action;
    if (!action) return;
    const stamp = epoch;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    try {
      await handleAction(action, stamp);
    } catch (err) {
      if (isLive(stamp)) setStatus(err instanceof Error ? err.message : 'Operação indisponível.', 'danger');
    } finally {
      busy = false;
      root.removeAttribute('aria-busy');
    }
  }

  function onInput(e: Event): void {
    const t = e.target as HTMLElement | null;
    if (t?.closest('[data-comm-form]')) {
      composerDraft = readComposerForm();
      if (lastPreview) {
        lastPreview = null;
        const sendBtn = root.querySelector<HTMLButtonElement>('[data-action="sendNow"]');
        const schedBtn = root.querySelector<HTMLButtonElement>('[data-action="schedule"]');
        if (sendBtn) sendBtn.disabled = true;
        if (schedBtn) schedBtn.disabled = true;
      }
    } else if (t?.closest('[data-welcome-form]')) {
      const form = root.querySelector<HTMLFormElement>('[data-welcome-form]');
      if (form) {
        welcomeDraft = {
          greeting: (form.elements.namedItem('greeting') as HTMLInputElement | null)?.value || '',
          complementaryGuidance: (form.elements.namedItem('complementaryGuidance') as HTMLTextAreaElement | null)?.value || ''
        };
      }
    }
  }

  function onSubmit(e: Event): void { e.preventDefault(); }

  function dispose(): void {
    active = false;
    epoch++;
    clearTimeout(expiryTimer);
    clearTimeout(renewTimer);
    renewing = undefined;
    ctx = null;
    selected = null;
    myList = [];
    assignedList = [];
    draftDelegates = null;
    sentList = [];
    techDiag = null;
    auditList = [];
    lastPreview = null;
    root.removeEventListener('click', onClick);
    root.removeEventListener('input', onInput);
    root.removeEventListener('submit', onSubmit);
    root.replaceChildren();
  }

  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('submit', onSubmit);
  root.textContent = 'Carregando Central de Comunicações…';
  void refreshAll(epoch).catch((err) => {
    if (active) root.textContent = err instanceof Error ? err.message : 'Acesso indisponível.';
  });
  return dispose;
}

if (typeof document !== 'undefined') {
  let close: (() => void) | undefined;
  const navigate = () => {
    close?.();
    close = undefined;
    const host = window as Host;
    const root = document.getElementById('placeholder-content');
    if (root && host.PortalGeapaNavigation?.getRotaAtual() === 'admin-comunicacoes') {
      const panel = document.createElement('div');
      root.replaceChildren(panel);
      const leave = mountCommunications(panel, host);
      close = () => { leave(); panel.remove(); };
    }
  };
  document.addEventListener('portal:navigationchange', navigate);
  for (const ev of ['portal:act-session-cleared', 'portal:act-session-suspended']) {
    document.addEventListener(ev, () => { close?.(); close = undefined; });
  }
  for (const ev of ['portal:members-session-ready', 'portal:act-context-ready']) {
    document.addEventListener(ev, () => { if (!close) navigate(); });
  }
  navigate();
}
