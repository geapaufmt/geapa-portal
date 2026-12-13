/** Primitivas compartilhadas do Design System V2. Apresentação apenas; autorização pertence ao Core. */
import { icon, type IconName } from './ds-icons.mjs';
import { esc, statusBadge, type StatusTone } from './ds-status.mjs';

export { esc };

export function academicSemesterLabel(row: Record<string, unknown>): string {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (text(row.academicSemesterId)) return text(row.academicSemesterLabel) || 'Semestre não definido';
  if (row.semesterResolution === 'HISTORICAL_DECLARED' && text(row.historicalSemesterLabel)) return text(row.historicalSemesterLabel);
  const legacy = text(row.rotuloSemestre);
  return /^\d{4}\/[12]$/.test(legacy) ? legacy : 'Semestre não definido';
}

export type Sort = 'date-asc' | 'date-desc' | 'title-asc' | 'title-desc';

export function ordered<T>(
  items: readonly T[],
  order: Sort,
  fields: { title: (v: T) => string; date: (v: T) => string; id: (v: T) => string }
): T[] {
  const text = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
  return [...items].sort((a, b) => {
    let result: number;
    if (order.startsWith('date')) {
      const av = fields.date(a), bv = fields.date(b);
      if (!av || !bv) return av ? -1 : bv ? 1 : text.compare(fields.id(a), fields.id(b));
      result = av.localeCompare(bv);
    } else result = text.compare(fields.title(a), fields.title(b));
    return (order.endsWith('desc') ? -result : result) || text.compare(fields.id(a), fields.id(b));
  });
}

export function pageOf<T>(items: readonly T[], page: number, size = 20) {
  const pages = Math.max(1, Math.ceil(items.length / size)),
    current = Math.min(pages, Math.max(1, Math.trunc(page) || 1));
  return { items: items.slice((current - 1) * size, current * size), page: current, pages, total: items.length };
}

export const activeFilters = (filters: Record<string, unknown>): number =>
  Object.entries(filters).filter(([key, value]) => key !== 'ordem' && key !== 'texto' && String(value ?? '').trim()).length;

export function header(title: string, description: string, actionsHtml = '', headingId = '', eyebrow = 'Gestão do GEAPA', primaryActionsHtml = ''): string {
  const controls = primaryActionsHtml || actionsHtml
    ? `<div class="geapa-page-actions">${primaryActionsHtml}${actionsHtml ? `<details class="geapa-page-options" data-geapa-options><summary>Opções ${icon('chevronDown', 16)}</summary><div class="geapa-page-options-panel">${actionsHtml}</div></details>` : ''}</div>`
    : '';
  return `<header class="geapa-page-header"><div><p class="geapa-eyebrow">${esc(eyebrow)}</p><h2${headingId ? ` id="${esc(headingId)}"` : ''}>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</div>${controls}</header>`;
}

export function sortField(value: string, dates = true): string {
  const options = [...(dates ? [['date-asc', 'Data crescente'], ['date-desc', 'Data decrescente']] : []), ['title-asc', dates ? 'Título A–Z' : 'Nome A–Z'], ['title-desc', dates ? 'Título Z–A' : 'Nome Z–A']];
  return `<label class="geapa-sort"><span>Ordenar por</span><select name="ordem">${options.map(([id, label]) => `<option value="${id}"${value === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
}

export function filters(searchHtml: string, sortHtml: string, fieldsHtml: string, count: number, open: boolean, clearHtml: string): string {
  return `<div class="geapa-search-row">${searchHtml}${sortHtml}</div><details class="geapa-filters" data-geapa-filters${open ? ' open' : ''}><summary>Filtros${count ? ` <span class="geapa-filter-count">${count} ativos</span>` : ''}</summary><div class="geapa-filter-fields">${fieldsHtml}</div>${clearHtml}</details>`;
}

export function summary(total: number, noun: string, page: number, pages: number): string {
  return `<div class="geapa-results" role="status"><span><strong>${total}</strong> ${esc(noun)}</span><span>Página ${page} de ${pages}</span></div>`;
}

export function pagination(page: number, pages: number, attribute: string): string {
  if (pages <= 1) return '';
  if (!/^data-[a-z-]+$/.test(attribute)) throw Error('INVALID_PAGINATION_ATTRIBUTE');
  return `<nav class="geapa-pagination" aria-label="Páginas dos resultados"><button type="button" ${attribute}="prev"${page <= 1 ? ' disabled' : ''}>${icon('chevronLeft', 16)} Anterior</button><span>${page} / ${pages}</span><button type="button" ${attribute}="next"${page >= pages ? ' disabled' : ''}>Próxima ${icon('chevronRight', 16)}</button></nav>`;
}

export interface CursorPaginationOptions {
  page: number;
  totalPages?: number | null;
  hasPrev: boolean;
  hasMore: boolean;
  loading?: boolean;
  ariaLabel?: string;
  attr: string;
  prevValue?: string;
  nextValue?: string;
  resetValue?: string;
  resetLabel?: string;
}

export function cursorPagination(opts: CursorPaginationOptions): string {
  if (!/^data-[a-z0-9-]+$/.test(opts.attr)) throw Error('INVALID_PAGINATION_ATTRIBUTE');
  const prevVal = esc(opts.prevValue ?? 'prev');
  const nextVal = esc(opts.nextValue ?? 'next');
  const busy = Boolean(opts.loading);
  const resetBtn = opts.resetValue
    ? ` <button type="button" class="secondary-button" ${opts.attr}="${esc(opts.resetValue)}"${busy ? ' disabled' : ''}>${esc(opts.resetLabel || 'Atualizar lista')}</button>`
    : '';
  const pageText = Number.isInteger(opts.totalPages) && (opts.totalPages as number) > 0
    ? `Página ${opts.page} de ${opts.totalPages}`
    : `Página ${opts.page}`;
  return `<nav class="geapa-pagination" aria-label="${esc(opts.ariaLabel || 'Páginas dos resultados')}"><button type="button" class="secondary-button" ${opts.attr}="${prevVal}"${!opts.hasPrev || busy ? ' disabled' : ''}>${icon('chevronLeft', 16)} Anterior</button><span>${pageText}</span><button type="button" class="secondary-button" ${opts.attr}="${nextVal}"${!opts.hasMore || busy ? ' disabled' : ''}>Próxima ${icon('chevronRight', 16)}</button>${resetBtn}</nav>`;
}

export interface CursorPaginationEnvelope {
  page?: number;
  pageSize?: number;
  hasMore?: boolean;
  hasPrev?: boolean;
  nextCursor?: unknown;
}

export interface CursorPaginationState<TFilters extends Record<string, unknown> = Record<string, unknown>> {
  page: number;
  pageSize: number | null;
  currentCursor: unknown;
  prevCursors: unknown[];
  nextCursor: unknown;
  hasMore: boolean;
  hasPrev: boolean;
  filters: TFilters;
  selectedId: string | null;
  loading: boolean;
  notice: string;
}

export function createCursorPaginationState<TFilters extends Record<string, unknown> = Record<string, unknown>>(initialFilters: TFilters) {
  let state: CursorPaginationState<TFilters> = {
    page: 1,
    pageSize: null,
    currentCursor: null,
    prevCursors: [],
    nextCursor: null,
    hasMore: false,
    hasPrev: false,
    filters: { ...initialFilters },
    selectedId: null,
    loading: false,
    notice: ''
  };
  return {
    snapshot(): CursorPaginationState<TFilters> {
      return { ...state, prevCursors: [...state.prevCursors], filters: { ...state.filters } };
    },
    queryParams(): Record<string, unknown> {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(state.filters)) {
        if (v !== undefined && v !== null && v !== '') out[k] = v;
      }
      if (state.currentCursor) out.cursor = state.currentCursor;
      return out;
    },
    applyPage(pagination?: CursorPaginationEnvelope | null, pageSize?: number | null): void {
      const p = pagination || {};
      state = {
        ...state,
        page: Number.isInteger(p.page) && (p.page as number) >= 1 ? (p.page as number) : state.prevCursors.length + 1,
        pageSize: Number.isInteger(p.pageSize) ? (p.pageSize as number) : (Number.isInteger(pageSize) ? (pageSize as number) : state.pageSize),
        nextCursor: p.hasMore && p.nextCursor ? p.nextCursor : null,
        hasMore: !!p.hasMore && !!p.nextCursor,
        hasPrev: state.prevCursors.length > 0,
        loading: false
      };
    },
    goNext(): boolean {
      if (state.loading || !state.hasMore || !state.nextCursor) return false;
      state = {
        ...state,
        prevCursors: [...state.prevCursors, state.currentCursor],
        currentCursor: state.nextCursor,
        page: state.page + 1,
        notice: ''
      };
      return true;
    },
    goPrev(): boolean {
      if (state.loading || !state.prevCursors.length) return false;
      const prev = [...state.prevCursors];
      const priorCursor = prev.pop() ?? null;
      state = {
        ...state,
        prevCursors: prev,
        currentCursor: priorCursor,
        page: Math.max(1, prev.length + 1),
        notice: ''
      };
      return true;
    },
    setFilters(nextFilters: Partial<TFilters>): void {
      state = {
        ...state,
        filters: { ...state.filters, ...nextFilters },
        currentCursor: null,
        prevCursors: [],
        nextCursor: null,
        hasMore: false,
        hasPrev: false,
        page: 1,
        notice: ''
      };
    },
    reset(notice = ''): void {
      state = {
        ...state,
        currentCursor: null,
        prevCursors: [],
        nextCursor: null,
        hasMore: false,
        hasPrev: false,
        page: 1,
        loading: false,
        notice
      };
    },
    select(id: string | null): void {
      state = { ...state, selectedId: id || null };
    },
    setLoading(loading: boolean): void {
      state = { ...state, loading };
    },
    isStaleCursorError(err: unknown): boolean {
      const e = err as { code?: string; reasonCode?: string; errorCode?: string; message?: string } | null;
      const code = String(e?.reasonCode || e?.errorCode || e?.code || '');
      const msg = String(e?.message || '');
      return /STALE_REVISION|PAGINATION_|INVALID_CURSOR/.test(code) || /mudaram|atualize|cursor|página/i.test(msg);
    },
    recoverFromStaleCursor(notice = 'A listagem ou o limite por página foi atualizado. Exibindo a página inicial.'): void {
      this.reset(notice);
    }
  };
}

export function badge(label: unknown, secondary = false): string {
  return `<span class="geapa-badge${secondary ? ' geapa-badge-secondary' : ''}">${esc(label)}</span>`;
}

export function fact(label: string, value: unknown): string {
  return value === null || value === undefined || value === '' ? '' : `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
}

export interface RecordCard {
  id: unknown;
  displayId?: unknown;
  title: unknown;
  titleAttribute: string;
  headHtml?: string | undefined;
  factsHtml: string;
  statusHtml?: string | undefined;
  footerHtml: string;
}

export function card(record: RecordCard): string {
  if (!/^data-[a-z-]+$/.test(record.titleAttribute)) throw Error('INVALID_TITLE_ATTRIBUTE');
  const visibleId = record.displayId !== undefined ? record.displayId : record.id;
  const idHtml = visibleId !== null && visibleId !== undefined && visibleId !== ''
    ? `<small class="geapa-record-id">${esc(visibleId)}</small>`
    : '';
  return `<article class="geapa-record" data-geapa-card tabindex="0" aria-label="${esc(record.title)}"><div class="geapa-record-head"><div class="geapa-record-heading">${idHtml}<button class="geapa-record-title" type="button" data-geapa-primary ${record.titleAttribute}="${esc(record.id)}">${esc(record.title)}</button></div>${record.headHtml ?? ''}</div><dl class="geapa-record-facts">${record.factsHtml}</dl>${record.statusHtml ? `<div class="geapa-record-status">${record.statusHtml}</div>` : ''}<div class="geapa-record-foot">${record.footerHtml}</div></article>`;
}

export function detailFacts(items: readonly (readonly [string, unknown])[]): string {
  const rows = items.flatMap(([label, value]) => {
    if (value === null || value === undefined || value === '' || !['string', 'number', 'boolean'].includes(typeof value)) return [];
    return [fact(label, typeof value === 'boolean' ? (value ? 'Sim' : 'Não') : value)];
  });
  return rows.length ? `<dl class="geapa-detail-facts">${rows.join('')}</dl>` : '';
}

export function detailSection(title: string, bodyHtml: string): string {
  return bodyHtml ? `<section class="geapa-detail-section"><h3>${esc(title)}</h3>${bodyHtml}</section>` : '';
}

export function actionDisclosure(actionsHtml: string): string {
  return actionsHtml ? `<details class="geapa-record-options" data-geapa-options><summary>Opções ${icon('chevronDown', 15)}</summary><div class="geapa-record-options-panel">${actionsHtml}</div></details>` : '';
}

export function metrics(items: readonly (readonly [string, unknown])[]): string {
  return `<dl class="geapa-metrics">${items.filter(([, v]) => v !== null && v !== undefined && v !== '' && ['string', 'number', 'boolean'].includes(typeof v)).map(([label, value]) => fact(label, value)).join('')}</dl>`;
}

export function textMatches(text: string, query: string): boolean {
  const normalize = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  return normalize(query).trim().split(/\s+/).every((word) => normalize(text).includes(word));
}

export function collectionSearch(label: string, bodyHtml: string, note: string, filtersHtml = ''): string {
  return `<section class="geapa-collection" data-geapa-collection><div class="geapa-search-row"><label>${esc(label)}<input type="search" data-geapa-collection-search placeholder="Título, data ou informação exibida"></label><button type="button" data-geapa-collection-clear>Limpar busca</button></div><p class="geapa-detail-note">${esc(note)}</p>${filtersHtml}<p class="geapa-results" role="status" data-geapa-collection-count></p><div data-geapa-collection-items>${bodyHtml}</div></section>`;
}

export function mountCollectionSearch(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-geapa-collection]').forEach((scope) => {
    const input = scope.querySelector<HTMLInputElement>('[data-geapa-collection-search]'),
      status = scope.querySelector<HTMLElement>('[data-geapa-collection-count]');
    if (!input || !status) return;
    const filter = scope.querySelector<HTMLSelectElement>('select[data-geapa-collection-filter]'),
      active = scope.querySelector<HTMLElement>('[data-geapa-filter-active]');
    const cards = [...scope.querySelectorAll<HTMLElement>('[data-geapa-collection-items] .presentation-action-card,[data-geapa-collection-items] [data-geapa-filterable]')];
    const search = () => {
      let visible = 0;
      cards.forEach((c) => {
        c.hidden = !textMatches(c.textContent ?? '', input.value) || !!(filter?.value && c.dataset.geapaStatus !== filter.value);
        if (!c.hidden) visible++;
      });
      if (active) active.textContent = filter?.value ? '1 ativo' : '';
      status.textContent = `${visible} de ${cards.length} registros exibidos` + (visible ? '' : '. Nenhum registro corresponde à busca.');
    };
    filter?.addEventListener('change', search);
    input.addEventListener('input', search);
    scope.querySelector('[data-geapa-collection-clear]')?.addEventListener('click', () => {
      input.value = '';
      if (filter) filter.value = '';
      search();
      input.focus();
    });
    search();
  });
}

export function detailHeader(id: unknown, statuses: readonly unknown[], description: unknown = ''): string {
  return `<div class="geapa-detail-lead"><small class="geapa-record-id">${esc(id)}</small><div class="geapa-record-status">${statuses.filter((v) => typeof v === 'string' && v).map((v, i) => badge(v, i > 0)).join('')}</div>${typeof description === 'string' && description ? `<p class="geapa-detail-description">${esc(description)}</p>` : ''}</div>`;
}

/* =========================================================================
   Novos componentes canônicos V2 (completando o catálogo de 26 componentes)
   ========================================================================= */

export function callout(options: { tone?: StatusTone | undefined; title?: string | undefined; message: string; role?: 'note' | 'status' | 'alert' | undefined; actionHtml?: string | undefined }): string {
  const tone = options.tone ?? 'info';
  const iconMap: Record<StatusTone, IconName> = {
    completed: 'checkCircle',
    pending: 'clock',
    unauthorized: 'lock',
    ineligible: 'alertTriangle',
    unavailable: 'xCircle',
    info: 'info',
    earth: 'sprout',
    neutral: 'info'
  };
  const roleAttr = options.role ? ` role="${options.role}"` : '';
  return `<div class="geapa-callout geapa-callout--${tone}"${roleAttr}>${icon(iconMap[tone], 18)}<div class="geapa-callout-body">${options.title ? `<strong>${esc(options.title)}</strong>` : ''}<p>${esc(options.message)}</p></div>${options.actionHtml ? `<div class="geapa-callout-actions">${options.actionHtml}</div>` : ''}</div>`;
}

export function emptyState(options: { title: string; description?: string | undefined; iconName?: IconName | undefined; actionHtml?: string | undefined }): string {
  return `<div class="geapa-empty-state">${icon(options.iconName ?? 'book', 26)}<strong>${esc(options.title)}</strong>${options.description ? `<p>${esc(options.description)}</p>` : ''}${options.actionHtml ? `<div class="geapa-empty-actions">${options.actionHtml}</div>` : ''}</div>`;
}

export function skeleton(lines = 3): string {
  const count = Math.max(1, Math.min(8, Math.trunc(lines)));
  const widths = ['geapa-skeleton-w-72', 'geapa-skeleton-w-94', 'geapa-skeleton-w-56', 'geapa-skeleton-w-86'];
  return `<div class="geapa-skeleton-group" aria-busy="true" role="status"><span class="sr-only">Carregando conteúdo...</span>${Array.from({ length: count }, (_, i) => `<div class="geapa-skeleton-line ${widths[i % widths.length]}"></div>`).join('')}</div>`;
}

export function receiptBox(options: { title: string; items: readonly (readonly [string, unknown])[]; note?: string | undefined }): string {
  return `<section class="geapa-receipt" role="status"><div class="geapa-receipt-head">${icon('checkCircle', 18)}<strong>${esc(options.title)}</strong></div>${detailFacts(options.items)}${options.note ? `<p class="geapa-detail-note">${esc(options.note)}</p>` : ''}</section>`;
}

export function timelineList(entries: readonly { title: string; meta?: string | undefined; detail?: string | undefined }[]): string {
  if (!entries.length) return emptyState({ title: 'Nenhum registro histórico disponível.' });
  return `<ol class="geapa-timeline">${entries.map((e) => `<li><strong>${esc(e.title)}</strong>${e.meta ? `<div class="geapa-timeline-meta">${esc(e.meta)}</div>` : ''}${e.detail ? `<p>${esc(e.detail)}</p>` : ''}</li>`).join('')}</ol>`;
}

export function dataTable(options: { caption: string; columns: readonly string[]; rowsHtml: string }): string {
  return `<div class="geapa-table-wrap"><table class="geapa-table"><caption class="sr-only">${esc(options.caption)}</caption><thead><tr>${options.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${options.rowsHtml}</tbody></table></div>`;
}

/** Divulgação progressiva para metadados técnicos, hashes e identificadores internos. */
export function techDetails(summaryLabel: string, items: readonly (readonly [string, unknown])[], extraHtml = ''): string {
  const body = detailFacts(items) + extraHtml;
  if (!body) return '';
  return `<details class="geapa-tech-details"><summary>${esc(summaryLabel)}</summary>${body}</details>`;
}

/* =========================================================================
   Page Patterns compartilhados (7 modelos oficiais de composição)
   ========================================================================= */

export function patternList(options: {
  headerHtml: string;
  noticeHtml?: string | undefined;
  toolbarHtml?: string | undefined;
  statusHtml?: string | undefined;
  bodyHtml: string;
  paginationHtml?: string | undefined;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-list ${esc(options.className)}` : 'geapa-pattern geapa-pattern-list';
  return `<div class="${cls}">${options.headerHtml}${options.noticeHtml ?? ''}${options.toolbarHtml ? `<div class="geapa-list-toolbar-box">${options.toolbarHtml}</div>` : ''}${options.statusHtml ?? ''}${options.bodyHtml}${options.paginationHtml ?? ''}</div>`;
}

export function patternDetail(options: {
  headerHtml: string;
  leadHtml?: string | undefined;
  sectionsHtml: string;
  actionsHtml?: string | undefined;
  technicalHtml?: string | undefined;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-detail ${esc(options.className)}` : 'geapa-pattern geapa-pattern-detail';
  return `<div class="${cls}">${options.headerHtml}${options.leadHtml ?? ''}${options.sectionsHtml}${options.actionsHtml ? `<div class="geapa-pattern-detail-actions">${options.actionsHtml}</div>` : ''}${options.technicalHtml ?? ''}</div>`;
}

export function patternForm(options: {
  headerHtml?: string | undefined;
  noticeHtml?: string | undefined;
  bodyHtml: string;
  actionsHtml?: string | undefined;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-form ${esc(options.className)}` : 'geapa-pattern geapa-pattern-form';
  return `<div class="${cls}">${options.headerHtml ?? ''}${options.noticeHtml ?? ''}<div class="geapa-pattern-form-surface">${options.bodyHtml}</div>${options.actionsHtml ?? ''}</div>`;
}

export function patternDashboard(options: {
  headerHtml: string;
  noticeHtml?: string | undefined;
  kpiHtml?: string | undefined;
  bodyHtml: string;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-dashboard ${esc(options.className)}` : 'geapa-pattern geapa-pattern-dashboard';
  return `<div class="${cls}">${options.headerHtml}${options.noticeHtml ?? ''}${options.kpiHtml ? `<div class="geapa-kpi-strip">${options.kpiHtml}</div>` : ''}${options.bodyHtml}</div>`;
}

export function patternLibrary(options: {
  headerHtml: string;
  noticeHtml?: string | undefined;
  mainHtml: string;
  archiveHtml?: string | undefined;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-library ${esc(options.className)}` : 'geapa-pattern geapa-pattern-library';
  return `<div class="${cls}">${options.headerHtml}${options.noticeHtml ?? ''}<div class="geapa-library-main">${options.mainHtml}</div>${options.archiveHtml ? `<div class="geapa-library-archive">${options.archiveHtml}</div>` : ''}</div>`;
}

export function patternSettings(options: {
  headerHtml: string;
  noticeHtml?: string | undefined;
  tabsHtml?: string | undefined;
  toolbarHtml?: string | undefined;
  statusHtml?: string | undefined;
  rowsHtml: string;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-settings ${esc(options.className)}` : 'geapa-pattern geapa-pattern-settings';
  return `<div class="${cls}">${options.headerHtml}${options.tabsHtml ?? ''}${options.noticeHtml ?? ''}${options.toolbarHtml ? `<div class="geapa-list-toolbar-box">${options.toolbarHtml}</div>` : ''}${options.statusHtml ?? ''}<div class="geapa-settings-list">${options.rowsHtml}</div></div>`;
}

export function patternEditorial(options: {
  heroHtml: string;
  sectionsHtml: string;
  className?: string | undefined;
}): string {
  const cls = options.className ? `geapa-pattern geapa-pattern-editorial ${esc(options.className)}` : 'geapa-pattern geapa-pattern-editorial';
  return `<div class="${cls}">${options.heroHtml}${options.sectionsHtml}</div>`;
}

export { icon, statusBadge };
