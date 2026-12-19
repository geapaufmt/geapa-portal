/** Motor unificado de diálogos modais, confirmações administrativas e avisos prioritários. */
import { icon } from './ds-icons.mjs';
import { badge, detailFacts, esc } from './ds-primitives.mjs';

type DialogState = {
  origin: HTMLElement | null;
  onClose: () => void;
  observer: MutationObserver;
  key: (e: KeyboardEvent) => void;
  click: (e: MouseEvent) => void;
  baseline: string;
};

const DIALOG_CLOSE_SELECTOR =
  '[data-vinculo-close],[data-profile-correction-close],[data-admin-modal-close],[data-admin-vinculo-close],[data-member-registration-close],[data-admin-correction-close],[data-admin-member-close],#fechar-atividade-modal,[data-portal-v2-action="fechar-modal"]';
const DIALOG_SAFE_BUTTON_SELECTOR = `${DIALOG_CLOSE_SELECTOR},[data-keep-draft],[data-discard-draft]`;

const dialogs = new Map<HTMLElement, DialogState>();
const discardPrompts = new Map<HTMLElement, HTMLElement>();

function draftSnapshot(modal: HTMLElement): string {
  return JSON.stringify(
    [...modal.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')]
      .filter((el) => !el.matches('button,[type="submit"],[type="button"]'))
      .map((el) => [
        el.dataset.geapaDraftKey,
        el.name,
        el.type,
        el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type)
          ? el.checked
          : el instanceof HTMLInputElement && el.type === 'file'
            ? [...(el.files ?? [])].map((f) => [f.name, f.size, f.lastModified])
            : el instanceof HTMLSelectElement && el.multiple
              ? [...el.selectedOptions].map((o) => o.value)
              : el.value
      ])
  );
}

/** Confirmação compartilhada segura. Não autoriza nem executa operações de negócio. */
export function confirmAdministrative(options: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  parent?: HTMLElement;
}): Promise<boolean> {
  const parent = options.parent,
    active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const positions = parent
    ? [parent, ...parent.querySelectorAll<HTMLElement>('*')]
        .filter((el) => el.scrollTop || el.scrollLeft)
        .map((el) => ({ el, top: el.scrollTop, left: el.scrollLeft }))
    : [];
  const previousInert = parent?.inert ?? false;
  const overlay = document.createElement('div');
  overlay.className = 'modal-backdrop geapa-confirm-modal';
  overlay.hidden = true;
  overlay.innerHTML = `<section class="geapa-confirm-panel" role="alertdialog" aria-modal="true" aria-labelledby="geapa-confirm-title-${dialogs.size}"><h2 id="geapa-confirm-title-${dialogs.size}">${esc(options.title)}</h2><p>${esc(options.message)}</p><div class="geapa-confirm-actions"><button type="button" data-keep-draft>${esc(options.cancelLabel ?? 'Cancelar')}</button><button type="button" class="secondary-button" data-discard-draft>${esc(options.confirmLabel)}</button></div></section>`;
  document.body.append(overlay);
  if (parent) {
    parent.inert = true;
    discardPrompts.set(parent, overlay);
  }
  return new Promise((resolve) => {
    let accepted = false;
    openDetailDialog(overlay, () => {
      overlay.remove();
      if (parent) {
        discardPrompts.delete(parent);
        parent.inert = previousInert;
      }
      if (active?.isConnected) active.focus({ preventScroll: true });
      positions.forEach(({ el, top, left }) => {
        el.scrollTop = top;
        el.scrollLeft = left;
      });
      resolve(accepted);
    });
    overlay.querySelector('[data-keep-draft]')?.addEventListener('click', () => closeDetailDialog(overlay, true));
    overlay.querySelector('[data-discard-draft]')?.addEventListener('click', () => {
      accepted = parent?.getAttribute('aria-busy') !== 'true';
      closeDetailDialog(overlay, true);
    });
    overlay.querySelector<HTMLElement>('[data-keep-draft]')?.focus({ preventScroll: true });
  });
}

function finishDialog(modal: HTMLElement): void {
  const entry = dialogs.get(modal);
  if (!entry) return;
  dialogs.delete(modal);
  const prompt = discardPrompts.get(modal);
  if (prompt) closeDetailDialog(prompt, true);
  entry.observer.disconnect();
  document.removeEventListener('keydown', entry.key, true);
  modal.removeEventListener('click', entry.click, true);
  entry.onClose();
  modal.classList.remove('geapa-detail-modal');
  if (![...document.querySelectorAll<HTMLElement>('.modal-backdrop')].some((el) => !el.hidden)) {
    document.body.classList.remove('modal-open');
  }
  if (entry.origin?.isConnected && !entry.origin.closest('[hidden],[inert]')) {
    entry.origin.focus({ preventScroll: true });
  }
}

export function closeDetailDialog(modal: HTMLElement | null, force = false): void {
  if (!modal || (!force && modal.getAttribute?.('aria-busy') === 'true')) return;
  if (!force && modal.getAttribute?.('data-geapa-dirty') === 'true') {
    if (!discardPrompts.has(modal)) {
      void confirmAdministrative({
        title: 'Descartar alterações?',
        message: 'As alterações ainda não salvas serão perdidas.',
        confirmLabel: 'Descartar e sair',
        cancelLabel: 'Continuar editando',
        parent: modal
      }).then((accepted) => {
        if (accepted && dialogs.has(modal) && modal.getAttribute('aria-busy') !== 'true') {
          closeDetailDialog(modal, true);
        }
      });
    }
    return;
  }
  modal.removeAttribute?.('data-geapa-dirty');
  modal.querySelector('[data-discard-prompt]')?.remove();
  modal.hidden = true;
  finishDialog(modal);
}

export function openDetailDialog(modal: HTMLElement, onClose: () => void = () => {}): void {
  modal.classList.add('geapa-detail-modal');
  const existing = dialogs.get(modal);
  if (existing) {
    existing.onClose = onClose;
    return;
  }
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const origin = active?.closest('details:not([open])')?.querySelector<HTMLElement>('summary') ?? active;
  const panel = modal.querySelector<HTMLElement>('[role="dialog"],[role="alertdialog"]') ?? modal;
  const focusable = () =>
    [...panel.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,summary,[tabindex="0"]')].filter(
      (el) => !el.matches(':disabled,[type="hidden"]') && !el.closest('[hidden]') && el.getClientRects().length > 0
    );
  const key = (e: KeyboardEvent) => {
    if (modal.hidden || [...dialogs.keys()].filter((el) => !el.hidden).at(-1) !== modal) return;
    if (e.key === 'Escape') {
      const openOpt = modal.querySelector<HTMLDetailsElement>('[data-geapa-options][open]');
      if (openOpt) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openOpt.open = false;
        openOpt.querySelector<HTMLElement>('summary')?.focus();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      closeDetailDialog(modal);
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusable(),
      first = list[0],
      last = list.at(-1);
    if (!first) {
      e.preventDefault();
      panel.focus();
      return;
    }
    if (!panel.contains(document.activeElement) || (e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };
  const click = (e: MouseEvent) => {
    const target = e.target instanceof Element ? e.target : null;
    if (
      e.target === modal ||
      target?.closest(DIALOG_CLOSE_SELECTOR)
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeDetailDialog(modal);
    }
  };
  const observerCtor = modal.ownerDocument?.defaultView?.MutationObserver ?? MutationObserver;
  const observer = new observerCtor((records) => {
    if (modal.hidden) {
      finishDialog(modal);
      return;
    }
    syncSuspendedButtonMutations(modal, records);
    const state = dialogs.get(modal);
    if (state && modal.dataset.geapaDirty !== 'true' && records.some((r) => r.type === 'childList')) {
      state.baseline = draftSnapshot(modal);
    }
  });
  dialogs.set(modal, { origin, onClose, observer, key, click, baseline: draftSnapshot(modal) });
  observer.observe(modal, { attributes: true, attributeFilter: ['hidden', 'disabled'], childList: true, subtree: true });
  document.addEventListener('keydown', key, true);
  modal.addEventListener('click', click, true);
  modal.hidden = false;
  document.body.classList.add('modal-open');
  panel.tabIndex = -1;
  (panel.querySelector<HTMLElement>('.modal-topbar button') ?? panel).focus();
}

let syncingSessionControls = false;
function syncSuspendedButtonMutations(modal: HTMLElement, records: MutationRecord[]): void {
  if (syncingSessionControls || modal.dataset.geapaSuspended !== 'true') return;
  for (const record of records) {
    if (record.type !== 'attributes' || record.attributeName !== 'disabled' || !(record.target instanceof HTMLButtonElement)) continue;
    const b = record.target;
    if (b.matches(DIALOG_SAFE_BUTTON_SELECTOR) || !b.hasAttribute('data-session-disabled')) continue;
    b.dataset.sessionDisabled = String(b.disabled);
    if (!b.disabled) {
      syncingSessionControls = true;
      try {
        b.disabled = true;
        dialogs.get(modal)?.observer.takeRecords();
      } finally {
        syncingSessionControls = false;
      }
    }
  }
}

export function suspendProtectedDialogs(
  suspended: boolean,
  message = 'Acesso em revalidação. Seu texto está preservado nesta aba.',
  contextOnly = false,
  selector?: string
): void {
  for (const [modal, entry] of dialogs.entries()) {
    if (selector && !modal.matches(selector)) continue;
    if (contextOnly && modal.matches('[data-minutes-dialog],[data-institutional-dialog],[data-governance-dialog],[data-norm-dialog],[data-members-dialog]')) continue;
    if (!modal.hasAttribute('data-geapa-protect-draft')) {
      if (suspended) closeDetailDialog(modal, true);
      continue;
    }
    syncSuspendedButtonMutations(modal, entry.observer.takeRecords());
    if (suspended) {
      modal.dataset.geapaSuspended = 'true';
      let notice = modal.querySelector<HTMLElement>('[data-session-notice]');
      if (!notice) {
        notice = document.createElement('p');
        notice.dataset.sessionNotice = '';
        notice.setAttribute('role', 'status');
        modal.querySelector('.modal-topbar')?.after(notice);
      }
      notice.textContent = message;
    } else {
      delete modal.dataset.geapaSuspended;
      modal.querySelector('[data-session-notice]')?.remove();
    }
    syncingSessionControls = true;
    try {
      modal.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        if (b.matches(DIALOG_SAFE_BUTTON_SELECTOR)) return;
        if (suspended) {
          if (!b.hasAttribute('data-session-disabled')) b.dataset.sessionDisabled = String(b.disabled);
          b.disabled = true;
        } else if (b.hasAttribute('data-session-disabled')) {
          b.disabled = modal.getAttribute('aria-busy') === 'true' || b.dataset.sessionDisabled === 'true';
          delete b.dataset.sessionDisabled;
        }
      });
      entry.observer.takeRecords();
    } finally {
      syncingSessionControls = false;
    }
    modal.dispatchEvent(new CustomEvent('portal:dialog-session-state', { bubbles: true, detail: { suspended, message: suspended ? message : '' } }));
  }
}

export function installDialogRuntime(): void {
  const block = (e: Event) => {
    if (
      e.target instanceof Element &&
      e.target.closest('[data-geapa-suspended]') &&
      (e.type === 'submit' || e.target.closest(`button:not(${DIALOG_CLOSE_SELECTOR.split(',').join('):not(')}):not([data-keep-draft]):not([data-discard-draft]),a`))
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  document.addEventListener('submit', block, true);
  document.addEventListener('click', block, true);
  document.addEventListener('portal:act-session-suspended', () => suspendProtectedDialogs(true));
  document.addEventListener('portal:act-context-ready', () => suspendProtectedDialogs(false, undefined, true));
  document.addEventListener('portal:members-session-ready', () => suspendProtectedDialogs(false, undefined, false, '[data-members-dialog]'));
  document.addEventListener('portal:members-session-unavailable', () =>
    suspendProtectedDialogs(true, 'Serviço temporariamente indisponível. Seu texto está preservado nesta aba.', false, '[data-members-dialog]')
  );
  window.addEventListener('beforeunload', (e) => {
    if (document.querySelector('[data-geapa-protect-draft][data-geapa-dirty="true"]')) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  const dirty = (e: Event) => {
    if (!(e.target instanceof Element)) return;
    const modal = e.target.closest<HTMLElement>('[data-geapa-protect-draft]');
    if (!modal) return;
    const state = dialogs.get(modal);
    if (state && draftSnapshot(modal) === state.baseline) modal.removeAttribute('data-geapa-dirty');
    else modal.setAttribute('data-geapa-dirty', 'true');
  };
  document.addEventListener('input', dirty);
  document.addEventListener('change', dirty);
  if (!document.querySelector('link[href$="/tokens.css"],link[data-geapa-tokens]')) {
    const tokens = document.createElement('link');
    tokens.rel = 'stylesheet';
    tokens.href = '/assets/act-ui/tokens.css';
    tokens.dataset.geapaTokens = '';
    document.head.prepend(tokens);
  }
  if (!document.querySelector('link[data-geapa-design]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/assets/act-ui/design-system.css';
    css.dataset.geapaDesign = '';
    document.head.append(css);
  }
  const close = (except?: Element) =>
    document.querySelectorAll<HTMLDetailsElement>('[data-geapa-options][open]').forEach((el) => {
      if (el !== except) el.open = false;
    });
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    close(target?.closest('[data-geapa-options]') ?? undefined);
    if (target?.closest('[data-geapa-options] button,[data-geapa-options] a')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll<HTMLDetailsElement>('[data-geapa-options][open]').forEach((el) => {
      el.open = false;
      el.querySelector<HTMLElement>('summary')?.focus();
    });
  });
  document.addEventListener('portal:act-session-cleared', () => {
    close();
    for (const modal of [...dialogs.keys()]) closeDetailDialog(modal, true);
  });
}

export interface PriorityNoticeAction {
  label: string;
  href?: string;
  routeTarget?: string;
  dataAttr?: readonly [string, string];
}

export interface PriorityNoticeDialogOptions {
  id?: string;
  category: string;
  noticeId: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  badges?: readonly { label: string; secondary?: boolean }[];
  facts?: readonly (readonly [string, unknown])[];
  summary: string;
  documentAction?: PriorityNoticeAction;
  disclaimer?: string;
  primaryAction: PriorityNoticeAction;
  deferAction: PriorityNoticeAction;
}

function dataAttrHtml(attr?: readonly [string, string]): string {
  if (!attr || !/^data-[a-z0-9-]+$/.test(attr[0])) return '';
  return ` ${attr[0]}="${esc(attr[1])}"`;
}

export function hasOpenDialog(exclude?: HTMLElement | null): boolean {
  for (const modal of dialogs.keys()) if (modal !== exclude && !modal.hidden) return true;
  if (typeof document === 'undefined') return false;
  return [...document.querySelectorAll<HTMLElement>('.modal-backdrop:not([hidden]),dialog[open]')].some((el) => el !== exclude);
}

/** Padrão compartilhado de aviso prioritário não bloqueante. */
export function renderPriorityNoticeDialog(options: PriorityNoticeDialogOptions): string {
  const safeBase = (options.id || 'priority-notice-dialog').replace(/[^A-Za-z0-9_-]/g, '') || 'priority-notice-dialog';
  const titleId = `${safeBase}-title`,
    descId = `${safeBase}-summary`;
  const badgesHtml = (options.badges ?? []).map((b) => badge(b.label, Boolean(b.secondary))).join('');
  const factsHtml = detailFacts(options.facts ?? []);
  const docHtml = options.documentAction
    ? options.documentAction.href && /^https:\/\//.test(options.documentAction.href)
      ? `<div class="geapa-priority-notice-document"><a class="secondary-button geapa-priority-notice-link" href="${esc(options.documentAction.href)}" target="_blank" rel="noopener noreferrer">${icon('externalLink', 15)} ${esc(options.documentAction.label)}</a></div>`
      : options.documentAction.routeTarget
        ? `<div class="geapa-priority-notice-document"><button type="button" class="secondary-button" data-route-target="${esc(options.documentAction.routeTarget)}">${esc(options.documentAction.label)}</button></div>`
        : ''
    : '';
  return `<section class="modal-panel geapa-priority-notice-panel" role="dialog" aria-modal="true" aria-labelledby="${esc(titleId)}" aria-describedby="${esc(descId)}" data-priority-notice-category="${esc(options.category)}" data-priority-notice-id="${esc(options.noticeId)}"><header class="modal-topbar"><div><p class="geapa-eyebrow">${esc(options.eyebrow)}</p><h2 id="${esc(titleId)}">${esc(options.title)}</h2></div><button type="button" data-admin-modal-close aria-label="Fechar aviso">${icon('x', 18)}</button></header>${badgesHtml || options.subtitle ? `<div class="geapa-priority-notice-lead">${badgesHtml ? `<div class="geapa-record-status">${badgesHtml}</div>` : ''}${options.subtitle ? `<p class="geapa-priority-notice-subtitle">${esc(options.subtitle)}</p>` : ''}</div>` : ''}${factsHtml}${options.summary ? `<div id="${esc(descId)}" class="geapa-priority-notice-summary"><p>${esc(options.summary)}</p></div>` : `<div id="${esc(descId)}"></div>`}${docHtml}${options.disclaimer ? `<p class="geapa-detail-note">${esc(options.disclaimer)}</p>` : ''}<p class="geapa-priority-notice-feedback" data-priority-notice-feedback role="status" aria-live="polite" hidden></p><div class="geapa-priority-notice-actions"><button type="button" class="secondary-button"${dataAttrHtml(options.deferAction.dataAttr)}>${esc(options.deferAction.label)}</button><button type="button" class="primary-button"${dataAttrHtml(options.primaryAction.dataAttr)}>${esc(options.primaryAction.label)}</button></div></section>`;
}

export function openPriorityNoticeDialog(options: PriorityNoticeDialogOptions, onClose: () => void = () => {}): HTMLElement {
  const overlay = document.createElement('div');
  if (options.id) overlay.id = options.id;
  overlay.className = 'modal-backdrop geapa-priority-notice-modal';
  overlay.dataset.priorityNoticeDialog = options.category;
  overlay.hidden = true;
  overlay.innerHTML = renderPriorityNoticeDialog(options);
  document.body.append(overlay);
  openDetailDialog(overlay, () => {
    overlay.remove();
    onClose();
  });
  return overlay;
}
