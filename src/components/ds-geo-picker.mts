import { esc, icon } from './design-system.mjs';

export interface GeoCountry {
  code: string;
  name: string;
  hasSubdivisions?: boolean;
}

export interface GeoBrState {
  code: string;
  ibgeId?: number;
  name: string;
  regionCode?: string;
  regionName?: string;
}

export interface GeoForeignSubdivision {
  code: string;
  name: string;
}

export interface GeoMunicipality {
  municipalityCode: string;
  municipalityName: string;
}

export interface BirthplaceValue {
  countryCode: string;
  stateCode: string | null;
  subdivisionName: string | null;
  municipalityCode: string | null;
  municipalityName: string | null;
  regionCode: string | null;
  isCustom: boolean;
}

export interface GeoPickerOptions {
  initial?: Partial<BirthplaceValue> | null;
  disabled?: boolean;
  required?: boolean;
  labelPrefix?: string;
  fetchImpl?: typeof fetch;
  onChange?: (value: BirthplaceValue | null) => void;
}

export interface GeoPickerHandle {
  getValue(): BirthplaceValue | null;
  setDisabled(disabled: boolean): void;
  setValue(value: Partial<BirthplaceValue> | null): Promise<void>;
  destroy(): void;
}

interface CatalogCache {
  countries: GeoCountry[] | null;
  brStates: GeoBrState[] | null;
  foreignSubdivisions: Record<string, GeoForeignSubdivision[]> | null;
  municipalities: Map<string, GeoMunicipality[]>;
}

const catalogCache: CatalogCache = {
  countries: null,
  brStates: null,
  foreignSubdivisions: null,
  municipalities: new Map()
};

function clean(v: unknown): string {
  return String(v ?? '').trim();
}

export function foldGeoText(v: unknown): string {
  return clean(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonAsset<T>(path: string, fetchImpl: typeof fetch): Promise<T> {
  const response = await fetchImpl(path, { cache: 'force-cache', credentials: 'omit' });
  if (!response.ok) throw Error(`GEO_ASSET_UNAVAILABLE:${path}`);
  return (await response.json()) as T;
}

export async function loadCountriesCatalog(fetchImpl: typeof fetch = fetch): Promise<GeoCountry[]> {
  if (!catalogCache.countries) {
    catalogCache.countries = await fetchJsonAsset<GeoCountry[]>('/assets/geo/countries.json', fetchImpl);
  }
  return catalogCache.countries;
}

export async function loadBrStatesCatalog(fetchImpl: typeof fetch = fetch): Promise<GeoBrState[]> {
  if (!catalogCache.brStates) {
    catalogCache.brStates = await fetchJsonAsset<GeoBrState[]>('/assets/geo/br-states.json', fetchImpl);
  }
  return catalogCache.brStates;
}

export async function loadForeignSubdivisionsCatalog(
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, GeoForeignSubdivision[]>> {
  if (!catalogCache.foreignSubdivisions) {
    catalogCache.foreignSubdivisions = await fetchJsonAsset<Record<string, GeoForeignSubdivision[]>>(
      '/assets/geo/foreign-subdivisions.json',
      fetchImpl
    );
  }
  return catalogCache.foreignSubdivisions;
}

export async function loadBrMunicipalities(
  uf: string,
  fetchImpl: typeof fetch = fetch
): Promise<GeoMunicipality[]> {
  const code = clean(uf).toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return [];
  const cached = catalogCache.municipalities.get(code);
  if (cached) return cached;
  const rows = await fetchJsonAsset<[string, string][]>(`/assets/geo/br/${code}.json`, fetchImpl);
  const normalized = Array.isArray(rows)
    ? rows.map((entry) => ({
        municipalityCode: clean(entry[0]),
        municipalityName: clean(entry[1])
      }))
    : [];
  catalogCache.municipalities.set(code, normalized);
  return normalized;
}

export function normalizeBirthplaceInput(
  raw: Partial<BirthplaceValue> | null | undefined
): BirthplaceValue | null {
  if (!raw || typeof raw !== 'object') return null;
  const countryCode = clean(raw.countryCode).toUpperCase();
  if (!countryCode) return null;
  const stateCode = clean(raw.stateCode).toUpperCase() || null;
  const subdivisionName = clean(raw.subdivisionName) || null;
  const municipalityCode = clean(raw.municipalityCode) || null;
  const municipalityName = clean(raw.municipalityName) || null;
  const regionCode = clean(raw.regionCode).toUpperCase() || null;
  const isCustom = raw.isCustom === true;
  if (!municipalityName && !stateCode && !countryCode) return null;
  return {
    countryCode,
    stateCode,
    subdivisionName,
    municipalityCode,
    municipalityName,
    regionCode,
    isCustom
  };
}

export function formatBirthplace(value: Partial<BirthplaceValue> | null | undefined): string {
  if (!value) return 'Não informado';
  const city = clean(value.municipalityName);
  const uf = clean(value.stateCode) || clean(value.subdivisionName);
  const cc = clean(value.countryCode).toUpperCase();
  const parts = [city, uf, cc && cc !== 'BR' ? cc : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : cc || 'Não informado';
}

export async function mountGeoPicker(
  container: HTMLElement,
  options: GeoPickerOptions = {}
): Promise<GeoPickerHandle> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let disabled = options.disabled === true;
  let destroyed = false;
  let value: BirthplaceValue = normalizeBirthplaceInput(options.initial) ?? {
    countryCode: 'BR',
    stateCode: null,
    subdivisionName: null,
    municipalityCode: null,
    municipalityName: null,
    regionCode: null,
    isCustom: false
  };

  let countries: GeoCountry[] = [];
  let brStates: GeoBrState[] = [];
  let foreignSubdivisions: Record<string, GeoForeignSubdivision[]> = {};
  let municipalities: GeoMunicipality[] = [];
  let cityFilter = '';
  let loadError = '';

  const instanceId = 'geo_' + Math.random().toString(36).slice(2, 9);

  function emit(): void {
    const out = getValue();
    const EventCtor = container.ownerDocument?.defaultView?.CustomEvent || CustomEvent;
    container.dispatchEvent(new EventCtor('geapa:geo-change', { detail: out, bubbles: true }));
    options.onChange?.(out);
  }

  function getValue(): BirthplaceValue | null {
    if (disabled || !value.countryCode) return null;
    if (!value.municipalityName && !value.stateCode && !value.subdivisionName) {
      return null;
    }
    return { ...value };
  }

  async function ensureCatalogs(): Promise<void> {
    try {
      const [c, s, f] = await Promise.all([
        loadCountriesCatalog(fetchImpl),
        loadBrStatesCatalog(fetchImpl),
        loadForeignSubdivisionsCatalog(fetchImpl)
      ]);
      countries = c;
      brStates = s;
      foreignSubdivisions = f;
      if (value.countryCode === 'BR' && value.stateCode) {
        municipalities = await loadBrMunicipalities(value.stateCode, fetchImpl);
        const st = brStates.find((item) => item.code === value.stateCode);
        if (st && !value.regionCode) value.regionCode = st.regionCode || null;
        if (st && !value.subdivisionName) value.subdivisionName = st.name || null;
        if (value.municipalityCode && !value.municipalityName) {
          const found = municipalities.find((m) => m.municipalityCode === value.municipalityCode);
          if (found) value.municipalityName = found.municipalityName;
        }
      } else if (value.countryCode !== 'BR' && value.stateCode) {
        const list = foreignSubdivisions[value.countryCode] || [];
        const foundSub = list.find((sItem) => sItem.code === value.stateCode);
        if (foundSub && !value.subdivisionName) value.subdivisionName = foundSub.name;
      }
      loadError = '';
    } catch {
      loadError = 'Não foi possível carregar o catálogo geográfico offline. Você pode informar a localidade manualmente abaixo.';
    }
  }

  function syncHiddenInputs(): string {
    const serialized = JSON.stringify(getValue());
    return [
      `<input type="hidden" name="birthplaceJson" value="${esc(serialized)}">`,
      `<input type="hidden" name="countryCode" value="${esc(disabled ? '' : value.countryCode)}">`,
      `<input type="hidden" name="stateCode" value="${esc(disabled ? '' : (value.stateCode || ''))}">`,
      `<input type="hidden" name="subdivisionName" value="${esc(disabled ? '' : (value.subdivisionName || ''))}">`,
      `<input type="hidden" name="municipalityCode" value="${esc(disabled ? '' : (value.municipalityCode || ''))}">`,
      `<input type="hidden" name="city" value="${esc(disabled ? '' : (value.municipalityName || ''))}">`
    ].join('');
  }

  function render(): void {
    if (destroyed) return;
    const isBr = value.countryCode === 'BR';
    const foreignSubs = isBr ? [] : foreignSubdivisions[value.countryCode] || [];
    const hasSubdivisions = isBr || foreignSubs.length > 0;
    const qFold = foldGeoText(cityFilter);
    const filteredMunicipalities = isBr
      ? (qFold
          ? municipalities.filter(
              (m) => foldGeoText(m.municipalityName).includes(qFold) || m.municipalityCode.includes(qFold)
            )
          : municipalities)
      : [];
    const disAttr = disabled ? ' disabled' : '';
    const countryOptions = countries.length
      ? countries
          .map(
            (c) =>
              `<option value="${esc(c.code)}"${c.code === value.countryCode ? ' selected' : ''}>${esc(c.name)} (${esc(c.code)})</option>`
          )
          .join('')
      : `<option value="${esc(value.countryCode || 'BR')}" selected>${esc(value.countryCode || 'BR')}</option>`;

    const subControlHtml = !hasSubdivisions
      ? ''
      : isBr
        ? `<label class="geapa-geo-field">
            <span>Estado / UF (IBGE)</span>
            <select data-geo-state${disAttr}>
              <option value="">Selecione o estado</option>
              ${brStates
                .map(
                  (s) =>
                    `<option value="${esc(s.code)}"${s.code === value.stateCode ? ' selected' : ''}>${esc(s.name)} (${esc(s.code)})</option>`
                )
                .join('')}
            </select>
          </label>`
        : `<label class="geapa-geo-field">
            <span>Divisão administrativa (opcional)</span>
            <select data-geo-foreign-sub${disAttr}>
              <option value="">Não aplicável / Outra divisão</option>
              ${foreignSubs
                .map(
                  (s) =>
                    `<option value="${esc(s.code)}"${s.code === value.stateCode ? ' selected' : ''}>${esc(s.name)}</option>`
                )
                .join('')}
            </select>
          </label>`;

    let localityHtml = '';
    if (isBr && !value.isCustom) {
      localityHtml = `
        <div class="geapa-geo-locality-block">
          <label class="geapa-geo-field">
            <span>Buscar município</span>
            <div class="geapa-geo-search-wrap">
              ${icon('search', 16)}
              <input type="search" data-geo-city-search value="${esc(cityFilter)}" placeholder="Digite parte do nome do município" autocomplete="off"${disAttr || !value.stateCode ? ' disabled' : ''}>
            </div>
          </label>
          <label class="geapa-geo-field">
            <span>Município de naturalidade (IBGE)</span>
            <select data-geo-municipality${disAttr || !value.stateCode ? ' disabled' : ''}>
              <option value="">${value.stateCode ? (filteredMunicipalities.length ? 'Selecione o município' : 'Nenhum município corresponde à busca') : 'Selecione primeiro o estado'}</option>
              ${filteredMunicipalities
                .map(
                  (m) =>
                    `<option value="${esc(m.municipalityCode)}"${m.municipalityCode === value.municipalityCode ? ' selected' : ''}>${esc(m.municipalityName)}</option>`
                )
                .join('')}
            </select>
          </label>
        </div>`;
    } else {
      localityHtml = `
        <div class="geapa-geo-locality-block">
          ${
            !isBr && foreignSubs.length === 0
              ? `<label class="geapa-geo-field"><span>Estado / Província / Região (se aplicável)</span><input type="text" data-geo-custom-sub maxlength="120" value="${esc(value.subdivisionName || '')}" placeholder="Opcional"${disAttr}></label>`
              : ''
          }
          <label class="geapa-geo-field">
            <span>${value.isCustom ? 'Município / localidade histórica ou fora do catálogo' : 'Cidade / Localidade de naturalidade'}</span>
            <input type="text" data-geo-custom-city maxlength="180" value="${esc(value.municipalityName || '')}" placeholder="Informe a cidade ou localidade"${disAttr}>
          </label>
        </div>`;
    }

    container.innerHTML = `
      <div class="geapa-geo-picker" data-geo-picker-id="${esc(instanceId)}"${disabled ? ' data-geo-disabled="true"' : ''}>
        ${syncHiddenInputs()}
        ${loadError ? `<p class="geapa-detail-note" role="status">${esc(loadError)}</p>` : ''}
        <div class="geapa-geo-grid">
          <label class="geapa-geo-field">
            <span>País</span>
            <select data-geo-country${disAttr}>${countryOptions}</select>
          </label>
          ${subControlHtml}
        </div>
        ${localityHtml}
        ${
          isBr
            ? `<label class="geapa-geo-custom-toggle">
                <input type="checkbox" data-geo-custom-check${value.isCustom ? ' checked' : ''}${disAttr}>
                <span>Localidade histórica ou não listada no catálogo atual do IBGE (exceção controlada)</span>
              </label>`
            : ''
        }
        <p class="geapa-geo-summary">${icon('info', 15)} <span>Naturalidade selecionada: <strong>${esc(disabled ? 'Optou por não informar' : formatBirthplace(getValue()))}</strong></span></p>
      </div>`;

    bindEvents();
  }

  function bindEvents(): void {
    const root = container.querySelector('.geapa-geo-picker');
    if (!root) return;

    root.addEventListener('keydown', (ev: Event) => {
      const ke = ev as KeyboardEvent;
      if (ke.key === 'Escape' && cityFilter) {
        cityFilter = '';
        render();
      }
    });

    root.querySelector('[data-geo-country]')?.addEventListener('change', async (ev: Event) => {
      const nextCode = clean((ev.target as HTMLSelectElement).value).toUpperCase() || 'BR';
      cityFilter = '';
      value = {
        countryCode: nextCode,
        stateCode: null,
        subdivisionName: null,
        municipalityCode: null,
        municipalityName: null,
        regionCode: null,
        isCustom: nextCode !== 'BR' ? false : false
      };
      municipalities = [];
      render();
      emit();
    });

    root.querySelector('[data-geo-state]')?.addEventListener('change', async (ev: Event) => {
      const uf = clean((ev.target as HTMLSelectElement).value).toUpperCase() || null;
      const st = brStates.find((s) => s.code === uf);
      cityFilter = '';
      value = {
        ...value,
        countryCode: 'BR',
        stateCode: uf,
        subdivisionName: st ? st.name : null,
        regionCode: st?.regionCode || null,
        municipalityCode: null,
        municipalityName: null
      };
      municipalities = uf ? await loadBrMunicipalities(uf, fetchImpl) : [];
      render();
      emit();
    });

    root.querySelector('[data-geo-foreign-sub]')?.addEventListener('change', (ev: Event) => {
      const subCode = clean((ev.target as HTMLSelectElement).value) || null;
      const list = foreignSubdivisions[value.countryCode] || [];
      const found = list.find((s) => s.code === subCode);
      value = {
        ...value,
        stateCode: subCode,
        subdivisionName: found ? found.name : null,
        regionCode: null
      };
      render();
      emit();
    });

    root.querySelector('[data-geo-city-search]')?.addEventListener('input', (ev: Event) => {
      cityFilter = (ev.target as HTMLInputElement).value;
      const prevCursor = (ev.target as HTMLInputElement).selectionStart ?? cityFilter.length;
      render();
      const input = container.querySelector('[data-geo-city-search]') as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.setSelectionRange(prevCursor, prevCursor);
      }
    });

    root.querySelector('[data-geo-municipality]')?.addEventListener('change', (ev: Event) => {
      const code = clean((ev.target as HTMLSelectElement).value) || null;
      const found = municipalities.find((m) => m.municipalityCode === code);
      value = {
        ...value,
        municipalityCode: found ? found.municipalityCode : null,
        municipalityName: found ? found.municipalityName : null,
        isCustom: false
      };
      render();
      emit();
    });

    root.querySelector('[data-geo-custom-check]')?.addEventListener('change', (ev: Event) => {
      const checked = (ev.target as HTMLInputElement).checked;
      value = {
        ...value,
        isCustom: checked,
        municipalityCode: checked ? null : value.municipalityCode,
        municipalityName: checked ? value.municipalityName : null
      };
      render();
      emit();
    });

    root.querySelector('[data-geo-custom-sub]')?.addEventListener('input', (ev: Event) => {
      value = { ...value, subdivisionName: clean((ev.target as HTMLInputElement).value) || null };
      syncDomHiddenFields();
      emit();
    });

    root.querySelector('[data-geo-custom-city]')?.addEventListener('input', (ev: Event) => {
      value = {
        ...value,
        municipalityCode: null,
        municipalityName: clean((ev.target as HTMLInputElement).value) || null,
        isCustom: value.countryCode === 'BR' ? true : value.isCustom
      };
      syncDomHiddenFields();
      emit();
    });
  }

  function syncDomHiddenFields(): void {
    const out = getValue();
    const map: Record<string, string> = {
      birthplaceJson: JSON.stringify(out),
      countryCode: out ? out.countryCode : '',
      stateCode: out?.stateCode || '',
      subdivisionName: out?.subdivisionName || '',
      municipalityCode: out?.municipalityCode || '',
      city: out?.municipalityName || ''
    };
    for (const [name, val] of Object.entries(map)) {
      const el = container.querySelector(`input[type="hidden"][name="${name}"]`) as HTMLInputElement | null;
      if (el) el.value = val;
    }
    const summaryEl = container.querySelector('.geapa-geo-summary strong');
    if (summaryEl) summaryEl.textContent = disabled ? 'Optou por não informar' : formatBirthplace(out);
  }

  await ensureCatalogs();
  render();

  return {
    getValue,
    setDisabled(nextDisabled: boolean): void {
      const nextBool = Boolean(nextDisabled);
      if (nextBool === disabled) return;
      disabled = nextBool;
      render();
      emit();
    },
    async setValue(next: Partial<BirthplaceValue> | null): Promise<void> {
      const normalized = normalizeBirthplaceInput(next);
      value = normalized ?? {
        countryCode: 'BR',
        stateCode: null,
        subdivisionName: null,
        municipalityCode: null,
        municipalityName: null,
        regionCode: null,
        isCustom: false
      };
      cityFilter = '';
      if (value.countryCode === 'BR' && value.stateCode) {
        municipalities = await loadBrMunicipalities(value.stateCode, fetchImpl);
      } else {
        municipalities = [];
      }
      render();
      emit();
    },
    destroy(): void {
      destroyed = true;
      container.innerHTML = '';
    }
  };
}

if (typeof window !== 'undefined') {
  (window as unknown as { PortalGeoPicker?: unknown }).PortalGeoPicker = Object.freeze({
    mountGeoPicker,
    formatBirthplace,
    normalizeBirthplaceInput,
    loadCountriesCatalog,
    loadBrStatesCatalog,
    loadForeignSubdivisionsCatalog,
    loadBrMunicipalities
  });
}
