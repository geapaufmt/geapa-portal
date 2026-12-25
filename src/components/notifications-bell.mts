// Notification center bell and dropdown component.
import {closeDetailDialog, esc, hasOpenDialog, openPriorityNoticeDialog, renderPriorityNoticeDialog, type PriorityNoticeDialogOptions} from './design-system.mjs';

export interface NotificationItem {
  id: string;
  personId?: string;
  revision?: number;
  event: string;
  title: string;
  body: string;
  targetRoute?: string;
  category?: string;
  read: boolean;
  readAt?: number | null;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

export interface PendingNormNotice {
  noticeId: string;
  instrumentId: string;
  instrumentTitle: string;
  versionId: string;
  versionLabel: string;
  officialDenomination?: string;
  operationKind?: string;
  summary: string;
  approvedOn: string | null;
  effectiveFrom: string;
  publishedAt: number;
  publicUrl: string;
  disclaimer: string;
}

export interface PendingMinuteNotice {
  minuteId: string;
  number: string;
  title: string;
  meetingDate: string | null;
  contentRevision: number;
  presence: string | null;
  requiredAction: string | null;
  priorVersionManifested?: boolean;
  deadlineState?: string;
  dueAt?: number | null;
  authUnavailable?: boolean;
}

export interface NotificationsData {
  personId?: string;
  unreadCount: number;
  schemaVersion: string;
  revision: number;
  items: NotificationItem[];
  pendingNormNotices?: PendingNormNotice[];
  pendingMinuteNotices?: PendingMinuteNotice[];
}

export interface NotificationsBellOptions {
  nav?: { irPara?(route: string): void; fecharMenu?(): void };
  context?: () => { authenticated?: boolean; accessPending?: boolean; identityScope?: string | null; act?: {available?: boolean} | null; members?: {restrictedTracking?: boolean} | null };
  api?: {
    apiGet(route: string, params?: Record<string, unknown>): Promise<{ ok: boolean; data?: unknown; message?: string }>;
    apiPost?(route: string, params?: Record<string, unknown>): Promise<{ ok: boolean; data?: unknown; message?: string }>;
  };
}

export function formatNotificationDate(isoString: number | string | null | undefined): string {
  if (isoString === null || isoString === undefined || isoString === '' || isoString === 0 || isoString === '0') return '';
  if (typeof isoString === 'number' && (!Number.isFinite(isoString) || isoString <= 0)) return '';
  try {
    const numeric = typeof isoString === 'string' && /^\d+$/.test(isoString.trim()) ? Number(isoString.trim()) : isoString;
    if (typeof numeric === 'number' && (!Number.isFinite(numeric) || numeric <= 0)) return '';
    const d = new Date(numeric);
    if (isNaN(d.getTime()) || d.getTime() <= 0) return '';
    return d.toLocaleDateString('pt-BR', {
      timeZone: 'America/Cuiaba',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function formatCivilDateBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function buildNormNoticeDialogOptions(notice: PendingNormNotice, index = 1, total = 1): PriorityNoticeDialogOptions {
  const denom = notice.officialDenomination || notice.versionLabel;
  const approvedLabel = formatCivilDateBr(notice.approvedOn);
  const effectiveLabel = formatCivilDateBr(notice.effectiveFrom);
  const publishedLabel = formatNotificationDate(notice.publishedAt);
  const kindLabel = notice.operationKind === 'REVOCATION'
    ? 'Revogação normativa publicada'
    : notice.operationKind === 'INITIAL_REGISTRATION'
      ? 'Novo instrumento normativo publicado'
      : notice.operationKind === 'REPLACEMENT'
        ? 'Substituição de instrumento normativo publicada'
        : 'Atualização normativa publicada';
  const documentAction = notice.publicUrl && /^https:\/\//.test(notice.publicUrl)
    ? {label: 'Consultar documento oficial', href: notice.publicUrl}
    : {label: 'Consultar em Documentos e normas', routeTarget: 'normas'};
  return {
    id: 'norm-awareness-dialog',
    category: 'norm-awareness',
    noticeId: notice.noticeId,
    eyebrow: 'Comunicação normativa prioritária',
    title: `${kindLabel}: ${notice.instrumentTitle}`,
    subtitle: denom,
    badges: [
      {label: 'Ciência pendente'},
      ...(total > 1 ? [{label: `Aviso ${index} de ${total}`, secondary: true}] : [])
    ],
    facts: [
      ['Instrumento normativo', notice.instrumentTitle],
      ['Versão / denominação', denom],
      ['Data de aprovação', approvedLabel],
      ['Início da vigência', effectiveLabel],
      ['Publicado em', publishedLabel]
    ],
    summary: notice.summary,
    documentAction,
    disclaimer: notice.disclaimer,
    primaryAction: {label: 'Tomei ciência', dataAttr: ['data-norm-acknowledge', notice.noticeId]},
    deferAction: {label: 'Ver depois', dataAttr: ['data-norm-dismiss', notice.noticeId]}
  };
}

function formatMinuteRemaining(dueAt: number | null | undefined): string {
  if (!dueAt || !Number.isSafeInteger(dueAt)) return '';
  const diff = dueAt - Date.now();
  if (diff <= 0) return 'Prazo vencido';
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return `Restam ${days}d${remH ? ` ${remH}h` : ''}`;
  }
  return hours > 0 ? `Restam ${hours}h ${mins}min` : `Restam ${Math.max(1, mins)}min`;
}

function buildMinuteNoticeDialogOptions(notices: PendingMinuteNotice[]): PriorityNoticeDialogOptions {
  const summaryLines = notices.map(n => {
    const dateBr = formatCivilDateBr(n.meetingDate) || 'sem data';
    const act = n.requiredAction === 'APPROVE_SIGN' ? 'Assinar ata' : 'Registrar ciência';
    // Absent-acknowledgment deadline applies ONLY to ACKNOWLEDGE, never to present directors' signatures.
    const rem = n.requiredAction === 'ACKNOWLEDGE' && n.dueAt
      ? ` · prazo ${formatMinuteRemaining(n.dueAt)} (${formatNotificationDate(n.dueAt)})`
      : '';
    const authNote = n.authUnavailable ? ' · permissão expirada ou indisponível' : '';
    return `Ata ${n.number} (${dateBr}) · ${act}${rem}${authNote}`;
  });
  const first = notices[0]!;
  return {
    id: 'minutes-pending-dialog',
    category: 'minutes-pending',
    noticeId: notices.map(n => `${n.minuteId}:v${n.contentRevision}`).join('|'),
    eyebrow: 'Atas da Diretoria',
    title: notices.length === 1
      ? `1 ata aguardando sua manifestação`
      : `${notices.length} atas aguardando sua manifestação`,
    badges: [],
    facts: [],
    summary: summaryLines.join('\n'),
    disclaimer: 'Dispensar este aviso não registra assinatura nem ciência.',
    primaryAction: {label: notices.length === 1 ? 'Abrir ata' : 'Ver atas pendentes', dataAttr: ['data-minute-notice-open', notices.length === 1 ? first.minuteId : '__LIST__']},
    deferAction: {label: 'Ver depois', dataAttr: ['data-minute-notice-dismiss', 'all']}
  };
}

export function renderNormAwarenessDialog(notice: PendingNormNotice, index = 1, total = 1): string {
  return renderPriorityNoticeDialog(buildNormNoticeDialogOptions(notice, index, total));
}

export function renderNotificationItem(item: NotificationItem): string {
  const unreadClass = item.read ? '' : ' unread';
  const dateFormatted = formatNotificationDate(item.createdAt);
  const minuteId = typeof item.metadata?.minuteId === 'string' && /^GOV_[a-f0-9]{32}$/.test(item.metadata.minuteId) ? item.metadata.minuteId : '';
  const minuteNumber = typeof item.metadata?.minuteNumber === 'string' ? item.metadata.minuteNumber : '';
  const routeBtn = item.targetRoute
    ? `<button type="button" class="notification-item-route" data-route-target="${esc(item.targetRoute)}"${typeof item.metadata?.activityId === 'string' && item.metadata.activityId ? ` data-route-activity-id="${esc(item.metadata.activityId)}"` : ''}${minuteId ? ` data-route-minute-id="${esc(minuteId)}"` : ''}${minuteNumber ? ` data-route-minute-number="${esc(minuteNumber)}"` : ''}>${minuteId ? 'Abrir ata' : 'Ver detalhes'}</button>`
    : '';
  const markBtn = !item.read
    ? `<button type="button" class="notification-item-mark" data-mark-read="${esc(item.id)}" aria-label="Marcar como lida">Marcar como lida</button>`
    : '';
  const actionsHtml = (routeBtn || markBtn)
    ? `<div class="notification-item-actions">${routeBtn}${markBtn}</div>`
    : '';

  return `<article role="listitem" class="notification-item${unreadClass}" data-id="${esc(item.id)}">` +
    `<div class="notification-item-header">` +
      `<strong class="notification-item-title">${esc(item.title)}</strong>` +
      (dateFormatted ? `<time class="notification-item-date">${esc(dateFormatted)}</time>` : '') +
    `</div>` +
    `<p class="notification-item-body">${esc(item.body)}</p>` +
    actionsHtml +
  `</article>`;
}

export function setupNotificationsBell(options: NotificationsBellOptions = {}) {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const host = el('notifications-menu');
  const button = el<HTMLButtonElement>('notifications-toggle');
  const panel = el('notifications-panel');
  const badge = el('notifications-badge');
  const list = el('notifications-list');
  const markAllBtn = el<HTMLButtonElement>('notifications-mark-all');

  if (!host || !button || !panel || !badge || !list) {
    return {
      open: () => {},
      close: () => {},
      refresh: async () => {},
      clear: () => {},
      markRead: async () => {},
      markAllRead: async () => {},
      updateBadge: () => {},
      getItems: () => [],
      getUnreadCount: () => 0
    };
  }

  let items: NotificationItem[] = [];
  let pendingNotices: PendingNormNotice[] = [];
  let pendingMinutes: PendingMinuteNotice[] = [];
  const dismissedNotices = new Set<string>();
  let dismissedMinutesForScope = '';
  let dismissedScope = '';
  let activeNoticeDialog: HTMLElement | null = null;
  let activeNoticeId = '';
  let activeNoticeKind: 'norm' | 'minutes' | '' = '';
  let programmaticNoticeClose = false;
  let unreadCount = 0;
  let revision = 0;
  let version = 0;
  let scope = '';
  let writing = false;
  let warning = '';

  const setNoticeDialogBusy = (busy: boolean, feedbackMessage = '', isError = false) => {
    if (!activeNoticeDialog) return;
    if (busy) activeNoticeDialog.setAttribute('aria-busy', 'true');
    else activeNoticeDialog.removeAttribute('aria-busy');
    activeNoticeDialog.querySelectorAll<HTMLButtonElement>('[data-norm-acknowledge], [data-norm-dismiss], [data-admin-modal-close]').forEach(btn => {
      btn.disabled = busy;
    });
    const fb = activeNoticeDialog.querySelector<HTMLElement>('[data-priority-notice-feedback]');
    if (fb) {
      fb.textContent = feedbackMessage;
      fb.hidden = !feedbackMessage;
      fb.setAttribute('role', isError ? 'alert' : 'status');
    }
  };

  const closeNoticeDialogProgrammatically = () => {
    if (!activeNoticeDialog) return;
    const target = activeNoticeDialog;
    programmaticNoticeClose = true;
    activeNoticeDialog = null;
    activeNoticeId = '';
    activeNoticeKind = '';
    try {
      closeDetailDialog(target, true);
    } finally {
      programmaticNoticeClose = false;
    }
  };

  const deferPendingNoticesForSession = () => {
    if (activeNoticeKind === 'minutes') {
      dismissedMinutesForScope = scope || dismissedScope;
      return;
    }
    if (activeNoticeId) dismissedNotices.add(activeNoticeId);
    for (const notice of pendingNotices) dismissedNotices.add(notice.noticeId);
  };

  const syncNormNoticeDialog = () => {
    const remainingNorms = pendingNotices.filter(n => !dismissedNotices.has(n.noticeId));
    const showMinutes = pendingMinutes.length > 0 && dismissedMinutesForScope !== scope;
    if (!scope || scope !== currentScope()) {
      closeNoticeDialogProgrammatically();
      return;
    }
    if (remainingNorms.length > 0) {
      const next = remainingNorms[0]!;
      if (activeNoticeDialog && activeNoticeDialog.isConnected && !activeNoticeDialog.hidden && activeNoticeKind === 'norm' && activeNoticeId === next.noticeId) {
        return;
      }
      if (!activeNoticeDialog && hasOpenDialog()) return;
      closeNoticeDialogProgrammatically();
      if (hasOpenDialog()) return;
      const noticeId = next.noticeId;
      const dialogEl = openPriorityNoticeDialog(buildNormNoticeDialogOptions(next, 1, remainingNorms.length), () => {
        if (activeNoticeDialog === dialogEl) {
          activeNoticeDialog = null;
          activeNoticeId = '';
          activeNoticeKind = '';
        }
        if (!programmaticNoticeClose) deferPendingNoticesForSession();
        if (!programmaticNoticeClose) queueMicrotask(syncNormNoticeDialog);
      });
      activeNoticeDialog = dialogEl;
      activeNoticeId = noticeId;
      activeNoticeKind = 'norm';
      dialogEl.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const ackBtn = target.closest<HTMLButtonElement>('[data-norm-acknowledge]');
        if (ackBtn && ackBtn.dataset.normAcknowledge) {
          e.preventDefault();
          void acknowledgeNorm(ackBtn.dataset.normAcknowledge);
          return;
        }
        const dismissBtn = target.closest<HTMLButtonElement>('[data-norm-dismiss]');
        if (dismissBtn) {
          e.preventDefault();
          closeDetailDialog(dialogEl);
          return;
        }
        const routeBtn = target.closest<HTMLButtonElement>('[data-route-target]');
        if (routeBtn) {
          e.preventDefault();
          closeDetailDialog(dialogEl);
          if (routeBtn.dataset.routeTarget) options.nav?.irPara?.(routeBtn.dataset.routeTarget);
        }
      });
      return;
    }
    if (showMinutes) {
      const key = pendingMinutes.map(n => `${n.minuteId}:v${n.contentRevision}`).join('|');
      if (activeNoticeDialog && activeNoticeDialog.isConnected && !activeNoticeDialog.hidden && activeNoticeKind === 'minutes' && activeNoticeId === key) {
        return;
      }
      if (!activeNoticeDialog && hasOpenDialog()) return;
      closeNoticeDialogProgrammatically();
      if (hasOpenDialog()) return;
      const dialogEl = openPriorityNoticeDialog(buildMinuteNoticeDialogOptions(pendingMinutes), () => {
        if (activeNoticeDialog === dialogEl) {
          activeNoticeDialog = null;
          activeNoticeId = '';
          activeNoticeKind = '';
        }
        if (!programmaticNoticeClose) dismissedMinutesForScope = scope || dismissedScope;
      });
      activeNoticeDialog = dialogEl;
      activeNoticeId = key;
      activeNoticeKind = 'minutes';
      const bodyHost = dialogEl.querySelector<HTMLElement>('.geapa-priority-notice-summary');
      if (bodyHost && pendingMinutes.length > 1) {
        bodyHost.innerHTML = `<div class="minute-notice-list">${pendingMinutes.map(n => {
          const dateBr = formatCivilDateBr(n.meetingDate) || 'Sem data';
          const act = n.requiredAction === 'APPROVE_SIGN' ? 'Assinar ata' : 'Registrar ciência';
          const dlPart = n.requiredAction === 'ACKNOWLEDGE' && n.dueAt ? ` · ${formatMinuteRemaining(n.dueAt)}` : '';
          return `<div class="minute-notice-item"><div><strong>Ata ${esc(n.number)}</strong> · ${esc(dateBr)}<div class="minute-notice-meta">${esc(act)}${esc(dlPart)}${n.authUnavailable ? ' · Permissão indisponível' : ''}</div></div><button type="button" class="secondary-button compact-button" data-minute-notice-open="${esc(n.minuteId)}" data-minute-notice-number="${esc(n.number)}">Abrir ata</button></div>`;
        }).join('')}</div>`;
      }
      dialogEl.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const openBtn = target.closest<HTMLButtonElement>('[data-minute-notice-open]');
        if (openBtn) {
          e.preventDefault();
          const minId = openBtn.dataset.minuteNoticeOpen || '';
          const minNum = openBtn.dataset.minuteNoticeNumber || (pendingMinutes.find(x => x.minuteId === minId)?.number || '');
          dismissedMinutesForScope = scope || dismissedScope;
          closeDetailDialog(dialogEl, true);
          if (minId === '__LIST__') {
            document.dispatchEvent(new CustomEvent('portal:open-institutional-minute', {detail: {mode: 'mine'}}));
          } else if (minId) {
            document.dispatchEvent(new CustomEvent('portal:open-institutional-minute', {detail: {minuteId: minId, number: minNum}}));
          }
          options.nav?.irPara?.('institutional-governance');
          return;
        }
        if (target.closest('[data-minute-notice-dismiss]')) {
          e.preventDefault();
          dismissedMinutesForScope = scope || dismissedScope;
          closeDetailDialog(dialogEl);
        }
      });
      return;
    }
    closeNoticeDialogProgrammatically();
  };
  const feedback = document.createElement('p');
  feedback.setAttribute('role','status');
  feedback.hidden = true;
  list.before(feedback);
  panel.tabIndex = -1;
  panel.setAttribute('role','region');
  const currentScope = () => {
    const c = options.context?.();
    return c?.authenticated && !c.accessPending && c.act?.available && !c.members?.restrictedTracking ? c.identityScope || '' : '';
  };

  const close = (focus = false) => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  };

  const open = () => {
    const personalPanel = el('personal-panel');
    if (personalPanel && !personalPanel.hidden) {
      personalPanel.hidden = true;
      el<HTMLButtonElement>('personal-toggle')?.setAttribute('aria-expanded', 'false');
    }
    options.nav?.fecharMenu?.();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    (panel.querySelector<HTMLElement>('button:not(:disabled)') || panel).focus();
  };

  const updateBadge = (count: number) => {
    unreadCount = Math.max(0, count);
    const coveredUnreadMinuteIds = new Set(
      items
        .filter(i => !i.read && typeof i.metadata?.minuteId === 'string' && /^GOV_[a-f0-9]{32}$/.test(i.metadata.minuteId))
        .map(i => i.metadata!.minuteId as string)
    );
    const extraHistorical = pendingMinutes.filter(m => !coveredUnreadMinuteIds.has(m.minuteId)).length;
    const totalBadge = unreadCount + extraHistorical;
    if (totalBadge > 0) {
      badge.hidden = false;
      badge.textContent = String(totalBadge);
      const parts: string[] = [];
      if (unreadCount > 0) parts.push(`${unreadCount} não lidas`);
      if (extraHistorical > 0) parts.push(`${extraHistorical} ${extraHistorical === 1 ? 'ata pendente' : 'atas pendentes'}`);
      button.setAttribute('aria-label', `Notificações (${parts.join(', ')})`);
    } else {
      badge.hidden = true;
      badge.textContent = '0';
      button.setAttribute('aria-label', 'Notificações');
    }
  };

  const renderPendingMinutesSection = (): string => {
    if (!pendingMinutes.length) return '';
    return `<section class="notifications-pending-minutes" aria-label="Manifestações pendentes em atas">` +
      `<div class="notifications-pending-header">Manifestações pendentes em atas</div>` +
      pendingMinutes.map(m => {
        const dateBr = formatCivilDateBr(m.meetingDate) || 'Sem data';
        const act = m.requiredAction === 'APPROVE_SIGN' ? 'Assinar ata' : 'Registrar ciência';
        const rem = m.requiredAction === 'ACKNOWLEDGE' && m.dueAt
          ? ` · ${formatMinuteRemaining(m.dueAt)} (${formatNotificationDate(m.dueAt)})`
          : '';
        const authNote = m.authUnavailable ? `<p class="notification-item-warning">Permissão indisponível ou expirada</p>` : '';
        return `<article role="listitem" class="notification-item notification-pending-minute" data-pending-minute-id="${esc(m.minuteId)}">` +
          `<div class="notification-item-header">` +
            `<strong class="notification-item-title">Ata ${esc(m.number)}</strong>` +
            `<span class="notification-item-date">${esc(dateBr)}</span>` +
          `</div>` +
          `<p class="notification-item-body">${esc(act)}${esc(rem)}</p>` +
          authNote +
          `<div class="notification-item-actions">` +
            `<button type="button" class="notification-item-route" data-route-target="institutional-governance" data-route-minute-id="${esc(m.minuteId)}" data-route-minute-number="${esc(m.number)}">Abrir ata</button>` +
          `</div>` +
        `</article>`;
      }).join('') +
    `</section>`;
  };

  const renderList = () => {
    feedback.textContent = warning;
    feedback.hidden = !warning;
    const pendingHtml = renderPendingMinutesSection();
    if (loading && items.length === 0 && !pendingHtml) {
      list.innerHTML = warning ? '' : '<p class="notifications-empty">Carregando notificações…</p>';
      if (markAllBtn) markAllBtn.disabled = true;
      return;
    }
    if (items.length === 0 && !pendingHtml) {
      list.innerHTML = warning ? '' : '<p class="notifications-empty">Nenhuma notificação no momento.</p>';
      if (markAllBtn) markAllBtn.disabled = true;
      return;
    }
    list.innerHTML = pendingHtml + items.map(renderNotificationItem).join('');
    if (markAllBtn) markAllBtn.disabled = writing || unreadCount === 0;
  };

  let loading = false;
  const getApi = () => options.api || (window as unknown as { PortalGeapaApi?: typeof options.api }).PortalGeapaApi;

  const valid = (ticket: number) => ticket === version && !!scope && scope === currentScope();
  const apply = (res: {ok: boolean; data?: unknown} | undefined, preservePendingMinutes = false) => {
    const data = res?.data as Partial<NotificationsData> | undefined;
    if (!res?.ok || data?.schemaVersion !== 'member-notification-view-v1' || !Array.isArray(data.items) ||
        typeof data.revision !== 'number' || !Number.isSafeInteger(data.revision) || data.revision < 0 ||
        data.items.length > 100 || !data.items.every(i => i && typeof i.id === 'string' && /^[a-f0-9]{32}$/.test(i.id) &&
          typeof i.title === 'string' && typeof i.body === 'string' && typeof i.read === 'boolean' && Number.isSafeInteger(i.createdAt)) ||
        data.unreadCount !== data.items.filter(i => !i.read).length) throw Error('Invalid notification response');
    revision = data.revision;
    items = data.items;
    pendingNotices = Array.isArray(data.pendingNormNotices) ? data.pendingNormNotices : [];
    pendingMinutes = Array.isArray(data.pendingMinuteNotices)
      ? data.pendingMinuteNotices
      : (preservePendingMinutes ? pendingMinutes : []);
    warning = '';
    loading = false;
    updateBadge(data.unreadCount);
    renderList();
    syncNormNoticeDialog();
  };
  const unavailable = (message: string) => {
    items = [];
    pendingNotices = [];
    pendingMinutes = [];
    warning = message;
    loading = false;
    updateBadge(0);
    renderList();
    syncNormNoticeDialog();
  };
  const refresh = async () => {
    if (!scope || writing || scope !== currentScope()) return;
    const ticket = ++version;
    loading = true;
    list.setAttribute('aria-busy', 'true');
    if (items.length === 0) renderList();
    try {
      const res = await getApi()?.apiGet('/meu-vinculo/notificacoes', {});
      if (valid(ticket)) apply(res);
    } catch {
      if (valid(ticket)) unavailable('Não foi possível consultar as notificações. Reabra o painel para tentar novamente.');
    } finally {
      if (valid(ticket)) {
        loading = false;
        list.removeAttribute('aria-busy');
      }
    }
  };
  const mark = async (params: Record<string,unknown>) => {
    if (!scope || scope !== currentScope() || writing) return;
    const ticket = ++version;
    writing = true;
    const restoreFocus = panel.contains(document.activeElement);
    list.querySelectorAll<HTMLButtonElement>('[data-mark-read]').forEach(b => b.disabled = true);
    if (markAllBtn) markAllBtn.disabled = true;
    let reloadAfter = false;
    try {
      const res = await getApi()?.apiPost?.('/meu-vinculo/notificacoes/leitura',params) as ({ok: boolean; errorCode?: string; data?: unknown} | undefined);
      if (valid(ticket)) {
        if (!res?.ok && (res?.errorCode === 'REVISION_CONFLICT' || res?.errorCode === 'STALE_REVISION')) {
          reloadAfter = true;
        } else {
          apply(res, true);
        }
      }
    } catch {
      if (valid(ticket)) unavailable('Leitura sem confirmação. Reabra o painel para consultar o estado atual.');
    } finally {
      if (valid(ticket)) {
        writing = false;
        renderList();
        if (restoreFocus && !panel.hidden && (document.activeElement === document.body || panel.contains(document.activeElement)))
          (panel.querySelector<HTMLElement>('button:not(:disabled)') || panel).focus();
      }
    }
    if (reloadAfter && valid(ticket)) await refresh();
  };
  const markRead = async (id: string) => {
    if (items.some(i => i.id === id && !i.read)) await mark({action:'MARK_READ',notificationId:id});
  };
  const markAllRead = async () => {
    if (unreadCount) await mark({action:'MARK_ALL_READ',expectedRevision:revision});
  };
  const acknowledgeNorm = async (noticeId: string) => {
    if (!noticeId || !scope || scope !== currentScope() || writing) return;
    const ticket = ++version;
    writing = true;
    setNoticeDialogBusy(true, 'Registrando ciência…', false);
    let reloadAfter = false;
    try {
      const res = await getApi()?.apiPost?.('/meu-vinculo/notificacoes/leitura', {action: 'ACKNOWLEDGE_NORM', noticeId}) as ({ok: boolean; errorCode?: string; data?: unknown; message?: string} | undefined);
      if (!valid(ticket)) return;
      if (!res?.ok && (res?.errorCode === 'REVISION_CONFLICT' || res?.errorCode === 'STALE_REVISION')) {
        reloadAfter = true;
      } else if (res?.ok) {
        writing = false;
        setNoticeDialogBusy(false);
        apply(res, true);
      } else {
        setNoticeDialogBusy(false, res?.message || 'Não foi possível confirmar o registro de ciência. O aviso permanece pendente; tente novamente ou selecione “Ver depois”.', true);
      }
    } catch {
      if (valid(ticket)) {
        setNoticeDialogBusy(false, 'Falha de comunicação ao registrar ciência. O aviso permanece pendente; tente novamente ou selecione “Ver depois”.', true);
      }
    } finally {
      if (valid(ticket)) {
        writing = false;
        renderList();
        const ackBtn = activeNoticeDialog?.querySelector<HTMLButtonElement>('[data-norm-acknowledge]');
        if (ackBtn && !ackBtn.disabled && activeNoticeDialog && !activeNoticeDialog.hidden) {
          ackBtn.focus();
        }
      }
    }
    if (reloadAfter && valid(ticket)) await refresh();
  };
  const suspend = () => {
    ++version;
    scope = '';
    writing = false;
    closeNoticeDialogProgrammatically();
    unavailable('');
    close(false);
    host.hidden = true;
  };
  const clear = () => {
    ++version;
    scope = '';
    dismissedScope = '';
    dismissedMinutesForScope = '';
    writing = false;
    dismissedNotices.clear();
    closeNoticeDialogProgrammatically();
    unavailable('');
    close(false);
    host.hidden = true;
  };

  button.addEventListener('click', () => {
    if (panel.hidden) {
      open();
      void refresh();
    } else {
      close();
    }
  });

  if (markAllBtn) {
    markAllBtn.addEventListener('click', () => {
      void markAllRead();
    });
  }

  list.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const markBtn = target.closest<HTMLButtonElement>('[data-mark-read]');
    if (markBtn && markBtn.dataset.markRead) {
      e.stopPropagation();
      void markRead(markBtn.dataset.markRead);
      return;
    }
    const routeBtn = target.closest<HTMLButtonElement>('[data-route-target]');
    if (routeBtn) {
      close();
      const targetRoute = routeBtn.dataset.routeTarget;
      const activityId = routeBtn.dataset.routeActivityId;
      const minuteId = routeBtn.dataset.routeMinuteId;
      const minuteNumber = routeBtn.dataset.routeMinuteNumber;
      if (minuteId && targetRoute === 'institutional-governance') {
        document.dispatchEvent(new CustomEvent('portal:open-institutional-minute', { detail: { minuteId, ...(minuteNumber ? { number: minuteNumber } : {}) } }));
      }
      if (targetRoute) options.nav?.irPara?.(targetRoute);
      if (activityId && targetRoute === 'admin-atividades') {
        document.dispatchEvent(new CustomEvent('portal:open-admin-activity', { detail: { idAtividade: activityId } }));
      }
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!host.contains(e.target as Node)) close();
  });

  document.addEventListener('focusin', (e) => {
    if (!host.contains(e.target as Node)) close();
  });

  panel.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const focusable = [...panel.querySelectorAll<HTMLButtonElement>('button:not([hidden]):not([disabled])')];
    const index = focusable.indexOf(document.activeElement as HTMLButtonElement);
    if (focusable.length === 0) return;
    if (e.key === 'Home') focusable[0]?.focus();
    else if (e.key === 'End') focusable[focusable.length - 1]?.focus();
    else if (e.key === 'ArrowDown') focusable[(index + 1) % focusable.length]?.focus();
    else if (e.key === 'ArrowUp') focusable[(index - 1 + focusable.length) % focusable.length]?.focus();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      e.preventDefault();
      close(true);
    }
  });

  const update = () => {
    const next = currentScope();
    if (next === scope && next) return;
    if (!next) {
      if (!options.context?.()?.authenticated) clear();
      else suspend();
      return;
    }
    if (dismissedScope && dismissedScope !== next) {
      dismissedNotices.clear();
      dismissedMinutesForScope = '';
    }
    dismissedScope = next;
    suspend();
    scope = next;
    host.hidden = false;
    void refresh();
  };
  document.addEventListener('portal:act-session-cleared', clear);
  document.addEventListener('portal:act-session-suspended', suspend);
  document.addEventListener('portal:act-context-ready', update);
  document.addEventListener('portal:notifications-refresh', () => { if (scope && !document.hidden) void refresh(); });
  document.addEventListener('portal:document-manifestations-updated', () => { if (scope && !document.hidden) syncNormNoticeDialog(); });
  document.addEventListener('portal:document-manifestations-dialog-closed', () => {
    window.setTimeout(() => { if (scope && !document.hidden) syncNormNoticeDialog(); }, 0);
  });
  const refreshVisible = () => { if (!document.hidden) void refresh(); };
  document.addEventListener('visibilitychange', refreshVisible);
  window.setInterval(refreshVisible, 300000);

  document.addEventListener('portal:menuupdated', update);
  document.addEventListener('portal:navigationchange', () => {
    close();
  });

  update();

  return {
    open,
    close,
    refresh,
    clear,
    markRead,
    markAllRead,
    updateBadge,
    getItems: () => [...items],
    getUnreadCount: () => unreadCount
  };
}
