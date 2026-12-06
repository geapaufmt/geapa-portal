import {esc} from './design-system.mjs';

export interface EditorialMediaSummary {
  id: string;
  revision: number;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  width: number;
  height: number;
  thumbMime: string;
  thumbSize: number;
  thumbSha256: string;
  altText: string;
  status: 'AVAILABLE' | 'IN_DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  draftTargetsCount: number;
  publishedTargetsCount: number;
  historyRefCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface EditorialMediaConfig {
  maxFileBytes: number;
  maxResolutionPx: number;
  webpQuality: number;
  libraryPageSize: number;
  hardMaxFileBytes: number;
  hardMaxResolutionPx: number;
  hardMaxPixels: number;
  hardMaxThumbBytes: number;
  hardMaxRawBytes: number;
}

export interface EditorialUploadProgress {
  slotKey: string;
  phase: 'PROCESSING' | 'PREPARING' | 'UPLOADING' | 'FINALIZING';
  percent: number;
  loaded: number;
  total: number;
  summary: string;
}

export type PendingMediaTarget =
  | {
      kind: 'page-section';
      pageId: 'home' | 'about';
      sectionId: string;
      contentRevision: number;
    }
  | {
      kind: 'timeline-item';
      timelineItemId: string | null;
      contentRevision: number;
    };

export interface PendingMediaSession {
  slotKey: string;
  target: PendingMediaTarget;
  outboxId: string;
  operationId: string;
  mediaId: string;
  name: string;
  size: number;
  width: number;
  height: number;
  altText: string;
  thumbBase64: string;
  createdAt: number;
}

export interface EditorialMediaLibraryState {
  open: boolean;
  targetSlot: string;
  loading: boolean;
  busyMediaId: string;
  query: string;
  statusFilter: 'ALL' | 'AVAILABLE' | 'IN_DRAFT' | 'PUBLISHED';
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  items: EditorialMediaSummary[];
  error: string;
}

export interface EditorialMediaFieldOptions {
  slotKey: string;
  fieldPrefix: string;
  urlAttr: 'data-field' | 'data-tfield';
  imageMediaId: string;
  imageUrl: string;
  imageAlt: string;
  cropMode: string;
  mediaInfo?: EditorialMediaSummary | undefined;
  previewSrc?: string | undefined;
  mediaConfig?: EditorialMediaConfig | undefined;
  uploadProgress?: EditorialUploadProgress | null | undefined;
  pendingRecovery?: PendingMediaSession | null | undefined;
  localPreviewSrc?: string | undefined;
  slotError?: string | undefined;
  slotNotice?: string | undefined;
  busy?: boolean | undefined;
}

const STATUS_LABELS: Record<string, string> = {
  PUBLISHED: 'Publicada',
  IN_DRAFT: 'Em rascunho',
  AVAILABLE: 'Disponível',
  ARCHIVED: 'Arquivada'
};

export function formatMediaSize(bytes: number): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(n / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

export function toDataImageUrl(mime: string, contentBase64: string): string {
  if (!['image/webp', 'image/png', 'image/jpeg'].includes(mime)) return '';
  if (typeof contentBase64 !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(contentBase64)) return '';
  return `data:${mime};base64,${contentBase64}`;
}

export function renderEditorialMediaField(opts: EditorialMediaFieldOptions): string {
  const {
    slotKey,
    fieldPrefix,
    urlAttr,
    imageMediaId,
    imageUrl,
    imageAlt,
    cropMode,
    mediaInfo,
    previewSrc,
    mediaConfig,
    uploadProgress,
    pendingRecovery,
    localPreviewSrc,
    slotError,
    slotNotice,
    busy
  } = opts;

  const isManaged = /^edm_[a-f0-9]{28}$/.test(imageMediaId || '');
  const hasExternalUrl = !isManaged && /^https:\/\/firebasestorage\.googleapis\.com(?::443)?(?:[/?#]|$)/i.test(imageUrl || '') && !/^https:\/\/[^/]*@/i.test(imageUrl || '');
  const safeLocalPreview = typeof localPreviewSrc === 'string' && /^data:image\/(?:webp|png|jpeg);base64,/.test(localPreviewSrc)
    ? localPreviewSrc
    : '';
  const activeUpload = uploadProgress && uploadProgress.slotKey === slotKey ? uploadProgress : null;
  const activeRecovery = pendingRecovery && pendingRecovery.slotKey === slotKey ? pendingRecovery : null;
  const maxKb = Math.round((mediaConfig?.maxFileBytes || 1536 * 1024) / 1024);
  const maxRes = mediaConfig?.maxResolutionPx || 1600;
  const altAttr = `${urlAttr}="${esc(fieldPrefix)}imageAlt"`;
  const urlFieldAttr = `${urlAttr}="${esc(fieldPrefix)}imageUrl"`;

  let previewBlock = '';
  if (isManaged || hasExternalUrl || safeLocalPreview) {
    const thumbImg = safeLocalPreview
      ? `<img src="${esc(safeLocalPreview)}" alt="${esc(imageAlt || 'Pré-visualização local imediata')}" loading="lazy" decoding="async">`
      : isManaged
        ? (previewSrc
            ? `<img src="${esc(previewSrc)}" alt="${esc(imageAlt || mediaInfo?.name || 'Pré-visualização editorial')}" loading="lazy" decoding="async">`
            : `<span class="media-preview-placeholder" data-media-pending-thumb="${esc(imageMediaId)}">Carregando miniatura segura…</span>`)
        : `<img src="${esc(imageUrl)}" alt="${esc(imageAlt || 'Imagem por link HTTPS')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;

    const badgeStatus = safeLocalPreview ? 'LOCAL_PREVIEW' : isManaged ? (mediaInfo?.status || 'AVAILABLE') : 'EXTERNAL';
    const badgeLabel = safeLocalPreview ? 'Enviando imagem…' : isManaged ? (STATUS_LABELS[badgeStatus] || 'Gerenciada no Portal') : 'Link HTTPS externo';
    const headline = safeLocalPreview ? 'Pré-visualização local selecionada' : isManaged ? (mediaInfo?.name || imageMediaId) : 'Imagem referenciada por endereço HTTPS';
    const details = safeLocalPreview
      ? 'Validando, otimizando e enviando imagem ao Core…'
      : isManaged && mediaInfo
        ? `${mediaInfo.width}×${mediaInfo.height} px · ${formatMediaSize(mediaInfo.size)} · WebP otimizado`
        : (isManaged ? 'Identificador editorial ativo no Core' : imageUrl);

    previewBlock =
      `<div class="media-preview-card">` +
      `<div class="media-preview-frame">${thumbImg}</div>` +
      `<div class="media-meta-list">` +
      `<div class="media-field-head"><strong>${esc(headline)}</strong><span class="media-badge" data-status="${esc(badgeStatus)}">${esc(badgeLabel)}</span></div>` +
      `<span>${esc(details)}</span>` +
      `<div class="editor-actions">` +
      `<button type="button" data-editor-action="media-pick-file" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Substituir imagem</button>` +
      `<button type="button" data-editor-action="media-open-library" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Trocar pela biblioteca</button>` +
      `<button type="button" data-editor-action="media-clear" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Remover imagem</button>` +
      `</div></div></div>`;
  }

  const recoveryHtml = activeRecovery
    ? `<div class="media-recovery-box" role="status">` +
      `<div><strong>Envio interrompido encontrado:</strong> ${esc(activeRecovery.name)} (${formatMediaSize(activeRecovery.size)})</div>` +
      `<div class="editor-actions">` +
      `<button type="button" data-editor-action="media-resume" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Retomar envio</button>` +
      `<button type="button" data-editor-action="media-discard-pending" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Descartar</button>` +
      `</div></div>`
    : '';

  const progressHtml = activeUpload
    ? `<div class="media-progress-box" role="status" aria-live="polite" data-media-progress-slot="${esc(slotKey)}">` +
      `<div class="media-field-head"><span data-media-progress-text>${esc(activeUpload.summary)}</span><strong><span data-media-progress-pct>${activeUpload.percent}</span>%</strong></div>` +
      `<progress data-media-progress-bar max="100" value="${activeUpload.percent}"></progress>` +
      `<div class="editor-actions"><button type="button" data-editor-action="media-cancel" data-media-slot="${esc(slotKey)}">Cancelar envio</button></div>` +
      `</div>`
    : '';

  return (
    `<div class="media-field" data-media-field="${esc(slotKey)}">` +
    `<div class="media-field-head">` +
    `<span class="media-field-title">Imagem da publicação</span>` +
    `<span class="geapa-record-subid">Otimização automática para WebP (até ${maxRes} px · ${maxKb} KB)</span>` +
    `</div>` +
    previewBlock +
    (slotError ? `<div class="media-slot-feedback is-error" role="alert" data-media-slot-error="${esc(slotKey)}">${esc(slotError)}</div>` : '') +
    (!slotError && slotNotice ? `<div class="media-slot-feedback is-status" role="status" data-media-slot-notice="${esc(slotKey)}">${esc(slotNotice)}</div>` : '') +
    recoveryHtml +
    progressHtml +
    `<div class="media-dropzone" data-media-dropzone="${esc(slotKey)}">` +
    `<p><strong>Arraste e solte uma imagem aqui</strong> ou selecione do seu dispositivo (JPG, PNG ou WebP).</p>` +
    `<div class="media-crop-row">` +
    `<label>Enquadramento` +
    `<select data-media-crop="${esc(slotKey)}" ${busy ? 'disabled' : ''}>` +
    `<option value="original"${cropMode === 'original' ? ' selected' : ''}>Original (sem corte)</option>` +
    `<option value="16:9"${cropMode === '16:9' ? ' selected' : ''}>Paisagem 16:9</option>` +
    `<option value="4:3"${cropMode === '4:3' ? ' selected' : ''}>Editorial 4:3</option>` +
    `<option value="1:1"${cropMode === '1:1' ? ' selected' : ''}>Quadrado 1:1</option>` +
    `</select></label>` +
    `</div>` +
    `<div class="media-dropzone-actions">` +
    `<button type="button" data-editor-action="media-pick-file" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>${isManaged || hasExternalUrl ? 'Enviar outra imagem' : 'Enviar nova imagem'}</button>` +
    `<button type="button" data-editor-action="media-open-library" data-media-slot="${esc(slotKey)}" ${busy ? 'disabled' : ''}>Escolher da biblioteca</button>` +
    `</div>` +
    `<input type="file" hidden accept="image/jpeg,image/png,image/webp" data-media-input="${esc(slotKey)}">` +
    `</div>` +
    `<label>Descrição alternativa (acessibilidade)` +
    `<input type="text" maxlength="300" placeholder="Descreva objetivamente o que aparece na imagem" ${altAttr} value="${esc(imageAlt || '')}" ${busy ? 'disabled' : ''}>` +
    `</label>` +
    `<p class="media-rights-note">Envie apenas imagens institucionais autorizadas pelo GEAPA. Metadados de câmera e localização (EXIF/GPS) são removidos automaticamente no navegador antes do envio.</p>` +
    `<details class="media-advanced-url"${hasExternalUrl || !!(imageUrl || '').trim() ? ' open' : ''}>` +
    `<summary>Usar link HTTPS externo (compatibilidade avançada)</summary>` +
    `<label>Link HTTPS da imagem<input type="url" maxlength="2000" placeholder="https://firebasestorage.googleapis.com/..." ${urlFieldAttr} value="${esc(imageUrl || '')}" ${busy ? 'disabled' : ''}></label>` +
    `</details>` +
    `</div>`
  );
}

export function renderEditorialMediaLibrary(
  lib: EditorialMediaLibraryState,
  thumbs: Map<string, string>,
  busy: boolean
): string {
  if (!lib.open) return '';

  const cards = lib.items.length
    ? lib.items.map(item => {
        const src = thumbs.get(item.id) || '';
        const canArchive = !busy && !lib.busyMediaId && item.status === 'AVAILABLE' &&
          item.draftTargetsCount === 0 && item.publishedTargetsCount === 0 && item.historyRefCount === 0;
        const badgeLabel = STATUS_LABELS[item.status] || item.status;
        return (
          `<article class="media-library-card" data-library-media="${esc(item.id)}">` +
          `<div class="media-library-card-thumb">` +
          (src
            ? `<img src="${esc(src)}" alt="${esc(item.altText || item.name)}" loading="lazy" decoding="async">`
            : `<span class="media-preview-placeholder" data-media-pending-thumb="${esc(item.id)}">Carregando…</span>`) +
          `</div>` +
          `<div class="media-library-card-meta">` +
          `<div class="media-field-head"><strong>${esc(item.name)}</strong><span class="media-badge" data-status="${esc(item.status)}">${esc(badgeLabel)}</span></div>` +
          `<span>${item.width}×${item.height} px · ${formatMediaSize(item.size)}</span>` +
          (item.altText ? `<span>Alt: ${esc(item.altText)}</span>` : '') +
          `</div>` +
          `<div class="editor-actions">` +
          `<button type="button" data-editor-action="media-library-select" data-media-id="${esc(item.id)}" ${busy || lib.loading ? 'disabled' : ''}>Selecionar</button>` +
          `<button type="button" data-editor-action="media-library-archive" data-media-id="${esc(item.id)}" data-media-revision="${item.revision}" ${canArchive ? '' : 'disabled'} title="${canArchive ? 'Arquivar imagem sem referências ativas ou históricas' : 'Em uso em rascunho, publicação ou histórico de versões'}">Arquivar</button>` +
          `</div>` +
          `</article>`
        );
      }).join('')
    : `<p role="status">${lib.loading ? 'Consultando biblioteca de imagens no Core…' : 'Nenhuma imagem encontrada nesta consulta.'}</p>`;

  return (
    `<section class="modal-panel media-library-panel" role="dialog" aria-modal="true" aria-labelledby="editorial-media-library-title" tabindex="-1">` +
    `<header class="modal-topbar media-library-head">` +
    `<div><h2 id="editorial-media-library-title">Biblioteca de Imagens Editoriais</h2>` +
    `<p>Mostrando ${lib.items.length} de ${lib.total} imagens · Página ${lib.page} de ${lib.pages} (${lib.pageSize} por página)</p></div>` +
    `<button type="button" data-admin-modal-close data-editor-action="media-library-close" ${busy ? 'disabled' : ''}>Fechar biblioteca</button>` +
    `</header>` +
    (lib.error ? `<p class="editor-message" role="alert">${esc(lib.error)}</p>` : '') +
    `<div class="media-library-filters">` +
    `<label>Buscar por nome, descrição ou código` +
    `<input type="search" maxlength="80" data-library-filter="query" placeholder="Ex.: congresso, capa, uf..." value="${esc(lib.query)}">` +
    `</label>` +
    `<label>Situação` +
    `<select data-library-filter="status">` +
    `<option value="ALL"${lib.statusFilter === 'ALL' ? ' selected' : ''}>Todas ativas</option>` +
    `<option value="PUBLISHED"${lib.statusFilter === 'PUBLISHED' ? ' selected' : ''}>Publicadas</option>` +
    `<option value="IN_DRAFT"${lib.statusFilter === 'IN_DRAFT' ? ' selected' : ''}>Em rascunho</option>` +
    `<option value="AVAILABLE"${lib.statusFilter === 'AVAILABLE' ? ' selected' : ''}>Disponíveis (sem uso)</option>` +
    `</select>` +
    `</label>` +
    `<div class="editor-actions">` +
    `<button type="button" data-editor-action="media-library-search" ${lib.loading ? 'disabled' : ''}>Filtrar</button>` +
    `</div>` +
    `</div>` +
    `<div class="media-library-grid">${cards}</div>` +
    `<footer class="media-library-pager">` +
    `<span class="geapa-record-subid">Imagens em rascunho, publicação ou histórico de versões não podem ser arquivadas para preservar auditoria.</span>` +
    `<div class="editor-actions">` +
    `<button type="button" data-editor-action="media-library-prev" ${lib.loading || lib.page <= 1 ? 'disabled' : ''}>Anterior</button>` +
    `<button type="button" data-editor-action="media-library-next" ${lib.loading || lib.page >= lib.pages ? 'disabled' : ''}>Próxima</button>` +
    `</div>` +
    `</footer>` +
    `</section>`
  );
}
