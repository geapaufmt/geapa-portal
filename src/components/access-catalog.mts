import {
  callout,
  detailSection,
  emptyState,
  esc,
  formatDatePtBr,
  formatDateTimePtBr,
  header,
  icon,
  statusBadge,
  techDetails
} from './design-system.mjs';
import { boardRoleOrder } from './board-competencies.mjs';
import { personLabel } from './people-directory.mjs';
import {
  ADVISORY_STATE_LABELS,
  AREA_LABELS,
  CAPABILITY_LABELS,
  GRANT_KIND_LABELS,
  SCOPE_MODE_LABELS,
  humanAction,
  humanArea,
  humanCapability,
  humanErrorMessage,
  resolvePermissionsClientFromHost,
  type AdvisoryTransitionSummary,
  type PermissionGrantSummary,
  type PermissionsHistoryEvent,
  type PermissionsPreviewResult
} from './permissions-client.mjs';

type Permission = {
  label: string;
  module: string;
  action: string;
  status: string;
  reason: string;
  limits: { cycleIds: string[]; policyValidUntil: string | null };
};
type Profile = {
  id: string;
  label: string;
  holder?: string;
  source: string;
  status: string;
  condition: string;
  permissions: Permission[];
};
export type AccessCatalog = {
  schemaVersion: 'people-access-catalog-v1';
  validUntil: number;
  notice: string;
  relations: { id: string; label: string; condition: string }[];
  roles: { roleKey: string; name: string; startDate: string; endDate: string; duties: { summary: string; source: string } }[];
  profiles: Profile[];
  otherFunctions: { groups: string[]; condition: string };
};

export type AccessCatalogTabId = 'perfis' | 'individuais' | 'assessorias' | 'historico';

const TABS: readonly { id: AccessCatalogTabId; label: string; iconName: 'shield' | 'key' | 'users' | 'history' }[] = [
  { id: 'perfis', label: 'Perfis institucionais', iconName: 'shield' },
  { id: 'individuais', label: 'Permissões individuais', iconName: 'key' },
  { id: 'assessorias', label: 'Assessorias', iconName: 'users' },
  { id: 'historico', label: 'Histórico de concessões e revogações', iconName: 'history' }
];

const profileLabel = (p: Profile) => (p.status === 'RESOLVED_ROLE' ? personLabel(p.label.replaceAll(' ', '_')) : p.label);

export function profilePermissions(p: Profile): string {
  const groups = new Map<string, Permission[]>();
  for (const v of p.permissions) groups.set(v.module, [...(groups.get(v.module) || []), v]);
  return (
    `<div class="geapa-profile-card"><div class="geapa-profile-card-head"><h3>${esc(profileLabel(p))}</h3>${p.holder ? `<span class="geapa-badge geapa-badge--neutral">${esc(p.holder)}</span>` : ''}</div><p>${esc(p.condition)}</p><small class="geapa-record-subid">${esc(p.source)}</small>` +
    (!groups.size
      ? '<p class="geapa-detail-note">Nenhuma permissão operacional é atribuída apenas por este rótulo.</p>'
      : [...groups]
          .map(([name, items]) =>
            detailSection(
              name,
              items
                .map((v) => {
                  const permTone = v.status === 'CONDITIONAL' ? 'info' : p.status === 'CONDITIONAL_SELF_CATALOG' ? 'pending' : 'neutral';
                  const permText = v.status === 'CONDITIONAL' ? 'Disponível sob condições' : p.status === 'CONDITIONAL_SELF_CATALOG' ? 'Sujeita à elegibilidade SELF' : 'Não habilitada';
                  return `<article class="geapa-record"><div class="geapa-record-head"><h4>${esc(v.label)}</h4>${statusBadge(permText, permTone)}</div><p class="geapa-record-subid">${esc(v.action)}</p><p>${esc(v.reason)}</p>${v.limits.cycleIds.length ? `<p>Ciclos: ${v.limits.cycleIds.map(esc).join(', ')}</p>` : ''}${v.limits.policyValidUntil ? `<small class="geapa-detail-note">Validade da política: ${esc(formatDatePtBr(v.limits.policyValidUntil, 'Não definida'))}</small>` : ''}</article>`;
                })
                .join('')
            )
          )
          .join('')) +
    '</div>'
  );
}

/** Compatibilidade integral com people-access-catalog-v1 (aba Perfis institucionais). */
export function renderAccessCatalog(v: AccessCatalog): string {
  return (
    '<div class="geapa-pattern geapa-pattern-library">' +
    header('Perfis e permissões', 'Relações institucionais e acessos resolvidos pelo Core.', '<button type="button" class="secondary-button compact-button geapa-perm-btn" data-access-refresh>Atualizar</button>') +
    callout({ tone: 'info', message: v.notice, role: 'note' }) +
    detailSection('Relações institucionais', '<div class="geapa-record-grid">' + v.relations.map((r) => `<article class="geapa-record"><h3>${esc(r.label)}</h3><p>${esc(r.condition)}</p></article>`).join('') + '</div>') +
    detailSection(
      'Cargos e funções',
      '<div class="geapa-record-grid">' +
        [...v.roles]
          .sort((a, b) => boardRoleOrder(a.roleKey) - boardRoleOrder(b.roleKey))
          .map(
            (r) =>
              `<article class="geapa-record"><h3>${esc(personLabel(r.roleKey))}</h3><p><strong>${esc(r.name)}</strong></p><p>${esc(formatDatePtBr(r.startDate, 'Não informado'))} — ${esc(formatDatePtBr(r.endDate, 'Vigência aberta'))}</p><p>${esc(r.duties.summary)}</p><small class="geapa-record-subid">${esc(r.duties.source)}</small></article>`
          )
          .join('') +
        `</div><p class="geapa-detail-note">${v.otherFunctions.groups.map(esc).join(' · ')}: ${esc(v.otherFunctions.condition)}</p>`
    ) +
    detailSection(
      'Perfis e permissões operacionais',
      `<div class="geapa-list-toolbar-box"><label>Selecionar perfil<select data-access-profile>${v.profiles
        .map((p, i) => `<option value="${i}">${esc(profileLabel(p))}${p.holder ? ' — ' + esc(p.holder) : ''}${p.status === 'DOCUMENTARY_ONLY' ? ' (documental)' : ''}</option>`)
        .join('')}</select></label></div><div data-access-details aria-live="polite">${v.profiles[0] ? profilePermissions(v.profiles[0]) : ''}</div>`
    ) +
    '</div>'
  );
}

export function renderCatalogProfilesPanel(v: AccessCatalog | null): string {
  if (!v) {
    return emptyState({ iconName: 'shield', title: 'Catálogo indisponível', description: 'Atualize para consultar as relações institucionais e cargos vigentes.' });
  }
  return (
    callout({ tone: 'info', message: v.notice, role: 'note' }) +
    detailSection('Relações institucionais', '<div class="geapa-record-grid">' + v.relations.map((r) => `<article class="geapa-record"><h3>${esc(r.label)}</h3><p>${esc(r.condition)}</p></article>`).join('') + '</div>') +
    detailSection(
      'Cargos, escopos e vigências',
      '<div class="geapa-record-grid">' +
        [...v.roles]
          .sort((a, b) => boardRoleOrder(a.roleKey) - boardRoleOrder(b.roleKey))
          .map(
            (r) =>
              `<article class="geapa-record"><h3>${esc(personLabel(r.roleKey))}</h3><p><strong>${esc(r.name)}</strong></p><p>${esc(formatDatePtBr(r.startDate, 'Não informado'))} — ${esc(formatDatePtBr(r.endDate, 'Vigência aberta'))}</p><p>${esc(r.duties.summary)}</p><small class="geapa-record-subid">${esc(r.duties.source)}</small></article>`
          )
          .join('') +
        `</div><p class="geapa-detail-note">${v.otherFunctions.groups.map(esc).join(' · ')}: ${esc(v.otherFunctions.condition)}</p>`
    ) +
    detailSection(
      'Perfis e permissões operacionais',
      `<div class="geapa-list-toolbar-box"><label>Selecionar perfil<select data-access-profile>${v.profiles
        .map((p, i) => `<option value="${i}">${esc(profileLabel(p))}${p.holder ? ' — ' + esc(p.holder) : ''}${p.status === 'DOCUMENTARY_ONLY' ? ' (documental)' : ''}</option>`)
        .join('')}</select></label></div><div data-access-details aria-live="polite">${v.profiles[0] ? profilePermissions(v.profiles[0]) : ''}</div>`
    ) +
    detailSection(
      'Versionamento colegiado do catálogo',
      callout({
        tone: 'info',
        title: 'Alterações estruturais exigem aprovação colegiada',
        message: 'Propostas de nova versão do catálogo nunca entram em vigor sozinhas e reversões sempre criam uma nova revisão rastreável sem reativar delegações expiradas.',
        role: 'note'
      })
    )
  );
}

export function renderIndividualPermissionsPanel(opts: {
  personId: string;
  opFilter: string;
  grants: PermissionGrantSummary[] | null;
  available: boolean;
  errorMessage?: string;
}): string {
  if (!opts.available) {
    return callout({
      tone: 'info',
      title: 'Gestão individual ainda não habilitada neste ambiente',
      message: 'A emissão, suspensão, restauração e revogação de delegações permanece bloqueada até habilitação explícita do controlador no Core.',
      role: 'status'
    });
  }
  const toolbar = `<form class="geapa-perm-form" data-perm-person-search>
    <div class="geapa-perm-field">
      <label for="perm-lookup-person">Identificador da pessoa</label>
      <input id="perm-lookup-person" name="personId" type="text" value="${esc(opts.personId)}" placeholder="Ex.: PES-000001" required>
    </div>
    <div class="geapa-perm-field">
      <label for="perm-lookup-op">Filtrar por operação</label>
      <input id="perm-lookup-op" name="opFilter" type="text" value="${esc(opts.opFilter)}" placeholder="Ex.: ata, rascunho, logística">
    </div>
    <div class="geapa-perm-actions">
      <button type="submit" class="primary-button compact-button geapa-perm-btn">${icon('search', 16)}<span>Consultar</span></button>
    </div>
  </form>`;

  if (opts.errorMessage) {
    return detailSection('Consultar permissões individuais', toolbar + callout({ tone: 'unavailable', message: opts.errorMessage, role: 'alert' }));
  }

  const list = opts.grants
    ? opts.grants.filter((g) => {
        if (!opts.opFilter.trim()) return true;
        const q = opts.opFilter.trim().toLowerCase();
        return g.capabilities.some((c) => humanCapability(c).toLowerCase().includes(q) || c.toLowerCase().includes(q));
      })
    : [];

  const body = !opts.grants
    ? emptyState({ iconName: 'search', title: 'Informe uma pessoa para consultar', description: 'As delegações e concessões individuais serão exibidas com origem, prazo e ações protegidas por prévia de impacto.' })
    : list.length
      ? `<div class="geapa-record-grid">${list
          .map((g) => {
            const st = !g.active || g.revokedAt !== null ? 'Revogada' : g.suspended ? 'Suspensa' : g.effectiveAuthorized ? 'Ativa' : 'Inativa';
            const tone = !g.active || g.revokedAt !== null ? 'unavailable' : g.suspended ? 'pending' : g.effectiveAuthorized ? 'completed' : 'neutral';
            const btns =
              g.active && g.revokedAt === null
                ? g.suspended
                  ? `<button type="button" class="primary-button compact-button geapa-perm-btn" data-grant-action="GRANT_RESTORE" data-grant-id="${esc(g.id)}" data-grant-rev="${g.revision}">${icon('refresh', 16)}<span>Restaurar</span></button>
                     <button type="button" class="secondary-button compact-button geapa-perm-btn" data-grant-action="GRANT_REVOKE" data-grant-id="${esc(g.id)}" data-grant-rev="${g.revision}">${icon('xCircle', 16)}<span>Revogar</span></button>`
                  : `<button type="button" class="secondary-button compact-button geapa-perm-btn" data-grant-action="GRANT_SUSPEND" data-grant-id="${esc(g.id)}" data-grant-rev="${g.revision}">${icon('clock', 16)}<span>Suspender</span></button>
                     <button type="button" class="secondary-button compact-button geapa-perm-btn" data-grant-action="GRANT_REVOKE" data-grant-id="${esc(g.id)}" data-grant-rev="${g.revision}">${icon('xCircle', 16)}<span>Revogar</span></button>`
                : '';
            return `<article class="geapa-record" data-admin-grant="${esc(g.id)}">
              <div class="geapa-record-head">
                <h4>${esc(GRANT_KIND_LABELS[g.origin] || GRANT_KIND_LABELS[g.grantKind] || 'Permissão individual')}</h4>
                ${statusBadge(st, tone)}
              </div>
              <ul class="geapa-doc-list">${g.capabilities.map((c) => `<li>${esc(humanCapability(c))}</li>`).join('')}</ul>
              <p class="geapa-detail-note">${esc(SCOPE_MODE_LABELS[g.grantScopeMode] || 'Por prazo determinado')} · Validade: ${esc(formatDatePtBr(g.effectiveExpiresAt || g.expiresAt, 'Não informada'))}</p>
              ${g.targets?.allowedResources?.length ? `<p class="geapa-detail-note">Recursos: ${g.targets.allowedResources.map((r) => `<code>${esc(r)}</code>`).join(', ')}</p>` : ''}
              ${g.revokedReason ? `<p class="geapa-detail-note">Motivo: ${esc(g.revokedReason)}</p>` : ''}
              ${btns ? `<div class="geapa-perm-actions">${btns}</div>` : ''}
              ${techDetails('Referência técnica', [['Concessão', g.id], ['Revisão', String(g.revision)], ['Função outorgante', g.grantorFunctionId || '—']])}
            </article>`;
          })
          .join('')}</div>`
      : emptyState({ iconName: 'key', title: 'Nenhuma permissão encontrada', description: 'Não há concessões individuais que correspondam aos filtros aplicados.' });

  const issueForm = `<details class="geapa-perm-disclosure">
    <summary class="secondary-button compact-button geapa-perm-btn">${icon('plus', 16)}<span>Emitir nova permissão ou delegação</span></summary>
    <form class="geapa-perm-form" data-perm-grant-issue-form>
      <div class="geapa-perm-field">
        <label for="gi-uid">Conta (UID) do destinatário</label>
        <input id="gi-uid" name="granteeUid" type="text" placeholder="Ex.: CF_ADV_COM" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-person">Identificador da pessoa</label>
        <input id="gi-person" name="granteePersonId" type="text" value="${esc(opts.personId)}" placeholder="Ex.: PES_ADV_COM" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-fn">Função vigente do destinatário</label>
        <input id="gi-fn" name="granteeFunctionId" type="text" placeholder="Ex.: FN_ADV_COM" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-board">Gestão</label>
        <input id="gi-board" name="boardId" type="text" value="DIR-001" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-kind">Tipo de concessão</label>
        <select id="gi-kind" name="grantKind" required>
          <option value="ADVISOR_DELEGATION">Delegação de assessoria</option>
          <option value="ADDITIONAL_GRANT">Concessão adicional da Presidência</option>
        </select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-cap">Operação autorizada</label>
        <select id="gi-cap" name="capability" required>${Object.entries(CAPABILITY_LABELS)
          .map(([code, label]) => `<option value="${esc(code)}">${esc(label)}</option>`)
          .join('')}</select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-area">Área responsável</label>
        <select id="gi-area" name="targetAreaScopeKey" required>${Object.entries(AREA_LABELS)
          .filter(([k]) => k !== 'GERAL')
          .map(([code, label]) => `<option value="${esc(code)}">${esc(label)}</option>`)
          .join('')}</select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-mode">Modalidade de validade</label>
        <select id="gi-mode" name="grantScopeMode" required>${Object.entries(SCOPE_MODE_LABELS)
          .map(([code, label]) => `<option value="${esc(code)}">${esc(label)}</option>`)
          .join('')}</select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-resource">Recurso específico (quando exigido)</label>
        <input id="gi-resource" name="resource" type="text" placeholder="Ex.: canonicalEditorial/home">
      </div>
      <div class="geapa-perm-field">
        <label for="gi-expires">Válido até</label>
        <input id="gi-expires" name="expiresDate" type="date" value="${esc(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))}" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-approval">Referência de aprovação</label>
        <input id="gi-approval" name="approvalRef" type="text" placeholder="Ex.: APV_2026_01" required>
      </div>
      <div class="geapa-perm-actions geapa-perm-field--wide">
        <button type="submit" class="primary-button compact-button geapa-perm-btn">${icon('shield', 16)}<span>Gerar prévia de impacto</span></button>
      </div>
      <p class="geapa-detail-note geapa-perm-field--wide">Nenhuma permissão é gravada antes da conferência da prévia de impacto e confirmação explícita.</p>
    </form>
  </details>`;

  return detailSection('Consultar permissões individuais', toolbar + issueForm + body);
}

export function renderAdvisoriesPanel(opts: {
  transitions: AdvisoryTransitionSummary[] | null;
  available: boolean;
  errorMessage?: string;
}): string {
  if (!opts.available) {
    return callout({
      tone: 'info',
      title: 'Gestão de assessorias indisponível neste ambiente',
      message: 'As janelas de transição de assessoria ficam disponíveis quando o controlador de permissões estiver habilitado.',
      role: 'status'
    });
  }
  if (opts.errorMessage) {
    return callout({ tone: 'unavailable', message: opts.errorMessage, role: 'alert' });
  }
  const notice = callout({
    tone: 'pending',
    title: 'Confirmar o vínculo não restaura permissões anteriores',
    message: 'Durante a transição de diretoria, delegações anteriores são revogadas imediatamente. Confirmar a continuidade da assessoria preserva apenas o vínculo institucional.',
    role: 'note'
  });
  if (!opts.transitions || !opts.transitions.length) {
    return notice + emptyState({ iconName: 'users', title: 'Nenhuma transição de assessoria pendente', description: 'Quando houver mudança de responsável, as janelas de 15 dias aparecerão nesta aba.' });
  }
  return (
    notice +
    '<div class="geapa-record-grid">' +
    opts.transitions
      .map((tr) => {
        const label = ADVISORY_STATE_LABELS[tr.state] || tr.state;
        const tone = tr.state === 'CONFIRMATION_PENDING' || tr.state === 'AWAITING_SUCCESSOR' ? 'pending' : tr.state === 'CONFIRMED' ? 'completed' : 'neutral';
        const actions =
          tr.state === 'CONFIRMATION_PENDING'
            ? `<div class="geapa-perm-actions">
                <button type="button" class="primary-button compact-button geapa-perm-btn" data-adv-action="ADVISORY_TRANSITION_CONFIRM" data-adv-id="${esc(tr.transitionId)}" data-adv-rev="${tr.revision}">${icon('checkCircle', 16)}<span>Confirmar vínculo</span></button>
                <button type="button" class="secondary-button compact-button geapa-perm-btn" data-adv-action="ADVISORY_TRANSITION_DECLINE" data-adv-id="${esc(tr.transitionId)}" data-adv-rev="${tr.revision}">${icon('xCircle', 16)}<span>Encerrar vínculo</span></button>
              </div>`
            : '';
        return `<article class="geapa-record" data-advisory-transition="${esc(tr.transitionId)}">
          <div class="geapa-record-head">
            <h4>Assessoria — ${esc(humanArea(tr.scopeKey))}</h4>
            ${statusBadge(label, tone)}
          </div>
          <p class="geapa-detail-note">
            Vínculo preservado: ${tr.linkPreserved ? 'Sim' : 'Não'} ·
            Permissões restauradas automaticamente: <strong>0</strong>
          </p>
          <p class="geapa-detail-note">Janela: ${esc(formatDatePtBr(tr.windowStartDate, '—'))} até ${esc(formatDatePtBr(tr.windowEndDateExclusive, '—'))}</p>
          ${actions}
          ${techDetails('Referência técnica', [['Transição', tr.transitionId], ['Pessoa', tr.personId], ['Função', tr.functionId]])}
        </article>`;
      })
      .join('') +
    '</div>'
  );
}

export function renderHistoryPanel(opts: {
  events: PermissionsHistoryEvent[] | null;
  filter: string;
  page: number;
  pageSize?: number;
  available: boolean;
  errorMessage?: string;
}): string {
  const dirNote = callout({
    tone: 'info',
    message: 'Este histórico exibe exclusivamente eventos de concessão, suspensão, restauração, revogação, catálogo e solicitações. O histórico cadastral de ex-membros permanece restrito ao Diretório.',
    role: 'note'
  });
  if (!opts.available) return dirNote + callout({ tone: 'info', message: 'Histórico operacional indisponível até habilitação do controlador de permissões.', role: 'status' });
  if (opts.errorMessage) return dirNote + callout({ tone: 'unavailable', message: opts.errorMessage, role: 'alert' });
  const pageSize = opts.pageSize || 10;
  const q = opts.filter.trim().toLowerCase();
  const filtered = (opts.events || []).filter((e) => !q || humanAction(e.action).toLowerCase().includes(q) || (e.reason || '').toLowerCase().includes(q) || e.targetId.toLowerCase().includes(q));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, opts.page), totalPages);
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filterBar = `<form class="geapa-perm-form" data-perm-history-filter>
    <div class="geapa-perm-field geapa-perm-field--wide">
      <label for="perm-hist-q">Filtrar histórico por ação, motivo ou referência</label>
      <input id="perm-hist-q" name="filter" type="text" value="${esc(opts.filter)}" placeholder="Ex.: revogação, aprovação, REQ_">
    </div>
    <div class="geapa-perm-actions">
      <button type="submit" class="secondary-button compact-button geapa-perm-btn">${icon('search', 16)}<span>Filtrar</span></button>
    </div>
  </form>`;

  const body = slice.length
    ? `<div class="geapa-table-wrap"><table class="geapa-table">
        <thead><tr><th>Data e hora</th><th>Evento</th><th>Motivo / justificativa</th><th>Referência</th></tr></thead>
        <tbody>${slice
          .map(
            (ev) => `<tr>
              <td>${esc(formatDateTimePtBr(ev.at, '—'))}</td>
              <td>${esc(humanAction(ev.action))}</td>
              <td>${esc(ev.reason || 'Não informado')}</td>
              <td>${esc(ev.targetId)}</td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>
      <div class="geapa-perm-pagination">
        <button type="button" class="secondary-button compact-button geapa-perm-btn" data-hist-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevronLeft', 16)}<span>Anterior</span></button>
        <span class="geapa-detail-note">Página ${page} de ${totalPages} (${filtered.length} registro${filtered.length === 1 ? '' : 's'})</span>
        <button type="button" class="secondary-button compact-button geapa-perm-btn" data-hist-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}><span>Próxima</span>${icon('chevronRight', 16)}</button>
      </div>`
    : emptyState({ iconName: 'history', title: 'Nenhum evento encontrado', description: 'Nenhum registro de concessão ou revogação corresponde ao filtro atual.' });

  return dirNote + filterBar + body;
}

export function renderPermissionsWorkspace(opts: {
  activeTab: AccessCatalogTabId;
  panelHtml: string;
  previewHtml?: string;
  feedbackHtml?: string;
}): string {
  const tabsHtml = TABS.map((t) => {
    const selected = t.id === opts.activeTab;
    return `<button type="button" class="geapa-perm-tab${selected ? ' is-active' : ''}" role="tab" id="perm-tab-${t.id}" aria-selected="${selected ? 'true' : 'false'}" aria-controls="perm-tabpanel" tabindex="${selected ? '0' : '-1'}" data-perm-tab="${t.id}">${icon(t.iconName, 16)}<span>${esc(t.label)}</span></button>`;
  }).join('');

  return `<div class="geapa-pattern geapa-pattern-library geapa-perm-workspace">
    ${header('Perfis e permissões', 'Catálogo institucional, delegações individuais, assessorias e histórico auditável resolvidos pelo Core.', '<button type="button" class="secondary-button compact-button geapa-perm-btn" data-access-refresh>Atualizar</button>')}
    <div class="geapa-perm-tablist" role="tablist" aria-label="Seções de perfis e permissões">${tabsHtml}</div>
    ${opts.feedbackHtml || ''}
    ${opts.previewHtml || ''}
    <div class="geapa-tab-panel" id="perm-tabpanel" role="tabpanel" aria-labelledby="perm-tab-${opts.activeTab}" data-perm-active-tab="${opts.activeTab}">
      ${opts.panelHtml}
    </div>
  </div>`;
}

type Host = Window & {
  PortalGeapaApi?: { apiGet: (route: string, params: Record<string, string>) => Promise<{ ok: boolean; data: AccessCatalog; message?: string }> };
  PortalGeapaNavigation?: { getRotaAtual: () => string };
};

let generation = 0;
let current: AccessCatalog | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let activeTab: AccessCatalogTabId = 'perfis';
let lookupPersonId = '';
let lookupOpFilter = '';
let loadedGrants: PermissionGrantSummary[] | null = null;
let loadedTransitions: AdvisoryTransitionSummary[] | null = null;
let loadedHistory: PermissionsHistoryEvent[] | null = null;
let historyFilter = '';
let historyPage = 1;
let feedbackHtml = '';
let pendingPreview: { preview: PermissionsPreviewResult; summary: string } | null = null;
let panelError = '';

const active = () => typeof window !== 'undefined' && (window as Host).PortalGeapaNavigation?.getRotaAtual() === 'perfis-permissoes';

function clear() {
  generation++;
  current = undefined;
  loadedGrants = null;
  loadedTransitions = null;
  loadedHistory = null;
  pendingPreview = null;
  feedbackHtml = '';
  panelError = '';
  clearTimeout(timer);
}

export function renderImpactPreviewBox(preview: PermissionsPreviewResult, summary: string): string {
  const impact = preview.preview.impact || {};
  const effect = typeof impact.effect === 'string' ? humanAction(impact.effect) : humanAction(preview.preview.action);
  const caps = Array.isArray(impact.capabilities)
    ? impact.capabilities.map((c) => humanCapability(String(c))).join('; ')
    : '';
  const deps = Array.isArray(impact.dependentGrantsAffected) ? impact.dependentGrantsAffected.length : 0;
  const selfOk = impact.selfAccessPreserved === false ? 'Verificar manualmente' : 'Sim (preservado)';
  const details = [
    summary,
    `Efeito: ${effect}`,
    caps ? `Operações: ${caps}` : '',
    `Delegações dependentes afetadas: ${deps}`,
    `Acesso próprio (SELF): ${selfOk}`
  ].filter(Boolean).join(' · ');
  return callout({
    tone: 'pending',
    title: 'Prévia de impacto — confirme para executar',
    message: details,
    actionHtml: `<div class="geapa-perm-actions">
      <button type="button" class="primary-button compact-button geapa-perm-btn" data-admin-perm-confirm>${icon('check', 16)}<span>Confirmar operação</span></button>
      <button type="button" class="secondary-button compact-button geapa-perm-btn" data-admin-perm-discard><span>Cancelar prévia</span></button>
    </div>`,
    role: 'alert'
  });
}

function paintWorkspace() {
  const el = document.getElementById('placeholder-content');
  if (!active() || !el) return;
  const client = resolvePermissionsClientFromHost();
  const available = Boolean(client);
  let panelHtml = '';
  if (activeTab === 'perfis') {
    panelHtml = renderCatalogProfilesPanel(current || null);
  } else if (activeTab === 'individuais') {
    panelHtml = renderIndividualPermissionsPanel({ personId: lookupPersonId, opFilter: lookupOpFilter, grants: loadedGrants, available, errorMessage: panelError });
  } else if (activeTab === 'assessorias') {
    panelHtml = renderAdvisoriesPanel({ transitions: loadedTransitions, available, errorMessage: panelError });
  } else {
    panelHtml = renderHistoryPanel({ events: loadedHistory, filter: historyFilter, page: historyPage, available, errorMessage: panelError });
  }
  el.classList.add('geapa-admin');
  el.innerHTML = renderPermissionsWorkspace({
    activeTab,
    panelHtml,
    feedbackHtml,
    previewHtml: pendingPreview ? renderImpactPreviewBox(pendingPreview.preview, pendingPreview.summary) : ''
  });
}

async function loadTabData(tab: AccessCatalogTabId) {
  const epoch = generation;
  panelError = '';
  const client = resolvePermissionsClientFromHost();
  if (!client || tab === 'perfis') {
    paintWorkspace();
    return;
  }
  try {
    if (tab === 'individuais' && lookupPersonId) {
      const res = await client.read({ view: 'PERSON', personId: lookupPersonId });
      if (epoch !== generation || !active()) return;
      loadedGrants = res.grants || [];
    } else if (tab === 'assessorias') {
      const res = await client.read({ view: 'ADVISORIES' });
      if (epoch !== generation || !active()) return;
      loadedTransitions = res.transitions || [];
    } else if (tab === 'historico') {
      const res = await client.read({ view: 'HISTORY' });
      if (epoch !== generation || !active()) return;
      loadedHistory = res.events || [];
    }
  } catch (err) {
    if (epoch !== generation || !active()) return;
    panelError = humanErrorMessage((err as { code?: string })?.code);
  }
  paintWorkspace();
}

async function load() {
  clear();
  const epoch = generation;
  const el = document.getElementById('placeholder-content');
  if (!active() || !el) return;
  el.classList.add('geapa-admin');
  el.textContent = 'Consultando perfis e permissões…';
  try {
    const r = await (window as Host).PortalGeapaApi?.apiGet('/admin/diretoria-competencias', { view: 'profiles' });
    if (epoch !== generation || !active()) return;
    if (!r?.ok || r.data.schemaVersion !== 'people-access-catalog-v1' || r.data.validUntil <= Date.now()) {
      throw Error(r?.message || 'Consulta não autorizada ou expirada.');
    }
    current = r.data;
    paintWorkspace();
    if (activeTab !== 'perfis') void loadTabData(activeTab);
    timer = setTimeout(() => {
      clear();
      el.innerHTML = '<p>Atualize para revalidar o acesso.</p><button type="button" class="secondary-button compact-button geapa-perm-btn" data-access-refresh>Atualizar</button>';
    }, current.validUntil - Date.now());
  } catch (e) {
    if (epoch === generation) {
      el.textContent = e instanceof Error ? e.message : 'Consulta indisponível.';
    }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('portal:navigationchange', () => {
    clear();
    if (active()) void load();
  });
  document.addEventListener('portal:act-session-cleared', () => {
    clear();
    if (active()) document.getElementById('placeholder-content')?.replaceChildren();
  });
  document.addEventListener('click', async (e) => {
    if (!active() || !(e.target instanceof Element)) return;
    if (e.target.closest('[data-access-refresh]')) {
      void load();
      return;
    }
    const tabBtn = e.target.closest<HTMLButtonElement>('[data-perm-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.permTab as AccessCatalogTabId;
      if (TABS.some((t) => t.id === next)) {
        activeTab = next;
        pendingPreview = null;
        feedbackHtml = '';
        await loadTabData(next);
        document.getElementById('perm-tab-' + next)?.focus();
      }
      return;
    }
    const pageBtn = e.target.closest<HTMLButtonElement>('[data-hist-page]');
    if (pageBtn && !pageBtn.disabled) {
      historyPage = Number(pageBtn.dataset.histPage || '1');
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-admin-perm-discard]')) {
      pendingPreview = null;
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-admin-perm-confirm]') && pendingPreview) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const req = pendingPreview.preview.request;
      pendingPreview = null;
      try {
        await client.execute(req);
        feedbackHtml = callout({ tone: 'completed', message: 'Operação confirmada e registrada no histórico.', role: 'status' });
        await loadTabData(activeTab);
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
        paintWorkspace();
      }
      return;
    }
    const grantBtn = e.target.closest<HTMLButtonElement>('[data-grant-action]');
    if (grantBtn) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const action = grantBtn.dataset.grantAction || '';
      const grantId = grantBtn.dataset.grantId || '';
      const rev = Number(grantBtn.dataset.grantRev || '0');
      const payload: Record<string, unknown> =
        action === 'GRANT_SUSPEND'
          ? { action, grantId, expectedRevision: rev, reason: 'Suspensão temporária solicitada pelo responsável', returnConditions: 'Revisão pela diretoria responsável' }
          : { action, grantId, expectedRevision: rev, reason: action === 'GRANT_RESTORE' ? 'Restauração confirmada pelo responsável' : 'Revogação registrada pelo responsável' };
      try {
        const prev = await client.preview(payload);
        pendingPreview = { preview: prev, summary: `${humanAction(action)} — concessão ${grantId}. O acesso próprio do membro permanece preservado.` };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    const advBtn = e.target.closest<HTMLButtonElement>('[data-adv-action]');
    if (advBtn) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const action = advBtn.dataset.advAction || '';
      const transitionId = advBtn.dataset.advId || '';
      const rev = Number(advBtn.dataset.advRev || '0');
      try {
        const prev = await client.preview({
          action,
          transitionId,
          expectedRevision: rev,
          justification: action === 'ADVISORY_TRANSITION_CONFIRM' ? 'Continuidade do vínculo confirmada sem restauração automática' : 'Encerramento do vínculo registrado pelo responsável'
        });
        pendingPreview = { preview: prev, summary: `${humanAction(action)}. Nenhuma permissão anterior será restaurada automaticamente.` };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
    }
  });
  document.addEventListener('submit', async (e) => {
    if (!active() || !(e.target instanceof HTMLFormElement)) return;
    if (e.target.matches('[data-perm-person-search]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      lookupPersonId = String(fd.get('personId') || '').trim();
      lookupOpFilter = String(fd.get('opFilter') || '').trim();
      await loadTabData('individuais');
      return;
    }
    if (e.target.matches('[data-perm-grant-issue-form]')) {
      e.preventDefault();
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const fd = new FormData(e.target);
      const granteeUid = String(fd.get('granteeUid') || '').trim();
      const granteePersonId = String(fd.get('granteePersonId') || '').trim();
      const granteeFunctionId = String(fd.get('granteeFunctionId') || '').trim();
      const boardId = String(fd.get('boardId') || '').trim();
      const grantKind = String(fd.get('grantKind') || 'ADVISOR_DELEGATION');
      const capability = String(fd.get('capability') || '');
      const targetAreaScopeKey = String(fd.get('targetAreaScopeKey') || '');
      const grantScopeMode = String(fd.get('grantScopeMode') || 'DATE');
      const resource = String(fd.get('resource') || '').trim();
      const expiresDate = String(fd.get('expiresDate') || '').trim();
      const approvalRef = String(fd.get('approvalRef') || '').trim();
      const expiresMs = expiresDate ? Date.parse(expiresDate + 'T23:59:59-04:00') : NaN;
      if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        feedbackHtml = callout({ tone: 'pending', message: 'Informe uma data futura válida para a concessão.', role: 'alert' });
        paintWorkspace();
        return;
      }
      const rand = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '').slice(0, 12) : Math.random().toString(16).slice(2, 14).padEnd(12, '0');
      const payload: Record<string, unknown> = {
        action: 'GRANT_ISSUE',
        grantId: `GR_${rand}`,
        grantKind,
        approvalRef,
        boardId,
        granteeUid,
        granteePersonId,
        granteeFunctionId,
        scopeKeys: [targetAreaScopeKey],
        targetAreaScopeKey,
        capabilities: [capability],
        subdelegable: false,
        grantScopeMode,
        expiresAt: expiresMs,
        singleUse: grantScopeMode === 'SINGLE_USE'
      };
      if (resource) {
        payload.targets = { allowedResources: [resource], allowedPersons: [], allowedBoards: [boardId], targetScopeKeys: [targetAreaScopeKey] };
      }
      try {
        const prev = await client.preview(payload);
        lookupPersonId = granteePersonId;
        pendingPreview = { preview: prev, summary: `Nova concessão para ${granteePersonId} até ${formatDatePtBr(expiresMs)}.` };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-perm-history-filter]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      historyFilter = String(fd.get('filter') || '').trim();
      historyPage = 1;
      paintWorkspace();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!active() || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const btn = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-perm-tab]') : null;
    if (!btn) return;
    const idx = TABS.findIndex((t) => t.id === btn.dataset.permTab);
    if (idx < 0) return;
    e.preventDefault();
    const nextIdx = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : e.key === 'ArrowRight' ? (idx + 1) % TABS.length : (idx - 1 + TABS.length) % TABS.length;
    const next = TABS[nextIdx]!.id;
    activeTab = next;
    void loadTabData(next).then(() => document.getElementById('perm-tab-' + next)?.focus());
  });
  document.addEventListener('change', (e) => {
    if (!active() || !(e.target instanceof HTMLSelectElement) || !e.target.matches('[data-access-profile]') || !current) return;
    if (current.validUntil <= Date.now()) {
      void load();
      return;
    }
    const p = current.profiles[Number(e.target.value)];
    const el = document.querySelector('[data-access-details]');
    if (p && el) el.innerHTML = profilePermissions(p);
  });
}
