import {esc,header,formatDateTimePtBr,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {isManifestationBlockedResult,renderManifestationRestrictionNotice,watchManifestationRestoration} from './document-manifestations-dialog.mjs';
import {
  PUBLIC_SCHEMA_VERSION,
  parsePublicPage,
  parseTimelineItem,
  renderPublicPageHtml,
  renderHomeEditorialHtml,
  renderTimelineHtml,
  type EditorialSection
} from './public-pages.mjs';
import {
  renderEditorialMediaField,
  renderEditorialMediaLibrary,
  formatMediaSize,
  toDataImageUrl,
  type EditorialMediaSummary,
  type EditorialMediaConfig,
  type EditorialUploadProgress,
  type PendingMediaSession,
  type PendingMediaTarget,
  type EditorialMediaLibraryState
} from './editorial-media-field.mjs';

export type PageId = 'home' | 'about';
export type EditorTab = 'home' | 'about' | 'timeline' | 'history';

export interface CanonicalPageRecord {
  schemaVersion: string;
  id: PageId;
  revision: number;
  draftRevision: number;
  publishedRevision: number;
  hasDraft: boolean;
  published: boolean;
  draft: { title: string; subtitle: string; sections: EditorialSection[]; sourceHash?: string } | null;
  draftEditedByDelegated?: boolean;
  draftApproval?: { approvedByPersonId?: string; approvedAt?: number; draftSourceHash?: string } | null;
  publishedSnapshot: { title: string; subtitle: string; sections: EditorialSection[]; sourceHash?: string } | null;
  updatedAt: number | null;
  updatedByPersonId: string | null;
}

export interface CanonicalTimelineRecord {
  schemaVersion: string;
  id: string;
  revision: number;
  draftRevision: number;
  publishedRevision: number;
  hasDraft: boolean;
  published: boolean;
  draft: { year: number; date: string; title: string; description: string; imageUrl: string; imageMediaId?: string; imageAlt?: string; order: number } | null;
  publishedSnapshot: { year: number; date: string; title: string; description: string; imageUrl: string; imageMediaId?: string; imageAlt?: string; order: number } | null;
  updatedAt: number | null;
  updatedByPersonId: string | null;
}

export interface EditorialHistoryEvent {
  operationId: string;
  action: string;
  targetId: string;
  revisionBefore: number;
  revisionAfter: number;
  actorPersonId: string;
  actorUid: string;
  at: number;
  summary: string;
  snapshotHash: string;
  snapshot?: unknown;
}

export interface EditorialPageActions {
  requiresDraftApproval: boolean;
  isDraftApproved: boolean;
  canSaveDraft: boolean;
  canApproveDraft: boolean;
  canPublish: boolean;
  canUnpublish: boolean;
}

export interface EditorialAdminView {
  schemaVersion: 'editorial-admin-view-v1';
  controlRevision: number;
  epoch: number;
  canManagePages: boolean;
  canManageTimeline: boolean;
  canPublishPages?: boolean;
  canApproveDrafts?: boolean;
  requireDraftApprovalForDelegated?: boolean;
  pageActions?: Partial<Record<PageId, EditorialPageActions>>;
  delegatedAdvisorOnly?: boolean;
  assignedPageIds?: PageId[];
  pages: Partial<Record<PageId, CanonicalPageRecord>>;
  timeline: { revision: number; items: CanonicalTimelineRecord[] };
  history: {
    home: EditorialHistoryEvent[];
    about: EditorialHistoryEvent[];
    timeline: EditorialHistoryEvent[];
  };
  mediaConfig?: EditorialMediaConfig;
  mediaRefs?: Record<string, EditorialMediaSummary>;
  validUntil: number;
}

type EditablePageDraft = {
  title: string;
  subtitle: string;
  sections: EditorialSection[];
};

type EditableTimelineDraft = {
  id: string | null;
  year: number;
  date: string;
  title: string;
  description: string;
  imageUrl: string;
  imageMediaId: string;
  imageAlt: string;
  order: number;
};

type Host = Window & {
  PortalGeapaNavigation?: {
    getRotaAtual: () => string;
    getRequestedRoute?: () => string;
  };
  PortalGeapaApi?: {
    apiGet(route: string, params: {historyTarget: string; operationId: string}): Promise<{ok: boolean; data?: {snapshot: unknown}; message?: string}>;
    apiGet(route: string, params: Record<string, unknown>): Promise<{ ok: boolean; data?: any; code?: string; errorCode?: string; message?: string }>;
    apiPost: (route: string, params: Record<string, unknown>) => Promise<{ ok: boolean; data?: any; code?: string; errorCode?: string; message?: string }>;
  };
  PortalDevContext?: {
    identityScope?: string;
    authenticated?: boolean;
    accessPending?: boolean;
    act?: {
      available?: boolean;
      validUntil?: number;
      navigation?: { routes?: Record<string, boolean>; validUntil?: number };
    };
  };
  PortalPublicAdmin?: {
    isEnabled: () => boolean;
    getAccessStatus: () => string;
    renderAccessGate: (target: HTMLElement | null) => void;
  };
};

const ROUTE_ID = 'admin-conteudo-publico';
const PAGE_TYPES: Record<PageId, string[]> = {
  home: ['HERO', 'TEXT', 'CTA', 'IMAGE_TEXT'],
  about: ['HERO', 'TEXT', 'IMAGE_TEXT', 'CTA']
};
const SECTION_LABELS: Record<string, string> = {
  TEXT: 'Texto editorial',
  HERO: 'Destaque inicial',
  CTA: 'Chamada para ação',
  IMAGE_TEXT: 'Imagem e texto',
  DOCUMENT_LIST: 'Lista automática de documentos'
};
const ACTION_LABELS: Record<string, string> = {
  PAGE_SAVE_DRAFT: 'Rascunho salvo',
  PAGE_APPROVE_DRAFT: 'Rascunho aprovado para publicação',
  PAGE_PUBLISH: 'Publicado',
  PAGE_UNPUBLISH: 'Despublicado',
  TIMELINE_SAVE_DRAFT: 'Marco salvo em rascunho',
  TIMELINE_PUBLISH: 'Marco publicado',
  TIMELINE_UNPUBLISH: 'Marco despublicado',
  TIMELINE_REORDER: 'Linha do tempo reordenada',
  MEDIA_UPLOAD_PREPARE: 'Preparação de mídia',
  MEDIA_UPLOAD_COMPLETE: 'Imagem verificada e catalogada',
  MEDIA_ARCHIVE: 'Imagem arquivada'
};

interface EditorState {
  tab: EditorTab;
  view: EditorialAdminView | null;
  pageDraft: EditablePageDraft | null;
  timelineItems: CanonicalTimelineRecord[];
  timelineDraft: EditableTimelineDraft | null;
  selectedTimelineRevision: number;
  dirty: boolean;
  orderDirty: boolean;
  busy: boolean;
  loading: boolean;
  needsRecovery: boolean;
  message: string;
  messageKind: 'status' | 'alert';
  manifestationBlocked: boolean;
  previewHtml: string;
  previewTitle: string;
  generation: number;
  cropModes: Record<string, string>;
  mediaRefs: Record<string, EditorialMediaSummary>;
  mediaThumbs: Map<string, string>;
  mediaMasters: Map<string, string>;
  slotPreviews: Map<string, string>;
  slotErrors: Record<string, string>;
  slotNotices: Record<string, string>;
  uploadProgress: EditorialUploadProgress | null;
  pendingRecovery: PendingMediaSession | null;
  library: EditorialMediaLibraryState;
}

function emptyLibraryState(): EditorialMediaLibraryState {
  return {
    open: false,
    targetSlot: '',
    loading: false,
    busyMediaId: '',
    query: '',
    statusFilter: 'ALL',
    page: 1,
    pages: 1,
    total: 0,
    pageSize: 8,
    items: [],
    error: ''
  };
}

const state: EditorState = {
  tab: 'home',
  view: null,
  pageDraft: null,
  timelineItems: [],
  timelineDraft: null,
  selectedTimelineRevision: 0,
  dirty: false,
  orderDirty: false,
  busy: false,
  loading: false,
  needsRecovery: false,
  message: '',
  messageKind: 'status',
  manifestationBlocked: false,
  previewHtml: '',
  previewTitle: '',
  generation: 0,
  cropModes: {},
  mediaRefs: {},
  mediaThumbs: new Map<string, string>(),
  mediaMasters: new Map<string, string>(),
  slotPreviews: new Map<string, string>(),
  slotErrors: {},
  slotNotices: {},
  uploadProgress: null,
  pendingRecovery: null,
  library: emptyLibraryState()
};

let activeUploadController: AbortController | null = null;
let pendingMasterBytes: { outboxId: string; bytes: Uint8Array; thumbBase64: string } | null = null;
let persistentPicker: HTMLInputElement | null = null;
const pendingThumbLoads = new Set<string>();
const pendingMasterLoads = new Set<string>();

function revokeSlotPreview(slotKey: string): void {
  const existing = state.slotPreviews.get(slotKey);
  if (existing && existing.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try { URL.revokeObjectURL(existing); } catch {}
  }
  state.slotPreviews.delete(slotKey);
}

function clearAllSlotPreviews(): void {
  for (const key of [...state.slotPreviews.keys()]) revokeSlotPreview(key);
}

function ensurePersistentPicker(): HTMLInputElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (persistentPicker && persistentPicker.isConnected) return persistentPicker;
  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  input.accept = 'image/jpeg,image/png,image/webp';
  input.setAttribute('data-media-persistent-picker', '');
  input.addEventListener('change', () => {
    const slotKey = input.dataset.mediaPickerFor || '';
    const file = input.files?.[0];
    input.value = '';
    if (slotKey && file && active()) void uploadEditorialSlotFile(slotKey, file);
  });
  document.body.appendChild(input);
  persistentPicker = input;
  return input;
}

function isAllowedExternalImageUrl(value: string): boolean {
  const u = value.trim();
  if (!u) return true;
  return !/[\u0000-\u0020\u007f<>"'\\]/.test(u) &&
    /^https:\/\/firebasestorage\.googleapis\.com(?::443)?(?:[/?#]|$)/i.test(u) &&
    !/^https:\/\/[^/]*@/i.test(u);
}
type ImageProcessorModule = {
  processEditorialImage: (file: File, options?: Record<string, unknown>) => Promise<{
    name: string;
    mime: string;
    thumbMime: string;
    originalBytes: number;
    compressedBytes: number;
    thumbSize: number;
    width: number;
    height: number;
    sha256: string;
    thumbSha256: string;
    masterBytes: Uint8Array;
    thumbBase64: string;
    savingsPercent: number;
    processingMs: number;
  }>;
};
let processorLoader: (() => Promise<ImageProcessorModule>) | null = null;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const active = (): boolean => typeof window !== 'undefined' && (window as Host).PortalGeapaNavigation?.getRotaAtual() === ROUTE_ID;
const root = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById('public-admin-content'));
const libraryModal = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById('editorial-media-library'));

function closeLibraryDialog(): void {
  const modal = libraryModal();
  state.library.open = false;
  state.library.targetSlot = '';
  if (modal) {
    closeDetailDialog(modal, true);
    modal.remove();
  }
}

function syncLibraryModal(): void {
  if (typeof document === 'undefined') return;
  const existing = libraryModal();
  if (!state.library.open || getAccessStatus() !== 'ALLOWED' || !active()) {
    if (existing) {
      closeDetailDialog(existing, true);
      existing.remove();
    }
    return;
  }
  const markup = renderEditorialMediaLibrary(state.library, state.mediaThumbs, state.busy);
  if (!markup) return;
  const modal = existing || document.createElement('div');
  if (!existing) {
    modal.id = 'editorial-media-library';
    modal.className = 'modal-backdrop media-library-modal';
    modal.hidden = true;
  }
  modal.innerHTML = markup;
  if (!modal.isConnected) document.body.append(modal);
  openDetailDialog(modal, () => {
    state.library.open = false;
    state.library.targetSlot = '';
    modal.remove();
  });
}

function getAccessStatus(): string {
  const ctx = (window as Host).PortalDevContext;
  if (!ctx?.authenticated) return 'SIGNED_OUT';
  if (ctx.accessPending || !ctx.act) return 'CHECKING';
  const nav = ctx.act.navigation;
  if (ctx.act.available && nav?.routes?.[ROUTE_ID] === true && (nav.validUntil || 0) > Date.now()) {
    return 'ALLOWED';
  }
  return 'DENIED';
}

function renderAccessGate(target: HTMLElement | null): void {
  if (!target) return;
  const status = getAccessStatus();
  const pending = status === 'CHECKING' || status === 'ALLOWED';
  const login = status === 'SIGNED_OUT';
  const msg = pending
    ? 'Verificando autorização editorial no Core…'
    : login
      ? 'Entre no Portal para acessar a gestão editorial de conteúdo público.'
      : 'Seu acesso atual não habilita a gestão editorial de conteúdo público.';
  target.innerHTML =
    `<div data-public-editor-access="${esc(status)}"><p class="eyebrow">Gestão · Conteúdo Público</p>` +
    `<h2>Conteúdo Público</h2><p class="intro" role="status" aria-live="polite">${esc(msg)}</p>` +
    (login ? '<button class="secondary-button" type="button" data-route-target="login">Entrar no Portal</button>' : '') +
    '<button class="secondary-button" type="button" data-route-target="inicio">Ir para o início</button></div>';
}

export function defaultPageDraft(pageId: PageId): EditablePageDraft {
  return {
    title: pageId === 'home' ? 'Destaques do GEAPA' : 'Sobre o GEAPA',
    subtitle: pageId === 'home' ? 'Atividades, estudos e projetos em produção agrícola.' : 'Grupo de Estudos e Apoio à Produção Agrícola da UFMT.',
    sections: [
      {
        id: 'sec_principal',
        type: 'HERO',
        title: pageId === 'home' ? 'Bem-vindo ao GEAPA' : 'Quem somos',
        subtitle: '',
        text: 'Conteúdo editorial em preparação.',
        imageUrl: '',
        imageMediaId: '',
        imageAlt: '',
        buttonText: 'Conheça os eixos temáticos',
        buttonUrl: '#/eixos-tematicos',
        order: 1,
        published: true
      }
    ]
  };
}

function syncDraftFromView(tab: EditorTab): void {
  state.dirty = false;
  state.orderDirty = false;
  state.previewHtml = '';
  state.previewTitle = '';
  if (!state.view) {
    state.pageDraft = null;
    state.timelineItems = [];
    state.timelineDraft = null;
    return;
  }
  state.mediaRefs = { ...(state.view.mediaRefs || {}), ...state.mediaRefs };
  if (tab === 'home' || tab === 'about') {
    const rec = state.view.pages[tab];
    const source = rec?.draft || rec?.publishedSnapshot;
    state.pageDraft = source
      ? clone({ title: source.title, subtitle: source.subtitle || '', sections: source.sections || [] })
      : defaultPageDraft(tab);
    state.timelineDraft = null;
  } else if (tab === 'timeline') {
    state.pageDraft = null;
    state.timelineItems = clone(state.view.timeline.items || []);
    if (state.timelineDraft?.id) {
      const match = state.timelineItems.find(i => i.id === state.timelineDraft?.id);
      if (match) {
        selectTimelineRecord(match);
      } else {
        state.timelineDraft = null;
      }
    }
  } else {
    state.pageDraft = null;
    state.timelineDraft = null;
  }
}

function selectTimelineRecord(rec: CanonicalTimelineRecord): void {
  const src = rec.draft || rec.publishedSnapshot;
  state.selectedTimelineRevision = rec.revision;
  state.timelineDraft = src
    ? {
        id: rec.id,
        year: src.year,
        date: src.date || '',
        title: src.title,
        description: src.description,
        imageUrl: src.imageUrl || '',
        imageMediaId: src.imageMediaId || '',
        imageAlt: src.imageAlt || '',
        order: src.order
      }
    : { id: rec.id, year: new Date().getFullYear(), date: '', title: '', description: '', imageUrl: '', imageMediaId: '', imageAlt: '', order: 1 };
  state.dirty = false;
  state.previewHtml = '';
  state.previewTitle = '';
}

function renderSectionEditor(s: EditorialSection, index: number, total: number, pageId: PageId): string {
  const prefix = `sections.${index}.`;
  const types = PAGE_TYPES[pageId];
  const slotKey = `section:${index}`;
  const isLocked = state.busy || !!state.uploadProgress;
  const mediaId = s.imageMediaId || '';
  return (
    `<article class="editor-section" data-section-index="${index}">` +
    `<header><h3>Bloco ${index + 1}</h3><div class="editor-actions">` +
    `<button type="button" data-editor-action="section-up" data-index="${index}" ${index === 0 || isLocked ? 'disabled' : ''}>Subir</button>` +
    `<button type="button" data-editor-action="section-down" data-index="${index}" ${index >= total - 1 || isLocked ? 'disabled' : ''}>Descer</button>` +
    `<button type="button" data-editor-action="section-remove" data-index="${index}" ${total <= 1 || isLocked ? 'disabled' : ''}>Remover</button>` +
    `</div></header>` +
    `<div class="editor-grid">` +
    `<label>Formato<select data-field="${prefix}type">${types.map(t => `<option value="${esc(t)}"${s.type === t ? ' selected' : ''}>${esc(SECTION_LABELS[t] || t)}</option>`).join('')}</select></label>` +
    `<label class="editor-check"><input type="checkbox" data-field="${prefix}published"${s.published ? ' checked' : ''}> Incluir ao publicar</label>` +
    `<label>Título<input type="text" maxlength="240" data-field="${prefix}title" value="${esc(s.title)}"></label>` +
    `<label>Subtítulo<input type="text" maxlength="600" data-field="${prefix}subtitle" value="${esc(s.subtitle || '')}"></label>` +
    `</div>` +
    `<label>Texto<textarea rows="4" maxlength="8000" data-field="${prefix}text">${esc(s.text || '')}</textarea></label>` +
    renderEditorialMediaField({
      slotKey,
      fieldPrefix: prefix,
      urlAttr: 'data-field',
      imageMediaId: mediaId,
      imageUrl: s.imageUrl || '',
      imageAlt: s.imageAlt || '',
      cropMode: state.cropModes[slotKey] || 'original',
      mediaInfo: mediaId ? state.mediaRefs[mediaId] : undefined,
      previewSrc: mediaId ? state.mediaThumbs.get(mediaId) : undefined,
      mediaConfig: state.view?.mediaConfig,
      uploadProgress: state.uploadProgress,
      pendingRecovery: pendingForSlot(slotKey),
      localPreviewSrc: state.slotPreviews.get(slotKey),
      slotError: state.slotErrors[slotKey],
      slotNotice: state.slotNotices[slotKey],
      busy: isLocked
    }) +
    `<div class="editor-grid">` +
    `<label>Texto do botão<input type="text" maxlength="100" data-field="${prefix}buttonText" value="${esc(s.buttonText || '')}"></label>` +
    `<label>Destino do botão (HTTPS ou #/rota)<input type="text" maxlength="2000" placeholder="#/eixos-tematicos ou https://..." data-field="${prefix}buttonUrl" value="${esc(s.buttonUrl || '')}"></label>` +
    `</div></article>`
  );
}

function renderPageEditor(pageId: PageId): string {
  const rec = state.view?.pages[pageId];
  const draft = state.pageDraft;
  if (!draft) return '';
  const hasSavedSource = !!(rec && (rec.revision > 0 || rec.hasDraft || rec.publishedSnapshot));
  const isPublished = rec?.published === true;
  const revLabel = rec ? `revisão ${rec.revision}` : 'revisão 0';
  const statusSummary = `${isPublished ? 'Publicado' : 'Não publicado'} · ${revLabel}${rec?.hasDraft ? ' · rascunho privado salvo' : ''}`;
  const layoutNotice = pageId === 'home'
    ? 'A identidade visual fixa do Portal (título principal, botões de entrada/ingresso e cartões de acesso rápido) permanece preservada. Os blocos editados abaixo são exibidos como destaques editoriais públicos quando publicados.'
    : 'Edite os blocos institucionais de apresentação do GEAPA. Equipe, Eixos Temáticos e Documentos/Normas mantêm fontes oficiais próprias e não são duplicados aqui.';

  const isLocked = state.busy || !!state.uploadProgress;
  const isDelegatedOnly = state.view?.delegatedAdvisorOnly === true || state.view?.canPublishPages === false;
  const canApprove = !isDelegatedOnly && (state.view?.canApproveDrafts !== false);
  const pa = state.view?.pageActions?.[pageId];
  const draftHash = rec?.draft?.sourceHash || '';
  const approvedHash = rec?.draftApproval?.draftSourceHash || '';
  const requiresApproval = pa
    ? pa.requiresDraftApproval
    : Boolean(rec?.hasDraft && rec?.draftEditedByDelegated === true && state.view?.requireDraftApprovalForDelegated === true);
  const isDraftApproved = pa
    ? pa.isDraftApproved
    : Boolean(draftHash && approvedHash && draftHash === approvedHash);
  const canPublishNow = pa
    ? pa.canPublish
    : (!isDelegatedOnly && (!requiresApproval || isDraftApproved));
  const showApproveBtn = pa
    ? pa.canApproveDraft
    : Boolean(canApprove && requiresApproval && rec?.hasDraft && draftHash && !isDraftApproved);
  const approvalBanner = requiresApproval && rec?.hasDraft && draftHash
    ? isDraftApproved
      ? `<div class="editor-status" role="status" data-draft-approval-state="approved">Rascunho aprovado para publicação${rec.draftApproval?.approvedAt ? ' em ' + esc(formatDateTimePtBr(rec.draftApproval.approvedAt, '')) : ''}. Qualquer nova edição exigirá nova aprovação.</div>`
      : `<div class="editor-status" role="status" data-draft-approval-state="pending">${isDelegatedOnly ? 'Modo rascunho delegado: salve suas alterações; a aprovação e publicação cabem à Diretoria de Comunicação.' : 'Rascunho delegado aguardando aprovação explícita da Diretoria de Comunicação antes da publicação.'}</div>`
    : isDelegatedOnly
      ? `<div class="editor-status" role="status" data-draft-approval-state="delegated">Modo rascunho delegado: apenas páginas atribuídas podem ser editadas. Publicação e despublicação ficam restritas à Diretoria.</div>`
      : '';

  return (
    `<div class="editor-status" role="status">${esc(statusSummary)}</div>` +
    approvalBanner +
    `<p class="geapa-board-notice">${esc(layoutNotice)}</p>` +
    `<form id="public-editor-form" data-geapa-protect-draft data-geapa-dirty="${state.dirty ? 'true' : 'false'}">` +
    `<fieldset${state.busy ? ' disabled' : ''}>` +
    `<label>Título editorial<input type="text" maxlength="240" required data-field="title" value="${esc(draft.title)}"></label>` +
    `<label>Subtítulo editorial<textarea rows="2" maxlength="600" data-field="subtitle">${esc(draft.subtitle)}</textarea></label>` +
    draft.sections.map((s, i) => renderSectionEditor(s, i, draft.sections.length, pageId)).join('') +
    `<div class="editor-actions"><button type="button" data-editor-action="section-add" ${draft.sections.length >= 30 || isLocked ? 'disabled' : ''}>Adicionar bloco</button></div>` +
    `</fieldset>` +
    `<div class="editor-actions editor-toolbar">` +
    `<button type="submit" data-editor-action="save" ${isLocked ? 'disabled' : ''}>Salvar rascunho</button>` +
    `<button type="button" data-editor-action="preview" ${state.dirty || !hasSavedSource || isLocked ? 'disabled' : ''}>Pré-visualizar rascunho</button>` +
    (showApproveBtn ? `<button type="button" data-editor-action="approve-draft" ${state.dirty || isLocked ? 'disabled' : ''}>Aprovar rascunho</button>` : '') +
    (!isDelegatedOnly ? `<button type="button" data-editor-action="publish" ${state.dirty || !hasSavedSource || !canPublishNow || isLocked ? 'disabled' : ''}${!canPublishNow && requiresApproval ? ' title="Aprove o rascunho atual antes de publicar."' : ''}>Publicar</button>` : '') +
    (!isDelegatedOnly ? `<button type="button" data-editor-action="unpublish" ${state.dirty || !isPublished || (pa ? !pa.canUnpublish : false) || isLocked ? 'disabled' : ''}>Despublicar</button>` : '') +
    `<button type="button" data-editor-action="verify" ${isLocked ? 'disabled' : ''}>Conferir página pública</button>` +
    `<button type="button" data-editor-action="reload" ${isLocked ? 'disabled' : ''}>Recarregar</button>` +
    `</div>` +
    `<p class="editor-dirty" role="status">${state.dirty ? 'Há alterações locais não salvas. Salve o rascunho antes de pré-visualizar ou publicar.' : 'Rascunho privado e publicação pública são mantidos separadamente no Core.'}</p>` +
    `</form>`
  );
}

function renderTimelineEditor(): string {
  const items = state.timelineItems;
  const listHtml =
    `<div class="editor-actions">` +
    `<button type="button" data-editor-action="timeline-new" ${state.busy ? 'disabled' : ''}>Novo marco histórico</button>` +
    `<button type="button" data-editor-action="timeline-reorder" ${state.dirty || !state.orderDirty || state.busy ? 'disabled' : ''}>Salvar e publicar ordem</button>` +
    `<button type="button" data-editor-action="verify" ${state.busy ? 'disabled' : ''}>Conferir linha do tempo pública</button>` +
    `<button type="button" data-editor-action="reload" ${state.busy ? 'disabled' : ''}>Recarregar</button>` +
    `</div>` +
    (items.length
      ? items.map((item, idx) => {
          const data = item.draft || item.publishedSnapshot;
          return (
            `<article class="editor-timeline-row" data-timeline-row="${esc(item.id)}">` +
            `<div><strong>${esc(data?.year ?? '')} · ${esc(data?.title || item.id)}</strong>` +
            `<p>${item.published ? 'Publicado' : 'Rascunho privado'}${item.hasDraft && item.published ? ' (alteração pendente)' : ''} · revisão ${item.revision}</p></div>` +
            `<div class="editor-actions">` +
            `<button type="button" data-editor-action="timeline-edit" data-id="${esc(item.id)}" ${state.busy ? 'disabled' : ''}>Editar</button>` +
            `<button type="button" data-editor-action="timeline-up" data-index="${idx}" ${idx === 0 || state.busy ? 'disabled' : ''}>Subir</button>` +
            `<button type="button" data-editor-action="timeline-down" data-index="${idx}" ${idx >= items.length - 1 || state.busy ? 'disabled' : ''}>Descer</button>` +
            `</div></article>`
          );
        }).join('')
      : '<p>Nenhum marco histórico cadastrado ainda. Clique em "Novo marco histórico" para iniciar.</p>');

  const d = state.timelineDraft;
  if (!d) return listHtml;
  const rec = d.id ? items.find(i => i.id === d.id) : null;
  const isNew = !rec;
  const isPublished = rec?.published === true;
  const isLocked = state.busy || !!state.uploadProgress;
  const timelineMediaId = d.imageMediaId || '';
  const formHtml =
    `<hr><div class="editor-status" role="status">${isNew ? 'Novo marco histórico (ainda não salvo)' : `${isPublished ? 'Publicado' : 'Não publicado'} · revisão ${rec.revision}${rec.hasDraft ? ' · rascunho salvo' : ''}`}</div>` +
    `<form id="public-editor-form" data-geapa-protect-draft data-geapa-dirty="${state.dirty ? 'true' : 'false'}">` +
    `<fieldset${state.busy ? ' disabled' : ''}>` +
    `<div class="editor-grid">` +
    `<label>Ano (1900–2200)<input type="number" min="1900" max="2200" step="1" required data-tfield="year" value="${esc(d.year)}"></label>` +
    `<label>Data civil (opcional)<input type="date" data-tfield="date" value="${esc(d.date)}"></label>` +
    `</div>` +
    `<label>Título do marco<input type="text" maxlength="240" required data-tfield="title" value="${esc(d.title)}"></label>` +
    `<label>Descrição<textarea rows="4" maxlength="8000" required data-tfield="description">${esc(d.description)}</textarea></label>` +
    renderEditorialMediaField({
      slotKey: 'timeline',
      fieldPrefix: '',
      urlAttr: 'data-tfield',
      imageMediaId: timelineMediaId,
      imageUrl: d.imageUrl,
      imageAlt: d.imageAlt,
      cropMode: state.cropModes['timeline'] || 'original',
      mediaInfo: timelineMediaId ? state.mediaRefs[timelineMediaId] : undefined,
      previewSrc: timelineMediaId ? state.mediaThumbs.get(timelineMediaId) : undefined,
      mediaConfig: state.view?.mediaConfig,
      uploadProgress: state.uploadProgress,
      pendingRecovery: pendingForSlot('timeline'),
      localPreviewSrc: state.slotPreviews.get('timeline'),
      slotError: state.slotErrors['timeline'],
      slotNotice: state.slotNotices['timeline'],
      busy: isLocked
    }) +
    `<label>Ordem<input type="number" min="0" max="10000" step="1" data-tfield="order" value="${esc(d.order)}"></label>` +
    `</fieldset>` +
    `<div class="editor-actions editor-toolbar">` +
    `<button type="submit" data-editor-action="save" ${isLocked ? 'disabled' : ''}>${isNew ? 'Criar rascunho' : 'Salvar rascunho'}</button>` +
    `<button type="button" data-editor-action="preview" ${state.dirty || isNew || isLocked ? 'disabled' : ''}>Pré-visualizar rascunho</button>` +
    `<button type="button" data-editor-action="publish" ${state.dirty || isNew || isLocked ? 'disabled' : ''}>Publicar</button>` +
    `<button type="button" data-editor-action="unpublish" ${state.dirty || !isPublished || isLocked ? 'disabled' : ''}>Despublicar</button>` +
    `</div>` +
    `<p class="editor-dirty" role="status">${state.dirty ? 'Há alterações locais não salvas. Salve o rascunho antes de pré-visualizar ou publicar.' : 'Alterações em marcos permanecem privadas até você clicar em Publicar.'}</p>` +
    `</form>`;
  return listHtml + formHtml;
}

function allowedPageTabs(view: EditorialAdminView | null): PageId[] {
  if (!view?.canManagePages) return [];
  if (Array.isArray(view.assignedPageIds)) {
    return (['home', 'about'] as PageId[]).filter(id => view.assignedPageIds!.includes(id));
  }
  return ['home', 'about'];
}

function resolveAuthorizedTab(view: EditorialAdminView, current: EditorTab): EditorTab {
  const pages = allowedPageTabs(view);
  if ((current === 'home' || current === 'about') && !pages.includes(current)) {
    return pages[0] ?? (view.canManageTimeline ? 'timeline' : 'history');
  }
  if (current === 'timeline' && !view.canManageTimeline) {
    return pages[0] ?? 'history';
  }
  return current;
}

function renderHistoryTab(): string {
  const h = state.view?.history;
  if (!h) return '<p>Nenhum histórico carregado.</p>';
  const pages = allowedPageTabs(state.view);
  const groups: [string, EditorialHistoryEvent[]][] = [];
  if (pages.includes('home')) groups.push(['Página Início', h.home || []]);
  if (pages.includes('about')) groups.push(['Página Sobre o GEAPA', h.about || []]);
  if (state.view?.canManageTimeline) groups.push(['Linha do Tempo (História)', h.timeline || []]);
  if (!groups.length) return '<p>Nenhuma operação registrada até o momento.</p>';
  return groups.map(([label, events]) =>
    `<section class="editor-section"><h3>${esc(label)}</h3>` +
    (events.length
      ? events.map(ev => {
          const when = ev.at ? formatDateTimePtBr(ev.at, '—') : '—';
          return (
            `<article class="editor-timeline-row">` +
            `<div><strong>${esc(ACTION_LABELS[ev.action] || ev.action)}</strong> · revisão ${esc(String(ev.revisionBefore))} → ${esc(String(ev.revisionAfter))}` +
            `<p>${esc(ev.summary)}</p>` +
            `<small>Responsável: ${esc(ev.actorPersonId)} · Em: ${esc(when)} · Operação: ${esc(ev.operationId)}</small>` +
            (ev.snapshot ? `<details><summary>Conteúdo da versão</summary><pre>${esc(JSON.stringify(ev.snapshot, null, 2))}</pre></details>` :
              `<button type="button" data-editor-action="version" data-operation="${esc(ev.operationId)}" data-target="${ev.action.startsWith('TIMELINE_') ? 'timeline' : esc(ev.targetId)}">Consultar versão</button>`) +
            `</div></article>`
          );
        }).join('')
      : '<p>Nenhuma operação registrada até o momento.</p>') +
    `</section>`
  ).join('');
}

export function renderEditorialShell(): string {
  if (!state.view && state.loading) {
    return header('Gestão Editorial', 'Conteúdo Público', '', '', 'Gestão do GEAPA') + '<p role="status">Carregando dados editoriais do Core…</p>';
  }
  if (!state.view && state.manifestationBlocked) {
    return header('Gestão Editorial', 'Conteúdo Público', '', '', 'Gestão do GEAPA') + renderManifestationRestrictionNotice();
  }
  const pages = allowedPageTabs(state.view);
  const tabs: [EditorTab, string, boolean][] = [
    ['home', 'Início', pages.includes('home')],
    ['about', 'Sobre o GEAPA', pages.includes('about')],
    ['timeline', 'História / Linha do tempo', !!state.view?.canManageTimeline],
    ['history', 'Histórico de versões', true]
  ];
  const visibleTabs = tabs.filter(t => t[2]);
  if (visibleTabs.length && !visibleTabs.some(t => t[0] === state.tab)) {
    state.tab = visibleTabs[0]![0];
    if (state.view) syncDraftFromView(state.tab);
  }

  let body = '';
  if (state.view) {
    if (state.tab === 'home' || state.tab === 'about') body = renderPageEditor(state.tab);
    else if (state.tab === 'timeline') body = renderTimelineEditor();
    else body = renderHistoryTab();
  }

  return '<div class="geapa-pattern geapa-pattern-list">' + (
    header('Gestão Editorial', 'Início, Sobre o GEAPA e Linha do Tempo. Rascunhos ficam privados até publicação autorizada.', '<button type="button" data-editor-action="recover">Verificar último envio</button>', '', 'Gestão do GEAPA') +
    `<nav class="geapa-module-tabs editor-tabs" aria-label="Seções editoriais">${visibleTabs.map(([id, label]) =>
      `<button type="button" data-editor-tab="${esc(id)}" aria-current="${state.tab === id ? 'page' : 'false'}"${state.busy || state.uploadProgress ? ' disabled' : ''}>${esc(label)}</button>`
    ).join('')}</nav>` +
    `<p class="editor-message" role="${state.messageKind}" aria-live="polite">${esc(state.message)}</p>` +
    (state.needsRecovery ? `<div class="editor-reconciliation"><button type="button" data-editor-action="recover" ${state.busy ? 'disabled' : ''}>Recuperar operação anterior</button></div>` : '') +
    body +
    `<section class="editor-preview" id="public-editor-preview" aria-label="Pré-visualização privada"${state.previewHtml ? '' : ' hidden'}>` +
    (state.previewHtml ? `<h2>${esc(state.previewTitle)}</h2>${state.previewHtml}` : '') +
    `</section>`
  ) + '</div>';
}

function render(): void {
  const target = root();
  if (!target || !active()) return;
  const status = getAccessStatus();
  if (status !== 'ALLOWED') {
    closeLibraryDialog();
    renderAccessGate(target);
    return;
  }
  target.innerHTML = renderEditorialShell();
  syncLibraryModal();
  void scheduleMissingThumbs();
}

function setMessage(message: string, kind: 'status' | 'alert' = 'status'): void {
  state.message = message;
  state.messageKind = kind;
}

function confirmDiscard(): boolean {
  if (!state.dirty && !state.orderDirty) return true;
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return window.confirm('Descartar alterações locais ainda não salvas nesta tela?');
  }
  return true;
}

async function callEditorApi(phase: 'preview' | 'execute' | 'status', payload: unknown): Promise<any> {
  const api = (window as Host).PortalGeapaApi;
  if (!api) throw Object.assign(Error('Sessão indisponível.'), { code: 'AUTH_REQUIRED' });
  const r = await api.apiPost('/admin/conteudo-publico/editar', { payload: JSON.stringify({ phase, payload }) });
  if (!r.ok) {
    throw Object.assign(Error(r.message || 'Não foi possível concluir a operação.'), { code: r.errorCode || r.code || 'COMMAND_RECONCILIATION_REQUIRED' });
  }
  return r.data;
}

async function load(): Promise<void> {
  if (!active() || getAccessStatus() !== 'ALLOWED' || state.loading) return;
  const api = (window as Host).PortalGeapaApi;
  if (!api) return;
  const epoch = ++state.generation;
  state.loading = true;
  setMessage('Carregando conteúdo editorial…');
  render();
  try {
    const r = await api.apiGet('/admin/conteudo-publico', {});
    if (epoch !== state.generation || !active()) return;
    if (!r.ok || !r.data) {
      discardPrivateView();
      state.manifestationBlocked = isManifestationBlockedResult(r);
      setMessage(r.message || 'Não foi possível consultar o conteúdo editorial.', 'alert');
      render();
      return;
    }
    state.manifestationBlocked = false;
    acceptView(r.data);
    setMessage('');
    state.needsRecovery = false;
  } catch (e: unknown) {
    if (epoch !== state.generation) return;
    state.manifestationBlocked = isManifestationBlockedResult(e);
    setMessage(e instanceof Error ? e.message : 'Erro ao consultar conteúdo editorial.', 'alert');
  } finally {
    if (epoch === state.generation) {
      state.loading = false;
      render();
    }
  }
}

async function runCommand(input: Record<string, unknown>, successText: string): Promise<void> {
  if (state.busy || getAccessStatus() !== 'ALLOWED') return;
  const epoch = state.generation;
  state.busy = true;
  state.needsRecovery = false;
  setMessage('Validando e enviando operação editorial…');
  render();
  try {
    const prep = await callEditorApi('preview', input);
    if (epoch !== state.generation) return;
    if (!prep?.request) throw Object.assign(Error('Pré-validação inválida.'), { code: 'SCHEMA_UNSUPPORTED' });
    const exec = await callEditorApi('execute', prep.request);
    if (epoch !== state.generation) return;
    if (exec?.state === 'COMPLETED') {
      state.dirty = false;
      state.orderDirty = false;
      state.previewHtml = '';
      state.previewTitle = '';
      state.slotErrors = {};
      state.slotNotices = {};
      clearAllSlotPreviews();
      if (exec.action === 'TIMELINE_SAVE_DRAFT' && exec.targetId && state.timelineDraft) {
        state.timelineDraft.id = exec.targetId;
      }
      setMessage(`${successText} (Recibo ${exec.operationId})`);
      const refreshed = await (window as Host).PortalGeapaApi?.apiGet('/admin/conteudo-publico', {});
      if (epoch !== state.generation) return;
      if (!refreshed?.ok || !refreshed.data) { discardPrivateView(); void load(); return; }
      acceptView(refreshed.data);
      setMessage(`${successText} (Recibo ${exec.operationId})`);
      return;
    }
    state.needsRecovery = true;
    setMessage('Operação pendente de confirmação. Use "Verificar último envio" antes de repetir.', 'alert');
  } catch (e: unknown) {
    if (epoch !== state.generation) return;
    const code = (e as { code?: string })?.code || '';
    if (['ACCESS_REVOKED','AUTHORIZATION_DENIED','M13_AUTHZ_DENIED','PILOT_DISABLED','AUTH_BINDING_INVALID','STALE_AUTHORIZATION','GRANT_REVOKED','GRANT_EXPIRED','GRANT_SUSPENDED','RESOURCE_NOT_ASSIGNED'].includes(code)) {
      discardPrivateView();
      setMessage('Sua autorização editorial foi alterada ou encerrada. Atualize a página para revalidar o acesso.', 'alert');
      render();
      return;
    }
    if (code === 'REVISION_CONFLICT') {
      setMessage('A revisão mudou em outra sessão. Seu texto local foi preservado; recarregue antes de reenviar.', 'alert');
    } else if (['PREVIOUS_OPERATION_COMPLETED', 'COMMAND_PENDING', 'COMMAND_RECONCILIATION_REQUIRED', 'REQUEST_TIMEOUT'].includes(code)) {
      state.needsRecovery = true;
      setMessage('Não foi possível confirmar o envio anterior. Clique em "Verificar último envio" para recuperar o estado real.', 'alert');
    } else {
      setMessage(e instanceof Error ? e.message : 'Operação recusada.', 'alert');
    }
  } finally {
    if (epoch === state.generation) {
      state.busy = false;
      render();
    }
  }
}

async function recoverPending(): Promise<void> {
  if (state.busy || getAccessStatus() !== 'ALLOWED') return;
  const epoch = state.generation;
  state.busy = true;
  setMessage('Verificando último envio registrado…');
  render();
  try {
    const res = await callEditorApi('status', {});
    if (epoch !== state.generation) return;
    if (res?.state === 'COMPLETED') {
      state.needsRecovery = false;
      setMessage(`Operação anterior confirmada (${ACTION_LABELS[res.action] || res.action}, revisão ${res.revision}).`);
      const refreshed = await (window as Host).PortalGeapaApi?.apiGet('/admin/conteudo-publico', {});
      if (epoch !== state.generation) return;
      if (!refreshed?.ok || !refreshed.data) { discardPrivateView(); void load(); return; }
      acceptView(refreshed.data);
    } else if (res?.state === 'NOT_ADMITTED') {
      state.needsRecovery = false;
      setMessage('Nenhuma operação pendente ou admitida encontrada.');
    } else {
      state.needsRecovery = true;
      setMessage(`Estado atual da operação: ${res?.state || 'PENDENTE'}.`, 'alert');
    }
  } catch (e: unknown) {
    if (epoch !== state.generation) return;
    setMessage(e instanceof Error ? e.message : 'Não foi possível consultar o último envio.', 'alert');
  } finally {
    if (epoch === state.generation) {
      state.busy = false;
      render();
    }
  }
}

async function verifyPublic(): Promise<void> {
  if (state.busy) return;
  const epoch = state.generation;
  state.busy = true;
  setMessage('Consultando projeção pública diretamente no servidor…');
  render();
  try {
    const url = '/assets/act-command/public-pages.mjs';
    const service = await import(url);
    if (state.tab === 'home' || state.tab === 'about') {
      const page = await service.readPublicPageOptional(state.tab);
      if (epoch !== state.generation) return;
      if (!page) {
        state.previewTitle = 'Consulta pública atual';
        state.previewHtml = '<p role="status">Esta página não está publicada publicamente neste momento.</p>';
        setMessage('Consulta pública concluída: página não publicada.');
      } else {
        state.previewTitle = `Publicação atual · revisão ${page.revision}`;
        state.previewHtml = state.tab === 'home' ? renderHomeEditorialHtml(page) : renderPublicPageHtml(page);
        setMessage(`Publicação pública confirmada (revisão ${page.revision}).`);
      }
    } else if (state.tab === 'timeline') {
      const items = await service.readPublicTimeline();
      if (epoch !== state.generation) return;
      state.previewTitle = `Linha do tempo pública (${items.length} marcos publicados)`;
      state.previewHtml = renderTimelineHtml(items);
      setMessage(`Consulta pública concluída (${items.length} marco(s) publicado(s)).`);
    }
  } catch (e: unknown) {
    if (epoch !== state.generation) return;
    setMessage(e instanceof Error ? e.message : 'Falha ao consultar projeção pública.', 'alert');
  } finally {
    if (epoch === state.generation) {
      state.busy = false;
      render();
    }
  }
}

function mediaPreviewUrlMap(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of state.mediaThumbs.entries()) out[k] = v;
  for (const [k, v] of state.mediaMasters.entries()) out[k] = v;
  return out;
}

async function callMediaApi(body: Record<string, unknown>): Promise<any> {
  const api = (window as Host).PortalGeapaApi;
  if (!api) throw Object.assign(Error('Sessão indisponível.'), { code: 'AUTH_REQUIRED' });
  const r = await api.apiPost('/admin/conteudo-publico/midia', body);
  if (!r.ok) {
    throw Object.assign(Error(r.message || 'Não foi possível concluir a operação de mídia.'), { code: r.errorCode || r.code || 'COMMAND_RECONCILIATION_REQUIRED' });
  }
  return r.data;
}

async function fetchMediaAsset(mediaId: string, kind: 'thumb' | 'master'): Promise<string> {
  if (!/^edm_[a-f0-9]{28}$/.test(mediaId)) return '';
  const targetMap = kind === 'master' ? state.mediaMasters : state.mediaThumbs;
  const cached = targetMap.get(mediaId);
  if (cached) return cached;
  const inflight = kind === 'master' ? pendingMasterLoads : pendingThumbLoads;
  if (inflight.has(mediaId)) return '';
  inflight.add(mediaId);
  const epoch = state.generation;
  try {
    const asset = await callMediaApi({ payload: JSON.stringify({ phase: 'asset', payload: { mediaId, kind } }) });
    if (epoch !== state.generation || getAccessStatus() !== 'ALLOWED') return '';
    const url = toDataImageUrl(String(asset?.mime || ''), String(asset?.contentBase64 || ''));
    if (url) targetMap.set(mediaId, url);
    return url;
  } catch {
    return '';
  } finally {
    inflight.delete(mediaId);
  }
}

async function scheduleMissingThumbs(): Promise<void> {
  if (!active() || getAccessStatus() !== 'ALLOWED') return;
  const ids = new Set<string>();
  if (state.pageDraft) {
    for (const s of state.pageDraft.sections) {
      if (s.imageMediaId && !state.mediaThumbs.has(s.imageMediaId) && !pendingThumbLoads.has(s.imageMediaId)) ids.add(s.imageMediaId);
    }
  }
  if (state.timelineDraft?.imageMediaId && !state.mediaThumbs.has(state.timelineDraft.imageMediaId) && !pendingThumbLoads.has(state.timelineDraft.imageMediaId)) {
    ids.add(state.timelineDraft.imageMediaId);
  }
  if (state.library.open) {
    for (const item of state.library.items) {
      if (!state.mediaThumbs.has(item.id) && !pendingThumbLoads.has(item.id)) ids.add(item.id);
    }
  }
  if (!ids.size) return;
  const epoch = state.generation;
  const list = [...ids];
  for (let i = 0; i < list.length; i += 3) {
    if (epoch !== state.generation || getAccessStatus() !== 'ALLOWED') return;
    await Promise.all(list.slice(i, i + 3).map(async id => {
      const url = await fetchMediaAsset(id, 'thumb');
      if (!url || epoch !== state.generation || !active()) return;
      const applyThumb = (scope: HTMLElement | null) => scope?.querySelectorAll(`[data-media-pending-thumb="${id}"]`).forEach(placeholder => {
        const img = document.createElement('img');
        img.src = url;
        img.alt = state.mediaRefs[id]?.altText || state.mediaRefs[id]?.name || 'Miniatura editorial';
        img.loading = 'lazy';
        img.decoding = 'async';
        placeholder.replaceWith(img);
      });
      applyThumb(root());
      applyThumb(libraryModal());
    }));
  }
}

function slotValue(slotKey: string): { imageMediaId: string; imageUrl: string; imageAlt: string } | null {
  if (slotKey === 'timeline' && state.timelineDraft) {
    return {
      imageMediaId: state.timelineDraft.imageMediaId || '',
      imageUrl: state.timelineDraft.imageUrl || '',
      imageAlt: state.timelineDraft.imageAlt || ''
    };
  }
  if (slotKey.startsWith('section:') && state.pageDraft) {
    const sec = state.pageDraft.sections[Number(slotKey.slice(8))];
    if (!sec) return null;
    return { imageMediaId: sec.imageMediaId || '', imageUrl: sec.imageUrl || '', imageAlt: sec.imageAlt || '' };
  }
  return null;
}

function applySlotMedia(slotKey: string, patch: { imageMediaId?: string; imageUrl?: string; imageAlt?: string }): void {
  if (slotKey === 'timeline' && state.timelineDraft) {
    if (patch.imageMediaId !== undefined) state.timelineDraft.imageMediaId = patch.imageMediaId;
    if (patch.imageUrl !== undefined) state.timelineDraft.imageUrl = patch.imageUrl;
    if (patch.imageAlt !== undefined) state.timelineDraft.imageAlt = patch.imageAlt;
    state.dirty = true;
    state.previewHtml = '';
    return;
  }
  if (slotKey.startsWith('section:') && state.pageDraft) {
    const sec = state.pageDraft.sections[Number(slotKey.slice(8))];
    if (sec) {
      if (patch.imageMediaId !== undefined) sec.imageMediaId = patch.imageMediaId;
      if (patch.imageUrl !== undefined) sec.imageUrl = patch.imageUrl;
      if (patch.imageAlt !== undefined) sec.imageAlt = patch.imageAlt;
      state.dirty = true;
      state.previewHtml = '';
    }
  }
}

function isValidPendingTarget(target: unknown): target is PendingMediaTarget {
  if (!target || typeof target !== 'object') return false;
  const t = target as Partial<PendingMediaTarget>;
  if (t.kind === 'page-section') {
    return (t.pageId === 'home' || t.pageId === 'about') &&
      typeof t.sectionId === 'string' && t.sectionId.length > 0 &&
      Number.isInteger(t.contentRevision) && Number(t.contentRevision) >= 0;
  }
  if (t.kind === 'timeline-item') {
    return (t.timelineItemId === null || (typeof t.timelineItemId === 'string' && t.timelineItemId.length > 0)) &&
      Number.isInteger(t.contentRevision) && Number(t.contentRevision) >= 0;
  }
  return false;
}

function captureSlotTarget(slotKey: string): PendingMediaTarget | null {
  if (slotKey === 'timeline' && state.tab === 'timeline' && state.timelineDraft) {
    const timelineItemId = state.timelineDraft.id || null;
    const contentRevision = timelineItemId ? state.selectedTimelineRevision : (state.view?.timeline?.revision ?? 0);
    return { kind: 'timeline-item', timelineItemId, contentRevision };
  }
  if (slotKey.startsWith('section:') && (state.tab === 'home' || state.tab === 'about') && state.pageDraft) {
    const idx = Number(slotKey.slice(8));
    const sec = Number.isInteger(idx) ? state.pageDraft.sections[idx] : undefined;
    if (!sec?.id) return null;
    const contentRevision = state.view?.pages[state.tab]?.revision ?? 0;
    return { kind: 'page-section', pageId: state.tab, sectionId: sec.id, contentRevision };
  }
  return null;
}

function resolveTargetSlotKey(target: PendingMediaTarget | undefined): { ok: true; slotKey: string } | { ok: false; reason: string } {
  if (!isValidPendingTarget(target)) {
    return { ok: false, reason: 'Identidade do destino editorial ausente ou inválida.' };
  }
  if (target.kind === 'timeline-item') {
    if (state.tab !== 'timeline' || !state.timelineDraft) {
      return { ok: false, reason: 'O destino original era um marco da Linha do Tempo.' };
    }
    const currentId = state.timelineDraft.id || null;
    if (currentId !== target.timelineItemId) {
      return { ok: false, reason: 'O marco selecionado na Linha do Tempo não corresponde ao original.' };
    }
    const currentRev = currentId ? state.selectedTimelineRevision : (state.view?.timeline?.revision ?? 0);
    if (currentRev !== target.contentRevision) {
      return { ok: false, reason: 'A revisão do marco foi alterada após o início do envio.' };
    }
    return { ok: true, slotKey: 'timeline' };
  }
  if (state.tab !== target.pageId || !state.pageDraft) {
    return { ok: false, reason: 'A página aberta atual não corresponde ao destino original do envio.' };
  }
  const currentRev = state.view?.pages[target.pageId]?.revision ?? 0;
  if (currentRev !== target.contentRevision) {
    return { ok: false, reason: 'A revisão da página foi alterada após o início do envio.' };
  }
  const idx = state.pageDraft.sections.findIndex(s => s.id === target.sectionId);
  if (idx < 0) {
    return { ok: false, reason: 'O bloco de conteúdo original não existe mais neste rascunho.' };
  }
  return { ok: true, slotKey: `section:${idx}` };
}

function pendingForSlot(slotKey: string): PendingMediaSession | null {
  const pending = state.pendingRecovery;
  if (!pending) return null;
  const resolved = resolveTargetSlotKey(pending.target);
  if (!resolved.ok || resolved.slotKey !== slotKey) return null;
  return resolved.slotKey === pending.slotKey ? pending : { ...pending, slotKey: resolved.slotKey };
}

function pendingStorageKey(): string {
  const scope = (window as Host).PortalDevContext?.identityScope || 'default';
  return `geapa.editorial.media.v1.${scope}`;
}

function loadPendingMedia(): PendingMediaSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(pendingStorageKey());
    if (!raw) return null;
    const v = JSON.parse(raw) as PendingMediaSession;
    if (!v || !/^[a-f0-9]{32}$/.test(v.outboxId || '') || !/^edm_[a-f0-9]{28}$/.test(v.mediaId || '') || !isValidPendingTarget(v.target)) return null;
    return v;
  } catch {
    return null;
  }
}

function savePendingMedia(entry: PendingMediaSession | null): void {
  state.pendingRecovery = entry;
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (!entry) window.sessionStorage.removeItem(pendingStorageKey());
    else window.sessionStorage.setItem(pendingStorageKey(), JSON.stringify(entry));
  } catch {}
}

function randomHex32(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return [...buf].map(x => x.toString(16).padStart(2, '0')).join('');
}

function updateProgressUi(slotKey: string, percent: number, summary: string): void {
  if (!state.uploadProgress || state.uploadProgress.slotKey !== slotKey) return;
  state.uploadProgress.percent = percent;
  state.uploadProgress.summary = summary;
  const box = root()?.querySelector(`[data-media-progress-slot="${slotKey}"]`);
  if (!box) { render(); return; }
  const textEl = box.querySelector('[data-media-progress-text]');
  const pctEl = box.querySelector('[data-media-progress-pct]');
  const barEl = box.querySelector<HTMLProgressElement>('[data-media-progress-bar]');
  if (textEl) textEl.textContent = summary;
  if (pctEl) pctEl.textContent = String(percent);
  if (barEl) barEl.value = percent;
}

async function finishMediaFinalize(pending: PendingMediaSession, uploadStartedAt: number): Promise<void> {
  const epoch = state.generation;
  updateProgressUi(pending.slotKey, 94, 'Verificando integridade SHA-256 e catalogando imagem no Core…');
  const fin = await callMediaApi({
    payload: JSON.stringify({
      phase: 'finalize',
      payload: { operationId: pending.operationId, outboxId: pending.outboxId, thumbBase64: pending.thumbBase64 }
    })
  });
  if (epoch !== state.generation) return;
  const media = fin?.media as EditorialMediaSummary | undefined;
  if (!media?.id) throw Error('Finalização da imagem sem confirmação do Core.');
  state.mediaRefs[media.id] = media;
  const thumbUrl = toDataImageUrl('image/webp', pending.thumbBase64);
  if (thumbUrl) state.mediaThumbs.set(media.id, thumbUrl);
  pendingMasterBytes = null;
  savePendingMedia(null);
  revokeSlotPreview(pending.slotKey);
  delete state.slotErrors[pending.slotKey];
  const resolved = resolveTargetSlotKey(pending.target);
  if (!resolved.ok) {
    setMessage(`Imagem "${media.name}" enviada e salva na Biblioteca Editorial, mas não aplicada automaticamente: ${resolved.reason}`, 'alert');
    return;
  }
  const targetSlot = resolved.slotKey;
  revokeSlotPreview(targetSlot);
  delete state.slotErrors[targetSlot];
  applySlotMedia(targetSlot, {
    imageMediaId: media.id,
    imageUrl: '',
    imageAlt: slotValue(targetSlot)?.imageAlt || media.altText || ''
  });
  const uploadMs = Math.max(1, Math.round(Date.now() - uploadStartedAt));
  const okMsg = `Imagem "${media.name}" otimizada e enviada (${media.width}×${media.height} · ${formatMediaSize(media.size)} em ${uploadMs} ms). Salve o rascunho para vincular.`;
  state.slotNotices[targetSlot] = okMsg;
  setMessage(okMsg);
}

async function uploadEditorialSlotFile(slotKey: string, file: File): Promise<void> {
  if (state.busy || state.uploadProgress || getAccessStatus() !== 'ALLOWED') return;
  const target = captureSlotTarget(slotKey);
  if (!target) return;
  const epoch = state.generation;
  const controller = new AbortController();
  activeUploadController = controller;
  revokeSlotPreview(slotKey);
  delete state.slotErrors[slotKey];
  delete state.slotNotices[slotKey];
  if (typeof FileReader !== 'undefined' && typeof Blob !== 'undefined' && file instanceof Blob) {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        if (epoch !== state.generation || controller.signal.aborted) return;
        if (state.uploadProgress?.slotKey !== slotKey || state.slotPreviews.has(slotKey)) return;
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl.startsWith('data:image/')) return;
        state.slotPreviews.set(slotKey, dataUrl);
        render();
      };
      reader.readAsDataURL(file);
    } catch {}
  }
  state.uploadProgress = { slotKey, phase: 'PROCESSING', percent: 8, loaded: 0, total: file.size || 1, summary: 'Validando e otimizando imagem para WebP (removendo metadados EXIF/GPS)…' };
  setMessage('Processando imagem editorial no navegador…');
  render();

  try {
    const procUrl = '/assets/act-command/editorial-image-processor.mjs';
    const proc = processorLoader ? await processorLoader() : await (import(procUrl) as Promise<ImageProcessorModule>);
    const cropMode = state.cropModes[slotKey] || 'original';
    const processed = await proc.processEditorialImage(file, { cropMode, mediaConfig: state.view?.mediaConfig });
    if (epoch !== state.generation || controller.signal.aborted) return;

    const thumbLocal = toDataImageUrl('image/webp', processed.thumbBase64);
    if (thumbLocal) {
      revokeSlotPreview(slotKey);
      state.slotPreviews.set(slotKey, thumbLocal);
    }
    const currentAlt = (slotValue(slotKey)?.imageAlt || '').trim();
    updateProgressUi(slotKey, 25, `Otimizada: ${formatMediaSize(processed.originalBytes)} → ${formatMediaSize(processed.compressedBytes)} (WebP ${processed.width}×${processed.height}, ${processed.savingsPercent}% de economia). Preparando envio…`);

    const prep = await callEditorApi('preview', {
      action: 'MEDIA_UPLOAD_PREPARE',
      content: {
        name: processed.name,
        mime: processed.mime,
        size: processed.compressedBytes,
        sha256: processed.sha256,
        width: processed.width,
        height: processed.height,
        thumbMime: processed.thumbMime,
        thumbSize: processed.thumbSize,
        thumbSha256: processed.thumbSha256,
        altText: currentAlt
      }
    });
    if (epoch !== state.generation || controller.signal.aborted) return;
    const exec = await callEditorApi('execute', prep.request);
    if (epoch !== state.generation || controller.signal.aborted) return;

    if (exec?.deduplicated === true && exec.media?.id) {
      const existing = exec.media as EditorialMediaSummary;
      state.mediaRefs[existing.id] = existing;
      const thumbUrl = toDataImageUrl('image/webp', processed.thumbBase64);
      if (thumbUrl) state.mediaThumbs.set(existing.id, thumbUrl);
      revokeSlotPreview(slotKey);
      savePendingMedia(null);
      const resolved = resolveTargetSlotKey(target);
      if (!resolved.ok) {
        setMessage(`Imagem "${existing.name}" catalogada na biblioteca, mas não aplicada automaticamente: ${resolved.reason}`, 'alert');
        return;
      }
      const targetSlot = resolved.slotKey;
      revokeSlotPreview(targetSlot);
      applySlotMedia(targetSlot, { imageMediaId: existing.id, imageUrl: '', imageAlt: slotValue(targetSlot)?.imageAlt || existing.altText || '' });
      const dupMsg = `Imagem idêntica já cadastrada na biblioteca ("${existing.name}") reutilizada sem reenvio. Salve o rascunho para vincular.`;
      state.slotNotices[targetSlot] = dupMsg;
      setMessage(dupMsg);
      return;
    }

    const outboxId = String(exec?.outboxId || '');
    const mediaId = String(exec?.mediaId || '');
    if (!/^[a-f0-9]{32}$/.test(outboxId) || !/^edm_[a-f0-9]{28}$/.test(mediaId)) {
      throw Error('Reserva de mídia inválida no Core.');
    }

    const pending: PendingMediaSession = {
      slotKey,
      target,
      outboxId,
      operationId: randomHex32(),
      mediaId,
      name: processed.name,
      size: processed.compressedBytes,
      width: processed.width,
      height: processed.height,
      altText: currentAlt,
      thumbBase64: processed.thumbBase64,
      createdAt: Date.now()
    };
    pendingMasterBytes = { outboxId, bytes: processed.masterBytes, thumbBase64: processed.thumbBase64 };
    savePendingMedia(pending);

    const uploadStartedAt = Date.now();
    updateProgressUi(slotKey, 35, `Enviando fragmentos seguros (${formatMediaSize(processed.compressedBytes)})…`);
    await callMediaApi({
      phase: 'transfer',
      outboxId,
      bytes: processed.masterBytes,
      signal: controller.signal,
      onProgress: (p: { loaded: number; total: number }) => {
        const pct = Math.min(92, Math.max(35, 35 + Math.round((p.loaded / Math.max(1, p.total)) * 57)));
        updateProgressUi(slotKey, pct, `Enviando fragmentos: ${formatMediaSize(p.loaded)} de ${formatMediaSize(p.total)}…`);
      }
    });
    if (epoch !== state.generation || controller.signal.aborted) return;
    await finishMediaFinalize(pending, uploadStartedAt);
  } catch (e: unknown) {
    if (epoch !== state.generation) return;
    revokeSlotPreview(slotKey);
    const code = (e as { code?: string })?.code || '';
    if (code === 'ABORTED' || (e instanceof Error && e.name === 'AbortError')) {
      const cancelMsg = 'Envio cancelado. Se desejar, retome ou envie outra imagem.';
      state.slotErrors[slotKey] = cancelMsg;
      setMessage(cancelMsg, 'alert');
    } else if (['ACCESS_REVOKED', 'AUTHORIZATION_DENIED', 'M13_AUTHZ_DENIED', 'STALE_AUTHORIZATION', 'GRANT_REVOKED', 'GRANT_EXPIRED', 'GRANT_SUSPENDED', 'RESOURCE_NOT_ASSIGNED'].includes(code)) {
      discardPrivateView();
      setMessage('Sua autorização editorial foi alterada ou encerrada. Atualize a página para revalidar o acesso.', 'alert');
      render();
      return;
    } else {
      const errMsg = e instanceof Error ? e.message : 'Falha ao processar ou enviar imagem.';
      state.slotErrors[slotKey] = errMsg;
      setMessage(errMsg, 'alert');
    }
  } finally {
    if (activeUploadController === controller) activeUploadController = null;
    if (epoch === state.generation) {
      state.uploadProgress = null;
      render();
    }
  }
}

async function resumePendingMedia(slotKey: string): Promise<void> {
  const rawPending = state.pendingRecovery;
  if (!rawPending || state.busy || state.uploadProgress) return;
  const resolved = resolveTargetSlotKey(rawPending.target);
  if (!resolved.ok) {
    setMessage(`Não foi possível aplicar o envio pendente: ${resolved.reason}`, 'alert');
    savePendingMedia(null);
    render();
    return;
  }
  if (resolved.slotKey !== slotKey) return;
  const pending: PendingMediaSession = { ...rawPending, slotKey: resolved.slotKey };
  const epoch = state.generation;
  const controller = new AbortController();
  activeUploadController = controller;
  state.uploadProgress = { slotKey: resolved.slotKey, phase: 'UPLOADING', percent: 40, loaded: 0, total: pending.size, summary: 'Consultando progresso salvo no servidor…' };
  render();
  try {
    const startedAt = Date.now();
    const prog = await callMediaApi({ payload: JSON.stringify({ phase: 'progress', payload: { outboxId: pending.outboxId } }) });
    if (epoch !== state.generation) return;
    if (prog?.state === 'UPLOADED') {
      await finishMediaFinalize(pending, startedAt);
      return;
    }
    if (pendingMasterBytes && pendingMasterBytes.outboxId === pending.outboxId) {
      await callMediaApi({
        phase: 'transfer',
        outboxId: pending.outboxId,
        bytes: pendingMasterBytes.bytes,
        signal: controller.signal,
        onProgress: (p: { loaded: number; total: number }) => {
          const pct = Math.min(92, Math.max(40, 40 + Math.round((p.loaded / Math.max(1, p.total)) * 52)));
          updateProgressUi(resolved.slotKey, pct, `Retomando envio: ${formatMediaSize(p.loaded)} de ${formatMediaSize(p.total)}…`);
        }
      });
      await finishMediaFinalize(pending, startedAt);
      return;
    }
    setMessage('A imagem anterior estava incompleta antes de recarregar a aba. Envie o arquivo novamente para concluir.', 'alert');
    savePendingMedia(null);
  } catch (e: unknown) {
    if (epoch === state.generation) {
      setMessage(e instanceof Error ? e.message : 'Não foi possível retomar o envio anterior.', 'alert');
    }
  } finally {
    if (activeUploadController === controller) activeUploadController = null;
    if (epoch === state.generation) {
      state.uploadProgress = null;
      render();
    }
  }
}

async function loadMediaLibraryPage(page = 1): Promise<void> {
  const epoch = state.generation;
  state.library.loading = true;
  state.library.error = '';
  syncLibraryModal();
  try {
    const r = await (window as Host).PortalGeapaApi?.apiGet('/admin/conteudo-publico', {
      view: 'mediaLibrary',
      query: state.library.query.trim(),
      statusFilter: state.library.statusFilter,
      page
    });
    if (epoch !== state.generation) return;
    if (!r?.ok || !r.data) {
      state.library.error = r?.message || 'Não foi possível consultar a biblioteca editorial.';
      return;
    }
    state.library.items = r.data.items || [];
    state.library.total = Number(r.data.total || 0);
    state.library.page = Number(r.data.page || 1);
    state.library.pages = Number(r.data.pages || 1);
    state.library.pageSize = Number(r.data.pageSize || 8);
    for (const item of state.library.items) state.mediaRefs[item.id] = item;
  } catch (e: unknown) {
    if (epoch === state.generation) state.library.error = e instanceof Error ? e.message : 'Erro ao consultar biblioteca.';
  } finally {
    if (epoch === state.generation) {
      state.library.loading = false;
      syncLibraryModal();
      void scheduleMissingThumbs();
    }
  }
}

async function previewDraft(): Promise<void> {
  if (state.dirty) return;
  const epoch = state.generation;
  const neededMasterIds: string[] = [];
  if (state.tab === 'home' || state.tab === 'about') {
    const rec = state.view?.pages[state.tab];
    const source = rec?.draft || rec?.publishedSnapshot;
    if (!source) return;
    const pubSections = (source.sections || []).filter(s => s.published === true);
    for (const s of pubSections) {
      if (s.imageMediaId && !state.mediaMasters.has(s.imageMediaId)) neededMasterIds.push(s.imageMediaId);
    }
    if (neededMasterIds.length) {
      await Promise.all(neededMasterIds.slice(0, 6).map(id => fetchMediaAsset(id, 'master')));
      if (epoch !== state.generation) return;
    }
    const synthetic = parsePublicPage({
      id: state.tab,
      schemaVersion: PUBLIC_SCHEMA_VERSION,
      published: true,
      sanitized: true,
      revision: rec.revision,
      title: source.title,
      subtitle: source.subtitle || '',
      sourceHash: source.sourceHash || 'preview',
      sections: pubSections
    }, state.tab);
    const mediaUrls = mediaPreviewUrlMap();
    state.previewTitle = `Pré-visualização privada do rascunho · ${rec.published ? 'Atualmente publicado' : 'Ainda não publicado'}`;
    state.previewHtml = state.tab === 'home' ? renderHomeEditorialHtml(synthetic, mediaUrls) : renderPublicPageHtml(synthetic, mediaUrls);
    setMessage('Pré-visualização gerada somente nesta aba. Nenhum conteúdo público foi alterado.');
    render();
  } else if (state.tab === 'timeline' && state.timelineDraft?.id) {
    const rec = state.timelineItems.find(i => i.id === state.timelineDraft?.id);
    const src = rec?.draft || rec?.publishedSnapshot;
    if (!rec || !src) return;
    if (src.imageMediaId && !state.mediaMasters.has(src.imageMediaId)) {
      await fetchMediaAsset(src.imageMediaId, 'master');
      if (epoch !== state.generation) return;
    }
    const item = parseTimelineItem({
      id: rec.id,
      schemaVersion: PUBLIC_SCHEMA_VERSION,
      published: true,
      sanitized: true,
      year: src.year,
      date: src.date || '',
      title: src.title,
      description: src.description,
      imageUrl: src.imageUrl || '',
      imageMediaId: src.imageMediaId || '',
      imageAlt: src.imageAlt || '',
      order: src.order,
      revision: rec.revision,
      sourceHash: 'preview'
    });
    state.previewTitle = 'Pré-visualização privada do marco histórico';
    state.previewHtml = item ? renderTimelineHtml([item], mediaPreviewUrlMap()) : '<p>Marco vazio.</p>';
    setMessage('Pré-visualização gerada somente nesta aba. Nenhum conteúdo público foi alterado.');
    render();
  }
}

function updateDirtyIndicator(): void {
  const form = root()?.querySelector<HTMLElement>('#public-editor-form');
  if (form) form.dataset.geapaDirty = state.dirty ? 'true' : 'false';
  const note = root()?.querySelector('.editor-dirty');
  if (note) note.textContent = state.dirty ? 'Há alterações locais não salvas. Salve o rascunho antes de pré-visualizar ou publicar.' : 'Rascunho privado e publicação pública são mantidos separadamente no Core.';
  root()?.querySelectorAll<HTMLButtonElement>('[data-editor-action="preview"],[data-editor-action="publish"],[data-editor-action="unpublish"]').forEach(btn => {
    if (state.dirty) btn.disabled = true;
  });
  const preview = document.getElementById('public-editor-preview');
  if (preview && state.dirty) preview.hidden = true;
}

function syncExternalUrlSlotFeedback(slotKey: string, value: string): void {
  const trimmed = value.trim();
  const field = root()?.querySelector<HTMLElement>(`[data-media-field="${slotKey}"]`);
  if (!trimmed) {
    delete state.slotErrors[slotKey];
    delete state.slotNotices[slotKey];
  } else if (!isAllowedExternalImageUrl(trimmed)) {
    state.slotErrors[slotKey] = 'Link externo não suportado: informe uma URL HTTPS do Firebase Storage (https://firebasestorage.googleapis.com/...) ou utilize "Enviar nova imagem" / "Escolher da biblioteca".';
    delete state.slotNotices[slotKey];
  } else {
    delete state.slotErrors[slotKey];
    state.slotNotices[slotKey] = 'Link HTTPS válido reconhecido. Salve o rascunho para registrar.';
  }
  if (!field) return;
  field.querySelectorAll('.media-slot-feedback').forEach(el => el.remove());
  const dropzone = field.querySelector('.media-dropzone');
  const feedbackText = state.slotErrors[slotKey] || state.slotNotices[slotKey] || '';
  if (feedbackText && dropzone) {
    const div = document.createElement('div');
    div.className = `media-slot-feedback ${state.slotErrors[slotKey] ? 'is-error' : 'is-status'}`;
    div.setAttribute('role', state.slotErrors[slotKey] ? 'alert' : 'status');
    div.textContent = feedbackText;
    field.insertBefore(div, dropzone);
  }
  const existingCard = field.querySelector('.media-preview-card');
  if (trimmed && isAllowedExternalImageUrl(trimmed)) {
    const img = existingCard?.querySelector('img');
    if (img && existingCard?.querySelector('.media-badge')?.getAttribute('data-status') === 'EXTERNAL') {
      img.src = trimmed;
      const span = existingCard.querySelector('.media-meta-list > span');
      if (span) span.textContent = trimmed;
    } else {
      const activeTag = document.activeElement?.getAttribute('data-field') || document.activeElement?.getAttribute('data-tfield') || '';
      render();
      if (activeTag) {
        const restored = root()?.querySelector<HTMLInputElement>(`[data-field="${activeTag}"],[data-tfield="${activeTag}"]`);
        if (restored) {
          restored.focus();
          try { restored.setSelectionRange(restored.value.length, restored.value.length); } catch {}
        }
      }
    }
  }
}

function handleFieldChange(target: Element): void {
  if (!active() || state.busy) return;
  if (target instanceof HTMLInputElement && target.dataset.mediaInput && target.files?.[0]) {
    const slotKey = target.dataset.mediaInput;
    const file = target.files[0];
    target.value = '';
    void uploadEditorialSlotFile(slotKey, file);
    return;
  }
  if (target instanceof HTMLSelectElement && target.dataset.mediaCrop) {
    state.cropModes[target.dataset.mediaCrop] = target.value;
    return;
  }
  if ((target instanceof HTMLInputElement || target instanceof HTMLSelectElement) && target.dataset.libraryFilter) {
    if (target.dataset.libraryFilter === 'query') state.library.query = target.value;
    if (target.dataset.libraryFilter === 'status' && target instanceof HTMLSelectElement) {
      state.library.statusFilter = target.value as EditorialMediaLibraryState['statusFilter'];
      void loadMediaLibraryPage(1);
    }
    return;
  }
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    const pageField = target.dataset.field;
    if (pageField && state.pageDraft) {
      const parts = pageField.split('.');
      if (parts[0] === 'title') state.pageDraft.title = target.value;
      else if (parts[0] === 'subtitle') state.pageDraft.subtitle = target.value;
      else if (parts[0] === 'sections' && parts.length === 3) {
        const secIndex = Number(parts[1]);
        const sec = state.pageDraft.sections[secIndex];
        const key = parts[2] as keyof EditorialSection;
        if (sec) {
          if (key === 'published' && target instanceof HTMLInputElement) sec.published = target.checked;
          else if (key === 'order') sec.order = Number(target.value);
          else {
            (sec as unknown as Record<string, unknown>)[key] = target.value;
            if (key === 'imageUrl') {
              if (target.value.trim()) sec.imageMediaId = '';
              syncExternalUrlSlotFeedback(`section:${secIndex}`, target.value);
            }
          }
        }
      }
      state.dirty = true;
      state.previewHtml = '';
      updateDirtyIndicator();
      return;
    }

    const tField = target.dataset.tfield;
    if (tField && state.timelineDraft) {
      const key = tField as keyof EditableTimelineDraft;
      if (key === 'year' || key === 'order') state.timelineDraft[key] = Number(target.value);
      else if (key === 'date' || key === 'title' || key === 'description' || key === 'imageUrl' || key === 'imageAlt') {
        state.timelineDraft[key] = target.value;
        if (key === 'imageUrl') {
          if (target.value.trim()) state.timelineDraft.imageMediaId = '';
          syncExternalUrlSlotFeedback('timeline', target.value);
        }
      }
      state.dirty = true;
      state.previewHtml = '';
      updateDirtyIndicator();
    }
  }
}

async function handleAction(action: string, el: HTMLElement): Promise<void> {
  if (!active() || getAccessStatus() !== 'ALLOWED') return;
  if (action === 'media-cancel') {
    activeUploadController?.abort();
    return;
  }
  if (action === 'media-pick-file') {
    const slotKey = el.dataset.mediaSlot || '';
    if (!slotKey) return;
    const picker = ensurePersistentPicker();
    if (picker) {
      picker.dataset.mediaPickerFor = slotKey;
      picker.value = '';
      picker.click();
    } else {
      const input = root()?.querySelector<HTMLInputElement>(`input[data-media-input="${slotKey}"]`);
      input?.click();
    }
    return;
  }
  if (action === 'media-clear') {
    const slotKey = el.dataset.mediaSlot || '';
    revokeSlotPreview(slotKey);
    delete state.slotErrors[slotKey];
    delete state.slotNotices[slotKey];
    applySlotMedia(slotKey, { imageMediaId: '', imageUrl: '', imageAlt: '' });
    setMessage('Referência de imagem removida do rascunho. Salve para aplicar no Core.');
    render();
    return;
  }
  if (action === 'media-resume') {
    await resumePendingMedia(el.dataset.mediaSlot || '');
    return;
  }
  if (action === 'media-discard-pending') {
    pendingMasterBytes = null;
    savePendingMedia(null);
    setMessage('Envio pendente descartado desta sessão.');
    render();
    return;
  }
  if (action === 'media-open-library') {
    state.library.open = true;
    state.library.targetSlot = el.dataset.mediaSlot || '';
    state.library.error = '';
    await loadMediaLibraryPage(1);
    return;
  }
  if (action === 'media-library-close') {
    closeLibraryDialog();
    return;
  }
  if (action === 'media-library-search') {
    await loadMediaLibraryPage(1);
    return;
  }
  if (action === 'media-library-prev' && state.library.page > 1) {
    await loadMediaLibraryPage(state.library.page - 1);
    return;
  }
  if (action === 'media-library-next' && state.library.page < state.library.pages) {
    await loadMediaLibraryPage(state.library.page + 1);
    return;
  }
  if (action === 'media-library-select') {
    const mediaId = el.dataset.mediaId || '';
    const item = state.library.items.find(it => it.id === mediaId) || state.mediaRefs[mediaId];
    if (item && state.library.targetSlot) {
      const targetSlot = state.library.targetSlot;
      state.mediaRefs[item.id] = item;
      revokeSlotPreview(targetSlot);
      delete state.slotErrors[targetSlot];
      applySlotMedia(targetSlot, {
        imageMediaId: item.id,
        imageUrl: '',
        imageAlt: slotValue(targetSlot)?.imageAlt || item.altText || ''
      });
      closeLibraryDialog();
      const libMsg = `Imagem "${item.name}" selecionada da biblioteca. Salve o rascunho para vincular.`;
      state.slotNotices[targetSlot] = libMsg;
      setMessage(libMsg);
      render();
    }
    return;
  }
  if (action === 'media-library-archive') {
    const mediaId = el.dataset.mediaId || '';
    const expectedRevision = Number(el.dataset.mediaRevision || 0);
    if (!mediaId || expectedRevision < 1) return;
    state.library.busyMediaId = mediaId;
    syncLibraryModal();
    try {
      const prep = await callEditorApi('preview', { action: 'MEDIA_ARCHIVE', mediaId, expectedRevision });
      await callEditorApi('execute', prep.request);
      delete state.mediaRefs[mediaId];
      state.mediaThumbs.delete(mediaId);
      state.mediaMasters.delete(mediaId);
      setMessage('Imagem arquivada da biblioteca ativa com preservação do histórico.');
      await loadMediaLibraryPage(state.library.page);
    } catch (e: unknown) {
      state.library.error = e instanceof Error ? e.message : 'Não foi possível arquivar esta imagem.';
    } finally {
      state.library.busyMediaId = '';
      syncLibraryModal();
      void scheduleMissingThumbs();
    }
    return;
  }
  if (action === 'version') {
    const epoch = state.generation;
    try {
      const response = await (window as Host).PortalGeapaApi?.apiGet('/admin/conteudo-publico', {
        historyTarget: el.dataset.target || '', operationId: el.dataset.operation || ''
      });
      if (epoch !== state.generation || !el.isConnected || getAccessStatus() !== 'ALLOWED') return;
      if (!response?.ok || !response.data) throw Error(response?.message || 'Versão indisponível.');
      const content = document.createElement('pre');
      content.textContent = JSON.stringify(response.data.snapshot, null, 2);
      el.replaceWith(content);
    } catch {
      if (epoch === state.generation) { discardPrivateView(); void load(); }
    }
    return;
  }
  if (action === 'recover') {
    await recoverPending();
    return;
  }
  if (action === 'verify') {
    await verifyPublic();
    return;
  }
  if (action === 'reload') {
    if (confirmDiscard()) await load();
    return;
  }
  if (action === 'preview') {
    await previewDraft();
    return;
  }
  if (state.tab === 'home' || state.tab === 'about') {
    const rec = state.view?.pages[state.tab];
    const rev = rec?.revision ?? 0;
    if (action.startsWith('section-') && state.pageDraft) {
      const idx = Number(el.dataset.index);
      const list = state.pageDraft.sections;
      if (action === 'section-add' && list.length < 30) {
        list.push({ id: `sec_${Date.now().toString(36)}_${list.length + 1}`, type: 'TEXT', title: '', subtitle: '', text: '', imageUrl: '', imageMediaId: '', imageAlt: '', buttonText: '', buttonUrl: '', order: list.length + 1, published: true });
      } else if (action === 'section-remove' && list.length > 1) {
        list.splice(idx, 1);
      } else if (action === 'section-up' && idx > 0) {
        [list[idx - 1], list[idx]] = [list[idx]!, list[idx - 1]!];
      } else if (action === 'section-down' && idx < list.length - 1) {
        [list[idx + 1], list[idx]] = [list[idx]!, list[idx + 1]!];
      }
      list.forEach((s, i) => { s.order = i + 1; });
      state.dirty = true;
      state.previewHtml = '';
      render();
      return;
    }
    if (action === 'save' && state.pageDraft) {
      const content = {
        title: state.pageDraft.title.trim(),
        subtitle: state.pageDraft.subtitle.trim(),
        sections: state.pageDraft.sections.map((s, i) => ({
          id: s.id || `sec_${i + 1}`,
          type: s.type || 'TEXT',
          title: (s.title || '').trim(),
          subtitle: (s.subtitle || '').trim(),
          text: (s.text || '').trim(),
          imageUrl: (s.imageMediaId || '').trim() ? '' : (s.imageUrl || '').trim(),
          imageMediaId: (s.imageMediaId || '').trim(),
          imageAlt: (s.imageAlt || '').trim(),
          buttonText: (s.buttonText || '').trim(),
          buttonUrl: (s.buttonUrl || '').trim(),
          order: i + 1,
          published: s.published === true
        }))
      };
      await runCommand({ action: 'PAGE_SAVE_DRAFT', pageId: state.tab, expectedRevision: rev, content }, 'Rascunho salvo no Core sem alterar a publicação.');
    } else if (action === 'approve-draft' && rec?.draft?.sourceHash) {
      await runCommand({ action: 'PAGE_APPROVE_DRAFT', pageId: state.tab, expectedRevision: rev, expectedDraftSourceHash: rec.draft.sourceHash }, 'Rascunho aprovado explicitamente pela Diretoria.');
    } else if (action === 'publish') {
      await runCommand({ action: 'PAGE_PUBLISH', pageId: state.tab, expectedRevision: rev }, 'Página publicada com segurança.');
    } else if (action === 'unpublish') {
      await runCommand({ action: 'PAGE_UNPUBLISH', pageId: state.tab, expectedRevision: rev }, 'Página despublicada. O rascunho e o histórico foram preservados.');
    }
    return;
  }

  if (state.tab === 'timeline') {
    if (action === 'timeline-new') {
      if (!confirmDiscard()) return;
      state.selectedTimelineRevision = 0;
      state.timelineDraft = {
        id: null,
        year: new Date().getFullYear(),
        date: '',
        title: '',
        description: '',
        imageUrl: '',
        imageMediaId: '',
        imageAlt: '',
        order: state.timelineItems.length + 1
      };
      state.dirty = true;
      state.previewHtml = '';
      render();
      return;
    }
    if (action === 'timeline-edit') {
      if (!confirmDiscard()) return;
      const item = state.timelineItems.find(i => i.id === el.dataset.id);
      if (item) {
        selectTimelineRecord(item);
        render();
      }
      return;
    }
    if (action === 'timeline-up' || action === 'timeline-down') {
      const idx = Number(el.dataset.index);
      const target = idx + (action === 'timeline-up' ? -1 : 1);
      if (target >= 0 && target < state.timelineItems.length) {
        const [moved] = state.timelineItems.splice(idx, 1);
        state.timelineItems.splice(target, 0, moved!);
        state.orderDirty = true;
        render();
      }
      return;
    }
    if (action === 'timeline-reorder') {
      await runCommand({
        action: 'TIMELINE_REORDER',
        expectedIndexRevision: state.view?.timeline.revision ?? 0,
        items: state.timelineItems.map(i => ({ id: i.id, expectedRevision: i.revision }))
      }, 'Ordem da linha do tempo atualizada.');
      return;
    }
    if (!state.timelineDraft) return;
    if (action === 'save') {
      await runCommand({
        action: 'TIMELINE_SAVE_DRAFT',
        itemId: state.timelineDraft.id,
        expectedRevision: state.timelineDraft.id ? state.selectedTimelineRevision : 0,
        expectedIndexRevision: state.view?.timeline.revision ?? 0,
        content: {
          year: Number(state.timelineDraft.year),
          date: state.timelineDraft.date.trim(),
          title: state.timelineDraft.title.trim(),
          description: state.timelineDraft.description.trim(),
          imageUrl: state.timelineDraft.imageMediaId.trim() ? '' : state.timelineDraft.imageUrl.trim(),
          imageMediaId: state.timelineDraft.imageMediaId.trim(),
          imageAlt: state.timelineDraft.imageAlt.trim(),
          order: Number(state.timelineDraft.order)
        }
      }, 'Rascunho do marco salvo.');
    } else if (action === 'publish' && state.timelineDraft.id) {
      await runCommand({
        action: 'TIMELINE_PUBLISH',
        itemId: state.timelineDraft.id,
        expectedRevision: state.selectedTimelineRevision
      }, 'Marco histórico publicado.');
    } else if (action === 'unpublish' && state.timelineDraft.id) {
      await runCommand({
        action: 'TIMELINE_UNPUBLISH',
        itemId: state.timelineDraft.id,
        expectedRevision: state.selectedTimelineRevision
      }, 'Marco histórico despublicado.');
    }
  }
}

let viewIdentity: string | undefined;
let viewExpiry: number | undefined;
let viewRenewal: number | undefined;

function discardPrivateView(preserveTab = false): void {
  const keptTab = preserveTab ? state.tab : 'home';
  state.generation++;
  activeUploadController?.abort();
  activeUploadController = null;
  pendingMasterBytes = null;
  pendingThumbLoads.clear();
  pendingMasterLoads.clear();
  viewIdentity = undefined;
  if (viewExpiry !== undefined) window.clearTimeout(viewExpiry);
  if (viewRenewal !== undefined) window.clearTimeout(viewRenewal);
  persistentPicker?.remove();
  persistentPicker = null;
  closeLibraryDialog();
  resetEditorialStateForTest();
  if (preserveTab) state.tab = keptTab;
  root()?.replaceChildren();
}

// Renew the proof while typing. Keep the revision the user actually edited for CAS.
function scheduleViewExpiry(view: EditorialAdminView): void {
  if (viewExpiry !== undefined) window.clearTimeout(viewExpiry);
  if (viewRenewal !== undefined) window.clearTimeout(viewRenewal);
  const remaining = view.validUntil - Date.now();
  viewExpiry = window.setTimeout(() => { discardPrivateView(active()); if (active()) void load(); }, remaining);
  if (remaining <= 5000) return;
  viewRenewal = window.setTimeout(async () => {
    try {
      const result = await (window as Host).PortalGeapaApi?.apiGet('/admin/conteudo-publico', {});
      if (state.view !== view) return;
      const fresh = result?.data;
      if (!result?.ok || !fresh || getAccessStatus() !== 'ALLOWED' || fresh.validUntil <= Date.now()) {
        discardPrivateView(active()); render(); return;
      }
      const prevPages = Array.isArray(view.assignedPageIds) ? view.assignedPageIds.join(',') : '';
      const nextPages = Array.isArray(fresh.assignedPageIds) ? fresh.assignedPageIds.join(',') : '';
      if (fresh.canManagePages !== view.canManagePages || fresh.canManageTimeline !== view.canManageTimeline || prevPages !== nextPages) {
        discardPrivateView(true); acceptView(fresh); render(); return;
      }
      view.validUntil = fresh.validUntil;
      scheduleViewExpiry(view);
    } catch { /* The existing expiry still clears private state. */ }
  }, remaining - 4000);
}

function acceptView(view: EditorialAdminView): void {
  if (!(view.validUntil > Date.now()) || getAccessStatus() !== 'ALLOWED') {
    discardPrivateView();
    render();
    return;
  }
  if (viewExpiry !== undefined) window.clearTimeout(viewExpiry);
  state.view = view;
  viewIdentity = (window as Host).PortalDevContext?.identityScope;
  state.tab = resolveAuthorizedTab(view, state.tab);
  state.pendingRecovery = loadPendingMedia();
  syncDraftFromView(state.tab);
  scheduleViewExpiry(view);
}

export function resetEditorialStateForTest(): void {
  activeUploadController?.abort();
  activeUploadController = null;
  pendingMasterBytes = null;
  pendingThumbLoads.clear();
  pendingMasterLoads.clear();
  state.tab = 'home';
  state.view = null;
  state.pageDraft = null;
  state.timelineItems = [];
  state.timelineDraft = null;
  state.selectedTimelineRevision = 0;
  state.dirty = false;
  state.orderDirty = false;
  state.busy = false;
  state.loading = false;
  state.needsRecovery = false;
  state.message = '';
  state.previewHtml = '';
  state.previewTitle = '';
  state.cropModes = {};
  state.mediaRefs = {};
  state.mediaThumbs.clear();
  state.mediaMasters.clear();
  clearAllSlotPreviews();
  state.slotErrors = {};
  state.slotNotices = {};
  state.uploadProgress = null;
  state.pendingRecovery = null;
  state.library = emptyLibraryState();
}

export function setEditorialViewForTest(view: EditorialAdminView): void {
  state.view = view;
  syncDraftFromView(state.tab);
}

export function acceptEditorialViewForTest(view: EditorialAdminView): void {
  acceptView(view);
}

export function setEditorialTabForTest(tab: EditorTab): void {
  state.tab = tab;
  syncDraftFromView(tab);
}

export function selectTimelineForTest(itemId: string): void {
  const item = state.timelineItems.find(i => i.id === itemId);
  if (item) selectTimelineRecord(item);
}

export function getEditorialDraftSnapshotForTest(): {
  tab: EditorTab;
  pageDraft: EditablePageDraft | null;
  timelineDraft: EditableTimelineDraft | null;
  pendingRecovery: PendingMediaSession | null;
  message: string;
  messageKind: 'status' | 'alert';
  manifestationBlocked: boolean;
} {
  return {
    tab: state.tab,
    pageDraft: state.pageDraft ? clone(state.pageDraft) : null,
    timelineDraft: state.timelineDraft ? clone(state.timelineDraft) : null,
    pendingRecovery: state.pendingRecovery ? clone(state.pendingRecovery) : null,
    message: state.message,
    messageKind: state.messageKind,
    manifestationBlocked: state.manifestationBlocked
  };
}

export function setEditorialProcessorForTest(loader: (() => Promise<ImageProcessorModule>) | null): void {
  processorLoader = loader;
}

export async function runEditorialUploadForTest(slotKey: string, file: File): Promise<void> {
  await uploadEditorialSlotFile(slotKey, file);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (window as Host).PortalPublicAdmin = Object.freeze({
    isEnabled: () => true,
    getAccessStatus,
    renderAccessGate
  });

  document.addEventListener('portal:navigationchange', () => {
    if (!active()) {
      discardPrivateView(false);
      return;
    }
    const currentIdentity = (window as Host).PortalDevContext?.identityScope;
    if (viewIdentity !== undefined && viewIdentity !== currentIdentity) {
      discardPrivateView(false);
    }
    if (!state.view && !state.loading) void load();
  });

  document.addEventListener('portal:act-context-ready', () => {
    const currentIdentity = (window as Host).PortalDevContext?.identityScope;
    if (viewIdentity !== undefined && viewIdentity !== currentIdentity) discardPrivateView(false);
    if (getAccessStatus() !== 'ALLOWED') { discardPrivateView(false); render(); return; }
    if (active() && !state.view && !state.loading) void load();
  });

  document.addEventListener('portal:act-session-cleared', () => discardPrivateView(false));
  document.addEventListener('portal:act-session-suspended', (e: Event) => {
    const detail = (e as CustomEvent<{ transient?: boolean }>).detail;
    const currentIdentity = (window as Host).PortalDevContext?.identityScope;
    if (detail?.transient === true && active() && getAccessStatus() !== 'SIGNED_OUT' && (viewIdentity === undefined || viewIdentity === currentIdentity)) {
      return;
    }
    discardPrivateView(active() && getAccessStatus() !== 'SIGNED_OUT');
  });

  document.addEventListener('input', e => {
    if (e.target instanceof Element && (root()?.contains(e.target) || libraryModal()?.contains(e.target))) handleFieldChange(e.target);
  });

  document.addEventListener('change', e => {
    if (e.target instanceof Element && (root()?.contains(e.target) || libraryModal()?.contains(e.target))) handleFieldChange(e.target);
  });

  document.addEventListener('dragover', e => {
    if (!active() || !(e.target instanceof Element)) return;
    const zone = e.target.closest<HTMLElement>('[data-media-dropzone]');
    if (zone && root()?.contains(zone)) {
      e.preventDefault();
      zone.classList.add('is-dragover');
    }
  });

  document.addEventListener('dragleave', e => {
    if (!active() || !(e.target instanceof Element)) return;
    const zone = e.target.closest<HTMLElement>('[data-media-dropzone]');
    if (zone && root()?.contains(zone)) zone.classList.remove('is-dragover');
  });

  document.addEventListener('drop', e => {
    if (!active() || !(e.target instanceof Element)) return;
    const zone = e.target.closest<HTMLElement>('[data-media-dropzone]');
    if (zone && root()?.contains(zone)) {
      e.preventDefault();
      zone.classList.remove('is-dragover');
      const slotKey = zone.dataset.mediaDropzone || '';
      const file = (e as DragEvent).dataTransfer?.files?.[0];
      if (slotKey && file) void uploadEditorialSlotFile(slotKey, file);
    }
  });

  document.addEventListener('submit', e => {
    if (e.target instanceof HTMLFormElement && e.target.id === 'public-editor-form' && root()?.contains(e.target)) {
      e.preventDefault();
      void handleAction('save', e.target);
    }
  });

  document.addEventListener('click', e => {
    if (!active() || !(e.target instanceof Element)) return;
    const tabBtn = e.target.closest<HTMLElement>('[data-editor-tab]');
    if (tabBtn && root()?.contains(tabBtn)) {
      if (!state.busy && confirmDiscard()) {
        state.tab = tabBtn.dataset.editorTab as EditorTab;
        syncDraftFromView(state.tab);
        render();
      }
      return;
    }
    const actionBtn = e.target.closest<HTMLElement>('[data-editor-action]');
    if (actionBtn && (root()?.contains(actionBtn) || libraryModal()?.contains(actionBtn)) && !actionBtn.hasAttribute('disabled')) {
      const action = actionBtn.dataset.editorAction || '';
      if (action === 'save') return; // handled by form submit or explicit button
      void handleAction(action, actionBtn);
    }
  });

  window.addEventListener('beforeunload', e => {
    if ((state.dirty || state.orderDirty) && active()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  if (active()) void load();
  watchManifestationRestoration({
    container: root,
    isCurrent: () => active(),
    onRestore: () => {
      state.manifestationBlocked = false;
      if (active() && !state.loading && !state.busy && !state.dirty && !state.orderDirty) void load();
    }
  });
}
