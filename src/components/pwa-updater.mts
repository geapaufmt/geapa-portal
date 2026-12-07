import { icon } from './ds-icons.mjs';
import {
  buildCompactWhatsNewHtml,
  fetchChangelog,
  findEditorialUpdate,
  openChangelogDialog
} from './changelog-viewer.mjs';

export const UPDATE_BANNER_ID = 'geapa-pwa-update-banner';
export const RELOAD_GUARD_KEY = 'geapa.pwa.reloadedRelease';
export const UPDATE_CHANNEL_NAME = 'geapa-pwa-update';
export const VERSION_ENDPOINT = '/release-version.json';
export const MIN_CHECK_INTERVAL_MS = 60_000;
export const PERIODIC_CHECK_INTERVAL_MS = 15 * 60_000;

export type UnsafeReason = 'dirty_form' | 'open_dialog' | 'active_operation';

export interface AutoReloadSafety {
  safe: boolean;
  reasons: UnsafeReason[];
}

export interface ReleaseVersionPayload {
  schemaVersion: number;
  releaseId: string;
  editorialReleaseId?: string | null;
  critical?: boolean;
  mandatory?: boolean;
}

export interface PwaUpdateControllerOptions {
  windowRef?: Window;
  documentRef?: Document;
  navigatorRef?: Navigator;
  fetchImpl?: typeof fetch;
  localStorageRef?: Storage | null;
  sessionStorageRef?: Storage | null;
  minCheckIntervalMs?: number;
  periodicIntervalMs?: number;
  skipWaitingTimeoutMs?: number;
  onReload?: () => void;
  isAuthenticated?: () => boolean;
}

export interface PwaUpdateController {
  checkForUpdates: (force?: boolean) => Promise<boolean>;
  applyUpdate: () => void;
  dismissBanner: () => void;
  dispose: () => void;
  getPendingRelease: () => string | null;
  isBannerVisible: () => boolean;
}

const dirtyTrackedDocuments = new WeakSet<Document>();

function isElementVisible(el: Element | null, doc: Document): boolean {
  if (!el) return false;
  if (el.hasAttribute('hidden') || el.closest('[hidden]')) return false;
  const win = doc.defaultView;
  if (!win || typeof win.getComputedStyle !== 'function') return true;
  try {
    const style = win.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  } catch {
    return true;
  }
}

function isControlModified(el: Element): boolean {
  if (el.hasAttribute('data-pwa-ignore-dirty')) return false;
  const tag = el.tagName;
  if (tag === 'INPUT') {
    const input = el as HTMLInputElement;
    const type = (input.type || 'text').toLowerCase();
    if (type === 'hidden' || type === 'button' || type === 'submit' || type === 'reset' || type === 'image') {
      return false;
    }
    if (input.dataset.geapaDirty === 'true') return true;
    if (type === 'checkbox' || type === 'radio') return input.checked !== input.defaultChecked;
    if (input.id === 'email' && input.value.trim().length > 0) return true;
    return input.value !== input.defaultValue;
  }
  if (tag === 'TEXTAREA') {
    const area = el as HTMLTextAreaElement;
    return area.dataset.geapaDirty === 'true' || area.value !== area.defaultValue;
  }
  if (tag === 'SELECT') {
    const select = el as HTMLSelectElement;
    if (select.dataset.geapaDirty === 'true') return true;
    return Array.from(select.options).some((opt) => opt.selected !== opt.defaultSelected);
  }
  return false;
}

/** Registra ouvintes idempotentes de alteracao em formularios no documento. */
export function installDirtyTracking(doc: Document = document): void {
  if (!doc || dirtyTrackedDocuments.has(doc) || typeof doc.addEventListener !== 'function') return;
  dirtyTrackedDocuments.add(doc);

  const onFieldEvent = (event: Event) => {
    const target = event.target as (HTMLElement & { value?: string; defaultValue?: string; checked?: boolean; defaultChecked?: boolean; options?: HTMLOptionsCollection }) | null;
    if (!target || typeof target.tagName !== 'string') return;
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    if (isControlModified(target)) {
      target.dataset.geapaDirty = 'true';
    } else {
      delete target.dataset.geapaDirty;
    }
  };

  const clearFormDirty = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== 'FORM') return;
    for (const field of target.querySelectorAll('[data-geapa-dirty]')) {
      (field as HTMLElement).removeAttribute('data-geapa-dirty');
    }
  };

  doc.addEventListener('input', onFieldEvent, true);
  doc.addEventListener('change', onFieldEvent, true);
  doc.addEventListener('reset', clearFormDirty, true);
  doc.addEventListener('submit', clearFormDirty, true);
}

const PENDING_JOURNAL_PREFIXES = [
  'geapa.cf.pending.v1.',
  'geapa.act.pending.v1.',
  'geapa.cf.material-review.v1.',
  'geapa.members.node.v1.',
  'geapa.binding.v1.',
  'geapa.projection.pending.v1.',
  'geapa.storage.flow.v1.',
  'geapa.editorial.media.v1.',
  'geapa.editorial.pending.v1.',
  'geapa.institutional.pending.v1.',
  'geapa.institutional.governance.pending.v1.',
  'geapa.institutional.norm.pending.v1.',
  'geapa.institutional.parameter.pending.v1.',
  'geapa.institutional.visibility.pending.v1.'
] as const;

function isPendingJournalKey(key: string | null): boolean {
  if (!key || key.endsWith('.last')) return false;
  return PENDING_JOURNAL_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function detectAuthenticatedSession(win?: Window | null, doc?: Document | null): boolean {
  const ctx = (win as (Window & { PortalDevContext?: { authenticated?: boolean; enrollment?: boolean } }) | undefined)?.PortalDevContext;
  if (ctx?.authenticated === true || ctx?.enrollment === true) return true;
  if (doc) {
    const logoutBtn = doc.getElementById('sair');
    if (logoutBtn && isElementVisible(logoutBtn, doc)) return true;
  }
  return false;
}

/** Verifica se e seguro recarregar a aba sem perda de dados ou operacoes em andamento. */
export function canSafelyAutoReload(
  doc: Document = document,
  storage?: Pick<Storage, 'length' | 'key'> | null
): AutoReloadSafety {
  const reasons: UnsafeReason[] = [];
  const pushReason = (reason: UnsafeReason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  for (const dirtyContainer of doc.querySelectorAll('[data-editing="true"], [data-geapa-dirty="true"], [data-geapa-protect-draft]')) {
    if (isElementVisible(dirtyContainer, doc)) {
      pushReason('dirty_form');
      break;
    }
  }

  for (const field of doc.querySelectorAll('input, textarea, select')) {
    if (isElementVisible(field, doc) && isControlModified(field)) {
      pushReason('dirty_form');
      break;
    }
  }

  for (const modal of doc.querySelectorAll('[role="dialog"]:not([hidden]), [role="alertdialog"]:not([hidden]), .modal-backdrop:not([hidden]), dialog[open]')) {
    if (isElementVisible(modal, doc)) {
      pushReason('open_dialog');
      break;
    }
  }

  const globalLoader = doc.getElementById('portal-global-loading');
  if (globalLoader && isElementVisible(globalLoader, doc)) {
    pushReason('active_operation');
  }

  for (const busyEl of doc.querySelectorAll('[aria-busy="true"]:not(#portal-global-loading), form[data-submitting="true"], button[data-submitting="true"]')) {
    if (isElementVisible(busyEl, doc)) {
      pushReason('active_operation');
      break;
    }
  }

  if (doc.body?.dataset?.boot === 'BOOTING') {
    pushReason('active_operation');
  }

  const resolvedStorage = storage === undefined ? (() => {
    try { return globalThis.localStorage ?? null; } catch { return null; }
  })() : storage;

  if (resolvedStorage && typeof resolvedStorage.length === 'number' && typeof resolvedStorage.key === 'function') {
    try {
      for (let i = 0; i < resolvedStorage.length; i++) {
        const key = resolvedStorage.key(i);
        if (isPendingJournalKey(key)) {
          pushReason('active_operation');
          break;
        }
      }
    } catch {
      // Storage pode estar restrito em modo privado/sandbox.
    }
  }

  return { safe: reasons.length === 0, reasons };
}

function readCurrentReleaseId(doc: Document): string {
  const meta = doc.querySelector('meta[name="geapa-release"]');
  return meta?.getAttribute('content')?.trim() || '';
}

function readCurrentEditorialReleaseId(doc: Document): string {
  const meta = doc.querySelector('meta[name="geapa-editorial-release"]');
  return meta?.getAttribute('content')?.trim() || '';
}

function readSessionValue(storage: Storage | null | undefined, key: string): string {
  try {
    return storage?.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeSessionValue(storage: Storage | null | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage pode estar restrito.
  }
}

function removeSessionValue(storage: Storage | null | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Storage pode estar restrito.
  }
}

function renderBanner(doc: Document, onApply: () => void, onDismiss: () => void): HTMLElement | null {
  if (!doc.body) return null;
  let banner = doc.getElementById(UPDATE_BANNER_ID);
  if (!banner) {
    banner = doc.createElement('aside');
    banner.id = UPDATE_BANNER_ID;
    banner.className = 'geapa-update-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');

    const iconWrap = doc.createElement('span');
    iconWrap.className = 'geapa-update-banner-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = icon('refresh', 18);

    const copy = doc.createElement('div');
    copy.className = 'geapa-update-banner-copy';
    const title = doc.createElement('strong');
    title.textContent = 'Nova versão disponível';
    const desc = doc.createElement('span');
    desc.textContent = 'Atualize quando finalizar esta edição para carregar os recursos mais recentes.';
    copy.append(title, desc);

    const actions = doc.createElement('div');
    actions.className = 'geapa-update-banner-actions';

    const applyBtn = doc.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'primary-button compact-button';
    applyBtn.setAttribute('data-pwa-apply-update', 'true');
    applyBtn.textContent = 'Atualizar agora';
    applyBtn.addEventListener('click', onApply);

    const dismissBtn = doc.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'secondary-button compact-button';
    dismissBtn.setAttribute('data-pwa-dismiss-update', 'true');
    dismissBtn.textContent = 'Depois';
    dismissBtn.addEventListener('click', onDismiss);

    actions.append(dismissBtn, applyBtn);
    banner.append(iconWrap, copy, actions);
    doc.body.appendChild(banner);
  }
  banner.hidden = false;
  return banner;
}

/** Controlador transversal de verificação e aplicação segura de atualizações da PWA. */
export function createPwaUpdateController(options: PwaUpdateControllerOptions = {}): PwaUpdateController {
  const win = options.windowRef ?? globalThis.window;
  const doc = options.documentRef ?? globalThis.document;
  const nav = options.navigatorRef ?? globalThis.navigator;
  const fetchFn = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  const localStore = options.localStorageRef !== undefined ? options.localStorageRef : (() => {
    try { return globalThis.localStorage ?? null; } catch { return null; }
  })();
  const sessionStore = options.sessionStorageRef !== undefined ? options.sessionStorageRef : (() => {
    try { return globalThis.sessionStorage ?? null; } catch { return null; }
  })();
  const minInterval = options.minCheckIntervalMs ?? MIN_CHECK_INTERVAL_MS;
  const periodicInterval = options.periodicIntervalMs ?? PERIODIC_CHECK_INTERVAL_MS;
  const triggerReload = options.onReload ?? (() => {
    win?.location?.reload();
  });

  installDirtyTracking(doc);

  const currentRelease = readCurrentReleaseId(doc);
  const currentEditorialRelease = readCurrentEditorialReleaseId(doc);
  if (currentRelease && readSessionValue(sessionStore, RELOAD_GUARD_KEY) === currentRelease) {
    removeSessionValue(sessionStore, RELOAD_GUARD_KEY);
  }

  let disposed = false;
  let reloading = false;
  let lastCheckAt = 0;
  let dismissedForSession = false;
  let pendingReleaseId: string | null = null;
  let pendingEditorialId: string | null = null;
  let pendingCriticalUpdate = false;
  let loadedNotesForEditorial: string | null = null;
  let registrationRef: ServiceWorkerRegistration | null = null;
  let waitingWorkerRef: ServiceWorker | null = null;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  let channel: BroadcastChannel | null = null;
  let hadController = Boolean(nav?.serviceWorker?.controller);
  const isSessionAuthenticated = () =>
    typeof options.isAuthenticated === 'function'
      ? options.isAuthenticated()
      : detectAuthenticatedSession(win, doc);

  const hideBanner = () => {
    const existing = doc.getElementById(UPDATE_BANNER_ID);
    if (existing) existing.hidden = true;
  };

  const broadcastUpdate = (releaseId: string | null, editorialReleaseId: string | null = pendingEditorialId) => {
    if (!releaseId || !channel) return;
    try {
      channel.postMessage({ type: 'UPDATE_AVAILABLE', releaseId, editorialReleaseId });
    } catch {
      // BroadcastChannel opcional.
    }
  };

  const renderWhatsNewSection = (banner: HTMLElement, editorialId: string | null) => {
    const existingSlot = banner.querySelector('[data-pwa-whats-new]');
    if (!editorialId || (currentEditorialRelease && editorialId === currentEditorialRelease)) {
      existingSlot?.remove();
      loadedNotesForEditorial = null;
      return;
    }
    if (loadedNotesForEditorial === editorialId && existingSlot) {
      return;
    }
    loadedNotesForEditorial = editorialId;
    void fetchChangelog(fetchFn).then((manifest) => {
      if (disposed || pendingEditorialId !== editorialId) return;
      const currentBanner = doc.getElementById(UPDATE_BANNER_ID);
      if (!currentBanner || currentBanner.hidden) return;
      const entry = findEditorialUpdate(manifest, editorialId);
      currentBanner.querySelector('[data-pwa-whats-new]')?.remove();
      if (!entry) return;
      const copyEl = currentBanner.querySelector('.geapa-update-banner-copy');
      if (!copyEl) return;
      const wrapper = doc.createElement('div');
      wrapper.innerHTML = buildCompactWhatsNewHtml(entry);
      const section = wrapper.firstElementChild;
      if (!section) return;
      section.querySelector<HTMLElement>('[data-pwa-open-changelog]')?.addEventListener('click', (ev) => {
        const trigger = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
        void openChangelogDialog({ documentRef: doc, fetchImpl: fetchFn, triggerEl: trigger });
      });
      copyEl.append(section);
    });
  };

  const executeReload = (targetRelease: string) => {
    if (disposed || reloading) return;
    reloading = true;
    writeSessionValue(sessionStore, RELOAD_GUARD_KEY, targetRelease);
    hideBanner();
    const waitMs = options.skipWaitingTimeoutMs ?? 1200;
    if (waitingWorkerRef && typeof waitingWorkerRef.postMessage === 'function') {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        nav?.serviceWorker?.removeEventListener?.('controllerchange', finish);
        if (!disposed) triggerReload();
      };
      if (waitMs > 0 && typeof nav?.serviceWorker?.addEventListener === 'function') {
        nav.serviceWorker.addEventListener('controllerchange', finish);
        timer = setTimeout(finish, waitMs);
        (timer as unknown as { unref?: () => void }).unref?.();
        try {
          waitingWorkerRef.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          finish();
        }
        return;
      }
      try {
        waitingWorkerRef.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        // Se falhar, segue reload padrao para obter assets atuais.
      }
    }
    triggerReload();
  };

  const applyUpdate = () => {
    if (disposed) return;
    const safety = canSafelyAutoReload(doc, localStore);
    if (safety.reasons.includes('active_operation')) {
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      const desc = banner?.querySelector('.geapa-update-banner-copy > span');
      if (desc) {
        desc.textContent = 'Aguarde a conclusão da operação em andamento para atualizar com segurança.';
      }
      return;
    }
    const workerTarget = (waitingWorkerRef as (ServiceWorker & { scriptURL?: string }) | null)?.scriptURL || 'waiting-sw';
    const target = pendingReleaseId || workerTarget;
    dismissedForSession = false;
    executeReload(target);
  };

  const dismissBanner = () => {
    dismissedForSession = true;
    hideBanner();
  };

  const evaluatePendingUpdate = (forceBanner = false) => {
    if (disposed || (!pendingReleaseId && !waitingWorkerRef)) return;
    const target = pendingReleaseId || 'waiting-sw';
    if (currentRelease && target === currentRelease && !waitingWorkerRef) {
      pendingReleaseId = null;
      pendingEditorialId = null;
      pendingCriticalUpdate = false;
      hideBanner();
      return;
    }

    const guardHit = readSessionValue(sessionStore, RELOAD_GUARD_KEY) === target;
    const safety = canSafelyAutoReload(doc, localStore);
    const authenticated = isSessionAuthenticated();

    if (safety.safe && !guardHit && (!authenticated || pendingCriticalUpdate)) {
      executeReload(target);
      return;
    }

    if (!dismissedForSession || forceBanner) {
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      if (banner) {
        renderWhatsNewSection(banner, pendingEditorialId);
      }
    }
  };

  const markUpdateAvailable = (
    releaseId: string | null,
    waitingWorker?: ServiceWorker | null,
    editorialReleaseId?: string | null,
    criticalUpdate = false
  ) => {
    if (disposed) return;
    if (waitingWorker) waitingWorkerRef = waitingWorker;
    if (releaseId && releaseId !== pendingReleaseId) {
      dismissedForSession = false;
      pendingCriticalUpdate = criticalUpdate;
    } else if (criticalUpdate) {
      pendingCriticalUpdate = true;
    }
    if (releaseId) pendingReleaseId = releaseId;
    else if (!pendingReleaseId) pendingReleaseId = 'waiting-sw';
    if (editorialReleaseId !== undefined) {
      pendingEditorialId = editorialReleaseId && editorialReleaseId.trim() ? editorialReleaseId.trim() : null;
    }
    broadcastUpdate(pendingReleaseId, pendingEditorialId);
    evaluatePendingUpdate();
  };

  const wireRegistration = (reg: ServiceWorkerRegistration) => {
    registrationRef = reg;
    if (reg.waiting) {
      waitingWorkerRef = reg.waiting;
    }
    reg.addEventListener?.('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener?.('statechange', () => {
        if (installing.state === 'installed' && nav?.serviceWorker?.controller) {
          waitingWorkerRef = reg.waiting || installing;
          void checkForUpdates(true);
        }
      });
    });
  };

  const checkVersionManifest = async (): Promise<boolean> => {
    if (!fetchFn) return false;
    try {
      const res = await fetchFn(VERSION_ENDPOINT, { cache: 'no-store' });
      if (!res?.ok) return false;
      const payload = (await res.json()) as Partial<ReleaseVersionPayload> | null;
      const nextId = typeof payload?.releaseId === 'string' ? payload.releaseId.trim() : '';
      const nextEditorialId = typeof payload?.editorialReleaseId === 'string' && payload.editorialReleaseId.trim()
        ? payload.editorialReleaseId.trim()
        : null;
      const isCritical = payload?.critical === true || payload?.mandatory === true;
      if (!nextId || nextId.includes('@@')) return false;
      if (currentRelease && nextId !== currentRelease) {
        markUpdateAvailable(nextId, registrationRef?.waiting ?? waitingWorkerRef, nextEditorialId, isCritical);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const checkForUpdates = async (force = false): Promise<boolean> => {
    if (disposed) return false;
    if (nav && nav.onLine === false) return false;
    const now = Date.now();
    if (!force && lastCheckAt > 0 && now - lastCheckAt < minInterval) {
      return Boolean(pendingReleaseId);
    }
    lastCheckAt = now;

    if (registrationRef && typeof registrationRef.update === 'function') {
      try {
        await registrationRef.update();
        if (registrationRef.waiting) {
          waitingWorkerRef = registrationRef.waiting;
        }
      } catch {
        // Rede indisponivel ou SW ignorado: continua com verificacao do manifesto.
      }
    }

    const foundByManifest = await checkVersionManifest();
    if (!foundByManifest && (registrationRef?.waiting || waitingWorkerRef)) {
      markUpdateAvailable(pendingReleaseId || 'waiting-sw', registrationRef?.waiting || waitingWorkerRef);
      return true;
    }
    if (pendingReleaseId || waitingWorkerRef) {
      evaluatePendingUpdate();
      return true;
    }
    return foundByManifest;
  };

  const onVisibilityOrFocus = () => {
    if (disposed || doc.hidden) return;
    if (pendingReleaseId || waitingWorkerRef) {
      evaluatePendingUpdate();
      return;
    }
    void checkForUpdates(false);
  };

  const onHashChange = () => {
    if (disposed) return;
    if (pendingReleaseId || waitingWorkerRef) {
      evaluatePendingUpdate();
      return;
    }
    void checkForUpdates(false);
  };

  const onOnline = () => {
    if (!disposed) void checkForUpdates(true);
  };

  const onControllerChange = () => {
    if (disposed) return;
    if (!hadController) {
      hadController = true;
      return;
    }
    if (reloading) return;
    const safety = canSafelyAutoReload(doc, localStore);
    const authenticated = isSessionAuthenticated();
    const workerTarget = (waitingWorkerRef as (ServiceWorker & { scriptURL?: string }) | null)?.scriptURL || 'waiting-sw';
    const target = pendingReleaseId || workerTarget;
    if (safety.safe && readSessionValue(sessionStore, RELOAD_GUARD_KEY) !== target && (!authenticated || pendingCriticalUpdate)) {
      executeReload(target);
    } else if (!dismissedForSession) {
      pendingReleaseId = target;
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      if (banner) renderWhatsNewSection(banner, pendingEditorialId);
    }
  };

  if (typeof globalThis.BroadcastChannel === 'function') {
    try {
      channel = new globalThis.BroadcastChannel(UPDATE_CHANNEL_NAME);
      (channel as unknown as { unref?: () => void }).unref?.();
      channel.addEventListener('message', (event: MessageEvent<{ type?: string; releaseId?: string; editorialReleaseId?: string | null }>) => {
        if (event?.data?.type === 'UPDATE_AVAILABLE' && typeof event.data.releaseId === 'string') {
          if (!currentRelease || event.data.releaseId !== currentRelease) {
            pendingReleaseId = event.data.releaseId;
            if (event.data.editorialReleaseId !== undefined) {
              pendingEditorialId = event.data.editorialReleaseId && event.data.editorialReleaseId.trim()
                ? event.data.editorialReleaseId.trim()
                : null;
            }
            evaluatePendingUpdate();
          }
        }
      });
    } catch {
      channel = null;
    }
  }

  doc.addEventListener('visibilitychange', onVisibilityOrFocus);
  win?.addEventListener?.('focus', onVisibilityOrFocus);
  win?.addEventListener?.('hashchange', onHashChange);
  win?.addEventListener?.('online', onOnline);
  nav?.serviceWorker?.addEventListener?.('controllerchange', onControllerChange);

  if (periodicInterval > 0 && win && typeof win.setInterval === 'function') {
    periodicTimer = win.setInterval(() => {
      if (!doc.hidden) void checkForUpdates(false);
    }, periodicInterval);
    (periodicTimer as unknown as { unref?: () => void }).unref?.();
  }

  if (nav?.serviceWorker && typeof nav.serviceWorker.register === 'function') {
    void nav.serviceWorker
      .register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (disposed) return;
        wireRegistration(reg);
        void checkForUpdates(true);
      })
      .catch(() => {
        void checkForUpdates(true);
      });
  } else {
    void checkForUpdates(true);
  }

  return {
    checkForUpdates,
    applyUpdate,
    dismissBanner,
    getPendingRelease: () => pendingReleaseId,
    isBannerVisible: () => {
      const el = doc.getElementById(UPDATE_BANNER_ID);
      return Boolean(el && !el.hidden);
    },
    dispose: () => {
      disposed = true;
      doc.removeEventListener('visibilitychange', onVisibilityOrFocus);
      win?.removeEventListener?.('focus', onVisibilityOrFocus);
      win?.removeEventListener?.('hashchange', onHashChange);
      win?.removeEventListener?.('online', onOnline);
      nav?.serviceWorker?.removeEventListener?.('controllerchange', onControllerChange);
      if (periodicTimer !== null) {
        clearInterval(periodicTimer);
        periodicTimer = null;
      }
      channel?.close();
      channel = null;
    }
  };
}

let activeController: PwaUpdateController | null = null;

/** Inicia o controlador singleton de atualizacao da PWA no ambiente do navegador. */
export async function startPwaUpdater(options: PwaUpdateControllerOptions = {}): Promise<PwaUpdateController> {
  if (!activeController) {
    activeController = createPwaUpdateController(options);
  }
  return activeController;
}
