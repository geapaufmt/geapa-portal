import { callout, esc, header, icon, patternSettings } from './design-system.mjs';
import {
  bindPublicSettingsActions,
  clearPublicSettingsCache,
  loadPublicSettingsData,
  renderAboutSettingsHtml,
  renderPrivacyContactSettingsHtml,
  renderPublicDocsSettingsHtml,
  type PublicSettingsData
} from './portal-settings-public.mjs';
import {
  clearPersonalSettingsState,
  closePrivateSettingsModals,
  isPersonalSettingsEligible,
  mountPersonalSettingsCategory,
  type PersonalSettingsCategory
} from './portal-settings-personal.mjs';

export type ThemePreference = 'light' | 'dark' | 'system';
export type EffectiveTheme = 'light' | 'dark';

export interface ThemeSnapshot {
  preference: ThemePreference;
  effective: EffectiveTheme;
  systemTheme: EffectiveTheme;
}

export interface GeapaThemeApi {
  readonly STORAGE_KEY: string;
  readonly VALID_PREFERENCES: readonly ThemePreference[];
  readPreference(): ThemePreference;
  getSystemTheme(): EffectiveTheme;
  resolveTheme(preference: unknown): EffectiveTheme;
  applyTheme(preference: unknown): EffectiveTheme;
  setPreference(preference: ThemePreference): ThemeSnapshot;
  getSnapshot(): ThemeSnapshot;
  subscribe(listener: (snapshot: ThemeSnapshot) => void): () => void;
}

declare global {
  interface Window {
    GeapaTheme?: GeapaThemeApi;
  }
}

export type PublicSettingsCategory =
  | 'aparencia'
  | 'sobre'
  | 'documentos-publicos'
  | 'atendimento-privacidade';

export type SettingsCategoryId = PublicSettingsCategory | PersonalSettingsCategory;

interface SettingsCategorySpec {
  id: SettingsCategoryId;
  label: string;
  group: 'public' | 'personal';
  iconName: 'settings' | 'info' | 'fileCheck' | 'inbox' | 'bell' | 'shield' | 'lock' | 'key';
}

export const SETTINGS_CATEGORIES: readonly SettingsCategorySpec[] = [
  { id: 'aparencia', label: 'Aparência', group: 'public', iconName: 'settings' },
  { id: 'sobre', label: 'Sobre o Portal', group: 'public', iconName: 'info' },
  { id: 'documentos-publicos', label: 'Documentos públicos', group: 'public', iconName: 'fileCheck' },
  { id: 'atendimento-privacidade', label: 'Atendimento de privacidade', group: 'public', iconName: 'inbox' },
  { id: 'notificacoes', label: 'Notificações e comunicações', group: 'personal', iconName: 'bell' },
  { id: 'privacidade', label: 'Privacidade e visibilidade', group: 'personal', iconName: 'shield' },
  { id: 'meus-dados', label: 'Meus dados', group: 'personal', iconName: 'lock' },
  { id: 'documentos-autorizacoes', label: 'Documentos e autorizações', group: 'personal', iconName: 'fileCheck' },
  { id: 'minhas-permissoes', label: 'Minhas permissões', group: 'personal', iconName: 'key' }
];

const PUBLIC_CATEGORY_IDS = new Set<string>(['aparencia', 'sobre', 'documentos-publicos', 'atendimento-privacidade']);
const PERSONAL_CATEGORY_IDS = new Set<string>(['notificacoes', 'privacidade', 'meus-dados', 'documentos-autorizacoes', 'minhas-permissoes']);

const CATEGORY_ALIASES: Record<string, SettingsCategoryId> = {
  aparencia: 'aparencia',
  tema: 'aparencia',
  sobre: 'sobre',
  'sobre-o-portal': 'sobre',
  documentos: 'documentos-publicos',
  'documentos-publicos': 'documentos-publicos',
  atendimento: 'atendimento-privacidade',
  'atendimento-privacidade': 'atendimento-privacidade',
  notificacoes: 'notificacoes',
  comunicacoes: 'notificacoes',
  preferencias: 'notificacoes',
  privacidade: 'privacidade',
  visibilidade: 'privacidade',
  'meus-dados': 'meus-dados',
  dados: 'meus-dados',
  'documentos-autorizacoes': 'documentos-autorizacoes',
  manifestacoes: 'documentos-autorizacoes',
  autorizacoes: 'documentos-autorizacoes',
  'minhas-permissoes': 'minhas-permissoes',
  permissoes: 'minhas-permissoes',
  'solicitacoes-permissao': 'minhas-permissoes'
};

interface ThemeOptionSpec {
  id: ThemePreference;
  title: string;
  description: string;
}

const THEME_OPTIONS: readonly ThemeOptionSpec[] = [
  {
    id: 'light',
    title: 'Claro',
    description: 'Superfícies claras e contraste institucional padrão do Portal GEAPA.'
  },
  {
    id: 'dark',
    title: 'Escuro',
    description: 'Superfícies escuras com baixo brilho para leitura confortável em pouca luz.'
  },
  {
    id: 'system',
    title: 'Sistema',
    description: 'Acompanha automaticamente a preferência de aparência do seu dispositivo.'
  }
];

const DEFAULT_SNAPSHOT: ThemeSnapshot = {
  preference: 'system',
  effective: 'light',
  systemTheme: 'light'
};

function normalizeSnapshot(raw?: Partial<ThemeSnapshot> | null): ThemeSnapshot {
  const preference: ThemePreference =
    raw?.preference === 'light' || raw?.preference === 'dark' || raw?.preference === 'system'
      ? raw.preference
      : 'system';
  const systemTheme: EffectiveTheme = raw?.systemTheme === 'dark' ? 'dark' : 'light';
  const effective: EffectiveTheme =
    raw?.effective === 'dark' || raw?.effective === 'light'
      ? raw.effective
      : preference === 'system'
        ? systemTheme
        : preference;
  return { preference, effective, systemTheme };
}

function getThemeApi(): GeapaThemeApi | null {
  if (typeof window === 'undefined' || !window.GeapaTheme) return null;
  return window.GeapaTheme;
}

function themeLabelPtBr(theme: EffectiveTheme): string {
  return theme === 'dark' ? 'Escuro' : 'Claro';
}

function optionLabelPtBr(preference: ThemePreference): string {
  if (preference === 'light') return 'Claro';
  if (preference === 'dark') return 'Escuro';
  return 'Sistema';
}

function describeActiveStatus(snapshot: ThemeSnapshot): string {
  if (snapshot.preference === 'system') {
    return `Aparência ativa: Sistema (${themeLabelPtBr(snapshot.effective)} detectado neste navegador).`;
  }
  return `Aparência ativa: ${optionLabelPtBr(snapshot.preference)}. Salvo localmente neste navegador.`;
}

export function resolveSettingsCategoryFromInput(raw: string): SettingsCategoryId | null {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  return CATEGORY_ALIASES[key] || null;
}

export function resolveSettingsCategoryFromHash(hashValue?: string): SettingsCategoryId | null {
  const raw = String(
    hashValue !== undefined
      ? hashValue
      : typeof globalThis !== 'undefined' && globalThis.location
        ? globalThis.location.hash
        : ''
  )
    .replace(/^#\/?/, '')
    .trim();
  if (!raw) return null;
  const [pathPart, queryPart] = raw.split('?');
  const path = pathPart || '';
  if (path === 'app/preferencias' || path === 'preferencias') return 'notificacoes';
  const sub = /^configuracoes\/([a-z0-9-]+)$/i.exec(path);
  if (sub && sub[1]) return resolveSettingsCategoryFromInput(sub[1]);
  if (/^configuracoes$/i.test(path) && queryPart) {
    const params = new URLSearchParams(queryPart);
    return resolveSettingsCategoryFromInput(params.get('categoria') || params.get('tab') || '');
  }
  return null;
}

export function isPersonalSettingsCategory(id: SettingsCategoryId): id is PersonalSettingsCategory {
  return PERSONAL_CATEGORY_IDS.has(id);
}

function renderMiniPreviewHtml(id: ThemePreference): string {
  if (id === 'system') {
    return [
      '<span class="geapa-theme-preview geapa-theme-preview--system" aria-hidden="true">',
      '<span class="geapa-theme-preview-half geapa-theme-preview-half--light">',
      '<span class="geapa-theme-preview-nav"><span class="geapa-theme-preview-nav-pill geapa-theme-preview-nav-pill--active"></span><span class="geapa-theme-preview-nav-pill"></span><span class="geapa-theme-preview-nav-pill"></span></span>',
      '<span class="geapa-theme-preview-main"><span class="geapa-theme-preview-bar"></span><span class="geapa-theme-preview-card"><span class="geapa-theme-preview-line"></span><span class="geapa-theme-preview-line geapa-theme-preview-line--short"></span><span class="geapa-theme-preview-cta"></span></span></span>',
      '</span>',
      '<span class="geapa-theme-preview-half geapa-theme-preview-half--dark">',
      '<span class="geapa-theme-preview-nav"><span class="geapa-theme-preview-nav-pill geapa-theme-preview-nav-pill--active"></span><span class="geapa-theme-preview-nav-pill"></span><span class="geapa-theme-preview-nav-pill"></span></span>',
      '<span class="geapa-theme-preview-main"><span class="geapa-theme-preview-bar"></span><span class="geapa-theme-preview-card"><span class="geapa-theme-preview-line"></span><span class="geapa-theme-preview-line geapa-theme-preview-line--short"></span><span class="geapa-theme-preview-cta"></span></span></span>',
      '</span>',
      '</span>'
    ].join('');
  }
  const modClass = id === 'dark' ? 'geapa-theme-preview--dark' : 'geapa-theme-preview--light';
  return [
    `<span class="geapa-theme-preview ${modClass}" aria-hidden="true">`,
    '<span class="geapa-theme-preview-nav"><span class="geapa-theme-preview-nav-pill geapa-theme-preview-nav-pill--active"></span><span class="geapa-theme-preview-nav-pill"></span><span class="geapa-theme-preview-nav-pill"></span></span>',
    '<span class="geapa-theme-preview-main"><span class="geapa-theme-preview-bar"></span><span class="geapa-theme-preview-card"><span class="geapa-theme-preview-line"></span><span class="geapa-theme-preview-line geapa-theme-preview-line--short"></span><span class="geapa-theme-preview-cta"></span></span></span>',
    '</span>'
  ].join('');
}

function renderOptionHtml(option: ThemeOptionSpec, snapshot: ThemeSnapshot): string {
  const selected = snapshot.preference === option.id;
  const inputId = `geapa-theme-opt-${option.id}`;
  const systemHint =
    option.id === 'system'
      ? `<span class="geapa-theme-option-meta" data-theme-system-hint>No dispositivo agora: ${esc(themeLabelPtBr(snapshot.systemTheme))}</span>`
      : '';

  return [
    `<label class="geapa-theme-option${selected ? ' is-selected' : ''}" for="${inputId}" data-theme-option="${option.id}">`,
    `<input type="radio" id="${inputId}" class="sr-only" name="geapa-theme" value="${option.id}"${selected ? ' checked' : ''}>`,
    renderMiniPreviewHtml(option.id),
    '<span class="geapa-theme-option-head">',
    `<span class="geapa-theme-option-title"><span class="geapa-theme-radio" aria-hidden="true">${icon('check', 14)}</span><span>${esc(option.title)}</span></span>`,
    `<span class="geapa-badge geapa-badge--completed" data-theme-active-badge="${option.id}"${selected ? '' : ' hidden'}>${icon('checkCircle', 14)}<span>Ativo</span></span>`,
    '</span>',
    `<span class="geapa-theme-option-desc">${esc(option.description)}</span>`,
    systemHint,
    '</label>'
  ].join('');
}

function renderAppearanceSectionHtml(snapshot: ThemeSnapshot): string {
  const optionsHtml = THEME_OPTIONS.map((option) => renderOptionHtml(option, snapshot)).join('');
  return [
    '<section class="geapa-settings-section" aria-labelledby="settings-appearance-legend">',
    '<fieldset class="geapa-theme-fieldset">',
    '<div class="geapa-theme-legend-row">',
    '<legend class="geapa-theme-legend" id="settings-appearance-legend">Aparência</legend>',
    '</div>',
    '<p class="geapa-theme-help">Escolha como o Portal GEAPA é exibido neste dispositivo. A seleção vale apenas para este navegador e acompanha outras abas abertas na mesma origem.</p>',
    `<div class="geapa-theme-grid">${optionsHtml}</div>`,
    `<p class="geapa-theme-status" role="status" aria-live="polite" data-theme-status>${esc(describeActiveStatus(snapshot))}</p>`,
    '</fieldset>',
    '</section>'
  ].join('');
}

function renderSettingsNavHtml(activeCategory: SettingsCategoryId, eligiblePersonal: boolean): string {
  const renderGroup = (label: string, items: readonly SettingsCategorySpec[]) => {
    const buttons = items
      .map((item) => {
        const selected = item.id === activeCategory;
        return `<button type="button" class="geapa-settings-nav-btn${selected ? ' is-active' : ''}" role="tab" aria-selected="${selected ? 'true' : 'false'}" aria-controls="settings-panel-active" tabindex="${selected ? '0' : '-1'}" data-settings-category="${esc(item.id)}">${icon(item.iconName, 16)}<span>${esc(item.label)}</span></button>`;
      })
      .join('');
    return `<div class="geapa-settings-nav-group"><p class="geapa-settings-nav-group-label">${esc(label)}</p>${buttons}</div>`;
  };

  const publicItems = SETTINGS_CATEGORIES.filter((c) => c.group === 'public');
  const personalItems = eligiblePersonal ? SETTINGS_CATEGORIES.filter((c) => c.group === 'personal') : [];

  return `
    <nav class="geapa-settings-nav" aria-label="Categorias de configurações" role="tablist" data-settings-nav>
      ${renderGroup('Portal e informações públicas', publicItems)}
      ${personalItems.length ? renderGroup('Sua conta e privacidade', personalItems) : ''}
    </nav>
  `;
}

/** Gera a marcação completa da página Configurações usando o Page Pattern patternSettings. */
export function renderPortalSettingsHtml(
  rawSnapshot?: Partial<ThemeSnapshot> | null,
  options: { activeCategory?: SettingsCategoryId; eligiblePersonal?: boolean; noticeHtml?: string } = {}
): string {
  const api = getThemeApi();
  const snapshot = normalizeSnapshot(rawSnapshot ?? (api ? api.getSnapshot() : DEFAULT_SNAPSHOT));
  const eligiblePersonal = options.eligiblePersonal === true;
  const requestedCategory = options.activeCategory || 'aparencia';
  const activeCategory: SettingsCategoryId =
    !eligiblePersonal && isPersonalSettingsCategory(requestedCategory) ? 'aparencia' : requestedCategory;

  const headerHtml = header(
    'Configurações',
    eligiblePersonal
      ? 'Preferências locais de aparência, informações públicas do Portal e gestão centralizada de comunicações, privacidade e dados pessoais.'
      : 'Preferências locais de aparência, informações do Portal, documentos públicos e canal de atendimento de privacidade.',
    '',
    'configuracoes-title',
    'Preferências e Privacidade'
  );

  const navHtml = renderSettingsNavHtml(activeCategory, eligiblePersonal);
  const initialPanelHtml = activeCategory === 'aparencia' ? renderAppearanceSectionHtml(snapshot) : '';

  const rowsHtml = `
    <div class="geapa-settings-layout" data-settings-eligible="${eligiblePersonal ? 'true' : 'false'}">
      ${navHtml}
      <div class="geapa-settings-panel" id="settings-panel-active" role="tabpanel" data-settings-active-category="${esc(activeCategory)}">
        ${options.noticeHtml || ''}
        <div data-settings-panel-body>${initialPanelHtml}</div>
      </div>
    </div>
  `;

  return patternSettings({
    headerHtml,
    rowsHtml,
    className: 'geapa-settings-workspace'
  });
}

function syncPortalSettingsDom(root: HTMLElement, snapshot: ThemeSnapshot): void {
  root.querySelectorAll<HTMLElement>('[data-theme-option]').forEach((optionEl) => {
    const value = optionEl.getAttribute('data-theme-option') as ThemePreference | null;
    const isSelected = value === snapshot.preference;
    optionEl.classList.toggle('is-selected', isSelected);

    const radio = optionEl.querySelector<HTMLInputElement>('input[type="radio"][name="geapa-theme"]');
    if (radio && radio.checked !== isSelected) {
      radio.checked = isSelected;
    }

    const activeBadge = optionEl.querySelector<HTMLElement>('[data-theme-active-badge]');
    if (activeBadge) {
      activeBadge.hidden = !isSelected;
    }
  });

  const systemHint = root.querySelector<HTMLElement>('[data-theme-system-hint]');
  if (systemHint) {
    systemHint.textContent = `No dispositivo agora: ${themeLabelPtBr(snapshot.systemTheme)}`;
  }

  const statusEl = root.querySelector<HTMLElement>('[data-theme-status]');
  if (statusEl) {
    statusEl.textContent = describeActiveStatus(snapshot);
  }
}

let activeSettingsDispose: (() => void) | null = null;

/** Monta a tela Configurações e sincroniza aparência + categorias públicas/pessoais com a sessão ativa. */
export function mountPortalSettings(target?: HTMLElement | null): () => void {
  if (typeof document === 'undefined') return () => {};
  const root = target ?? document.getElementById('portal-settings-content');
  if (!root) return () => {};

  // Idempotente: evita listeners ou observers duplicados em remontagens.
  if (activeSettingsDispose) {
    activeSettingsDispose();
    activeSettingsDispose = null;
  }

  let disposed = false;
  let sessionEpoch = 0;
  let currentEligible = isPersonalSettingsEligible();
  let lastSessionIdentity = (globalThis as { PortalDevContext?: { identityScope?: string | null } }).PortalDevContext?.identityScope || '';
  let pendingLoginCategory: PersonalSettingsCategory | null = null;
  let activeCategory: SettingsCategoryId = 'aparencia';
  let disposeActivePanel: (() => void) | null = null;
  let publicDataCache: PublicSettingsData | null = null;
  let noticeHtml = '';

  const pickInitialCategory = (): SettingsCategoryId => {
    const requested = resolveSettingsCategoryFromHash();
    if (!requested) return 'aparencia';
    if (isPersonalSettingsCategory(requested) && !currentEligible) {
      pendingLoginCategory = requested;
      noticeHtml = callout({
        tone: 'info',
        title: 'Entre para acessar esta categoria pessoal',
        message: 'As configurações de comunicações, privacidade, dados pessoais e autorizações são exibidas apenas após login e confirmação da sua elegibilidade institucional.',
        actionHtml: '<a class="secondary-button compact-button" href="#/login">Entrar no Portal</a>',
        role: 'status'
      });
      return 'aparencia';
    }
    noticeHtml = '';
    return requested;
  };

  const unmountPanel = () => {
    disposeActivePanel?.();
    disposeActivePanel = null;
    closePrivateSettingsModals();
  };

  const updateHashForCategory = (cat: SettingsCategoryId) => {
    if (typeof globalThis === 'undefined' || !globalThis.history?.replaceState || !globalThis.location) return;
    if (globalThis.location.hash && !/^#\/?(?:configuracoes|app\/preferencias|preferencias)/i.test(globalThis.location.hash)) return;
    const nextHash = cat === 'aparencia' ? '#/configuracoes' : ['#/configuracoes', cat].join('/');
    if (globalThis.location.hash !== nextHash) {
      globalThis.history.replaceState(null, '', globalThis.location.pathname + globalThis.location.search + nextHash);
    }
  };

  const paintShellAndPanel = () => {
    if (disposed) return;
    unmountPanel();
    const api = getThemeApi();
    const snapshot = normalizeSnapshot(api ? api.getSnapshot() : DEFAULT_SNAPSHOT);
    root.innerHTML = renderPortalSettingsHtml(snapshot, {
      activeCategory,
      eligiblePersonal: currentEligible,
      noticeHtml
    });

    const panelBody = root.querySelector<HTMLElement>('[data-settings-panel-body]');
    if (!panelBody) return;

    const myEpoch = sessionEpoch;
    const isPanelCurrent = () => !disposed && myEpoch === sessionEpoch && root.contains(panelBody);

    if (activeCategory === 'aparencia') {
      // Já renderizado com controles de aparência sincronizados.
      return;
    }

    if (PUBLIC_CATEGORY_IDS.has(activeCategory)) {
      if (activeCategory === 'atendimento-privacidade') {
        panelBody.innerHTML = renderPrivacyContactSettingsHtml(currentEligible);
        bindJumpButtons(panelBody);
        return;
      }
      if (publicDataCache) {
        panelBody.innerHTML =
          activeCategory === 'sobre'
            ? renderAboutSettingsHtml(publicDataCache)
            : renderPublicDocsSettingsHtml(publicDataCache);
        bindPublicSettingsActions(panelBody);
        return;
      }
      panelBody.innerHTML = '<p class="section-note" role="status">Carregando informações públicas…</p>';
      void loadPublicSettingsData(false).then((data) => {
        if (!isPanelCurrent()) return;
        publicDataCache = data;
        panelBody.innerHTML =
          activeCategory === 'sobre'
            ? renderAboutSettingsHtml(data)
            : renderPublicDocsSettingsHtml(data);
        bindPublicSettingsActions(panelBody);
      });
      return;
    }

    if (isPersonalSettingsCategory(activeCategory)) {
      if (!currentEligible) {
        activeCategory = 'aparencia';
        paintShellAndPanel();
        return;
      }
      disposeActivePanel = mountPersonalSettingsCategory(panelBody, activeCategory, {
        isCurrent: isPanelCurrent
      });
    }
  };

  const selectCategory = (cat: SettingsCategoryId, { syncHash = true } = {}) => {
    if (isPersonalSettingsCategory(cat) && !currentEligible) {
      pendingLoginCategory = cat;
      noticeHtml = callout({
        tone: 'info',
        title: 'Entre para acessar esta categoria pessoal',
        message: 'Esta área exige sessão autenticada e elegível.',
        actionHtml: '<a class="secondary-button compact-button" href="#/login">Entrar no Portal</a>',
        role: 'status'
      });
      activeCategory = 'aparencia';
      paintShellAndPanel();
      return;
    }
    noticeHtml = '';
    activeCategory = cat;
    if (syncHash) updateHashForCategory(cat);
    paintShellAndPanel();
  };

  const bindJumpButtons = (scopeEl: HTMLElement) => {
    scopeEl.querySelectorAll<HTMLElement>('[data-settings-jump-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = resolveSettingsCategoryFromInput(btn.dataset.settingsJumpCategory || '');
        if (next) selectCategory(next);
      });
    });
  };

  const syncEligibility = (reason: string) => {
    if (disposed) return;
    const nextEligible = isPersonalSettingsEligible();
    const nextIdentity = (globalThis as { PortalDevContext?: { identityScope?: string | null } }).PortalDevContext?.identityScope || '';
    const identityChanged = nextIdentity !== lastSessionIdentity && (lastSessionIdentity !== '' || nextIdentity !== '');

    if (!nextEligible || identityChanged) {
      const wasPersonal = isPersonalSettingsCategory(activeCategory);
      if (currentEligible || identityChanged || reason === 'clearSession') {
        sessionEpoch += 1;
        unmountPanel();
        clearPersonalSettingsState();
      }
      currentEligible = nextEligible;
      lastSessionIdentity = nextIdentity;
      if (!nextEligible && wasPersonal) {
        activeCategory = 'aparencia';
        noticeHtml = '';
        updateHashForCategory('aparencia');
        paintShellAndPanel();
        return;
      }
      if (!nextEligible || identityChanged) {
        paintShellAndPanel();
        return;
      }
    }

    if (nextEligible && !currentEligible) {
      currentEligible = true;
      lastSessionIdentity = nextIdentity;
      if (pendingLoginCategory) {
        activeCategory = pendingLoginCategory;
        pendingLoginCategory = null;
        noticeHtml = '';
      } else {
        const fromHash = resolveSettingsCategoryFromHash();
        if (fromHash && isPersonalSettingsCategory(fromHash)) {
          activeCategory = fromHash;
          noticeHtml = '';
        }
      }
      paintShellAndPanel();
    }
  };

  const onChange = (event: Event) => {
    const targetInput = event.target;
    if (!(targetInput instanceof HTMLInputElement)) return;
    if (targetInput.name !== 'geapa-theme') return;
    const chosen = targetInput.value as ThemePreference;
    const themeApi = getThemeApi();
    if (!themeApi) return;
    const nextSnapshot = normalizeSnapshot(themeApi.setPreference(chosen));
    syncPortalSettingsDom(root, nextSnapshot);
  };

  const onClick = (event: Event) => {
    const targetEl = event.target instanceof Element ? event.target : null;
    if (!targetEl) return;
    const btn = targetEl.closest<HTMLButtonElement>('[data-settings-category]');
    if (!btn || !root.contains(btn)) return;
    const cat = resolveSettingsCategoryFromInput(btn.dataset.settingsCategory || '');
    if (cat) selectCategory(cat);
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const targetEl = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-settings-category]') : null;
    if (!targetEl || !root.contains(targetEl)) return;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-settings-category]'));
    if (!buttons.length) return;
    const idx = buttons.indexOf(targetEl);
    if (idx < 0) return;
    event.preventDefault();
    const nextIdx =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : event.key === 'ArrowDown' || event.key === 'ArrowRight'
            ? (idx + 1) % buttons.length
            : (idx - 1 + buttons.length) % buttons.length;
    const nextBtn = buttons[nextIdx];
    if (nextBtn) {
      const cat = resolveSettingsCategoryFromInput(nextBtn.dataset.settingsCategory || '');
      if (cat) {
        selectCategory(cat);
        root.querySelector<HTMLButtonElement>(`[data-settings-category="${cat}"]`)?.focus();
      }
    }
  };

  const onNavChange = (event: Event) => {
    const detail = (event as CustomEvent<{ rota?: { id?: string }; subpath?: string }>).detail;
    if (detail?.rota?.id !== 'configuracoes') {
      sessionEpoch += 1;
      unmountPanel();
      return;
    }
    currentEligible = isPersonalSettingsEligible();
    const requested = resolveSettingsCategoryFromInput(detail.subpath || '') || resolveSettingsCategoryFromHash();
    if (requested) {
      selectCategory(requested, { syncHash: false });
    } else {
      noticeHtml = '';
      activeCategory = 'aparencia';
      paintShellAndPanel();
    }
  };

  const onSessionStateChanged = (event: Event) => {
    const detail = (event as CustomEvent<{ reason?: string }>).detail;
    syncEligibility(detail?.reason || 'session');
  };

  const onPublicContentUpdated = () => {
    clearPublicSettingsCache();
    publicDataCache = null;
    if (!disposed && (activeCategory === 'sobre' || activeCategory === 'documentos-publicos')) {
      paintShellAndPanel();
    }
  };

  activeCategory = pickInitialCategory();
  paintShellAndPanel();

  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);
  document.addEventListener('portal:navigationchange', onNavChange);
  document.addEventListener('portal:session-state-changed', onSessionStateChanged);
  document.addEventListener('portal:menuupdated', onSessionStateChanged);
  document.addEventListener('portal:public-content-updated', onPublicContentUpdated);

  const estadoEl = document.getElementById('estado-acesso');
  const estadoObserver =
    estadoEl && typeof MutationObserver === 'function'
      ? new MutationObserver(() => syncEligibility('estado-acesso'))
      : null;
  estadoObserver?.observe(estadoEl!, { attributes: true, attributeFilter: ['data-state', 'data-access-state'] });

  const api = getThemeApi();
  const unsubscribeTheme = api
    ? api.subscribe((nextSnapshot) => {
        syncPortalSettingsDom(root, normalizeSnapshot(nextSnapshot));
      })
    : () => {};

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    sessionEpoch += 1;
    unmountPanel();
    root.removeEventListener('change', onChange);
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeydown);
    document.removeEventListener('portal:navigationchange', onNavChange);
    document.removeEventListener('portal:session-state-changed', onSessionStateChanged);
    document.removeEventListener('portal:menuupdated', onSessionStateChanged);
    document.removeEventListener('portal:public-content-updated', onPublicContentUpdated);
    estadoObserver?.disconnect();
    unsubscribeTheme();
    if (activeSettingsDispose === dispose) activeSettingsDispose = null;
  };

  activeSettingsDispose = dispose;
  return dispose;
}
