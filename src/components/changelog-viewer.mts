import {
  closeDetailDialog,
  emptyState,
  esc,
  formatDatePtBr,
  icon,
  openDetailDialog,
  statusBadge
} from './design-system.mjs';

export const CHANGELOG_ENDPOINT = '/changelog.json';
export const CHANGELOG_DIALOG_ID = 'geapa-changelog-dialog';

export interface ChangelogCategory {
  label: string;
  items: string[];
}

export interface ChangelogEntry {
  id: string;
  releaseRef: string;
  publishedDate: string;
  title: string;
  summary: string;
  categories: Record<string, ChangelogCategory>;
}

export interface ChangelogManifest {
  schemaVersion: number;
  currentEditorialId: string | null;
  updates: ChangelogEntry[];
}

export interface OpenChangelogOptions {
  documentRef?: Document;
  fetchImpl?: typeof fetch;
  triggerEl?: HTMLElement | null;
}

const CATEGORY_ORDER: readonly string[] = ['design', 'functional', 'technical'];

const CATEGORY_META: Record<string, { label: string; icon: 'sliders' | 'checkCircle' | 'settings' | 'info' }> = {
  design: { label: 'Design e experiência', icon: 'sliders' },
  functional: { label: 'Melhorias funcionais', icon: 'checkCircle' },
  technical: { label: 'Melhorias técnicas', icon: 'settings' }
};

function compareEntriesDesc(a: ChangelogEntry, b: ChangelogEntry): number {
  const dateCmp = b.publishedDate.localeCompare(a.publishedDate);
  if (dateCmp !== 0) return dateCmp;
  return b.id.localeCompare(a.id, 'pt-BR', { numeric: true });
}

/** Valida e ordena cronologicamente (mais recente primeiro) o manifesto editorial de novidades. */
export function parseChangelog(raw: unknown): ChangelogManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1 || !Array.isArray(obj.updates)) return null;

  const updates: ChangelogEntry[] = [];
  for (const item of obj.updates) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const releaseRef = typeof row.releaseRef === 'string' && row.releaseRef.trim() ? row.releaseRef.trim() : id;
    const publishedDate = typeof row.publishedDate === 'string' ? row.publishedDate.trim() : '';
    const title = typeof row.title === 'string' ? row.title.trim() : '';
    const summary = typeof row.summary === 'string' ? row.summary.trim() : '';
    if (!id || !publishedDate || !title) continue;

    const rawCats = row.categories && typeof row.categories === 'object'
      ? (row.categories as Record<string, unknown>)
      : {};
    const categories: Record<string, ChangelogCategory> = {};
    for (const [key, catVal] of Object.entries(rawCats)) {
      if (!catVal || typeof catVal !== 'object') continue;
      const catObj = catVal as Record<string, unknown>;
      const items = Array.isArray(catObj.items)
        ? catObj.items.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean)
        : [];
      if (!items.length) continue;
      const defaultMeta = CATEGORY_META[key];
      const label = typeof catObj.label === 'string' && catObj.label.trim()
        ? catObj.label.trim()
        : (defaultMeta?.label ?? key);
      categories[key] = { label, items };
    }

    updates.push({ id, releaseRef, publishedDate, title, summary, categories });
  }

  updates.sort(compareEntriesDesc);
  const currentEditorialId = typeof obj.currentEditorialId === 'string' && obj.currentEditorialId.trim()
    ? obj.currentEditorialId.trim()
    : null;

  return { schemaVersion: 1, currentEditorialId, updates };
}

/** Busca o arquivo estatico /changelog.json sem cache obsoleto. */
export async function fetchChangelog(fetchImpl?: typeof fetch): Promise<ChangelogManifest | null> {
  const fn = fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (!fn) return null;
  try {
    const res = await fn(CHANGELOG_ENDPOINT, { cache: 'no-cache' });
    if (!res?.ok) return null;
    return parseChangelog(await res.json());
  } catch {
    return null;
  }
}

/** Localiza a entrada editorial associada ao identificador de release editorial. */
export function findEditorialUpdate(
  manifest: ChangelogManifest | null | undefined,
  editorialReleaseId: string | null | undefined
): ChangelogEntry | null {
  if (!manifest || !editorialReleaseId) return null;
  const key = editorialReleaseId.trim();
  if (!key) return null;
  return manifest.updates.find((u) => u.id === key || u.releaseRef === key) ?? null;
}

function orderedCategoryKeys(categories: Record<string, ChangelogCategory>): string[] {
  const keys = Object.keys(categories);
  return [
    ...CATEGORY_ORDER.filter((k) => keys.includes(k)),
    ...keys.filter((k) => !CATEGORY_ORDER.includes(k))
  ];
}

/** Monta resumo compacto ("O que ha de novo") para o aviso discreto de atualizacao adiada. */
export function buildCompactWhatsNewHtml(entry: ChangelogEntry, maxItems = 3): string {
  const highlights: string[] = [];
  const catKeys = orderedCategoryKeys(entry.categories);
  for (const key of catKeys) {
    const first = entry.categories[key]?.items[0];
    if (first && highlights.length < maxItems && !highlights.includes(first)) {
      highlights.push(first);
    }
  }
  for (const key of catKeys) {
    if (highlights.length >= maxItems) break;
    for (const item of entry.categories[key]?.items ?? []) {
      if (highlights.length >= maxItems) break;
      if (!highlights.includes(item)) highlights.push(item);
    }
  }

  const listHtml = highlights.length
    ? `<ul class="geapa-update-whats-new-list">${highlights.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`
    : (entry.summary ? `<p class="geapa-update-whats-new-summary">${esc(entry.summary)}</p>` : '');

  return `<div class="geapa-update-whats-new" data-pwa-whats-new>` +
    `<div class="geapa-update-whats-new-head"><strong>O que há de novo</strong><span>${esc(entry.title)}</span></div>` +
    `${listHtml}` +
    `<button type="button" class="geapa-update-whats-new-link" data-pwa-open-changelog>${icon('history', 14)}<span>Ver histórico completo</span></button>` +
    `</div>`;
}

function readInstalledMetadata(doc: Document): { editorialId: string; buildId: string } {
  const editorialId = doc.querySelector('meta[name="geapa-editorial-release"]')?.getAttribute('content')?.trim() || '';
  const buildId = doc.querySelector('meta[name="geapa-release"]')?.getAttribute('content')?.trim() || '';
  return { editorialId, buildId };
}

function renderEntryHtml(entry: ChangelogEntry, installedEditorialId: string): string {
  const isInstalled = Boolean(installedEditorialId && (entry.id === installedEditorialId || entry.releaseRef === installedEditorialId));
  const formattedDate = formatDatePtBr(entry.publishedDate);
  const catKeys = orderedCategoryKeys(entry.categories);
  const catsHtml = catKeys
    .map((key) => {
      const cat = entry.categories[key];
      if (!cat?.items.length) return '';
      const meta = CATEGORY_META[key] ?? { label: cat.label, icon: 'info' as const };
      return `<section class="geapa-changelog-category">` +
        `<h4>${icon(meta.icon, 16)}<span>${esc(cat.label)}</span></h4>` +
        `<ul>${cat.items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` +
        `</section>`;
    })
    .join('');

  return `<article class="geapa-record geapa-changelog-entry" data-changelog-id="${esc(entry.id)}">` +
    `<header class="geapa-changelog-entry-head">` +
      `<div class="geapa-changelog-entry-title">` +
        `<time datetime="${esc(entry.publishedDate)}">${esc(formattedDate)}</time>` +
        `<h3>${esc(entry.title)}</h3>` +
      `</div>` +
      `<div class="geapa-changelog-entry-badges">` +
        (isInstalled ? statusBadge('Versão instalada', 'completed') : '') +
        `<span class="geapa-badge geapa-badge-secondary">${esc(entry.releaseRef)}</span>` +
      `</div>` +
    `</header>` +
    (entry.summary ? `<p class="geapa-changelog-summary">${esc(entry.summary)}</p>` : '') +
    (catsHtml ? `<div class="geapa-changelog-categories">${catsHtml}</div>` : '') +
    `</article>`;
}

/** Abre o dialogo compartilhado de Historico de atualizacoes em Design System V2. */
export async function openChangelogDialog(options: OpenChangelogOptions = {}): Promise<HTMLElement | null> {
  const doc = options.documentRef ?? globalThis.document;
  if (!doc?.body) return null;

  const existing = doc.getElementById(CHANGELOG_DIALOG_ID);
  if (existing) {
    closeDetailDialog(existing, true);
    existing.remove();
  }

  const installed = readInstalledMetadata(doc);
  const versionSummary = installed.editorialId
    ? `Versão do Portal: ${installed.editorialId}${installed.buildId ? ` (compilação ${installed.buildId})` : ''}`
    : (installed.buildId ? `Versão técnica: ${installed.buildId}` : 'Versão local do Portal');

  const overlay = doc.createElement('div');
  overlay.id = CHANGELOG_DIALOG_ID;
  overlay.className = 'modal-backdrop geapa-changelog-modal';
  overlay.hidden = true;
  overlay.innerHTML =
    `<section class="modal-panel geapa-changelog-panel" role="dialog" aria-modal="true" aria-labelledby="geapa-changelog-title">` +
      `<div class="modal-topbar">` +
        `<div>` +
          `<p class="geapa-eyebrow">Novidades do sistema</p>` +
          `<h2 id="geapa-changelog-title">Histórico de atualizações</h2>` +
        `</div>` +
        `<button type="button" class="secondary-button compact-button" data-admin-modal-close>Fechar</button>` +
      `</div>` +
      `<div class="geapa-changelog-meta" role="status">` +
        `<span class="geapa-changelog-meta-label">${icon('info', 15)}<span>${esc(versionSummary)}</span></span>` +
      `</div>` +
      `<div class="geapa-changelog-body" id="geapa-changelog-content" aria-busy="true">` +
        `<p class="geapa-changelog-loading">Carregando histórico de atualizações...</p>` +
      `</div>` +
    `</section>`;

  doc.body.append(overlay);

  const restoreFocus = () => {
    overlay.remove();
    const trigger = options.triggerEl;
    if (trigger?.isConnected && !trigger.closest('[hidden],[inert]')) {
      trigger.focus({ preventScroll: true });
    }
  };

  if (doc === globalThis.document) {
    openDetailDialog(overlay, restoreFocus);
  } else {
    overlay.hidden = false;
    overlay.querySelector('[data-admin-modal-close]')?.addEventListener('click', () => {
      overlay.hidden = true;
      restoreFocus();
    });
  }

  const renderContent = async () => {
    const container = overlay.querySelector<HTMLElement>('#geapa-changelog-content');
    if (!container || !overlay.isConnected) return;
    container.setAttribute('aria-busy', 'true');
    const manifest = await fetchChangelog(options.fetchImpl);
    if (!overlay.isConnected) return;
    container.setAttribute('aria-busy', 'false');

    if (!manifest) {
      container.innerHTML =
        `<div class="geapa-changelog-state" role="status">` +
          `<p>Não foi possível carregar o histórico de atualizações neste momento.</p>` +
          `<button type="button" class="secondary-button compact-button" data-changelog-retry>${icon('refresh', 15)}<span>Tentar novamente</span></button>` +
        `</div>`;
      container.querySelector('[data-changelog-retry]')?.addEventListener('click', () => {
        void renderContent();
      });
      return;
    }

    if (!manifest.updates.length) {
      container.innerHTML = emptyState({
        title: 'Nenhuma atualização registrada',
        description: 'As próximas atualizações do Portal aparecerão aqui.',
        iconName: 'history'
      });
      return;
    }

    container.innerHTML =
      `<div class="geapa-changelog-list">` +
        manifest.updates.map((entry) => renderEntryHtml(entry, installed.editorialId)).join('') +
      `</div>`;
  };

  await renderContent();
  return overlay;
}
