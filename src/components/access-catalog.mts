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
  ACTION_LABELS,
  ADVISORY_STATE_LABELS,
  AREA_LABELS,
  GRANT_KIND_LABELS,
  SCOPE_MODE_LABELS,
  humanAction,
  humanArea,
  humanCapability,
  humanErrorMessage,
  resolvePermissionsClientFromHost,
  type AdvisoryTransitionSummary,
  type CatalogRoleEntry,
  type PermissionGrantSummary,
  type PermissionsCanonicalAct,
  type PermissionsCatalogVersion,
  type PermissionsHistoryEvent,
  type PermissionsOptionMode,
  type PermissionsPreviewResult,
  type PermissionsReadCatalog,
  type PermissionsReadHistory,
  type PermissionsReadOptions,
  type PermissionsReadPreregDrafts,
  type PermissionsReadPresidencyTasks,
  type PreregDraftSummary,
  type PresidencyTaskSummary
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

export type AccessCatalogFocus = {
  tab?: AccessCatalogTabId;
  personId?: string;
  functionId?: string;
  boardId?: string;
  areaScopeKey?: string;
  capability?: string;
  resourcePath?: string;
  mode?: string;
  returnHash?: string;
  returnLabel?: string;
};
let pendingAccessFocus: AccessCatalogFocus | undefined;
export function queueAccessCatalogFocus(focus: AccessCatalogFocus): void {
  pendingAccessFocus = { ...focus };
}

const TABS: readonly { id: AccessCatalogTabId; label: string; iconName: 'shield' | 'key' | 'users' | 'history' }[] = [
  { id: 'perfis', label: 'Perfis institucionais', iconName: 'shield' },
  { id: 'individuais', label: 'Permissões individuais', iconName: 'key' },
  { id: 'assessorias', label: 'Assessorias', iconName: 'users' },
  { id: 'historico', label: 'Histórico de concessões e revogações', iconName: 'history' }
];

const FALLBACK_MODES: readonly PermissionsOptionMode[] = [
  { code: 'DATE', label: 'Data de vencimento', requiresScopeRef: false, requiresResource: false },
  { code: 'CYCLE', label: 'Ciclo / semestre', requiresScopeRef: true, requiresResource: false },
  { code: 'PROJECT', label: 'Projeto específico', requiresScopeRef: true, requiresResource: false },
  { code: 'EVENT', label: 'Evento / atividade', requiresScopeRef: true, requiresResource: true },
  { code: 'SUBSTITUTION', label: 'Substituição temporária', requiresScopeRef: true, requiresResource: false },
  { code: 'FUNCTION_BOUND', label: 'Vínculo com a função atual', requiresScopeRef: false, requiresResource: false },
  { code: 'DOCUMENT', label: 'Documento / página específica', requiresScopeRef: false, requiresResource: true },
  { code: 'SINGLE_USE', label: 'Uso único', requiresScopeRef: false, requiresResource: true }
];

const ACT_KIND_LABELS: Record<string, string> = {
  ARCHIVED_MINUTE: 'Ata arquivada',
  APPROVED_BOARD_PROCEDURE: 'Deliberação aprovada'
};

const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  PROPOSED: 'Aguardando deliberação colegiada',
  APPROVED_BY_BOARD: 'Aprovada pela diretoria',
  ENACTED: 'Promulgada',
  REJECTED: 'Recusada'
};

const cuiabaDateIso = (offsetDays = 0, baseMs = Date.now()): string =>
  new Date(baseMs - 4 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);

const EDITABLE_DIRECTOR_ROLES: readonly string[] = [
  'DIRETOR_COMUNICACAO',
  'DIRETOR_EXTENSAO',
  'DIRETOR_RECURSOS_HUMANOS',
  'DIRETOR_FINANCEIRO',
  'DIRETOR_ADMINISTRATIVO',
  'VICE_PRESIDENTE',
  'PRESIDENTE'
];

const MANDATORY_MASK_FIELDS: readonly string[] = ['idPessoa', 'displayLabel'];

// Canonical Layer 1 active Directory fields (120_member_role_competency_catalog.gs).
// Sensitive fields (cpf, phone, contactEmail, birthDate, naturalness, sex, rga, academicReference) stay forbidden here.
const MUTABLE_DIRECTORY_MASK_FIELDS: readonly { field: string; label: string }[] = [
  { field: 'state', label: 'Situação do vínculo' },
  { field: 'categories', label: 'Categorias institucionais' },
  { field: 'functions', label: 'Funções e cargos vigentes' },
  { field: 'relations', label: 'Relações institucionais' },
  { field: 'history', label: 'Histórico institucional' }
];

const MASK_FIELD_LABEL: Record<string, string> = Object.fromEntries(
  MUTABLE_DIRECTORY_MASK_FIELDS.map((x) => [x.field, x.label]).concat([
    ['idPessoa', 'Identificador interno'],
    ['displayLabel', 'Rótulo de exibição'],
    ['academicSummary', 'Resumo acadêmico (P7-A)'],
    ['rga', 'RGA (P7-A)']
  ])
);

function diffRoleMask(beforeMask: string[], afterMask: string[]): { added: string[]; removed: string[]; changed: boolean } {
  const b = new Set(beforeMask);
  const a = new Set(afterMask);
  const added = [...a].filter((x) => !b.has(x));
  const removed = [...b].filter((x) => !a.has(x));
  return { added, removed, changed: added.length > 0 || removed.length > 0 };
}

function renderLiveCatalogDiff(roleKey: string, beforeMask: string[], afterMask: string[], scopes: string[]): string {
  const d = diffRoleMask(beforeMask, afterMask);
  const badge = d.changed
    ? statusBadge('Alteração de competência', 'pending')
    : statusBadge('Renovação de vigência sem alteração de conteúdo', 'info');
  const scopeText = scopes.length ? scopes.map(humanArea).join(', ') : 'Conforme regimento';
  const beforeTxt = beforeMask.map((f) => MASK_FIELD_LABEL[f] || f).join(', ') || 'Nenhum';
  const afterTxt = afterMask.map((f) => MASK_FIELD_LABEL[f] || f).join(', ') || 'Nenhum';
  const changesLine = d.changed
    ? [
        d.added.length ? `Incluídos: ${d.added.map((f) => MASK_FIELD_LABEL[f] || f).join(', ')}` : '',
        d.removed.length ? `Removidos: ${d.removed.map((f) => MASK_FIELD_LABEL[f] || f).join(', ')}` : ''
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Nenhuma competência alterada — apenas renovação de vigência.';
  return `<div class="geapa-record" data-cat-live-diff>
    <div class="geapa-record-head">
      <h4>Prévia Antes e Depois — ${esc(personLabel(roleKey))}</h4>
      ${badge}
    </div>
    <p class="geapa-detail-note"><strong>Escopo:</strong> ${esc(scopeText)}</p>
    <p class="geapa-detail-note"><strong>Antes:</strong> ${esc(beforeTxt)}</p>
    <p class="geapa-detail-note"><strong>Depois:</strong> ${esc(afterTxt)}</p>
    <p class="geapa-detail-note"><strong>Diferença:</strong> ${esc(changesLine)}</p>
  </div>`;
}

const profileLabel = (p: Profile) => (p.status === 'RESOLVED_ROLE' ? personLabel(p.label.replaceAll(' ', '_')) : p.label);

function actLabel(a: PermissionsCanonicalAct): string {
  const kind = ACT_KIND_LABELS[a.kind] || 'Ato institucional';
  const num = a.number ? ` nº ${a.number}` : '';
  const dt = a.date ? ` (${formatDatePtBr(a.date, '')})` : '';
  return `${kind}${num}: ${a.title}${dt}`;
}

function makeInternalId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replaceAll('-', '').slice(0, 12)
      : Math.random().toString(16).slice(2, 14).padEnd(12, '0');
  return `${prefix}_${rand}`.slice(0, 48);
}

function computeCatalogDiff(prev: PermissionsCatalogVersion | null, curr: PermissionsCatalogVersion | null): string[] {
  if (!prev || !curr || !prev.roles || !curr.roles) return [];
  const keys = new Set([...Object.keys(prev.roles), ...Object.keys(curr.roles)]);
  const changes: string[] = [];
  for (const rk of [...keys].sort()) {
    const a = prev.roles[rk];
    const b = curr.roles[rk];
    if (!a && b) {
      changes.push(`Adicionado: ${personLabel(rk)}`);
    } else if (a && !b) {
      changes.push(`Removido: ${personLabel(rk)}`);
    } else if (a && b && JSON.stringify(a) !== JSON.stringify(b)) {
      const scopeA = (a.scopes || []).join(', ');
      const scopeB = (b.scopes || []).join(', ');
      const detail = scopeA !== scopeB ? `escopos: ${scopeA || '—'} → ${scopeB || '—'}` : 'regras atualizadas';
      changes.push(`Alterado: ${personLabel(rk)} (${detail})`);
    }
  }
  return changes;
}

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

export function renderCatalogGovernanceSection(
  cat: PermissionsReadCatalog | null,
  errorMessage?: string,
  editState?: { roleKey?: string; selectedMask?: string[] | null }
): string {
  if (errorMessage) {
    return detailSection('Versionamento colegiado do catálogo', callout({ tone: 'unavailable', message: errorMessage, role: 'alert' }));
  }
  if (!cat) {
    return detailSection(
      'Versionamento colegiado do catálogo',
      callout({
        tone: 'info',
        title: 'Alterações estruturais exigem aprovação colegiada',
        message: 'Propostas de nova versão do catálogo nunca entram em vigor sozinhas e reversões sempre criam uma nova revisão rastreável sem reativar delegações expiradas.',
        role: 'note'
      })
    );
  }
  const effective = cat.versions.find((x) => x.versionId === cat.effectiveVersionId) || null;
  const sortedVersions = [...cat.versions].sort((a, b) => b.revision - a.revision);
  const structuredDecisions = cat.canonicalDecisions.filter(
    (a) => a.decision && a.decision.schemaVersion === 'catalog-collegial-decision-v1' && a.decision.outcome === 'APPROVED'
  );

  const effBanner = effective
    ? callout({
        tone: 'completed',
        title: `Versão em vigor: ${effective.versionId} (revisão ${effective.revision})`,
        message: `Vigência: ${formatDatePtBr(effective.issuedAt, '—')} até ${formatDatePtBr(effective.expiresAt, '—')} · ${effective.roleCount} cargo(s) mapeado(s).`,
        role: 'status'
      })
    : callout({
        tone: 'pending',
        title: 'Nenhuma versão do catálogo vigente neste instante',
        message: 'As permissões continuam regidas exclusivamente pelas políticas e funções ativas no Core.',
        role: 'note'
      });

  const versionsHtml = sortedVersions.length
    ? `<div class="geapa-record-grid">${sortedVersions
        .map((ver, idx) => {
          const prev = sortedVersions[idx + 1] || null;
          const diffs = computeCatalogDiff(prev, ver);
          const roleKeys = Object.keys(ver.roles || {}).sort((a, b) => boardRoleOrder(a) - boardRoleOrder(b));
          return `<article class="geapa-record" data-catalog-version="${esc(ver.versionId)}">
            <div class="geapa-record-head">
              <h4>${esc(ver.versionId)} · revisão ${ver.revision}</h4>
              ${statusBadge(ver.isEffectiveNow ? 'Vigente agora' : ver.active ? 'Fora da janela' : 'Inativa', ver.isEffectiveNow ? 'completed' : 'neutral')}
            </div>
            <p class="geapa-detail-note">Vigência: ${esc(formatDatePtBr(ver.issuedAt, '—'))} até ${esc(formatDatePtBr(ver.expiresAt, '—'))} · ${ver.roleCount} cargo(s)</p>
            ${diffs.length ? `<ul class="geapa-doc-list">${diffs.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : prev ? '<p class="geapa-detail-note">Sem diferenças estruturais em relação à versão anterior.</p>' : ''}
            ${roleKeys.length ? `<details class="geapa-perm-disclosure"><summary class="geapa-detail-note">Cargos e escopos (${roleKeys.length})</summary><ul class="geapa-doc-list">${roleKeys.map((rk) => `<li><strong>${esc(personLabel(rk))}</strong>: ${esc((ver.roles?.[rk]?.scopes || []).map(humanArea).join(', ') || 'Sem escopo')}</li>`).join('')}</ul></details>` : ''}
            ${techDetails('Referência institucional', [['Ato', ver.approvalRef || '—'], ['Norma', ver.normativeRef || '—']])}
          </article>`;
        })
        .join('')}</div>`
    : emptyState({ iconName: 'shield', title: 'Nenhuma versão publicada', description: 'O histórico de versões aparecerá aqui após a promulgação colegiada.' });

  const proposalsHtml = cat.proposals.length
    ? `<div class="geapa-record-grid">${cat.proposals
        .map((pr) => {
          const roleName = (x: string | { roleKey: string }) => personLabel(typeof x === 'string' ? x : x.roleKey);
          const added = pr.diff?.addedRoles?.map(roleName) || [];
          const removed = pr.diff?.removedRoles?.map(roleName) || [];
          const changed = pr.diff?.changedRoles?.map(roleName) || [];
          const diffSummary = [
            added.length ? `Adicionados: ${added.join(', ')}` : '',
            removed.length ? `Removidos: ${removed.join(', ')}` : '',
            changed.length ? `Alterados: ${changed.join(', ')}` : ''
          ]
            .filter(Boolean)
            .join(' · ') || 'Renovação de vigência sem alteração de conteúdo';
          const isRenewal = pr.changeKind === 'VALIDITY_RENEWAL_NO_CONTENT_CHANGE' || pr.diff?.hasChanges === false;
          const matchingEnactActs = structuredDecisions.filter(
            (a) =>
              a.decision?.action === 'CATALOG_ENACT' &&
              a.decision.proposalId === pr.proposalId &&
              a.decision.proposalRevision === pr.revision &&
              a.decision.targetVersionId === pr.targetVersionId &&
              (!pr.approvedContentHash || a.decision.approvedContentHash === pr.approvedContentHash)
          );
          const hasMatching = pr.hasMatchingApproval === true && matchingEnactActs.length > 0;
          const canEnactThis = cat.allowedActions.canEnact && pr.status === 'PROPOSED' && hasMatching && Boolean(cat.effectiveVersionId);
          const enactForm = canEnactThis
            ? `<form class="geapa-perm-form" data-catalog-enact-form>
                <input type="hidden" name="proposalId" value="${esc(pr.proposalId)}">
                <input type="hidden" name="expectedRevision" value="${pr.revision}">
                <input type="hidden" name="currentVersionId" value="${esc(cat.effectiveVersionId || '')}">
                <div class="geapa-perm-field">
                  <label for="cat-enact-dec-${esc(pr.proposalId)}">Deliberação colegiada estruturada correspondente</label>
                  <select id="cat-enact-dec-${esc(pr.proposalId)}" name="boardDecisionRef" required>${matchingEnactActs.map((a) => `<option value="${esc(a.recordId)}">${esc(actLabel(a))}</option>`).join('')}</select>
                </div>
                <div class="geapa-perm-field">
                  <label for="cat-enact-norm-${esc(pr.proposalId)}">Referência normativa</label>
                  <input id="cat-enact-norm-${esc(pr.proposalId)}" name="normativeRef" type="text" placeholder="Ex.: NORM_2026_01" required>
                </div>
                <div class="geapa-perm-actions">
                  <button type="submit" class="primary-button compact-button geapa-perm-btn" data-cat-enact-submit="${esc(pr.proposalId)}">${icon('checkCircle', 16)}<span>Promulgar (com prévia)</span></button>
                </div>
              </form>`
            : pr.status === 'PROPOSED'
              ? callout({
                  tone: 'pending',
                  title: 'Promulgação indisponível — falta prova colegiada estruturada',
                  message: 'Esta proposta está salva, mas ainda não existe deliberação aprovada e estruturada que corresponda exatamente à ação, proposta, revisão, versão, conteúdo e vigência.',
                  role: 'note'
                })
              : '';
          const holdersHtml = pr.affectedHolders && pr.affectedHolders.length
            ? `<p class="geapa-detail-note">Titulares afetados (${pr.affectedHolders.length}): ${esc(pr.affectedHolders.map((h) => `${h.displayName} (${personLabel(h.roleKey)} — ${humanArea(h.scopeKey)})`).join(', '))}</p>`
            : '';
          return `<article class="geapa-record" data-catalog-proposal="${esc(pr.proposalId)}">
            <div class="geapa-record-head">
              <h4>Proposta para ${esc(pr.targetVersionId)}</h4>
              ${statusBadge(PROPOSAL_STATUS_LABELS[pr.status] || pr.status, pr.status === 'ENACTED' ? 'completed' : pr.status === 'PROPOSED' ? 'pending' : 'neutral')}
            </div>
            <p>${esc(pr.reason)}</p>
            <p class="geapa-detail-note">${statusBadge(isRenewal ? 'Renovação de vigência sem mudança' : 'Alteração de competência', isRenewal ? 'info' : 'pending')} · Vigência prevista: ${esc(formatDatePtBr(pr.effectiveFrom, '—'))} até ${esc(formatDatePtBr(pr.expiresAt, '—'))}</p>
            <p class="geapa-detail-note">Diferenças: ${esc(diffSummary)}</p>
            ${holdersHtml}
            ${pr.boardDecisionRef ? `<p class="geapa-detail-note">Ato verificado: ${esc(pr.boardDecisionRef)} (${esc(ACT_KIND_LABELS[pr.verifiedDecisionKind || ''] || 'Deliberação')})</p>` : ''}
            ${enactForm}
            ${pr.approvedContentHash ? techDetails('Integridade da proposta', [['Proposta', pr.proposalId], ['Revisão', String(pr.revision)], ['Hash aprovado', pr.approvedContentHash.slice(0, 16) + '…']]) : ''}
          </article>`;
        })
        .join('')}</div>`
    : '<p class="geapa-detail-note">Nenhuma proposta de alteração em tramitação.</p>';

  const editableRoles = effective?.roles
    ? EDITABLE_DIRECTOR_ROLES.filter((rk) => Boolean(effective.roles?.[rk]))
    : [];
  const chosenRoleKey = editState?.roleKey && editableRoles.includes(editState.roleKey)
    ? editState.roleKey
    : editableRoles[0] || '';
  const baseRoleEntry: CatalogRoleEntry | null = chosenRoleKey && effective?.roles ? effective.roles[chosenRoleKey] || null : null;
  const beforeMask = Array.isArray(baseRoleEntry?.directoryActiveMask) ? baseRoleEntry!.directoryActiveMask! : [];
  const currentMask = editState?.selectedMask ? editState.selectedMask : beforeMask;
  const maskCheckboxes = MUTABLE_DIRECTORY_MASK_FIELDS.map((mf) => {
    const checked = currentMask.includes(mf.field);
    return `<label><input type="checkbox" name="maskField" value="${esc(mf.field)}" data-cat-mask-check${checked ? ' checked' : ''}> ${esc(mf.label)}</label>`;
  }).join('');
  const lockedNote = MANDATORY_MASK_FIELDS.map((f) => MASK_FIELD_LABEL[f] || f).join(', ');

  const proposeForm =
    cat.allowedActions.canPropose && effective && effective.roles && editableRoles.length > 0
      ? `<details class="geapa-perm-disclosure" open>
          <summary class="secondary-button compact-button geapa-perm-btn">${icon('plus', 16)}<span>Propor alteração de competência ou nova versão</span></summary>
          <form class="geapa-perm-form" data-catalog-propose-form>
            <input type="hidden" name="currentVersionId" value="${esc(effective.versionId)}">
            <div class="geapa-perm-field">
              <label for="cat-prop-role">Cargo diretivo a editar</label>
              <select id="cat-prop-role" name="roleKey" data-cat-role-select required>${editableRoles.map((rk) => `<option value="${esc(rk)}"${rk === chosenRoleKey ? ' selected' : ''}>${esc(personLabel(rk))}</option>`).join('')}</select>
            </div>
            <div class="geapa-perm-field">
              <label for="cat-prop-target">Nome da nova versão</label>
              <input id="cat-prop-target" name="targetVersionId" type="text" placeholder="Ex.: CAT_2027_01" required>
            </div>
            <div class="geapa-perm-field geapa-perm-field--wide">
              <span class="geapa-detail-note"><strong>Escopo editável pelo colegiado (exatamente 5 campos do Diretório):</strong> <code>state</code>, <code>categories</code>, <code>functions</code>, <code>relations</code> e <code>history</code>. Campos obrigatórios bloqueados na Camada 1: ${esc(lockedNote)}. Permanecem estritamente reservados (vedados a este editor): competências regimentais (<code>PEOPLE_CADASTRAL_READ</code>, <code>MEMBERS_PRIVATE_AUDIT</code>, <code>MEMBERS_BINDING_MANAGE</code>, <code>MEMBERS_DISCIPLINE_EXECUTE</code>, <code>INSTITUTIONAL_BOARD_ENACT</code>, <code>INSTITUTIONAL_NORM_MANAGE</code>, <code>INSTITUTIONAL_PARAMETER_DECIDE</code>, <code>THEME_REGULARIZE_ADMIN</code>), acesso próprio (<code>SELF</code>), CPF completo, <code>rga</code> e <code>academicReference</code>.</span>
              <div class="geapa-perm-checks">${maskCheckboxes}</div>
            </div>
            <div class="geapa-perm-field geapa-perm-field--wide" data-cat-diff-host>${renderLiveCatalogDiff(chosenRoleKey, beforeMask, currentMask, baseRoleEntry?.scopes || [])}</div>
            <div class="geapa-perm-field">
              <label for="cat-prop-start">Início da vigência</label>
              <input id="cat-prop-start" name="effectiveFrom" type="date" value="${esc(cuiabaDateIso(0))}" required>
            </div>
            <div class="geapa-perm-field">
              <label for="cat-prop-end">Fim da vigência</label>
              <input id="cat-prop-end" name="expiresDate" type="date" value="${esc(cuiabaDateIso(365))}" required>
            </div>
            <div class="geapa-perm-field">
              <label for="cat-prop-basis">Base normativa</label>
              <input id="cat-prop-basis" name="normativeBasis" type="text" minlength="5" maxlength="200" placeholder="Ex.: Estatuto e Regimento vigente" required>
            </div>
            <div class="geapa-perm-field geapa-perm-field--wide">
              <label for="cat-prop-reason">Justificativa colegiada</label>
              <textarea id="cat-prop-reason" name="reason" rows="2" minlength="10" maxlength="500" placeholder="Explique o motivo da atualização (não entra em vigor sem deliberação)." required></textarea>
            </div>
            <div class="geapa-perm-actions geapa-perm-field--wide">
              <button type="submit" class="primary-button compact-button geapa-perm-btn" data-cat-propose-submit>${icon('shield', 16)}<span>Gerar prévia da proposta</span></button>
            </div>
          </form>
        </details>`
      : '';

  const rollbackOptions = sortedVersions
    .filter((x) => x.versionId !== cat.effectiveVersionId)
    .map((x) => `<option value="${esc(x.versionId)}">${esc(x.versionId)} (revisão ${x.revision})</option>`)
    .join('');

  const rollbackActs = structuredDecisions.filter(
    (a) => a.decision?.action === 'CATALOG_ROLLBACK' && a.decision.sourceVersionId === cat.effectiveVersionId
  );

  const rollbackForm =
    cat.allowedActions.canRollback && cat.effectiveVersionId && rollbackOptions
      ? rollbackActs.length > 0
        ? `<details class="geapa-perm-disclosure">
            <summary class="secondary-button compact-button geapa-perm-btn">${icon('refresh', 16)}<span>Reverter para versão anterior</span></summary>
            <form class="geapa-perm-form" data-catalog-rollback-form>
              <input type="hidden" name="currentVersionId" value="${esc(cat.effectiveVersionId)}">
              <div class="geapa-perm-field">
                <label for="cat-rb-target">Versão anterior de destino</label>
                <select id="cat-rb-target" name="rollbackToVersionId" required>${rollbackOptions}</select>
              </div>
              <div class="geapa-perm-field">
                <label for="cat-rb-dec">Deliberação colegiada de reversão</label>
                <select id="cat-rb-dec" name="boardDecisionRef" required>${rollbackActs.map((a) => `<option value="${esc(a.recordId)}">${esc(actLabel(a))}</option>`).join('')}</select>
              </div>
              <div class="geapa-perm-field">
                <label for="cat-rb-norm">Referência normativa</label>
                <input id="cat-rb-norm" name="normativeRef" type="text" placeholder="Ex.: NORM_RB_01" required>
              </div>
              <div class="geapa-perm-field geapa-perm-field--wide">
                <label for="cat-rb-reason">Motivo da reversão</label>
                <textarea id="cat-rb-reason" name="reason" rows="2" minlength="10" maxlength="500" placeholder="Reversões criam nova revisão e não reativam delegações encerradas." required></textarea>
              </div>
              <div class="geapa-perm-actions geapa-perm-field--wide">
                <button type="submit" class="primary-button compact-button geapa-perm-btn" data-cat-rb-submit>${icon('refresh', 16)}<span>Gerar prévia de reversão</span></button>
              </div>
            </form>
          </details>`
        : callout({
            tone: 'info',
            title: 'Reversão indisponível sem deliberação própria',
            message: 'Para reverter a versão atual, é necessária uma deliberação colegiada estruturada específica de reversão.',
            role: 'note'
          })
      : '';

  return detailSection('Versionamento colegiado do catálogo', effBanner + proposeForm + rollbackForm + '<h3>Propostas</h3>' + proposalsHtml + '<h3>Versões registradas</h3>' + versionsHtml);
}

export function renderCatalogProfilesPanel(
  v: AccessCatalog | null,
  catalogData: PermissionsReadCatalog | null = null,
  catalogError = '',
  editState?: { roleKey?: string; selectedMask?: string[] | null }
): string {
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
    renderCatalogGovernanceSection(catalogData, catalogError, editState)
  );
}

export function renderIndividualPermissionsPanel(opts: {
  personId: string;
  opFilter: string;
  grants: PermissionGrantSummary[] | null;
  available: boolean;
  errorMessage?: string;
  options?: PermissionsReadOptions | null;
  selectedArea?: string;
  selectedCapability?: string;
  selectedMode?: string;
  selectedRecipientKey?: string;
  selectedResourcePath?: string;
  returnHash?: string;
  returnLabel?: string;
  selectedGrantKind?: 'ADVISOR_DELEGATION' | 'ADDITIONAL_GRANT';
  recipientSearch?: string;
  activitySearch?: string;
}): string {
  if (!opts.available) {
    return callout({
      tone: 'info',
      title: 'Gestão individual ainda não habilitada neste ambiente',
      message: 'A emissão, suspensão, restauração e revogação de delegações permanece bloqueada até habilitação explícita do controlador no Core.',
      role: 'status'
    });
  }

  const options = opts.options || null;
  const recipients = options?.recipients || [];
  const recipientOptionsHtml = recipients.length
    ? recipients
        .map((r) => {
          const code = r.institutionalCode ? ` · ${r.institutionalCode}` : '';
          const end = r.endDate ? ` (até ${formatDatePtBr(r.endDate, '')})` : '';
          const key = `${r.personId}|${r.functionId}|${r.boardId}`;
          const selected = opts.selectedRecipientKey
            ? key === opts.selectedRecipientKey
            : Boolean(opts.personId && r.personId === opts.personId);
          return `<option value="${esc(key)}"${selected ? ' selected' : ''}>${esc(r.displayName)}${esc(code)} — ${esc(personLabel(r.roleKey))}${esc(end)}</option>`;
        })
        .join('')
    : '<option value="">Nenhum destinatário elegível carregado</option>';

  const lookupOptionsHtml = recipients.length
    ? ['<option value="">Selecione um membro com função ativa</option>']
        .concat(
          recipients.map((r) => {
            const code = r.institutionalCode ? ` · ${r.institutionalCode}` : '';
            const selected = opts.personId === r.personId ? ' selected' : '';
            return `<option value="${esc(r.personId)}"${selected}>${esc(r.displayName)}${esc(code)} — ${esc(personLabel(r.roleKey))}</option>`;
          })
        )
        .join('')
    : '<option value="">Carregando destinatários autorizados…</option>';

  const toolbar = `<form class="geapa-perm-form" data-perm-person-search>
    <div class="geapa-perm-field">
      <label for="perm-lookup-person">Membro</label>
      <select id="perm-lookup-person" name="personId" required>${lookupOptionsHtml}</select>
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
    ? emptyState({ iconName: 'search', title: 'Selecione um membro para consultar', description: 'As delegações e concessões individuais serão exibidas com origem, prazo e ações protegidas por prévia de impacto.' })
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
              <p class="geapa-detail-note">${esc(SCOPE_MODE_LABELS[g.grantScopeMode] || 'Por prazo determinado')} · Validade efetiva: ${esc(formatDatePtBr(g.effectiveExpiresAt || g.expiresAt, 'Não informada'))}</p>
              ${g.targets?.allowedResources?.length ? `<p class="geapa-detail-note">Recursos: ${g.targets.allowedResources.map((r) => `<span>${esc(r)}</span>`).join(', ')}</p>` : ''}
              ${g.revokedReason ? `<p class="geapa-detail-note">Motivo: ${esc(g.revokedReason)}</p>` : ''}
              ${btns ? `<div class="geapa-perm-actions">${btns}</div>` : ''}
              ${techDetails('Referência técnica interna', [['Registro interno', g.id], ['Revisão', String(g.revision)]])}
            </article>`;
          })
          .join('')}</div>`
      : emptyState({ iconName: 'key', title: 'Nenhuma permissão encontrada', description: 'Não há concessões individuais que correspondam aos filtros aplicados.' });

  const boards = options?.boards || [];
  const areas = options?.areas || [];
  const chosenArea = opts.selectedArea && areas.includes(opts.selectedArea) ? opts.selectedArea : areas[0] || '';
  const allCaps = options?.capabilities || [];
  const areaCaps = chosenArea ? allCaps.filter((c) => c.areaScopeKey === chosenArea) : allCaps;
  const chosenCapObj = areaCaps.find((c) => c.code === opts.selectedCapability) || areaCaps[0] || null;
  const capUnavailable = chosenCapObj?.operationalTargetAvailable === false;
  const modes = options?.availableModes?.length ? options.availableModes : FALLBACK_MODES;
  const chosenModeObj = modes.find((m) => m.code === opts.selectedMode) || modes[0]!;
  const matchingResources = (options?.resources || []).filter((res) => !chosenCapObj || res.capability === chosenCapObj.code);
  const institutionalActs = options?.institutionalActs || [];

  const issueFormBody = !options
    ? callout({ tone: 'info', message: 'Carregando opções de gestão, áreas, destinatários e recursos autorizados pelo Core…', role: 'status' })
    : `<form class="geapa-perm-form" data-perm-grant-issue-form>
      <div class="geapa-perm-field">
        <label for="gi-board">Gestão</label>
        <select id="gi-board" name="boardId" data-perm-board-select required>${boards
          .map((b) => `<option value="${esc(b.id)}"${b.id === options.selectedBoardId ? ' selected' : ''}>${esc(b.name)}${b.startDate ? ' (' + esc(formatDatePtBr(b.startDate, '')) + ' — ' + esc(formatDatePtBr(b.endDate, 'atual')) + ')' : ''}</option>`)
          .join('')}</select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-area">Área responsável</label>
        <select id="gi-area" name="targetAreaScopeKey" data-perm-area-select required>${areas
          .map((code) => `<option value="${esc(code)}"${code === chosenArea ? ' selected' : ''}>${esc(AREA_LABELS[code] || code)}</option>`)
          .join('')}</select>
      </div>
      <div class="geapa-perm-field geapa-perm-field--wide">
        <label for="gi-recipient">Destinatário (nome, código GEAPA e função vigente)</label>
        <div class="geapa-perm-actions">
          <input id="gi-recipient-search" type="search" value="${esc(options.selectedBoardId ? opts.recipientSearch || '' : '')}" placeholder="Buscar destinatário por nome ou código" data-perm-recipient-search-input>
          <button type="button" class="secondary-button compact-button geapa-perm-btn" data-perm-recipient-search-btn>${icon('search', 16)}<span>Buscar</span></button>
          ${options.hasMoreRecipients ? `<button type="button" class="secondary-button compact-button geapa-perm-btn" data-perm-recipient-more><span>Carregar mais destinatários</span></button>` : ''}
        </div>
        <select id="gi-recipient" name="recipientKey" required>${recipientOptionsHtml}</select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-kind">Natureza da concessão</label>
        <select id="gi-kind" name="grantKind" data-perm-kind-select required>
          <option value="ADVISOR_DELEGATION"${opts.selectedGrantKind !== 'ADDITIONAL_GRANT' ? ' selected' : ''}>Delegação de assessoria</option>
          <option value="ADDITIONAL_GRANT"${opts.selectedGrantKind === 'ADDITIONAL_GRANT' ? ' selected' : ''}>Concessão adicional da Presidência</option>
        </select>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-cap">Operação autorizada</label>
        <select id="gi-cap" name="capability" data-perm-cap-select required>${areaCaps
          .map((c) => `<option value="${esc(c.code)}"${chosenCapObj?.code === c.code ? ' selected' : ''}>${esc(c.label)}${c.operationalTargetAvailable ? '' : ' (indisponível)'}</option>`)
          .join('')}</select>
      </div>
      ${capUnavailable ? `<div class="geapa-perm-field geapa-perm-field--wide">${callout({ tone: 'unavailable', title: 'Módulo de destino indisponível', message: chosenCapObj?.unavailableReason || 'Esta operação ainda não possui tela operacional integrada. Nenhuma concessão ineficaz pode ser emitida.', role: 'alert' })}</div>` : ''}
      <div class="geapa-perm-field">
        <label for="gi-mode">Modalidade de validade</label>
        <select id="gi-mode" name="grantScopeMode" data-perm-mode-select required>${modes
          .map((m) => `<option value="${esc(m.code)}"${chosenModeObj.code === m.code ? ' selected' : ''}>${esc(m.label)}</option>`)
          .join('')}</select>
      </div>
      ${chosenModeObj.requiresScopeRef ? `<div class="geapa-perm-field"><label for="gi-scope-ref">${esc(chosenModeObj.code === 'CYCLE' ? 'Ciclo / semestre' : chosenModeObj.code === 'PROJECT' ? 'Identificação do projeto' : chosenModeObj.code === 'EVENT' ? 'Evento de referência' : 'Ato de substituição')}</label><input id="gi-scope-ref" name="scopeRef" type="text" placeholder="Ex.: 2026-2" required></div>` : ''}
      ${chosenModeObj.requiresResource || matchingResources.length ? `<div class="geapa-perm-field geapa-perm-field--wide"><label for="gi-resource">Recurso autorizado (título e data)</label><div class="geapa-perm-actions"><input id="gi-activity-search" type="search" value="${esc(opts.activitySearch || '')}" placeholder="Buscar atividade ou recurso" data-perm-activity-search-input><button type="button" class="secondary-button compact-button geapa-perm-btn" data-perm-activity-search-btn>${icon('search', 16)}<span>Buscar</span></button>${options.hasMoreActivities ? `<button type="button" class="secondary-button compact-button geapa-perm-btn" data-perm-activity-more><span>Carregar mais atividades</span></button>` : ''}</div><select id="gi-resource" name="resource"${chosenModeObj.requiresResource ? ' required' : ''}>${matchingResources.length ? matchingResources.map((r) => `<option value="${esc(r.resource)}"${opts.selectedResourcePath && r.resource === opts.selectedResourcePath ? ' selected' : ''}>${esc(r.title)}${r.date ? ' — ' + esc(formatDatePtBr(r.date, '')) : ''}</option>`).join('') : '<option value="">Nenhum recurso elegível encontrado</option>'}</select></div>` : ''}
      <div class="geapa-perm-field">
        <label for="gi-expires">Prazo solicitado até</label>
        <input id="gi-expires" name="expiresDate" type="date" value="${esc(cuiabaDateIso(7))}" required>
      </div>
      <div class="geapa-perm-field">
        <label for="gi-approval">Referência a ato institucional</label>
        ${institutionalActs.length
          ? `<select id="gi-approval" name="approvalRef" required>${institutionalActs.map((a) => `<option value="${esc(a.recordId)}">${esc(actLabel(a))}</option>`).join('')}</select>`
          : `<input id="gi-approval" name="approvalRef" type="text" placeholder="Informe o número/referência da deliberação" required>`}
      </div>
      <div class="geapa-perm-field geapa-perm-field--wide">
        <label for="gi-reason">Justificativa institucional</label>
        <input id="gi-reason" name="reason" type="text" maxlength="300" placeholder="Descreva brevemente a finalidade desta permissão">
      </div>
      ${(options.subdelegableGrants || []).length
        ? `<div class="geapa-perm-field geapa-perm-field--wide">
            <label for="gi-source-grant">Concessão de origem para repasse (opcional — PERM-15)</label>
            <select id="gi-source-grant" name="sourceGrantId">
              <option value="">Concessão direta pela função vigente (sem repasse)</option>
              ${(options.subdelegableGrants || []).map((sg) => `<option value="${esc(sg.id)}">${esc(sg.id)} · ${esc(sg.capabilities.map(humanCapability).join(', '))} · até ${esc(formatDatePtBr(sg.expiresAt, '—'))}${sg.suspended ? ' (suspensa)' : ''}</option>`).join('')}
            </select>
          </div>`
        : ''}
      <div class="geapa-perm-field geapa-perm-field--wide">
        <label class="geapa-perm-check-inline"><input type="checkbox" name="subdelegable" value="true"> Permitir repasse pelo responsável (subdelegação desabilitada por padrão)</label>
      </div>
      ${options.canIntervene
        ? `<fieldset class="geapa-perm-field geapa-perm-field--wide geapa-record" data-presidential-intervention-box>
            <legend>Intervenção Presidencial Formal (distinta de justificativa comum — PERM-04)</legend>
            <label class="geapa-perm-check-inline"><input type="checkbox" name="formalPresidentialIntervention" value="true"> Registrar formalmente como intervenção presidencial excepcional na área</label>
            <label for="gi-intervention-justification">Fundamentação específica da intervenção presidencial</label>
            <textarea id="gi-intervention-justification" name="interventionJustification" rows="2" maxlength="500" placeholder="Obrigatória quando marcada a intervenção formal. Não substitui nem se confunde com o motivo comum acima."></textarea>
          </fieldset>`
        : ''}
      <div class="geapa-perm-actions geapa-perm-field--wide">
        <button type="submit" class="primary-button compact-button geapa-perm-btn"${capUnavailable ? ' disabled' : ''}>${icon('shield', 16)}<span>Gerar prévia de impacto</span></button>
      </div>
      <p class="geapa-detail-note geapa-perm-field--wide">As chaves internas da conta e da função são resolvidas exclusivamente pelo Core. Nenhuma permissão é gravada antes da conferência da prévia de impacto.</p>
    </form>`;

  const issueForm = `<details class="geapa-perm-disclosure"${options ? ' open' : ''}>
    <summary class="secondary-button compact-button geapa-perm-btn">${icon('plus', 16)}<span>Emitir nova permissão ou delegação</span></summary>
    ${issueFormBody}
  </details>`;

  const returnBar = opts.returnHash
    ? `<div class="geapa-perm-actions"><button type="button" class="secondary-button compact-button geapa-perm-btn" data-access-return="${esc(opts.returnHash)}"><span>${esc(opts.returnLabel || 'Voltar')}</span></button></div>`
    : '';
  return detailSection('Consultar permissões individuais', returnBar + toolbar + issueForm + body);
}

export function renderPresidencyTasksAndPreregPanel(opts: {
  options: PermissionsReadOptions | null;
  tasks: PresidencyTaskSummary[] | null;
  drafts: PreregDraftSummary[] | null;
  canAssign: boolean;
  canDirectRegisterAdmission?: boolean;
}): string {
  const parts: string[] = [];
  if (opts.canAssign && opts.options) {
    const recOpts = (opts.options.recipients || [])
      .map((r) => `<option value="${esc(r.personId + '|' + r.functionId + '|' + r.boardId)}">${esc(r.displayName)}${r.institutionalCode ? ' (' + esc(r.institutionalCode) + ')' : ''} — ${esc(personLabel(r.roleKey))}</option>`)
      .join('');
    parts.push(
      detailSection(
        'Distribuir tarefa de apoio da Presidência (PERM-09)',
        `<p class="geapa-detail-note">A tarefa organiza demandas operacionais de assessoria e <strong>nunca concede poderes presidenciais</strong>.</p>
        <form class="geapa-perm-form" data-presidency-task-form>
          <div class="geapa-perm-field geapa-perm-field--wide">
            <label for="pt-assignee">Assessor ou destinatário</label>
            <select id="pt-assignee" name="assigneeKey" required>${recOpts || '<option value="">Nenhum destinatário elegível</option>'}</select>
          </div>
          <div class="geapa-perm-field">
            <label for="pt-title">Título da tarefa</label>
            <input id="pt-title" name="title" type="text" minlength="5" maxlength="160" placeholder="Ex.: Consolidar pauta de acompanhamento" required>
          </div>
          <div class="geapa-perm-field">
            <label for="pt-scope-ref">Referência de pauta ou demanda</label>
            <input id="pt-scope-ref" name="scopeRef" type="text" minlength="3" maxlength="80" placeholder="Ex.: PAUTA_2026_12" required>
          </div>
          <div class="geapa-perm-actions geapa-perm-field--wide">
            <button type="submit" class="primary-button compact-button geapa-perm-btn" data-pt-assign-submit>${icon('plus', 16)}<span>Atribuir tarefa de apoio</span></button>
          </div>
        </form>` +
          ((opts.tasks || []).length
            ? `<div class="geapa-record-grid">${(opts.tasks || []).map((tk) => `<article class="geapa-record" data-assigned-task="${esc(tk.taskId)}">
                <div class="geapa-record-head">
                  <h4>${esc(tk.title)}</h4>
                  ${statusBadge(tk.status === 'ACKNOWLEDGED' ? 'Recebimento confirmado' : 'Aguardando confirmação', tk.status === 'ACKNOWLEDGED' ? 'completed' : 'pending')}
                </div>
                <p class="geapa-detail-note">Ref.: ${esc(tk.scopeRef)} · Poderes presidenciais: não</p>
              </article>`).join('')}</div>`
            : '')
      )
    );
  }
  if ((opts.drafts || []).length || opts.canDirectRegisterAdmission) {
    const statusInfo = (dr: PreregDraftSummary): { label: string; tone: 'completed' | 'pending' | 'unavailable' | 'info' } => {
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
    const linkedSummary = (dr: PreregDraftSummary): string => {
      if (!dr.linkedEnrollmentId) return 'Vínculo criado: não · Convite enviado: não';
      const segs = [dr.linkedMemberActive ? 'Vínculo criado: ativo' : 'Vínculo criado: pendente'];
      if (dr.linkedEnrollmentStatus === 'DECLINED') segs.push('Convite: recusado pelo candidato');
      else if (dr.linkedEnrollmentStatus === 'CANCELLED') segs.push('Ingresso: cancelado');
      else if (dr.linkedEnrollmentStatus === 'ACCEPTED') segs.push('Convite: aceito');
      else if (dr.linkedInvitationSent) segs.push('Convite: disponível no Portal');
      else segs.push('Convite: não enviado');
      return segs.join(' · ');
    };
    const actionLabelMap: Record<string, string> = {
      CONFIRM_FOR_ADMISSION: 'Confirmar pré-cadastro para ingresso (RH)',
      RETURN_FOR_REVISION: 'Devolver para ajuste do assessor',
      REJECT: 'Recusar definitivamente (encerra sem criar ingresso)'
    };
    const directBox = opts.canDirectRegisterAdmission
      ? `<div class="geapa-perm-actions" data-prereg-direct-box><button type="button" class="primary-button compact-button geapa-perm-btn" data-prereg-direct-admission>${icon('plus', 16)}<span>Registrar ingresso direto (RH)</span></button><p class="geapa-detail-note">Como titular de RH, utilize o ingresso direto — o preparo em rascunho é exclusivo do assessor delegado.</p></div>`
      : '';
    parts.push(
      detailSection(
        'Pré-cadastros de ingresso (RH — PERM-19)',
        directBox +
        ((opts.drafts || []).length ? `<div class="geapa-record-grid">${(opts.drafts || []).map((dr) => {
          const st = statusInfo(dr);
          const acts = Array.isArray(dr.allowedActions) ? dr.allowedActions : [];
          const reviewActs = acts.filter((a) => ['CONFIRM_FOR_ADMISSION', 'RETURN_FOR_REVISION', 'REJECT'].includes(a));
          const canUpdate = acts.includes('UPDATE');
          const canLink = acts.includes('LINK_ENROLLMENT');
          return `<article class="geapa-record" data-admin-prereg="${esc(dr.draftId)}">
            <div class="geapa-record-head">
              <h4>${esc(dr.candidateDisplayName)}</h4>
              ${statusBadge(st.label, st.tone)}
            </div>
            <p class="geapa-detail-note">${esc(dr.candidateEmail)} · Curso: ${esc(dr.courseCode)} · ${esc(linkedSummary(dr))}</p>
            <p>${esc(dr.notes)}</p>
            ${dr.legacyStatusIncompatible || dr.status === 'CONFIRMED_AWAITING_PRESIDENCY' ? `<p class="geapa-detail-note">Registro histórico preservado somente para leitura. A avaliação presidencial no ingresso ordinário foi revogada.</p>` : ''}
            ${canLink ? `<div class="geapa-perm-actions"><button type="button" class="primary-button compact-button geapa-perm-btn" data-prereg-continue-admission="${esc(dr.draftId)}">${icon('checkCircle', 16)}<span>Prosseguir para ingresso do candidato</span></button></div>` : ''}
            ${reviewActs.length ? `<form class="geapa-perm-form" data-admin-prereg-review-form>
              <input type="hidden" name="draftId" value="${esc(dr.draftId)}">
              <input type="hidden" name="expectedRevision" value="${dr.revision}">
              <div class="geapa-perm-field"><label for="apr-dec-${esc(dr.draftId)}">Decisão do RH</label><select id="apr-dec-${esc(dr.draftId)}" name="decision">${reviewActs.map((a) => `<option value="${esc(a)}">${esc(actionLabelMap[a] || a)}</option>`).join('')}</select></div>
              <div class="geapa-perm-field geapa-perm-field--wide"><label for="apr-rsn-${esc(dr.draftId)}">Motivo</label><input id="apr-rsn-${esc(dr.draftId)}" name="reason" type="text" minlength="10" maxlength="300" required></div>
              <div class="geapa-perm-actions geapa-perm-field--wide"><button type="submit" class="primary-button compact-button geapa-perm-btn" data-admin-prereg-review-btn="${esc(dr.draftId)}">${icon('checkCircle', 16)}<span>Registrar conferência</span></button></div>
            </form>` : ''}
            ${canUpdate ? `<form class="geapa-perm-form" data-admin-prereg-update-form>
              <input type="hidden" name="draftId" value="${esc(dr.draftId)}">
              <input type="hidden" name="expectedRevision" value="${dr.revision}">
              <div class="geapa-perm-field"><label for="apu-name-${esc(dr.draftId)}">Nome completo</label><input id="apu-name-${esc(dr.draftId)}" name="candidateDisplayName" type="text" value="${esc(dr.candidateDisplayName)}" minlength="3" maxlength="160" required></div>
              <div class="geapa-perm-field"><label for="apu-email-${esc(dr.draftId)}">E-mail informado</label><input id="apu-email-${esc(dr.draftId)}" name="candidateEmail" type="email" value="${esc(dr.candidateEmail)}" maxlength="160" required></div>
              <div class="geapa-perm-field"><label for="apu-course-${esc(dr.draftId)}">Código do curso</label><input id="apu-course-${esc(dr.draftId)}" name="courseCode" type="text" value="${esc(dr.courseCode)}" maxlength="40" required></div>
              <div class="geapa-perm-field geapa-perm-field--wide"><label for="apu-notes-${esc(dr.draftId)}">Observações ajustadas</label><textarea id="apu-notes-${esc(dr.draftId)}" name="notes" rows="2" minlength="5" maxlength="500" required>${esc(dr.notes)}</textarea></div>
              <div class="geapa-perm-actions geapa-perm-field--wide"><button type="submit" class="primary-button compact-button geapa-perm-btn" data-admin-prereg-update-btn="${esc(dr.draftId)}">${icon('check', 16)}<span>Reenviar pré-cadastro ao RH</span></button></div>
            </form>` : ''}
          </article>`;
        }).join('')}</div>` : '')
      )
    );
  }
  return parts.join('');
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
          ${techDetails('Referência técnica interna', [['Transição', tr.transitionId], ['Pessoa', tr.personId], ['Função', tr.functionId]])}
        </article>`;
      })
      .join('') +
    '</div>'
  );
}

export function renderHistoryPanel(opts: {
  events: PermissionsHistoryEvent[] | null;
  filter: string;
  areaFilter?: string;
  actionFilter?: string;
  page: number;
  hasMore?: boolean;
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

  const slice = opts.events || [];
  const hasMore = opts.hasMore === true;
  const page = Math.max(1, opts.page);

  const areaOptions = ['<option value="">Todas as áreas autorizadas</option>']
    .concat(
      Object.entries(AREA_LABELS)
        .filter(([k]) => k !== 'GERAL')
        .map(([code, label]) => `<option value="${esc(code)}"${opts.areaFilter === code ? ' selected' : ''}>${esc(label)}</option>`)
    )
    .join('');

  const actionOptions = ['<option value="">Todas as ações</option>']
    .concat(
      Object.entries(ACTION_LABELS).map(([code, label]) => `<option value="${esc(code)}"${opts.actionFilter === code ? ' selected' : ''}>${esc(label)}</option>`)
    )
    .join('');

  const filterBar = `<form class="geapa-perm-form" data-perm-history-filter>
    <div class="geapa-perm-field">
      <label for="perm-hist-area">Área</label>
      <select id="perm-hist-area" name="areaScopeKey">${areaOptions}</select>
    </div>
    <div class="geapa-perm-field">
      <label for="perm-hist-action">Ação</label>
      <select id="perm-hist-action" name="action">${actionOptions}</select>
    </div>
    <div class="geapa-perm-field">
      <label for="perm-hist-q">Filtrar por referência</label>
      <input id="perm-hist-q" name="filter" type="text" value="${esc(opts.filter)}" placeholder="Ex.: GR_, REQ_">
    </div>
    <div class="geapa-perm-actions">
      <button type="submit" class="secondary-button compact-button geapa-perm-btn">${icon('search', 16)}<span>Filtrar</span></button>
    </div>
  </form>`;

  const paginationBar = `<div class="geapa-perm-pagination">
        <button type="button" class="secondary-button compact-button geapa-perm-btn" data-hist-reset ${page <= 1 ? 'disabled' : ''}>${icon('chevronLeft', 16)}<span>Voltar ao início</span></button>
        <span class="geapa-detail-note">Página ${page} (${slice.length} registro${slice.length === 1 ? '' : 's'} nesta página)</span>
        <button type="button" class="secondary-button compact-button geapa-perm-btn" data-hist-next ${!hasMore ? 'disabled' : ''}><span>${slice.length === 0 && hasMore ? 'Continuar busca' : 'Próxima página'}</span>${icon('chevronRight', 16)}</button>
      </div>`;

  const body = slice.length
    ? `<div class="geapa-table-wrap"><table class="geapa-table">
        <thead><tr><th>Data e hora</th><th>Evento</th><th>Área</th><th>Motivo / justificativa</th><th>Referência</th></tr></thead>
        <tbody>${slice
          .map(
            (ev) => `<tr>
              <td>${esc(formatDateTimePtBr(ev.at, '—'))}</td>
              <td>${esc(humanAction(ev.action))}</td>
              <td>${esc(humanArea(ev.areaScopeKey))}</td>
              <td>${esc(ev.reason || 'Não informado')}</td>
              <td>${esc(ev.targetId)}</td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>
      ${paginationBar}`
    : hasMore
      ? callout({
          tone: 'info',
          title: 'Existem mais registros adiante',
          message: 'Nenhum evento correspondeu aos filtros nas páginas verificadas até agora. Continue a busca para examinar as próximas páginas.',
          actionHtml: `<div class="geapa-perm-actions"><button type="button" class="primary-button compact-button geapa-perm-btn" data-hist-next>${icon('chevronRight', 16)}<span>Continuar busca</span></button><button type="button" class="secondary-button compact-button geapa-perm-btn" data-hist-reset><span>Voltar ao início</span></button></div>`,
          role: 'status'
        })
      : emptyState({ iconName: 'history', title: 'Nenhum evento encontrado', description: 'Nenhum registro de concessão ou revogação corresponde aos filtros atuais.' });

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
let selectedArea = '';
let selectedCapability = '';
let selectedMode = 'DATE';
let selectedRecipientKey = '';
let focusedBoardId = '';
let focusedResourcePath = '';
let returnHash = '';
let returnLabel = '';
let selectedGrantKind: 'ADVISOR_DELEGATION' | 'ADDITIONAL_GRANT' = 'ADVISOR_DELEGATION';
let optionsRecipientSearch = '';
let optionsActivitySearch = '';
let catEditRoleKey = '';
let catEditMask: string[] | null = null;
let loadedOptions: PermissionsReadOptions | null = null;
let loadedCatalog: PermissionsReadCatalog | null = null;
let catalogError = '';
let loadedGrants: PermissionGrantSummary[] | null = null;
let loadedTransitions: AdvisoryTransitionSummary[] | null = null;
let loadedTasks: PresidencyTaskSummary[] | null = null;
let loadedPreregDrafts: PreregDraftSummary[] | null = null;
let loadedPreregDirectRegister = false;
let loadedHistory: PermissionsHistoryEvent[] | null = null;
let historyFilter = '';
let historyAreaFilter = '';
let historyActionFilter = '';
let historyCursor: string | null = null;
let historyHasMore = false;
let historyPage = 1;
let feedbackHtml = '';
let pendingPreview: { preview: PermissionsPreviewResult; summary: string; requestedExpiresAt?: number | null } | null = null;
let panelError = '';

const active = () => typeof window !== 'undefined' && (window as Host).PortalGeapaNavigation?.getRotaAtual() === 'perfis-permissoes';

function clear() {
  generation++;
  current = undefined;
  loadedOptions = null;
  loadedCatalog = null;
  catalogError = '';
  loadedGrants = null;
  loadedTransitions = null;
  loadedTasks = null;
  loadedPreregDrafts = null;
  loadedPreregDirectRegister = false;
  loadedHistory = null;
  historyCursor = null;
  historyHasMore = false;
  historyPage = 1;
  pendingPreview = null;
  feedbackHtml = '';
  panelError = '';
  selectedRecipientKey = '';
  focusedBoardId = '';
  focusedResourcePath = '';
  returnHash = '';
  returnLabel = '';
  selectedGrantKind = 'ADVISOR_DELEGATION';
  clearTimeout(timer);
}

export function renderImpactPreviewBox(preview: PermissionsPreviewResult, summary: string, requestedExpiresAt?: number | null): string {
  const impact = preview.preview.impact || {};
  const effect = typeof impact.effect === 'string' ? humanAction(impact.effect) : humanAction(preview.preview.action);
  const caps = Array.isArray(impact.capabilities)
    ? impact.capabilities.map((c) => humanCapability(String(c))).join('; ')
    : '';
  const deps = Array.isArray(impact.dependentGrantsAffected) ? impact.dependentGrantsAffected.length : 0;
  const selfOk = impact.selfAccessPreserved === false ? 'Verificar manualmente' : 'Sim (preservado)';
  const effExp = typeof impact.effectiveExpiresAt === 'number' ? impact.effectiveExpiresAt : null;
  const capped = effExp !== null && typeof requestedExpiresAt === 'number' && effExp < requestedExpiresAt;
  const details = [
    summary,
    `Efeito: ${effect}`,
    caps ? `Operações: ${caps}` : '',
    effExp !== null ? `Vencimento efetivo calculado pelo Core: ${formatDatePtBr(effExp)}${capped ? ' (limitado abaixo do prazo solicitado)' : ''}` : '',
    `Delegações dependentes afetadas: ${deps}`,
    `Acesso próprio (SELF): ${selfOk}`
  ]
    .filter(Boolean)
    .join(' · ');
  const internalNote = `ID interno gerado: ${preview.request.operationId.slice(0, 12)}… · Se o estado mudar antes da confirmação, uma nova prévia será exigida.`;
  return callout({
    tone: 'pending',
    title: 'Prévia de impacto — confirme para executar',
    message: details + ' · ' + internalNote,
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
    panelHtml = renderCatalogProfilesPanel(current || null, loadedCatalog, catalogError, { roleKey: catEditRoleKey, selectedMask: catEditMask });
  } else if (activeTab === 'individuais') {
    panelHtml = renderIndividualPermissionsPanel({
      personId: lookupPersonId,
      opFilter: lookupOpFilter,
      grants: loadedGrants,
      available,
      errorMessage: panelError,
      options: loadedOptions,
      selectedArea,
      selectedCapability,
      selectedMode,
      selectedRecipientKey,
      selectedResourcePath: focusedResourcePath,
      returnHash,
      returnLabel,
      selectedGrantKind,
      recipientSearch: optionsRecipientSearch,
      activitySearch: optionsActivitySearch
    });
  } else if (activeTab === 'assessorias') {
    panelHtml =
      renderAdvisoriesPanel({ transitions: loadedTransitions, available, errorMessage: panelError }) +
      renderPresidencyTasksAndPreregPanel({
        options: loadedOptions,
        tasks: loadedTasks,
        drafts: loadedPreregDrafts,
        canAssign: loadedOptions?.canAssignPresidencyTask === true,
        canDirectRegisterAdmission: loadedPreregDirectRegister
      });
  } else {
    panelHtml = renderHistoryPanel({
      events: loadedHistory,
      filter: historyFilter,
      areaFilter: historyAreaFilter,
      actionFilter: historyActionFilter,
      page: historyPage,
      hasMore: historyHasMore,
      available,
      errorMessage: panelError
    });
  }
  el.classList.add('geapa-admin');
  el.innerHTML = renderPermissionsWorkspace({
    activeTab,
    panelHtml,
    feedbackHtml,
    previewHtml: pendingPreview ? renderImpactPreviewBox(pendingPreview.preview, pendingPreview.summary, pendingPreview.requestedExpiresAt) : ''
  });
}

async function loadHistoryPage(resetCursor: boolean) {
  const epoch = generation;
  const client = resolvePermissionsClientFromHost();
  if (!client) return;
  if (resetCursor) {
    historyCursor = null;
    historyPage = 1;
  }
  const query: { view: 'HISTORY'; limit: number; cursor?: string | null; areaScopeKey?: string; action?: string; targetId?: string } = {
    view: 'HISTORY',
    limit: 15
  };
  if (historyCursor) query.cursor = historyCursor;
  if (historyAreaFilter) query.areaScopeKey = historyAreaFilter;
  if (historyActionFilter) query.action = historyActionFilter;
  if (historyFilter.trim()) query.targetId = historyFilter.trim();
  const res = (await client.read(query)) as PermissionsReadHistory;
  if (epoch !== generation || !active()) return;
  loadedHistory = res.events || [];
  historyCursor = res.nextCursor || null;
  historyHasMore = res.hasMore === true;
}

async function loadTabData(tab: AccessCatalogTabId) {
  const epoch = generation;
  panelError = '';
  catalogError = '';
  const client = resolvePermissionsClientFromHost();
  if (!client) {
    paintWorkspace();
    return;
  }
  try {
    if (tab === 'perfis') {
      try {
        const res = await client.read({ view: 'CATALOG' });
        if (epoch !== generation || !active()) return;
        loadedCatalog = res;
      } catch (err) {
        if (epoch !== generation || !active()) return;
        catalogError = humanErrorMessage((err as { code?: string })?.code);
      }
    } else if (tab === 'individuais') {
      const reqBoardId = loadedOptions?.selectedBoardId || focusedBoardId;
      loadedOptions = await client.read({
        view: 'OPTIONS',
        ...(reqBoardId ? { boardId: reqBoardId } : {}),
        ...(optionsRecipientSearch ? { recipientSearch: optionsRecipientSearch } : {}),
        ...(optionsActivitySearch ? { activitySearch: optionsActivitySearch } : {})
      });
      if (epoch !== generation || !active()) return;
      focusedBoardId = '';
      if (lookupPersonId) {
        const res = await client.read({ view: 'PERSON', personId: lookupPersonId });
        if (epoch !== generation || !active()) return;
        loadedGrants = res.grants || [];
      }
    } else if (tab === 'assessorias') {
      const res = await client.read({ view: 'ADVISORIES' });
      if (epoch !== generation || !active()) return;
      loadedTransitions = res.transitions || [];
      if (!loadedOptions) {
        try {
          loadedOptions = await client.read({ view: 'OPTIONS' });
        } catch { /* optional */ }
      }
      if (loadedOptions?.canAssignPresidencyTask) {
        try {
          const tkRes = (await client.read({ view: 'PRESIDENCY_TASKS' })) as PermissionsReadPresidencyTasks;
          loadedTasks = tkRes.tasks || [];
        } catch { loadedTasks = []; }
      }
      try {
        const drRes = (await client.read({ view: 'PREREG_DRAFTS' })) as PermissionsReadPreregDrafts;
        loadedPreregDrafts = drRes.drafts || [];
        loadedPreregDirectRegister = drRes.canDirectRegisterAdmission === true;
      } catch { loadedPreregDrafts = []; loadedPreregDirectRegister = false; }
    } else if (tab === 'historico') {
      await loadHistoryPage(true);
    }
  } catch (err) {
    if (epoch !== generation || !active()) return;
    panelError = humanErrorMessage((err as { code?: string })?.code);
  }
  paintWorkspace();
}

async function load() {
  clear();
  if (pendingAccessFocus) {
    const f = pendingAccessFocus;
    pendingAccessFocus = undefined;
    if (f.tab && TABS.some((t) => t.id === f.tab)) activeTab = f.tab;
    else if (f.personId) activeTab = 'individuais';
    if (f.personId) lookupPersonId = f.personId;
    if (f.areaScopeKey) selectedArea = f.areaScopeKey;
    if (f.personId && f.functionId) {
      selectedRecipientKey = `${f.personId}|${f.functionId}|${f.boardId || ''}`;
    }
    if (f.boardId) focusedBoardId = f.boardId;
    if (f.capability) selectedCapability = f.capability;
    if (f.mode) selectedMode = f.mode;
    if (f.resourcePath) focusedResourcePath = f.resourcePath;
    if (f.returnHash) returnHash = f.returnHash;
    if (f.returnLabel) returnLabel = f.returnLabel;
  }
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
    void loadTabData(activeTab);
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
    pendingAccessFocus = undefined;
    clear();
    if (active()) document.getElementById('placeholder-content')?.replaceChildren();
  });
  document.addEventListener('click', async (e) => {
    if (!active() || !(e.target instanceof Element)) return;
    if (e.target.closest('[data-access-refresh]')) {
      void load();
      return;
    }
    const retBtn = e.target.closest<HTMLButtonElement>('[data-access-return]');
    if (retBtn && retBtn.dataset.accessReturn) {
      const target = retBtn.dataset.accessReturn;
      location.hash = target.startsWith('#') ? target : '#' + target;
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
    if (e.target.closest('[data-perm-recipient-search-btn]')) {
      const inp = document.querySelector<HTMLInputElement>('[data-perm-recipient-search-input]');
      optionsRecipientSearch = inp?.value.trim() || '';
      await loadTabData('individuais');
      return;
    }
    if (e.target.closest('[data-perm-recipient-more]') && loadedOptions?.nextRecipientCursor) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const more = await client.read({
        view: 'OPTIONS',
        ...(loadedOptions.selectedBoardId ? { boardId: loadedOptions.selectedBoardId } : {}),
        ...(optionsRecipientSearch ? { recipientSearch: optionsRecipientSearch } : {}),
        recipientCursor: loadedOptions.nextRecipientCursor
      });
      const seen = new Set(loadedOptions.recipients.map((r) => r.personId + '|' + r.functionId));
      const merged = loadedOptions.recipients.concat(more.recipients.filter((r) => !seen.has(r.personId + '|' + r.functionId)));
      loadedOptions = {
        ...more,
        recipients: merged,
        resources: loadedOptions.resources,
        hasMoreActivities: Boolean(loadedOptions.hasMoreActivities),
        nextActivityCursor: loadedOptions.nextActivityCursor ?? null
      };
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-perm-activity-search-btn]')) {
      const inp = document.querySelector<HTMLInputElement>('[data-perm-activity-search-input]');
      optionsActivitySearch = inp?.value.trim() || '';
      await loadTabData('individuais');
      return;
    }
    if (e.target.closest('[data-perm-activity-more]') && loadedOptions?.nextActivityCursor) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      const more = await client.read({
        view: 'OPTIONS',
        ...(loadedOptions.selectedBoardId ? { boardId: loadedOptions.selectedBoardId } : {}),
        ...(optionsActivitySearch ? { activitySearch: optionsActivitySearch } : {}),
        activityCursor: loadedOptions.nextActivityCursor
      });
      const seen = new Set(loadedOptions.resources.map((r) => r.resource + '|' + r.capability));
      const merged = loadedOptions.resources.concat(more.resources.filter((r) => !seen.has(r.resource + '|' + r.capability)));
      loadedOptions = {
        ...more,
        resources: merged,
        recipients: loadedOptions.recipients,
        hasMoreRecipients: Boolean(loadedOptions.hasMoreRecipients),
        nextRecipientCursor: loadedOptions.nextRecipientCursor ?? null
      };
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-hist-reset]')) {
      try {
        await loadHistoryPage(true);
      } catch (err) {
        panelError = humanErrorMessage((err as { code?: string })?.code);
      }
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-hist-next]') && historyHasMore && historyCursor) {
      try {
        historyPage += 1;
        await loadHistoryPage(false);
      } catch (err) {
        panelError = humanErrorMessage((err as { code?: string })?.code);
      }
      paintWorkspace();
      return;
    }
    if (e.target.closest('[data-prereg-direct-admission]')) {
      document.dispatchEvent(new CustomEvent('portal:open-member-registration'));
      return;
    }
    const contBtn = e.target.closest<HTMLButtonElement>('[data-prereg-continue-admission]');
    if (contBtn) {
      const draftId = contBtn.dataset.preregContinueAdmission || '';
      const dr = (loadedPreregDrafts || []).find((x) => x.draftId === draftId);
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
        pendingPreview = { preview: prev, summary: `${humanAction(action)}. O acesso próprio do membro permanece preservado.` };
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
    const client = resolvePermissionsClientFromHost();
    if (!client) return;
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
      const fd = new FormData(e.target);
      const [granteePersonId = '', granteeFunctionId = '', recBoardId = ''] = String(fd.get('recipientKey') || '').split('|');
      const boardId = String(fd.get('boardId') || recBoardId || '').trim();
      const grantKind = String(fd.get('grantKind') || 'ADVISOR_DELEGATION');
      const capability = String(fd.get('capability') || '');
      const targetAreaScopeKey = String(fd.get('targetAreaScopeKey') || '');
      const grantScopeMode = String(fd.get('grantScopeMode') || 'DATE');
      const scopeRef = String(fd.get('scopeRef') || '').trim();
      const resource = String(fd.get('resource') || '').trim();
      const expiresDate = String(fd.get('expiresDate') || '').trim();
      const approvalRef = String(fd.get('approvalRef') || '').trim();
      const reason = String(fd.get('reason') || '').trim();
      const sourceGrantId = String(fd.get('sourceGrantId') || '').trim();
      const subdelegable = fd.get('subdelegable') === 'true';
      const formalIntervention = fd.get('formalPresidentialIntervention') === 'true';
      const interventionJustification = String(fd.get('interventionJustification') || '').trim();
      const expiresMs = expiresDate ? Date.parse(expiresDate + 'T23:59:59-04:00') : NaN;
      if (!granteePersonId || !granteeFunctionId || !boardId || !Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        feedbackHtml = callout({ tone: 'pending', message: 'Selecione um destinatário elegível e uma data futura válida.', role: 'alert' });
        paintWorkspace();
        return;
      }
      if (formalIntervention && interventionJustification.length < 10) {
        feedbackHtml = callout({ tone: 'pending', message: 'Informe a fundamentação específica da intervenção presidencial formal (mínimo 10 caracteres).', role: 'alert' });
        paintWorkspace();
        return;
      }
      const payload: Record<string, unknown> = {
        action: 'GRANT_ISSUE',
        grantId: makeInternalId('GR'),
        grantKind,
        approvalRef,
        boardId,
        granteePersonId,
        granteeFunctionId,
        scopeKeys: [targetAreaScopeKey],
        targetAreaScopeKey,
        capabilities: [capability],
        subdelegable,
        grantScopeMode,
        expiresAt: expiresMs,
        singleUse: grantScopeMode === 'SINGLE_USE'
      };
      if (sourceGrantId) payload.sourceGrantId = sourceGrantId;
      if (formalIntervention) {
        payload.presidentialIntervention = {
          justification: interventionJustification,
          areaScopeKey: targetAreaScopeKey,
          basis: approvalRef || 'Estatuto e Regimento vigente'
        };
      }
      if (scopeRef) payload.scopeRef = scopeRef;
      if (reason) payload.reason = reason;
      if (resource) {
        payload.targets = { allowedResources: [resource], allowedPersons: [], allowedBoards: [boardId], targetScopeKeys: [targetAreaScopeKey] };
      }
      const recObj = loadedOptions?.recipients.find((r) => r.personId === granteePersonId);
      try {
        const prev = await client.preview(payload);
        lookupPersonId = granteePersonId;
        pendingPreview = {
          preview: prev,
          requestedExpiresAt: expiresMs,
          summary: `Nova permissão para ${recObj ? recObj.displayName : 'membro selecionado'} — ${humanCapability(capability)} até ${formatDatePtBr(expiresMs)}.`
        };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-catalog-propose-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const currentVersionId = String(fd.get('currentVersionId') || '').trim();
      const targetVersionId = String(fd.get('targetVersionId') || '').trim();
      const roleKey = String(fd.get('roleKey') || '').trim();
      const checkedFields = fd.getAll('maskField').map(String).filter(Boolean);
      const effectiveFrom = String(fd.get('effectiveFrom') || '').trim();
      const expiresDate = String(fd.get('expiresDate') || '').trim();
      const normativeBasis = String(fd.get('normativeBasis') || '').trim();
      const reason = String(fd.get('reason') || '').trim();
      const baseVer = loadedCatalog?.versions.find((v) => v.versionId === currentVersionId);
      const clonedRoles: Record<string, CatalogRoleEntry> = JSON.parse(JSON.stringify(baseVer?.roles || {}));
      const beforeMask = Array.isArray(clonedRoles[roleKey]?.directoryActiveMask) ? clonedRoles[roleKey]!.directoryActiveMask! : [];
      const editableSet = new Set(MUTABLE_DIRECTORY_MASK_FIELDS.map((x) => x.field));
      const preservedExtra = beforeMask.filter((f) => !MANDATORY_MASK_FIELDS.includes(f) && !editableSet.has(f));
      const nextMask = [...new Set([...MANDATORY_MASK_FIELDS, ...checkedFields, ...preservedExtra])];
      if (roleKey && clonedRoles[roleKey]) {
        clonedRoles[roleKey]!.directoryActiveMask = nextMask;
      }
      const dMask = diffRoleMask(beforeMask, nextMask);
      const kindLabel = dMask.changed ? 'Alteração de competência' : 'Renovação de vigência sem alteração de conteúdo';
      try {
        const prev = await client.preview({
          action: 'CATALOG_PROPOSE',
          proposalId: makeInternalId('PROP'),
          currentVersionId,
          targetVersionId,
          normativeBasis,
          effectiveFrom,
          expiresAt: Date.parse(expiresDate + 'T23:59:59-04:00'),
          reason,
          proposedRoles: clonedRoles
        });
        pendingPreview = { preview: prev, summary: `Proposta ${targetVersionId} (${kindLabel} — ${personLabel(roleKey)}). Não entra em vigor sem deliberação colegiada estruturada.` };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-catalog-enact-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const prev = await client.preview({
          action: 'CATALOG_ENACT',
          proposalId: String(fd.get('proposalId') || ''),
          expectedRevision: Number(fd.get('expectedRevision') || '0'),
          currentVersionId: String(fd.get('currentVersionId') || ''),
          boardDecisionRef: String(fd.get('boardDecisionRef') || ''),
          normativeRef: String(fd.get('normativeRef') || '').trim()
        });
        pendingPreview = { preview: prev, summary: 'Promulgação colegiada de nova versão do catálogo com ato verificado.' };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-catalog-rollback-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const decId = String(fd.get('boardDecisionRef') || '');
      const decAct = loadedCatalog?.canonicalDecisions.find((a) => a.recordId === decId);
      const targetVerId = decAct?.decision?.targetVersionId || makeInternalId('CAT_RB');
      try {
        const prev = await client.preview({
          action: 'CATALOG_ROLLBACK',
          currentVersionId: String(fd.get('currentVersionId') || ''),
          rollbackToVersionId: String(fd.get('rollbackToVersionId') || ''),
          newVersionId: targetVerId,
          boardDecisionRef: decId,
          normativeRef: String(fd.get('normativeRef') || '').trim(),
          reason: String(fd.get('reason') || '').trim()
        });
        pendingPreview = { preview: prev, summary: `Reversão rastreável do catálogo (${targetVerId}) sem reativar delegações encerradas.` };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-presidency-task-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const [assigneePersonId = '', assigneeFunctionId = '', boardId = ''] = String(fd.get('assigneeKey') || '').split('|');
      try {
        const prev = await client.preview({
          action: 'PRESIDENCY_TASK_ASSIGN',
          taskId: makeInternalId('TK'),
          boardId: boardId || loadedOptions?.selectedBoardId || 'DIR-001',
          assigneePersonId,
          assigneeFunctionId,
          title: String(fd.get('title') || '').trim(),
          scopeRef: String(fd.get('scopeRef') || '').trim()
        });
        pendingPreview = { preview: prev, summary: 'Atribuição de tarefa de apoio (não concede poderes presidenciais).' };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-admin-prereg-review-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const decision = String(fd.get('decision') || 'CONFIRM_FOR_ADMISSION');
      try {
        const prev = await client.preview({
          action: 'PREREG_DRAFT_REVIEW',
          draftId: String(fd.get('draftId') || '').trim(),
          expectedRevision: Number(fd.get('expectedRevision') || '0'),
          decision,
          reason: String(fd.get('reason') || '').trim()
        });
        const summary = decision === 'REJECT'
          ? 'Recusa definitiva: encerra este pré-cadastro sem criar ingresso nem convite. Ação irreversível.'
          : decision === 'RETURN_FOR_REVISION'
            ? 'Devolve o pré-cadastro ao assessor para ajuste e reenvio no mesmo registro.'
            : 'Confirma o pré-cadastro pelo RH para prosseguimento no ingresso ordinário (sem etapa de aprovação presidencial).';
        pendingPreview = { preview: prev, summary };
        feedbackHtml = '';
      } catch (err) {
        feedbackHtml = callout({ tone: 'unavailable', message: humanErrorMessage((err as { code?: string })?.code), role: 'alert' });
      }
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-admin-prereg-update-form]')) {
      e.preventDefault();
      const fd = new FormData(e.target);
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
        pendingPreview = { preview: prev, summary: 'Reenviar pré-cadastro ajustado no mesmo registro para nova conferência do RH.' };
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
      historyAreaFilter = String(fd.get('areaScopeKey') || '').trim();
      historyActionFilter = String(fd.get('action') || '').trim();
      historyFilter = String(fd.get('filter') || '').trim();
      try {
        await loadHistoryPage(true);
      } catch (err) {
        panelError = humanErrorMessage((err as { code?: string })?.code);
      }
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
  document.addEventListener('change', async (e) => {
    if (!active()) return;
    if (e.target instanceof HTMLInputElement && e.target.matches('[data-cat-mask-check]') && loadedCatalog) {
      const form = e.target.closest<HTMLFormElement>('[data-catalog-propose-form]');
      const roleSel = form?.querySelector<HTMLSelectElement>('[data-cat-role-select]');
      const roleKey = roleSel?.value || catEditRoleKey;
      const checks = [...(form?.querySelectorAll<HTMLInputElement>('[data-cat-mask-check]:checked') || [])].map((el) => el.value);
      const eff = loadedCatalog.versions.find((v) => v.versionId === loadedCatalog?.effectiveVersionId);
      const entry = eff?.roles?.[roleKey];
      const beforeMask = Array.isArray(entry?.directoryActiveMask) ? entry!.directoryActiveMask! : [];
      const editableSet = new Set(MUTABLE_DIRECTORY_MASK_FIELDS.map((x) => x.field));
      const preservedExtra = beforeMask.filter((f) => !MANDATORY_MASK_FIELDS.includes(f) && !editableSet.has(f));
      catEditRoleKey = roleKey;
      catEditMask = [...new Set([...MANDATORY_MASK_FIELDS, ...checks, ...preservedExtra])];
      const host = form?.querySelector('[data-cat-diff-host]');
      if (host && entry) {
        host.innerHTML = renderLiveCatalogDiff(roleKey, beforeMask, catEditMask, entry.scopes || []);
      }
      return;
    }
    if (!(e.target instanceof HTMLSelectElement)) return;
    if (e.target.matches('[data-cat-role-select]')) {
      catEditRoleKey = e.target.value;
      catEditMask = null;
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-access-profile]') && current) {
      if (current.validUntil <= Date.now()) {
        void load();
        return;
      }
      const p = current.profiles[Number(e.target.value)];
      const el = document.querySelector('[data-access-details]');
      if (p && el) el.innerHTML = profilePermissions(p);
      return;
    }
    if (e.target.matches('[data-perm-board-select]')) {
      const client = resolvePermissionsClientFromHost();
      if (!client) return;
      pendingPreview = null;
      loadedOptions = await client.read({ view: 'OPTIONS', boardId: e.target.value });
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-perm-area-select]')) {
      selectedArea = e.target.value;
      selectedCapability = '';
      pendingPreview = null;
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-perm-cap-select]')) {
      selectedCapability = e.target.value;
      pendingPreview = null;
      paintWorkspace();
      return;
    }
    if (e.target.matches('[data-perm-mode-select]')) {
      selectedMode = e.target.value;
      pendingPreview = null;
      paintWorkspace();
      return;
    }
    if (e.target.matches('#gi-recipient')) {
      selectedRecipientKey = e.target.value;
      pendingPreview = null;
      return;
    }
    if (e.target.matches('#gi-kind')) {
      selectedGrantKind = e.target.value === 'ADDITIONAL_GRANT' ? 'ADDITIONAL_GRANT' : 'ADVISOR_DELEGATION';
      pendingPreview = null;
    }
  });
  document.addEventListener('portal:memberregistered', () => {
    if (!active() || activeTab !== 'assessorias') return;
    void loadTabData('assessorias');
  });
}
