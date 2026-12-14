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
export const REMOTE_IN_FLIGHT_TTL_MS = 15_000;
export const IN_FLIGHT_HEARTBEAT_MS = 5_000;

export type UnsafeReason = 'dirty_form' | 'open_dialog' | 'active_operation';

export interface AutoReloadSafety {
  safe: boolean;
  reasons: UnsafeReason[];
}

export interface BlockingOperation {
  kind: 'dom' | 'journal' | 'inflight' | 'remote';
  key?: string;
  label: string;
}

export interface RemoteInFlightEntry {
  labels: string[];
  expiresAt: number;
}

export type MinimalStorage = Pick<Storage, 'length' | 'key'> & Partial<Pick<Storage, 'getItem'>>;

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
  installingTimeoutMs?: number;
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

const JOURNAL_TTL_MS = 2 * 60 * 60 * 1000;
const IN_FLIGHT_LISTENERS_KEY = '__geapaInFlightListeners';
const DEFAULT_BANNER_DESC = 'Atualize quando finalizar esta edição para carregar os recursos mais recentes.';
const RECOVERY_PRESERVED_DESC = 'Há registros pendentes de recuperação que serão preservados após a atualização.';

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
  'geapa.institutional.registry.pending.v1.',
  'geapa.institutional.governance.pending.v1.',
  'geapa.institutional.norm.pending.v1.',
  'geapa.institutional.parameter.pending.v1.',
  'geapa.institutional.visibility.pending.v1.'
] as const;

function journalLabelForKey(key: string): string {
  if (key.startsWith('geapa.act.pending.v1.')) return 'operação de atividade';
  if (key.startsWith('geapa.cf.material-review.v1.')) return 'revisão de material';
  if (key.startsWith('geapa.members.node.v1.')) return 'cadastro de membro';
  if (key.startsWith('geapa.binding.v1.')) return 'vinculação de conta';
  if (key.startsWith('geapa.projection.pending.v1.')) return 'sincronização de perfil';
  if (key.startsWith('geapa.storage.flow.v1.')) return 'envio de arquivo';
  if (key.startsWith('geapa.editorial.media.v1.')) return 'envio de mídia editorial';
  if (key.startsWith('geapa.editorial.pending.v1.')) return 'publicação editorial';
  if (key.startsWith('geapa.institutional.registry.pending.v1.')) return 'cadastro institucional';
  return 'operação institucional';
}

function isPendingJournalKey(key: string | null): boolean {
  if (!key || key.endsWith('.last')) return false;
  return PENDING_JOURNAL_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function extractCurrentUid(win?: Window | null): string | null {
  const ctx = (win as (Window & { PortalDevContext?: { uid?: unknown; identityScope?: unknown } }) | undefined)?.PortalDevContext;
  if (typeof ctx?.uid === 'string' && ctx.uid.trim()) return ctx.uid.trim();
  if (typeof ctx?.identityScope === 'string' && ctx.identityScope.includes(':')) {
    const parts = ctx.identityScope.split(':');
    if (parts.length >= 2 && parts[1]?.trim()) return parts[1].trim();
  }
  return null;
}

function parseJournalEntry(
  key: string,
  rawValue: string | null,
  currentUid: string | null,
  hasGetItem: boolean,
  manual: boolean
): BlockingOperation | null {
  if (!isPendingJournalKey(key)) return null;
  const label = journalLabelForKey(key);
  if (!hasGetItem) return { kind: 'journal', key, label };
  if (!rawValue) return null;

  if (key.startsWith('geapa.projection.pending.v1.') && rawValue.trim() === 'PENDING') {
    return manual ? null : { kind: 'journal', key, label };
  }

  let parsed: Record<string, unknown>;
  try {
    const val = JSON.parse(rawValue);
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
    parsed = val as Record<string, unknown>;
  } catch {
    return null;
  }

  if (currentUid && typeof parsed.uid === 'string' && parsed.uid.trim() && parsed.uid.trim() !== currentUid) {
    return null;
  }

  const rawTs = parsed.updatedAt ?? parsed.createdAt ?? parsed.startedAt ?? parsed.at;
  const ts = typeof rawTs === 'number' ? rawTs : (typeof rawTs === 'string' ? Date.parse(rawTs) : NaN);
  if (Number.isFinite(ts) && ts > 0 && Date.now() - ts > JOURNAL_TTL_MS) {
    return null;
  }

  const terminalState = String((parsed.receipt as { state?: unknown } | undefined)?.state ?? parsed.status ?? parsed.state ?? '').toUpperCase();
  if (terminalState === 'COMPLETED' || terminalState === 'FAILED' || terminalState === 'CANCELLED') {
    return null;
  }

  if (key.startsWith('geapa.members.node.v1.') && Object.prototype.hasOwnProperty.call(parsed, 'key') && parsed.key === null) {
    return null;
  }
  if (key.startsWith('geapa.act.pending.v1.') && Object.prototype.hasOwnProperty.call(parsed, 'selector') && parsed.selector === null) {
    return null;
  }
  if ((key.startsWith('geapa.storage.flow.v1.') || key.startsWith('geapa.cf.material-review.v1.')) &&
    parsed.journals && typeof parsed.journals === 'object' && !Array.isArray(parsed.journals) &&
    Object.keys(parsed.journals as object).length === 0 && !parsed.effectRef && !parsed.operationId) {
    return null;
  }

  return { kind: 'journal', key, label };
}

function collectStorageBlockers(
  storage: MinimalStorage | null | undefined,
  currentUid: string | null,
  manual: boolean,
  out: BlockingOperation[]
): void {
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') return;
  const hasGetItem = typeof storage.getItem === 'function';
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      const raw = hasGetItem ? storage.getItem!(key) : null;
      const match = parseJournalEntry(key, raw, currentUid, hasGetItem, manual);
      if (match) out.push(match);
    }
  } catch {
    // Storage pode estar restrito em modo privado/sandbox.
  }
}

function collectInFlightRegistry(win: Window | null | undefined, out: BlockingOperation[]): void {
  const globalOps = (globalThis as unknown as { __geapaInFlightOps?: unknown }).__geapaInFlightOps;
  const winOps = (win as unknown as { __geapaInFlightOps?: unknown } | null | undefined)?.__geapaInFlightOps;
  const maps = new Set<Map<unknown, unknown>>();
  if (globalOps instanceof Map) maps.add(globalOps);
  if (winOps instanceof Map) maps.add(winOps);
  for (const map of maps) {
    for (const val of map.values()) {
      if (typeof val === 'string' && val.trim()) {
        out.push({ kind: 'inflight', label: val.trim() });
      }
    }
  }
}

/** Lista operações realmente em execução neste momento (DOM, registro em memória ou upload ativo na aba). */
export function inspectInFlightOperations(
  doc: Document = document,
  sessionStorageRef?: MinimalStorage | null,
  win?: Window | null
): BlockingOperation[] {
  const blockers: BlockingOperation[] = [];
  const resolvedWin = win ?? doc.defaultView;
  collectInFlightRegistry(resolvedWin, blockers);

  const globalLoader = doc.getElementById('portal-global-loading');
  if (globalLoader && isElementVisible(globalLoader, doc)) {
    blockers.push({ kind: 'dom', label: 'carregamento do portal' });
  }

  const busySelector = 'form[aria-busy="true"], [role="dialog"][aria-busy="true"], [role="alertdialog"][aria-busy="true"], form[data-submitting="true"], button[data-submitting="true"], [data-uploading="true"], [data-operation-active="true"]';
  for (const busyEl of doc.querySelectorAll(busySelector)) {
    if (isElementVisible(busyEl, doc)) {
      blockers.push({ kind: 'dom', label: 'envio ou upload em andamento' });
      break;
    }
  }

  if (doc.body?.dataset?.boot === 'BOOTING') {
    blockers.push({ kind: 'dom', label: 'inicialização do portal' });
  }

  const resolvedSession = sessionStorageRef === undefined ? (() => {
    try { return globalThis.sessionStorage ?? null; } catch { return null; }
  })() : sessionStorageRef;
  const currentUid = extractCurrentUid(resolvedWin);
  collectStorageBlockers(resolvedSession, currentUid, true, blockers);
  return blockers;
}

/** Lista journals duráveis em localStorage elegíveis para recuperação pós-recarregamento. */
export function inspectRecoverableJournals(
  localStorageRef?: MinimalStorage | null,
  win?: Window | null,
  options: { manual?: boolean } = {}
): BlockingOperation[] {
  const journals: BlockingOperation[] = [];
  const resolvedLocal = localStorageRef === undefined ? (() => {
    try { return globalThis.localStorage ?? null; } catch { return null; }
  })() : localStorageRef;
  const currentUid = extractCurrentUid(win);
  collectStorageBlockers(resolvedLocal, currentUid, options.manual === true, journals);
  return journals;
}

/** Lista operações em andamento e journals recuperáveis para controle conservador de reload automático. */
export function inspectBlockingOperations(
  doc: Document = document,
  localStorageRef?: MinimalStorage | null,
  sessionStorageRef?: MinimalStorage | null,
  win?: Window | null,
  options: { manual?: boolean } = {}
): BlockingOperation[] {
  const resolvedWin = win ?? doc.defaultView;
  return [
    ...inspectInFlightOperations(doc, sessionStorageRef, resolvedWin),
    ...inspectRecoverableJournals(localStorageRef, resolvedWin, options)
  ];
}

/** Lista bloqueios reais (somente em andamento) para atualização acionada manualmente pelo usuário. */
export function inspectManualBlockers(
  doc: Document = document,
  _localStorageRef?: MinimalStorage | null,
  sessionStorageRef?: MinimalStorage | null,
  win?: Window | null
): BlockingOperation[] {
  return inspectInFlightOperations(doc, sessionStorageRef, win ?? doc.defaultView);
}

/** Lista operações ativas reportadas recentemente por outras abas via BroadcastChannel. */
export function collectRemoteInFlight(
  remoteMap: Map<string, RemoteInFlightEntry>,
  now = Date.now()
): BlockingOperation[] {
  const out: BlockingOperation[] = [];
  for (const [remoteTabId, entry] of remoteMap.entries()) {
    if (!entry || entry.expiresAt <= now || !Array.isArray(entry.labels) || entry.labels.length === 0) {
      remoteMap.delete(remoteTabId);
      continue;
    }
    for (const rawLabel of entry.labels) {
      if (typeof rawLabel === 'string' && rawLabel.trim()) {
        out.push({ kind: 'remote', key: remoteTabId, label: `${rawLabel.trim()} (em outra aba)` });
      }
    }
  }
  return out;
}

/** Indica se há campos ou contêineres visíveis com alterações não salvas no formulário. */
export function hasDirtyForm(doc: Document = document): boolean {
  for (const dirtyContainer of doc.querySelectorAll('[data-editing="true"], [data-geapa-dirty="true"], [data-geapa-protect-draft]')) {
    if (isElementVisible(dirtyContainer, doc)) {
      return true;
    }
  }

  for (const field of doc.querySelectorAll('input, textarea, select')) {
    if (isElementVisible(field, doc) && isControlModified(field)) {
      return true;
    }
  }

  return false;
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
  storage?: MinimalStorage | null,
  sessionStorageRef?: MinimalStorage | null,
  win?: Window | null
): AutoReloadSafety {
  const reasons: UnsafeReason[] = [];
  const pushReason = (reason: UnsafeReason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  if (hasDirtyForm(doc)) {
    pushReason('dirty_form');
  }

  for (const modal of doc.querySelectorAll('[role="dialog"]:not([hidden]), [role="alertdialog"]:not([hidden]), .modal-backdrop:not([hidden]), dialog[open]')) {
    if (isElementVisible(modal, doc)) {
      pushReason('open_dialog');
      break;
    }
  }

  if (inspectBlockingOperations(doc, storage, sessionStorageRef, win, { manual: false }).length > 0) {
    pushReason('active_operation');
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
    desc.textContent = DEFAULT_BANNER_DESC;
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
  let waitingInstall = false;
  let lastCheckAt = 0;
  let dismissedReleaseId: string | null = null;
  let pendingReleaseId: string | null = null;
  let pendingEditorialId: string | null = null;
  let pendingCriticalUpdate = false;
  let loadedNotesForEditorial: string | null = null;
  let registrationRef: ServiceWorkerRegistration | null = null;
  let waitingWorkerRef: ServiceWorker | null = null;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  let inFlightHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let cleanupPendingHandles: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;
  let hadController = Boolean(nav?.serviceWorker?.controller);
  const tabId = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const remoteInFlightByTab = new Map<string, RemoteInFlightEntry>();
  const readLocalInFlightLabels = (): string[] => {
    const ops: BlockingOperation[] = [];
    collectInFlightRegistry(win ?? doc.defaultView, ops);
    return Array.from(new Set(ops.map((o) => o.label)));
  };
  const getAllManualBlockers = (): BlockingOperation[] => [
    ...inspectManualBlockers(doc, localStore, sessionStore, win),
    ...collectRemoteInFlight(remoteInFlightByTab)
  ];
  const activeWaitingWorker = (): ServiceWorker | null => {
    const w = registrationRef?.waiting ?? waitingWorkerRef;
    if (w && (w as ServiceWorker & { state?: string }).state === 'activated' && !registrationRef?.waiting) {
      waitingWorkerRef = null;
      return null;
    }
    return w;
  };
  const isDismissedForCurrent = () => {
    const target = pendingReleaseId || 'waiting-sw';
    return Boolean(!pendingCriticalUpdate && dismissedReleaseId && dismissedReleaseId === target);
  };
  const setBannerState = (banner: HTMLElement | null, description: string, busyApplying = false) => {
    if (!banner) return;
    const desc = banner.querySelector('.geapa-update-banner-copy > span');
    if (desc) desc.textContent = description;
    const btn = banner.querySelector<HTMLButtonElement>('[data-pwa-apply-update]');
    if (btn) {
      btn.disabled = busyApplying;
      btn.textContent = busyApplying ? 'Atualizando…' : 'Atualizar agora';
    }
  };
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
    const activeBanner = doc.getElementById(UPDATE_BANNER_ID);
    if (activeBanner && !activeBanner.hidden) {
      setBannerState(activeBanner, 'Aplicando atualização do Portal…', true);
    }
    const safeTriggerReload = () => {
      const midBlockers = getAllManualBlockers();
      if (midBlockers.length > 0) {
        reloading = false;
        removeSessionValue(sessionStore, RELOAD_GUARD_KEY);
        if (!disposed) {
          const labels = Array.from(new Set(midBlockers.map((b) => b.label))).join(', ');
          const waitBanner = renderBanner(doc, applyUpdate, dismissBanner);
          setBannerState(waitBanner, `Aguarde a conclusão da operação em andamento (${labels}) para atualizar com segurança.`, false);
        }
        return;
      }
      hideBanner();
      try {
        triggerReload();
      } catch {
        reloading = false;
        removeSessionValue(sessionStore, RELOAD_GUARD_KEY);
        if (!disposed) {
          const retryBanner = renderBanner(doc, applyUpdate, dismissBanner);
          setBannerState(retryBanner, 'Não foi possível recarregar o Portal automaticamente. Tente Atualizar agora novamente.', false);
        }
      }
    };
    const waitMs = options.skipWaitingTimeoutMs ?? 1200;
    const worker = activeWaitingWorker();
    if (worker) waitingWorkerRef = worker;
    if (worker && typeof worker.postMessage === 'function') {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const cleanup = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        nav?.serviceWorker?.removeEventListener?.('controllerchange', finish);
        cleanupPendingHandles = null;
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!disposed) safeTriggerReload();
      };
      if (waitMs > 0 && typeof nav?.serviceWorker?.addEventListener === 'function') {
        cleanupPendingHandles = cleanup;
        nav.serviceWorker.addEventListener('controllerchange', finish);
        timer = setTimeout(finish, waitMs);
        (timer as unknown as { unref?: () => void }).unref?.();
        try {
          worker.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          finish();
        }
        return;
      }
      try {
        worker.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        // Se falhar, segue reload padrao para obter assets atuais.
      }
    }
    safeTriggerReload();
  };

  const applyUpdate = () => {
    if (disposed || reloading || waitingInstall) return;
    waitingWorkerRef = activeWaitingWorker();
    const installingWorker = registrationRef?.installing ?? null;
    if (!pendingReleaseId && !waitingWorkerRef && !installingWorker) {
      pendingReleaseId = null;
      pendingEditorialId = null;
      pendingCriticalUpdate = false;
      hideBanner();
      return;
    }

    const blockers = getAllManualBlockers();
    if (blockers.length > 0) {
      const labels = Array.from(new Set(blockers.map((b) => b.label))).join(', ');
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      setBannerState(banner, `Aguarde a conclusão da operação em andamento (${labels}) para atualizar com segurança.`, false);
      return;
    }

    if (!waitingWorkerRef && installingWorker && (options.skipWaitingTimeoutMs ?? 1200) > 0) {
      waitingInstall = true;
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      setBannerState(banner, 'Preparando nova versão para atualizar…', true);
      const installTimeoutMs = options.installingTimeoutMs ?? 4000;
      let settled = false;
      const cleanup = () => {
        waitingInstall = false;
        installingWorker.removeEventListener?.('statechange', onState);
        if (installTimer !== null) clearTimeout(installTimer);
        cleanupPendingHandles = null;
      };
      const onState = () => {
        if (settled || disposed) return;
        if (installingWorker.state === 'installed' || installingWorker.state === 'activated' || registrationRef?.waiting) {
          settled = true;
          cleanup();
          const midBlockers = getAllManualBlockers();
          if (midBlockers.length > 0) {
            const labels = Array.from(new Set(midBlockers.map((b) => b.label))).join(', ');
            const waitBanner = renderBanner(doc, applyUpdate, dismissBanner);
            setBannerState(waitBanner, `Aguarde a conclusão da operação em andamento (${labels}) para atualizar com segurança.`, false);
            return;
          }
          waitingWorkerRef = registrationRef?.waiting ?? (installingWorker.state === 'activated' ? null : installingWorker);
          dismissedReleaseId = null;
          executeReload(pendingReleaseId || 'waiting-sw');
          return;
        }
        if (installingWorker.state === 'redundant') {
          settled = true;
          cleanup();
          const retryBanner = renderBanner(doc, applyUpdate, dismissBanner);
          setBannerState(retryBanner, 'Não foi possível concluir a instalação da atualização. Tente novamente.', false);
        }
      };
      const installTimer = setTimeout(() => {
        if (settled || disposed) return;
        settled = true;
        cleanup();
        const retryBanner = renderBanner(doc, applyUpdate, dismissBanner);
        setBannerState(retryBanner, 'A preparação da nova versão demorou mais que o esperado. Tente Atualizar agora novamente.', false);
      }, installTimeoutMs);
      (installTimer as unknown as { unref?: () => void }).unref?.();
      cleanupPendingHandles = cleanup;
      installingWorker.addEventListener?.('statechange', onState);
      if (['installed', 'activated', 'redundant'].includes(installingWorker.state) || registrationRef?.waiting) onState();
      return;
    }

    const target = pendingReleaseId || 'waiting-sw';
    dismissedReleaseId = null;
    executeReload(target);
  };

  const dismissBanner = () => {
    dismissedReleaseId = pendingReleaseId || 'waiting-sw';
    hideBanner();
  };

  const evaluatePendingUpdate = (forceBanner = false) => {
    if (disposed || (!pendingReleaseId && !waitingWorkerRef)) return;
    const target = pendingReleaseId || 'waiting-sw';
    if (currentRelease && target === currentRelease && !waitingWorkerRef) {
      pendingReleaseId = null;
      pendingEditorialId = null;
      pendingCriticalUpdate = false;
      dismissedReleaseId = null;
      hideBanner();
      return;
    }

    const guardHit = readSessionValue(sessionStore, RELOAD_GUARD_KEY) === target;
    const safety = canSafelyAutoReload(doc, localStore, sessionStore, win);
    const remoteBusy = collectRemoteInFlight(remoteInFlightByTab).length > 0;
    const authenticated = isSessionAuthenticated();

    if (safety.safe && !remoteBusy && !guardHit && (!authenticated || pendingCriticalUpdate)) {
      executeReload(target);
      return;
    }

    if (!isDismissedForCurrent() || forceBanner) {
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      if (banner) {
        if (!reloading && !waitingInstall && getAllManualBlockers().length === 0) {
          const hasRecoverable = inspectRecoverableJournals(localStore, win, { manual: true }).length > 0;
          setBannerState(banner, hasRecoverable ? RECOVERY_PRESERVED_DESC : DEFAULT_BANNER_DESC, false);
        }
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
      if (dismissedReleaseId && dismissedReleaseId !== releaseId) dismissedReleaseId = null;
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
    const activeWaiting = activeWaitingWorker();
    if (!foundByManifest && activeWaiting) {
      markUpdateAvailable(pendingReleaseId || 'waiting-sw', activeWaiting);
      return true;
    }
    if (pendingReleaseId || activeWaiting) {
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
    if (reloading || waitingInstall) return;
    waitingWorkerRef = registrationRef?.waiting ?? null;
    const safety = canSafelyAutoReload(doc, localStore, sessionStore, win);
    const remoteBusy = collectRemoteInFlight(remoteInFlightByTab).length > 0;
    const authenticated = isSessionAuthenticated();
    const target = pendingReleaseId || 'waiting-sw';
    if (safety.safe && !remoteBusy && readSessionValue(sessionStore, RELOAD_GUARD_KEY) !== target && (!authenticated || pendingCriticalUpdate)) {
      executeReload(target);
    } else if (!isDismissedForCurrent()) {
      pendingReleaseId = target;
      const banner = renderBanner(doc, applyUpdate, dismissBanner);
      if (banner) {
        if (getAllManualBlockers().length === 0) {
          const hasRecoverable = inspectRecoverableJournals(localStore, win, { manual: true }).length > 0;
          setBannerState(banner, hasRecoverable ? RECOVERY_PRESERVED_DESC : DEFAULT_BANNER_DESC, false);
        }
        renderWhatsNewSection(banner, pendingEditorialId);
      }
    }
  };

  let lastBroadcastLabelsJson = '[]';
  const broadcastInFlight = (labels: string[], force = false) => {
    if (!channel) return;
    const json = JSON.stringify(labels);
    if (!force && json === lastBroadcastLabelsJson) return;
    lastBroadcastLabelsJson = json;
    try {
      channel.postMessage({ type: 'IN_FLIGHT_STATE', tabId, labels });
    } catch {
      // BroadcastChannel opcional.
    }
  };
  const stopInFlightHeartbeat = () => {
    if (inFlightHeartbeatTimer !== null) {
      clearInterval(inFlightHeartbeatTimer);
      inFlightHeartbeatTimer = null;
    }
  };
  const onLocalInFlightChange = () => {
    if (disposed) return;
    const labels = readLocalInFlightLabels();
    broadcastInFlight(labels, false);
    if (labels.length > 0 && inFlightHeartbeatTimer === null && win && typeof win.setInterval === 'function') {
      inFlightHeartbeatTimer = win.setInterval(() => {
        if (disposed) {
          stopInFlightHeartbeat();
          return;
        }
        const currentLabels = readLocalInFlightLabels();
        if (currentLabels.length === 0) {
          broadcastInFlight([], true);
          stopInFlightHeartbeat();
        } else {
          broadcastInFlight(currentLabels, true);
        }
      }, IN_FLIGHT_HEARTBEAT_MS);
      (inFlightHeartbeatTimer as unknown as { unref?: () => void }).unref?.();
    } else if (labels.length === 0) {
      stopInFlightHeartbeat();
    }
  };
  const onPageUnload = () => {
    stopInFlightHeartbeat();
    if (lastBroadcastLabelsJson !== '[]') broadcastInFlight([], true);
  };

  const listenerStore = (globalThis as unknown as { [IN_FLIGHT_LISTENERS_KEY]?: Set<() => void> });
  const listenerSet = listenerStore[IN_FLIGHT_LISTENERS_KEY] || (listenerStore[IN_FLIGHT_LISTENERS_KEY] = new Set());
  listenerSet.add(onLocalInFlightChange);

  if (typeof globalThis.BroadcastChannel === 'function') {
    try {
      channel = new globalThis.BroadcastChannel(UPDATE_CHANNEL_NAME);
      (channel as unknown as { unref?: () => void }).unref?.();
      channel.addEventListener('message', (event: MessageEvent<{ type?: string; releaseId?: string; editorialReleaseId?: string | null; tabId?: string; labels?: unknown }>) => {
        const data = event?.data;
        if (!data) return;
        if (data.type === 'IN_FLIGHT_STATE' && typeof data.tabId === 'string' && data.tabId && data.tabId !== tabId) {
          const labels = Array.isArray(data.labels)
            ? data.labels.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [];
          if (labels.length > 0) {
            remoteInFlightByTab.set(data.tabId, { labels, expiresAt: Date.now() + REMOTE_IN_FLIGHT_TTL_MS });
          } else {
            remoteInFlightByTab.delete(data.tabId);
          }
          if (!reloading && !waitingInstall && doc.getElementById(UPDATE_BANNER_ID) && !doc.getElementById(UPDATE_BANNER_ID)!.hidden) {
            evaluatePendingUpdate();
          }
          return;
        }
        if (data.type === 'IN_FLIGHT_PING' && typeof data.tabId === 'string' && data.tabId !== tabId) {
          const currentLabels = readLocalInFlightLabels();
          if (currentLabels.length > 0) broadcastInFlight(currentLabels, true);
          return;
        }
        if (data.type === 'UPDATE_AVAILABLE' && typeof data.releaseId === 'string') {
          if (!currentRelease || data.releaseId !== currentRelease) {
            pendingReleaseId = data.releaseId;
            if (data.editorialReleaseId !== undefined) {
              pendingEditorialId = data.editorialReleaseId && data.editorialReleaseId.trim()
                ? data.editorialReleaseId.trim()
                : null;
            }
            evaluatePendingUpdate();
          }
        }
      });
      try {
        channel.postMessage({ type: 'IN_FLIGHT_PING', tabId });
      } catch {
        // BroadcastChannel opcional.
      }
      if (readLocalInFlightLabels().length > 0) onLocalInFlightChange();
    } catch {
      channel = null;
    }
  }

  doc.addEventListener('visibilitychange', onVisibilityOrFocus);
  win?.addEventListener?.('focus', onVisibilityOrFocus);
  win?.addEventListener?.('hashchange', onHashChange);
  win?.addEventListener?.('online', onOnline);
  win?.addEventListener?.('pagehide', onPageUnload);
  win?.addEventListener?.('beforeunload', onPageUnload);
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
      listenerSet.delete(onLocalInFlightChange);
      onPageUnload();
      cleanupPendingHandles?.();
      doc.removeEventListener('visibilitychange', onVisibilityOrFocus);
      win?.removeEventListener?.('focus', onVisibilityOrFocus);
      win?.removeEventListener?.('hashchange', onHashChange);
      win?.removeEventListener?.('online', onOnline);
      win?.removeEventListener?.('pagehide', onPageUnload);
      win?.removeEventListener?.('beforeunload', onPageUnload);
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
