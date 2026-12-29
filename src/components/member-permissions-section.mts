import {
  callout,
  detailSection,
  emptyState,
  esc,
  formatDatePtBr,
  formatDateTimePtBr,
  icon,
  statusBadge,
  techDetails
} from './design-system.mjs';
import {
  GRANT_KIND_LABELS,
  REQUEST_STATUS_LABELS,
  SCOPE_MODE_LABELS,
  humanArea,
  humanCapability,
  humanErrorMessage,
  resolvePermissionsClientFromHost,
  type EligibleCapability,
  type PermissionGrantSummary,
  type PermissionRequestSummary,
  type PermissionsClientPort,
  type PermissionsPreviewResult,
  type PermissionsReadQueue,
  type PermissionsReadSelf,
  type PreregDraftSummary,
  type PresidencyTaskSummary
} from './permissions-client.mjs';
import { personLabel } from './people-directory.mjs';

let cacheGen = 0;
let cachedSelf: { sessionKey: string; data: PermissionsReadSelf; fetchedAt: number } | null = null;

export function clearMemberPermissionsCache(): void {
  cacheGen += 1;
  cachedSelf = null;
}

function requestStatusTone(status: string): 'pending' | 'completed' | 'unavailable' | 'neutral' {
  if (status === 'PENDING') return 'pending';
  if (status === 'APPROVED') return 'completed';
  if (status === 'REJECTED') return 'unavailable';
  return 'neutral';
}

function renderGrantCard(g: PermissionGrantSummary): string {
  const statusText = !g.active || g.revokedAt !== null
    ? 'Revogada'
    : g.suspended
      ? 'Suspensa'
      : g.effectiveAuthorized
        ? 'Ativa'
        : 'Inativa';
  const tone = !g.active || g.revokedAt !== null
    ? 'unavailable'
    : g.suspended
      ? 'pending'
      : g.effectiveAuthorized
        ? 'completed'
        : 'neutral';
  const caps = g.capabilities.map((c) => `<li>${esc(humanCapability(c))}</li>`).join('');
  const scopeLabel = SCOPE_MODE_LABELS[g.grantScopeMode] || 'Por prazo determinado';
  const validity = g.effectiveExpiresAt
    ? formatDatePtBr(g.effectiveExpiresAt, 'Não informada')
    : formatDatePtBr(g.expiresAt, 'Não informada');
  const flags = [
    g.singleUse ? (g.singleUseConsumedAt ? 'Uso único (utilizada)' : 'Uso único (disponível)') : '',
    g.sourceGrantId ? 'Derivada de concessão superior' : ''
  ].filter(Boolean);
  return `<article class="geapa-record" data-self-grant="${esc(g.id)}">
    <div class="geapa-record-head">
      <h4>${esc(GRANT_KIND_LABELS[g.origin] || GRANT_KIND_LABELS[g.grantKind] || 'Permissão individual')}</h4>
      ${statusBadge(statusText, tone)}
    </div>
    <ul class="geapa-doc-list">${caps}</ul>
    <p class="geapa-detail-note">${esc(scopeLabel)} · Validade: ${esc(validity)}${flags.length ? ' · ' + esc(flags.join(' · ')) : ''}</p>
    ${g.revokedReason ? `<p class="geapa-detail-note">Motivo do encerramento: ${esc(g.revokedReason)}</p>` : ''}
    ${techDetails('Referência técnica interna', [['Registro interno', g.id], ['Revisão', String(g.revision)]])}
  </article>`;
}

const cuiabaDateIso = (offsetDays = 0, baseMs = Date.now()): string =>
  new Date(baseMs - 4 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);

function formatRequesterLabel(req: PermissionRequestSummary): string {
  const name = req.requesterDisplayName || 'Membro solicitante';
  const code = req.requesterInstitutionalCode ? ` · ${req.requesterInstitutionalCode}` : '';
  return `${name}${code} (${personLabel(req.requesterRoleKey)})`;
}

function renderRequestCard(req: PermissionRequestSummary, mode: 'self' | 'queue'): string {
  const statusLabel = REQUEST_STATUS_LABELS[req.status] || req.status;
  const tone = requestStatusTone(req.status);
  const caps = req.capabilities.map((c) => esc(humanCapability(c))).join('; ');
  const resList = req.resourceLabels?.length ? req.resourceLabels : (req.targets?.allowedResources || []);
  const resources = resList.length
    ? `<p class="geapa-detail-note">Objeto solicitado: ${resList.map((r) => esc(r)).join(', ')}</p>`
    : '';
  const maxDateIso = cuiabaDateIso(0, req.requestedExpiresAt);
  const availResources = req.targets?.allowedResources || [];
  const availActions = req.allowedActions || [];

  const actions = mode === 'self' && req.status === 'PENDING'
    ? `<details class="geapa-perm-disclosure">
        <summary class="secondary-button compact-button geapa-perm-btn" data-perm-cancel-toggle="${esc(req.requestId)}">${icon('xCircle', 16)}<span>Cancelar solicitação</span></summary>
        <form class="geapa-perm-form" data-perm-cancel-form>
          <input type="hidden" name="requestId" value="${esc(req.requestId)}">
          <input type="hidden" name="expectedRevision" value="${req.revision}">
          <div class="geapa-perm-field geapa-perm-field--wide">
            <label for="cancel-reason-${esc(req.requestId)}">Motivo do cancelamento</label>
            <input id="cancel-reason-${esc(req.requestId)}" name="reason" type="text" minlength="5" maxlength="300" placeholder="Ex.: atividade já concluída" required>
          </div>
          <div class="geapa-perm-actions">
            <button type="submit" class="secondary-button compact-button geapa-perm-btn" data-perm-cancel-req="${esc(req.requestId)}">Confirmar prévia de cancelamento</button>
          </div>
        </form>
      </details>`
    : mode === 'queue' && req.status === 'PENDING'
      ? `<details class="geapa-perm-disclosure">
          <summary class="primary-button compact-button geapa-perm-btn" data-perm-queue-decide-toggle="${esc(req.requestId)}">${icon('checkCircle', 16)}<span>Analisar e decidir</span></summary>
          <form class="geapa-perm-form" data-perm-decide-form>
            <input type="hidden" name="requestId" value="${esc(req.requestId)}">
            <input type="hidden" name="expectedRevision" value="${req.revision}">
            <input type="hidden" name="requestedExpiresAt" value="${req.requestedExpiresAt}">
            <div class="geapa-perm-field">
              <label for="dec-mode-${esc(req.requestId)}">Decisão</label>
              <select id="dec-mode-${esc(req.requestId)}" name="decisionMode" data-perm-decision-mode required>
                <option value="APPROVE_FULL">Aprovar integralmente</option>
                <option value="APPROVE_NARROW">Aprovar com redução (prazo / recursos / ações)</option>
                <option value="REJECT">Recusar com motivo</option>
              </select>
            </div>
            <div class="geapa-perm-field">
              <label for="dec-exp-${esc(req.requestId)}">Prazo aprovado (até ${esc(formatDatePtBr(req.requestedExpiresAt, ''))})</label>
              <input id="dec-exp-${esc(req.requestId)}" name="approvedExpiresDate" type="date" value="${esc(maxDateIso)}" max="${esc(maxDateIso)}">
            </div>
            <div class="geapa-perm-field">
              <label for="dec-actref-${esc(req.requestId)}">Referência a ato institucional (opcional)</label>
              <input id="dec-actref-${esc(req.requestId)}" name="approvalRef" type="text" placeholder="Ex.: ATA_050_2026 (diferente do ID interno)">
            </div>
            ${availResources.length > 0 ? `<div class="geapa-perm-field geapa-perm-field--wide"><span class="geapa-detail-note">Recursos autorizados (desmarque para reduzir):</span><div class="geapa-perm-checks">${availResources.map((r, i) => `<label><input type="checkbox" name="allowedResource" value="${esc(r)}" checked> ${esc(req.resourceLabels?.[i] || r)}</label>`).join('')}</div></div>` : ''}
            ${availActions.length > 0 ? `<div class="geapa-perm-field geapa-perm-field--wide"><span class="geapa-detail-note">Ações autorizadas (desmarque para reduzir):</span><div class="geapa-perm-checks">${availActions.map((act) => `<label><input type="checkbox" name="allowedAction" value="${esc(act)}" checked> ${esc(act)}</label>`).join('')}</div></div>` : ''}
            <div class="geapa-perm-field geapa-perm-field--wide">
              <label for="dec-reason-${esc(req.requestId)}">Motivo / justificativa da decisão</label>
              <textarea id="dec-reason-${esc(req.requestId)}" name="decisionReason" rows="2" minlength="10" maxlength="500" placeholder="Registre a fundamentação real desta decisão (mínimo 10 caracteres)." required></textarea>
            </div>
            <div class="geapa-perm-actions geapa-perm-field--wide">
              <button type="submit" class="primary-button compact-button geapa-perm-btn" data-perm-queue-preview="${esc(req.requestId)}">${icon('shield', 16)}<span>Gerar prévia da decisão</span></button>
            </div>
          </form>
        </details>`
      : '';

  return `<article class="geapa-record" data-perm-request="${esc(req.requestId)}" data-perm-request-status="${esc(req.status)}">
    <div class="geapa-record-head">
      <h4>${caps}</h4>
      ${statusBadge(statusLabel, tone)}
    </div>
    <p>${esc(req.justification)}</p>
    <p class="geapa-detail-note">
      Área responsável: ${esc(humanArea(req.targetAreaScopeKey))} ·
      Solicitada em ${esc(formatDateTimePtBr(req.createdAt, 'Não informado'))} ·
      Prazo solicitado: ${esc(formatDatePtBr(req.requestedExpiresAt, 'Não informado'))}
    </p>
    ${mode === 'queue' ? `<p class="geapa-detail-note">Solicitante: <strong>${esc(formatRequesterLabel(req))}</strong></p>` : ''}
    ${resources}
    ${req.decisionReason ? `<p class="geapa-detail-note">Decisão (${esc(formatDateTimePtBr(req.decidedAt, 'Data não registrada'))}): ${esc(req.decisionReason)}</p>` : ''}
    ${req.resultingGrantId ? techDetails('Registro interno gerado', [['Concessão interna', req.resultingGrantId]]) : ''}
    ${actions}
  </article>`;
}

function renderEligibleResourceOptions(item: EligibleCapability): string {
  const list = item.eligibleResources || [];
  if (!list.length) {
    return '<option value="">Nenhum recurso elegível disponível no momento</option>';
  }
  return list
    .map((r) => {
      const dt = r.date ? ` (${formatDatePtBr(r.date, '')})` : '';
      return `<option value="${esc(r.resource)}">${esc(r.title)}${esc(dt)}</option>`;
    })
    .join('');
}

function renderRequestForm(eligible: EligibleCapability[]): string {
  if (!eligible.length) return '';
  const options = eligible
    .map((item, idx) => `<option value="${idx}">${esc(humanCapability(item.capability))} (${esc(humanArea(item.areaScopeKey))})</option>`)
    .join('');
  const defaultItem = eligible[0]!;
  const defaultResources = defaultItem.eligibleResources || [];
  const missingRequiredResource = defaultItem.requiresExplicitResource && defaultResources.length === 0;
  const defaultDate = cuiabaDateIso(7);
  return `<form class="geapa-perm-form" data-perm-request-form>
    <div class="geapa-perm-field">
      <label for="perm-req-cap">Operação solicitada</label>
      <select id="perm-req-cap" name="capabilityIndex" required>${options}</select>
    </div>
    <div class="geapa-perm-field" data-perm-resource-wrap${defaultItem.requiresExplicitResource ? '' : ' hidden'}>
      <label for="perm-req-resource">Objeto institucional autorizado</label>
      <select id="perm-req-resource" name="resource" ${defaultItem.requiresExplicitResource ? 'required' : ''} ${missingRequiredResource ? 'disabled' : ''}>${renderEligibleResourceOptions(defaultItem)}</select>
      <p class="geapa-detail-note" data-perm-resource-empty${missingRequiredResource ? '' : ' hidden'}>Não há recurso aberto elegível para esta operação no momento. Solicite ao responsável a criação ou abertura do item.</p>
    </div>
    <div class="geapa-perm-field">
      <label for="perm-req-expires">Prazo solicitado</label>
      <input id="perm-req-expires" name="expiresDate" type="date" value="${esc(defaultDate)}" required>
    </div>
    <div class="geapa-perm-field geapa-perm-field--wide">
      <label for="perm-req-justification">Finalidade institucional</label>
      <textarea id="perm-req-justification" name="justification" rows="3" minlength="10" maxlength="500" placeholder="Descreva a finalidade e o período necessário (mínimo 10 caracteres)." required></textarea>
    </div>
    <div class="geapa-perm-actions geapa-perm-field--wide">
      <button type="submit" class="primary-button compact-button geapa-perm-btn" data-perm-request-preview${missingRequiredResource ? ' disabled' : ''}>
        ${icon('plus', 16)}<span>Revisar solicitação</span>
      </button>
    </div>
    <p class="geapa-detail-note geapa-perm-field--wide">A solicitação nunca concede acesso imediatamente. Ela é encaminhada ao responsável competente para análise no Portal.</p>
  </form>`;
}

export function renderMemberPermissionsHtml(
  selfData: PermissionsReadSelf,
  queueData: PermissionsReadQueue | null,
  feedbackHtml = '',
  previewHtml = ''
): string {
  const autoHtml = selfData.automaticFunctions.length
    ? `<div class="geapa-record-grid">${selfData.automaticFunctions.map((fn) => `<article class="geapa-record">
        <div class="geapa-record-head">
          <h4>${esc(personLabel(fn.roleKey))}</h4>
          ${statusBadge('Função vigente', 'info')}
        </div>
        <p class="geapa-detail-note">Área: ${esc(humanArea(fn.scopeKey))} · Vigência até ${esc(formatDatePtBr(fn.endDate, 'Prazo da gestão'))}</p>
      </article>`).join('')}</div>`
    : emptyState({ iconName: 'user', title: 'Nenhuma função diretiva ou de assessoria ativa', description: 'Seu acesso pessoal (SELF) permanece disponível normalmente.' });

  const grantsHtml = selfData.grants.length
    ? `<div class="geapa-record-grid">${selfData.grants.map(renderGrantCard).join('')}</div>`
    : emptyState({ iconName: 'key', title: 'Nenhuma permissão individual concedida', description: 'Você não possui delegações ou concessões adicionais registradas neste momento.' });

  const requestsHtml = selfData.requests.length
    ? `<div class="geapa-record-grid">${selfData.requests.map((r) => renderRequestCard(r, 'self')).join('')}</div>`
    : emptyState({ iconName: 'inbox', title: 'Nenhuma solicitação enviada', description: 'Quando você solicitar uma permissão elegível, o acompanhamento e as decisões aparecerão aqui.' });

  const requestSection = selfData.eligibleCapabilities.length
    ? detailSection('Solicitar permissão', renderRequestForm(selfData.eligibleCapabilities))
    : '';

  const queueSection = queueData
    ? detailSection(
        'Fila de aprovação da sua área',
        queueData.items.length
          ? `<div class="geapa-record-grid">${queueData.items.map((r) => renderRequestCard(r, 'queue')).join('')}</div>`
          : emptyState({ iconName: 'checkCircle', title: 'Fila em dia', description: 'Não há solicitações pendentes sob sua responsabilidade no momento.' })
      )
    : '';

  const tasksList = selfData.assignedPresidencyTasks || [];
  const tasksSection = tasksList.length
    ? detailSection(
        'Tarefas de apoio recebidas (sem poderes presidenciais)',
        `<div class="geapa-record-grid">${tasksList.map((tk: PresidencyTaskSummary) => `<article class="geapa-record" data-presidency-task="${esc(tk.taskId)}">
          <div class="geapa-record-head">
            <h4>${esc(tk.title)}</h4>
            ${statusBadge(tk.status === 'ACKNOWLEDGED' ? 'Recebimento confirmado' : 'Aguardando confirmação', tk.status === 'ACKNOWLEDGED' ? 'completed' : 'pending')}
          </div>
          <p class="geapa-detail-note">Referência: ${esc(tk.scopeRef)} · Não concede poderes presidenciais.</p>
          ${tk.status !== 'ACKNOWLEDGED' ? `<div class="geapa-perm-actions"><button type="button" class="primary-button compact-button geapa-perm-btn" data-task-ack="${esc(tk.taskId)}" data-task-rev="${tk.revision}">${icon('check', 16)}<span>Confirmar recebimento</span></button></div>` : ''}
          ${techDetails('Referência técnica interna', [['Tarefa', tk.taskId], ['Revisão', String(tk.revision)]])}
        </article>`).join('')}</div>`
      )
    : '';

  const draftsList = selfData.preregDrafts || [];
  const preregDirectBtn = selfData.canDirectRegisterAdmission
    ? `<div class="geapa-perm-actions" data-prereg-direct-box><button type="button" class="primary-button compact-button geapa-perm-btn" data-prereg-direct-admission>${icon('plus', 16)}<span>Registrar ingresso direto (RH)</span></button><p class="geapa-detail-note">Como titular de RH, utilize o ingresso direto — o preparo em rascunho é exclusivo do assessor delegado.</p></div>`
    : '';
  const preregCreateForm = selfData.canCreatePreregDraft && !selfData.canDirectRegisterAdmission
    ? `<form class="geapa-perm-form" data-prereg-draft-form>
        <div class="geapa-perm-field">
          <label for="prereg-name">Nome completo do candidato</label>
          <input id="prereg-name" name="candidateDisplayName" type="text" minlength="3" maxlength="120" required>
        </div>
        <div class="geapa-perm-field">
          <label for="prereg-email">E-mail informado</label>
          <input id="prereg-email" name="candidateEmail" type="email" maxlength="160" required>
        </div>
        <div class="geapa-perm-field">
          <label for="prereg-course">Código do curso</label>
          <input id="prereg-course" name="courseCode" type="text" maxlength="40" value="AGRO" required>
        </div>
        <div class="geapa-perm-field geapa-perm-field--wide">
          <label for="prereg-notes">Observações de triagem</label>
          <textarea id="prereg-notes" name="notes" rows="2" minlength="5" maxlength="500" placeholder="Preparo documental — não cria vínculo, aprovação nem convite." required></textarea>
        </div>
        <div class="geapa-perm-actions geapa-perm-field--wide">
          <button type="submit" class="primary-button compact-button geapa-perm-btn" data-prereg-create-btn>${icon('plus', 16)}<span>Salvar pré-cadastro para conferência do RH</span></button>
        </div>
        <p class="geapa-detail-note geapa-perm-field--wide">Este preparo não cria vínculo institucional, não aprova ingresso e não envia convite externo.</p>
      </form>`
    : '';
  const preregStatusInfo = (dr: PreregDraftSummary): { label: string; tone: 'completed' | 'pending' | 'unavailable' | 'info' } => {
    if (dr.legacyStatusIncompatible || dr.status === 'CONFIRMED_AWAITING_PRESIDENCY') return { label: 'Legado (etapa presidencial revogada)', tone: 'info' };
    if (dr.status === 'CONFIRMED_BY_RH') {
      if (dr.linkedMemberActive) return { label: 'Vínculo institucional ativo', tone: 'completed' };
      if (dr.linkedEnrollmentStatus === 'ACCEPTED') return { label: 'Aceito — em conclusão cadastral', tone: 'pending' };
      if (dr.linkedEnrollmentStatus === 'DECLINED') return { label: 'Convite recusado pelo candidato', tone: 'unavailable' };
      if (dr.linkedEnrollmentStatus === 'CANCELLED') return { label: 'Ingresso cancelado', tone: 'unavailable' };
      if (dr.linkedInvitationSent) return { label: 'Convite disponível no Portal', tone: 'pending' };
      return { label: dr.linkedEnrollmentId ? 'Vinculado ao ingresso' : 'Confirmado pelo RH', tone: 'completed' };
    }
    if (dr.status === 'RETURNED_FOR_REVISION') return { label: 'Devolvido para ajuste', tone: 'pending' };
    if (dr.status === 'REJECTED') return { label: 'Recusado definitivamente', tone: 'unavailable' };
    return { label: 'Aguarda conferência do RH', tone: 'pending' };
  };
  const preregLinkedSummary = (dr: PreregDraftSummary): string => {
    if (!dr.linkedEnrollmentId) return 'Vínculo criado: não · Convite enviado: não';
    const parts = [dr.linkedMemberActive ? 'Vínculo criado: ativo' : 'Vínculo criado: pendente'];
    if (dr.linkedEnrollmentStatus === 'DECLINED') parts.push('Convite: recusado pelo candidato');
    else if (dr.linkedEnrollmentStatus === 'CANCELLED') parts.push('Ingresso: cancelado');
    else if (dr.linkedEnrollmentStatus === 'ACCEPTED') parts.push('Convite: aceito');
    else if (dr.linkedInvitationSent) parts.push('Convite: disponível no Portal');
    else parts.push('Convite: não enviado');
    return parts.join(' · ');
  };
  const preregActionLabels: Record<string, string> = {
    CONFIRM_FOR_ADMISSION: 'Confirmar pré-cadastro para ingresso (RH)',
    RETURN_FOR_REVISION: 'Devolver para ajuste do assessor',
    REJECT: 'Recusar definitivamente (encerra sem criar ingresso)'
  };
  const preregCards = draftsList.length
    ? `<div class="geapa-record-grid">${draftsList.map((dr: PreregDraftSummary) => {
        const st = preregStatusInfo(dr);
        const acts = Array.isArray(dr.allowedActions) ? dr.allowedActions : [];
        const reviewActs = acts.filter((a) => ['CONFIRM_FOR_ADMISSION', 'RETURN_FOR_REVISION', 'REJECT'].includes(a));
        const canUpdate = acts.includes('UPDATE');
        const canLink = acts.includes('LINK_ENROLLMENT');
        return `<article class="geapa-record" data-prereg-draft="${esc(dr.draftId)}">
          <div class="geapa-record-head">
            <h4>${esc(dr.candidateDisplayName)}</h4>
            ${statusBadge(st.label, st.tone)}
          </div>
          <p class="geapa-detail-note">${esc(dr.candidateEmail)} · Curso: ${esc(dr.courseCode)} · ${esc(preregLinkedSummary(dr))}</p>
          <p>${esc(dr.notes)}</p>
          ${dr.legacyStatusIncompatible || dr.status === 'CONFIRMED_AWAITING_PRESIDENCY' ? `<p class="geapa-detail-note">Registro histórico preservado somente para leitura. A avaliação presidencial no ingresso ordinário foi revogada.</p>` : ''}
          ${canLink ? `<div class="geapa-perm-actions"><button type="button" class="primary-button compact-button geapa-perm-btn" data-prereg-continue-admission="${esc(dr.draftId)}">${icon('checkCircle', 16)}<span>Prosseguir para ingresso do candidato</span></button></div>` : ''}
          ${reviewActs.length ? `<form class="geapa-perm-form" data-prereg-review-form>
            <input type="hidden" name="draftId" value="${esc(dr.draftId)}">
            <input type="hidden" name="expectedRevision" value="${dr.revision}">
            <div class="geapa-perm-field"><label for="prereg-dec-${esc(dr.draftId)}">Decisão do RH</label><select id="prereg-dec-${esc(dr.draftId)}" name="decision">${reviewActs.map((a) => `<option value="${esc(a)}">${esc(preregActionLabels[a] || a)}</option>`).join('')}</select></div>
            <div class="geapa-perm-field geapa-perm-field--wide"><label for="prereg-rev-reason-${esc(dr.draftId)}">Motivo da conferência</label><input id="prereg-rev-reason-${esc(dr.draftId)}" name="reason" type="text" minlength="10" maxlength="300" required placeholder="Descreva a conferência realizada pelo RH"></div>
            <div class="geapa-perm-actions geapa-perm-field--wide"><button type="submit" class="primary-button compact-button geapa-perm-btn" data-prereg-review-btn="${esc(dr.draftId)}">${icon('checkCircle', 16)}<span>Revisar pré-cadastro</span></button></div>
          </form>` : ''}
          ${canUpdate ? `<form class="geapa-perm-form" data-prereg-update-form>
            <input type="hidden" name="draftId" value="${esc(dr.draftId)}">
            <input type="hidden" name="expectedRevision" value="${dr.revision}">
            <div class="geapa-perm-field"><label for="prereg-upd-name-${esc(dr.draftId)}">Nome completo</label><input id="prereg-upd-name-${esc(dr.draftId)}" name="candidateDisplayName" type="text" value="${esc(dr.candidateDisplayName)}" minlength="3" maxlength="160" required></div>
            <div class="geapa-perm-field"><label for="prereg-upd-email-${esc(dr.draftId)}">E-mail informado</label><input id="prereg-upd-email-${esc(dr.draftId)}" name="candidateEmail" type="email" value="${esc(dr.candidateEmail)}" maxlength="160" required></div>
            <div class="geapa-perm-field"><label for="prereg-upd-course-${esc(dr.draftId)}">Código do curso</label><input id="prereg-upd-course-${esc(dr.draftId)}" name="courseCode" type="text" value="${esc(dr.courseCode)}" maxlength="40" required></div>
            <div class="geapa-perm-field geapa-perm-field--wide"><label for="prereg-upd-notes-${esc(dr.draftId)}">Observações ajustadas</label><textarea id="prereg-upd-notes-${esc(dr.draftId)}" name="notes" rows="2" minlength="5" maxlength="500" required>${esc(dr.notes)}</textarea></div>
            <div class="geapa-perm-actions geapa-perm-field--wide"><button type="submit" class="primary-button compact-button geapa-perm-btn" data-prereg-update-btn="${esc(dr.draftId)}">${icon('check', 16)}<span>Reenviar pré-cadastro ao RH</span></button></div>
          </form>` : ''}
          ${techDetails('Referência técnica interna', [['Pré-cadastro', dr.draftId], ['Revisão', String(dr.revision)]])}
        </article>`;
      }).join('')}</div>`
    : '';
  const preregSection = (selfData.canCreatePreregDraft || selfData.canReviewPreregDraft || selfData.canDirectRegisterAdmission || draftsList.length)
    ? detailSection('Pré-cadastros de ingresso (RH)', preregDirectBtn + preregCreateForm + preregCards)
    : '';

  return `<div class="geapa-perm-self" data-member-permissions-root>
    ${feedbackHtml}
    ${previewHtml}
    ${detailSection('Acesso próprio e funções vigentes', `<div class="geapa-record geapa-perm-self-bar">
      <div class="geapa-record-head">
        <h4>Acesso próprio do membro</h4>
        ${statusBadge('Ativo e preservado', 'completed')}
      </div>
      <p class="geapa-detail-note">Alterações em delegações ou solicitações nunca removem o acesso aos seus próprios dados, frequência e manifestações.</p>
    </div>${autoHtml}`)}
    ${detailSection('Minhas permissões individuais', grantsHtml)}
    ${tasksSection}
    ${preregSection}
    ${requestSection}
    ${detailSection('Minhas solicitações e decisões', requestsHtml)}
    ${queueSection}
  </div>`;
}

function renderPreviewConfirmationBox(preview: PermissionsPreviewResult, summaryText: string): string {
  const internalId = preview.request.operationId.slice(0, 12);
  return callout({
    tone: 'pending',
    title: 'Prévia de decisão — confirme para executar',
    message: `${summaryText} · Identificador interno gerado: ${internalId}…`,
    actionHtml: `<div class="geapa-perm-actions">
      <button type="button" class="primary-button compact-button geapa-perm-btn" data-perm-confirm-exec>
        ${icon('check', 16)}<span>Confirmar envio</span>
      </button>
      <button type="button" class="secondary-button compact-button geapa-perm-btn" data-perm-cancel-preview>
        <span>Descartar prévia</span>
      </button>
    </div>`,
    role: 'alert'
  });
}

function makeShortId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replaceAll('-', '').slice(0, 12)
    : Math.random().toString(16).slice(2, 14).padEnd(12, '0');
  return `${prefix}_${rand}`.slice(0, 48);
}

export function mountMemberPermissionsSection(
  target: HTMLElement,
  opts: {
    isCurrent?: () => boolean;
    getSessionKey?: () => string;
    clientOverride?: PermissionsClientPort | null;
  } = {}
): () => void {
  const client = opts.clientOverride !== undefined ? opts.clientOverride : resolvePermissionsClientFromHost();
  if (!client) {
    target.innerHTML = callout({
      tone: 'info',
      title: 'Consulta indisponível neste ambiente',
      message: 'O módulo de permissões individuais e solicitações não está habilitado para esta sessão.',
      role: 'status'
    });
    return () => {};
  }

  let disposed = false;
  const myGen = cacheGen;
  let selfData: PermissionsReadSelf | null = null;
  let queueData: PermissionsReadQueue | null = null;
  let feedbackHtml = '';
  let pendingPreview: { preview: PermissionsPreviewResult; summary: string } | null = null;
  const isAlive = () => !disposed && myGen === cacheGen && (opts.isCurrent ? opts.isCurrent() : true);

  const paint = () => {
    if (!isAlive() || !selfData) return;
    const prevHtml = pendingPreview ? renderPreviewConfirmationBox(pendingPreview.preview, pendingPreview.summary) : '';
    target.innerHTML = renderMemberPermissionsHtml(selfData, queueData, feedbackHtml, prevHtml);
  };

  const load = async (force = false) => {
    target.innerHTML = '<p class="section-note" role="status">Carregando suas permissões e solicitações…</p>';
    const sKey = opts.getSessionKey?.() || 'session';
    try {
      if (!force && cachedSelf && cachedSelf.sessionKey === sKey && Date.now() - cachedSelf.fetchedAt < 15000) {
        selfData = cachedSelf.data;
      } else {
        const res = await client.read({ view: 'SELF' });
        if (!isAlive()) return;
        selfData = res as PermissionsReadSelf;
        cachedSelf = { sessionKey: sKey, data: selfData, fetchedAt: Date.now() };
      }
      if (selfData.automaticFunctions.some((f) => f.group === 'DIRETORIA')) {
        try {
          queueData = (await client.read({ view: 'QUEUE', statusFilter: 'PENDING' })) as PermissionsReadQueue;
        } catch {
          queueData = null;
        }
      } else {
        queueData = null;
      }
      if (!isAlive()) return;
      paint();
    } catch (err) {
      if (!isAlive()) return;
      const code = (err as { code?: string })?.code;
      target.innerHTML = callout({
        tone: code === 'PILOT_DISABLED' ? 'info' : 'unavailable',
        title: code === 'PILOT_DISABLED' ? 'Módulo em preparação' : 'Não foi possível carregar suas permissões',
        message: humanErrorMessage(code),
        role: 'status'
      });
    }
  };

  const onChange = (event: Event) => {
    const el = event.target;
    if (!(el instanceof HTMLSelectElement) || el.id !== 'perm-req-cap' || !selfData) return;
    const item = selfData.eligibleCapabilities[Number(el.value)];
    const wrap = target.querySelector<HTMLElement>('[data-perm-resource-wrap]');
    const select = target.querySelector<HTMLSelectElement>('#perm-req-resource');
    const emptyNote = target.querySelector<HTMLElement>('[data-perm-resource-empty]');
    const submitBtn = target.querySelector<HTMLButtonElement>('[data-perm-request-preview]');
    if (wrap && select && item) {
      const missing = item.requiresExplicitResource && !(item.eligibleResources && item.eligibleResources.length > 0);
      wrap.hidden = !item.requiresExplicitResource;
      select.required = item.requiresExplicitResource;
      select.disabled = missing;
      select.innerHTML = renderEligibleResourceOptions(item);
      if (emptyNote) emptyNote.hidden = !missing;
      if (submitBtn) submitBtn.disabled = missing;
    }
  };

  const onSubmit = async (event: Event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form || !selfData) return;

    if (form.matches('[data-perm-request-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      const idx = Number(fd.get('capabilityIndex'));
      const item = selfData.eligibleCapabilities[idx];
      if (!item) return;
      const resource = String(fd.get('resource') || '').trim();
      const expiresDate = String(fd.get('expiresDate') || '').trim();
      const justification = String(fd.get('justification') || '').trim();
      const expiresMs = expiresDate ? Date.parse(expiresDate + 'T23:59:59-04:00') : NaN;
      if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        feedbackHtml = callout({ tone: 'pending', message: 'Informe um prazo futuro válido para a solicitação.', role: 'alert' });
        paint();
        return;
      }
      const payload: Record<string, unknown> = {
        action: 'REQUEST_CREATE',
        requestId: makeShortId('REQ'),
        boardId: item.boardId,
        granteeFunctionId: item.functionId,
        scopeKeys: [item.areaScopeKey],
        targetAreaScopeKey: item.areaScopeKey,
        capabilities: [item.capability],
        grantScopeMode: item.requiresExplicitResource ? 'DOCUMENT' : 'DATE',
        requestedExpiresAt: expiresMs,
        justification
      };
      if (resource) {
        payload.targets = {
          allowedResources: [resource],
          allowedPersons: [],
          allowedBoards: [item.boardId],
          targetScopeKeys: [item.areaScopeKey]
        };
      }
      try {
        const prev = await client.preview(payload);
        if (!isAlive()) return;
        pendingPreview = {
          preview: prev,
          summary: `Enviar solicitação para "${humanCapability(item.capability)}" até ${formatDatePtBr(expiresMs)}. Nenhum acesso será liberado antes da decisão.`
        };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (form.matches('[data-perm-cancel-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      const requestId = String(fd.get('requestId') || '');
      const rev = Number(fd.get('expectedRevision') || '0');
      const reason = String(fd.get('reason') || '').trim();
      try {
        const prev = await client.preview({
          action: 'REQUEST_CANCEL',
          requestId,
          expectedRevision: rev,
          reason
        });
        if (!isAlive()) return;
        pendingPreview = { preview: prev, summary: `Confirmar cancelamento desta solicitação. Motivo registrado: "${reason}".` };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (form.matches('[data-perm-decide-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      const requestId = String(fd.get('requestId') || '');
      const rev = Number(fd.get('expectedRevision') || '0');
      const maxExp = Number(fd.get('requestedExpiresAt') || '0');
      const decisionMode = String(fd.get('decisionMode') || 'APPROVE_FULL');
      const decisionReason = String(fd.get('decisionReason') || '').trim();
      const approvedDate = String(fd.get('approvedExpiresDate') || '').trim();
      const customActRef = String(fd.get('approvalRef') || '').trim();
      const selectedResources = fd.getAll('allowedResource').map(String).filter(Boolean);
      const selectedActions = fd.getAll('allowedAction').map(String).filter(Boolean);

      if (decisionReason.length < 10) {
        feedbackHtml = callout({ tone: 'pending', message: 'Informe um motivo com pelo menos 10 caracteres.', role: 'alert' });
        paint();
        return;
      }

      if (decisionMode === 'REJECT') {
        try {
          const prev = await client.preview({
            action: 'REQUEST_DECIDE',
            requestId,
            expectedRevision: rev,
            decision: 'REJECT',
            decisionReason
          });
          if (!isAlive()) return;
          pendingPreview = { preview: prev, summary: `Antes: pendente → Depois: recusada. Motivo: "${decisionReason}". Nenhuma permissão será criada.` };
          feedbackHtml = '';
          paint();
        } catch (err) {
          if (!isAlive()) return;
          feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
          paint();
        }
        return;
      }

      const parsedApprovedExp = approvedDate ? Date.parse(approvedDate + 'T23:59:59-04:00') : maxExp;
      const narrowedExpiresAt = decisionMode === 'APPROVE_FULL' ? maxExp : Math.min(maxExp, parsedApprovedExp);
      const payload: Record<string, unknown> = {
        action: 'REQUEST_DECIDE',
        requestId,
        expectedRevision: rev,
        decision: 'APPROVE',
        decisionReason,
        grantId: makeShortId('GR'),
        approvalRef: customActRef || makeShortId('APV'),
        narrowedExpiresAt
      };
      const reqObj = queueData?.items.find((x) => x.requestId === requestId);
      if (decisionMode === 'APPROVE_NARROW') {
        if (selectedResources.length && reqObj?.targets) {
          payload.narrowedTargets = {
            allowedResources: selectedResources,
            allowedPersons: reqObj.targets.allowedPersons || [],
            allowedBoards: reqObj.targets.allowedBoards || [],
            targetScopeKeys: reqObj.targets.targetScopeKeys || []
          };
        }
        if (selectedActions.length) payload.narrowedAllowedActions = selectedActions;
      }
      const origResCount = reqObj?.targets?.allowedResources?.length || 0;
      const diffParts = [
        narrowedExpiresAt < maxExp
          ? `Prazo reduzido: ${formatDatePtBr(maxExp)} → ${formatDatePtBr(narrowedExpiresAt)}`
          : `Prazo integral: ${formatDatePtBr(narrowedExpiresAt)}`,
        decisionMode === 'APPROVE_NARROW' && origResCount > 0 && selectedResources.length < origResCount
          ? `Recursos reduzidos: ${origResCount} → ${selectedResources.length}`
          : '',
        customActRef ? `Ato institucional informado: ${customActRef}` : 'Sem ato institucional externo (ID interno gerado)'
      ].filter(Boolean);

      try {
        const prev = await client.preview(payload);
        if (!isAlive()) return;
        pendingPreview = { preview: prev, summary: `Antes: pendente → Depois: aprovada (${diffParts.join(' · ')}). Motivo: "${decisionReason}".` };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (form.matches('[data-prereg-draft-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      try {
        const prev = await client.preview({
          action: 'PREREG_DRAFT_CREATE',
          draftId: makeShortId('DR'),
          candidateDisplayName: String(fd.get('candidateDisplayName') || '').trim(),
          candidateEmail: String(fd.get('candidateEmail') || '').trim(),
          courseCode: String(fd.get('courseCode') || 'AGRO').trim(),
          notes: String(fd.get('notes') || '').trim()
        });
        if (!isAlive()) return;
        pendingPreview = { preview: prev, summary: 'Salvar pré-cadastro para conferência do RH (não cria vínculo, não aprova ingresso e não envia convite).' };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (form.matches('[data-prereg-review-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      const decision = String(fd.get('decision') || 'CONFIRM_FOR_ADMISSION');
      try {
        const prev = await client.preview({
          action: 'PREREG_DRAFT_REVIEW',
          draftId: String(fd.get('draftId') || '').trim(),
          expectedRevision: Number(fd.get('expectedRevision') || '0'),
          decision,
          reason: String(fd.get('reason') || '').trim()
        });
        if (!isAlive()) return;
        const summary = decision === 'REJECT'
          ? 'Recusa definitiva: encerra este pré-cadastro sem criar ingresso nem convite. Ação irreversível.'
          : decision === 'RETURN_FOR_REVISION'
            ? 'Devolve o pré-cadastro ao assessor para ajuste e reenvio no mesmo registro.'
            : 'Confirma o pré-cadastro pelo RH para prosseguimento no ingresso ordinário (sem etapa de aprovação presidencial).';
        pendingPreview = { preview: prev, summary };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (form.matches('[data-prereg-update-form]')) {
      event.preventDefault();
      const fd = new FormData(form);
      try {
        const prev = await client.preview({
          action: 'PREREG_DRAFT_UPDATE',
          draftId: String(fd.get('draftId') || '').trim(),
          expectedRevision: Number(fd.get('expectedRevision') || '0'),
          candidateDisplayName: String(fd.get('candidateDisplayName') || '').trim(),
          candidateEmail: String(fd.get('candidateEmail') || '').trim(),
          courseCode: String(fd.get('courseCode') || 'AGRO').trim(),
          notes: String(fd.get('notes') || '').trim()
        });
        if (!isAlive()) return;
        pendingPreview = { preview: prev, summary: 'Reenviar pré-cadastro ajustado no mesmo registro para nova conferência do RH.' };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
    }
  };

  const onClick = async (event: Event) => {
    const el = event.target instanceof Element ? event.target : null;
    if (!el || !selfData) return;

    const ackBtn = el.closest<HTMLButtonElement>('[data-task-ack]');
    if (ackBtn) {
      const taskId = ackBtn.dataset.taskAck || '';
      const rev = Number(ackBtn.dataset.taskRev || '0');
      try {
        const prev = await client.preview({
          action: 'PRESIDENCY_TASK_ACK',
          taskId,
          expectedRevision: rev
        });
        if (!isAlive()) return;
        pendingPreview = { preview: prev, summary: 'Confirmar recebimento da tarefa de apoio (não concede poderes presidenciais).' };
        feedbackHtml = '';
        paint();
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
      return;
    }

    if (el.closest('[data-prereg-direct-admission]')) {
      document.dispatchEvent(new CustomEvent('portal:open-member-registration'));
      return;
    }

    const contBtn = el.closest<HTMLButtonElement>('[data-prereg-continue-admission]');
    if (contBtn) {
      const draftId = contBtn.dataset.preregContinueAdmission || '';
      const dr = (selfData.preregDrafts || []).find((x) => x.draftId === draftId);
      if (dr) {
        document.dispatchEvent(new CustomEvent('portal:open-member-registration', {
          detail: {
            sourcePreregDraftId: dr.draftId,
            nomeCompleto: dr.candidateDisplayName,
            emailPrincipal: dr.candidateEmail,
            courseCode: dr.courseCode,
            notes: dr.notes
          }
        }));
      }
      return;
    }

    if (el.closest('[data-perm-cancel-preview]')) {
      pendingPreview = null;
      paint();
      return;
    }

    if (el.closest('[data-perm-confirm-exec]') && pendingPreview) {
      const req = pendingPreview.preview.request;
      pendingPreview = null;
      try {
        await client.execute(req);
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'completed', message: 'Operação confirmada e registrada com sucesso.', role: 'status' });
        cachedSelf = null;
        await load(true);
      } catch (err) {
        if (!isAlive()) return;
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paint();
      }
    }
  };

  const onMemberRegistered = () => {
    if (!isAlive()) return;
    cachedSelf = null;
    void load(true);
  };

  target.addEventListener('change', onChange);
  target.addEventListener('submit', onSubmit);
  target.addEventListener('click', onClick);
  document.addEventListener('portal:memberregistered', onMemberRegistered);
  void load(false);

  return () => {
    disposed = true;
    target.removeEventListener('change', onChange);
    target.removeEventListener('submit', onSubmit);
    target.removeEventListener('click', onClick);
    document.removeEventListener('portal:memberregistered', onMemberRegistered);
  };
}

if (typeof globalThis !== 'undefined') {
  (globalThis as unknown as { PortalMemberPermissions?: unknown }).PortalMemberPermissions = {
    mountMemberPermissionsSection,
    clearMemberPermissionsCache
  };
}
