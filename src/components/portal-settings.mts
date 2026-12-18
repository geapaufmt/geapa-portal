import { esc, header, icon, patternSettings } from './design-system.mjs';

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

/** Gera a marcação completa da página Configurações usando o Page Pattern patternSettings. */
export function renderPortalSettingsHtml(rawSnapshot?: Partial<ThemeSnapshot> | null): string {
  const api = getThemeApi();
  const snapshot = normalizeSnapshot(rawSnapshot ?? (api ? api.getSnapshot() : DEFAULT_SNAPSHOT));
  const headerHtml = header(
    'Configurações',
    'Personalize a aparência do Portal GEAPA neste navegador. Preferências locais são aplicadas imediatamente.',
    '',
    'configuracoes-title',
    'Preferências do Portal'
  );

  const optionsHtml = THEME_OPTIONS.map((option) => renderOptionHtml(option, snapshot)).join('');

  const rowsHtml = [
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

/** Monta a tela Configurações e sincroniza com window.GeapaTheme. */
export function mountPortalSettings(target?: HTMLElement | null): () => void {
  if (typeof document === 'undefined') return () => {};
  const root = target ?? document.getElementById('portal-settings-content');
  if (!root) return () => {};

  const api = getThemeApi();
  const initialSnapshot = normalizeSnapshot(api ? api.getSnapshot() : DEFAULT_SNAPSHOT);
  root.innerHTML = renderPortalSettingsHtml(initialSnapshot);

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

  root.addEventListener('change', onChange);
  const unsubscribe = api
    ? api.subscribe((nextSnapshot) => {
        syncPortalSettingsDom(root, normalizeSnapshot(nextSnapshot));
      })
    : () => {};

  return () => {
    root.removeEventListener('change', onChange);
    unsubscribe();
  };
}
