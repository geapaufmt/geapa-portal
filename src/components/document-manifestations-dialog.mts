import {
  esc,
  icon,
  callout,
  statusBadge,
  detailFacts,
  receiptBox,
  formatDatePtBr,
  openDetailDialog,
  closeDetailDialog,
  hasOpenDialog,
  type StatusTone
} from './design-system.mjs';
import { checkedBlob } from './institutional-document-files.mjs';

export interface ManifestationContentSection {
  id?: string;
  heading: string;
  body?: string;
  items?: string[];
  links?: Array<{ label: string; href: string }>;
}

export interface ManifestationStructuredContent {
  schemaVersion?: string;
  format?: string;
  preamble?: string;
  sections?: ManifestationContentSection[];
}

export interface ManifestationLatestRecord {
  id: string;
  decision: 'CONFIRM' | 'DECLINE' | 'REVOKE';
  meaning: string;
  at: number;
  versionId: string;
  versionNumber?: string | null;
  versionBindingKey: string;
}

export interface ManifestationDocView {
  instrumentId: string;
  versionId: string;
  versionLabel: string;
  versionNumber?: string | null;
  changeNature?: string | null;
  versionBindingKey: string;
  contentSha256?: string | null;
  officialPdfSha256?: string | null;
  officialFileId?: string | null;
  hasOfficialPdf?: boolean;
  publicSlug?: string | null;
  title: string;
  shortName?: string | null;
  description?: string;
  summary?: string;
  category: string;
  subtype?: string;
  accessLevel?: string;
  canonicalFormat?: string;
  structuredContent?: ManifestationStructuredContent | null;
  publicUrl?: string;
  effectiveFrom: string;
  mode: 'ACCEPTANCE' | 'ACKNOWLEDGMENT' | 'SPECIFIC_CONSENT';
  purposeId?: string | null;
  purposeSummary?: string;
  note?: string;
  blocking: boolean;
  status: 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'REVOKED';
  revocable: boolean;
  latestRecord?: ManifestationLatestRecord | null;
}

export interface ManifestationStatusResponse {
  schemaVersion: string;
  enabled: boolean;
  blockingEnforced: boolean;
  evaluatedAt?: number;
  pending: ManifestationDocView[];
  activeDocuments: ManifestationDocView[];
  restrictions: {
    active?: boolean;
    blocked: boolean;
    pendingBlockingCount?: number;
    blockingDocumentIds?: string[];
    message?: string | null;
  };
}

type HostApi = {
  apiGet?: (route: string, params?: Record<string, unknown>) => Promise<{ ok: boolean; data?: any; errorCode?: string; message?: string }>;
  apiPost?: (route: string, params?: { payload: string }) => Promise<{ ok: boolean; data?: Record<string, unknown>; errorCode?: string; message?: string }>;
};

export function modeBadgeMeta(mode: ManifestationDocView['mode']): { label: string; tone: StatusTone; lead: string } {
  if (mode === 'ACCEPTANCE') {
    return {
      label: 'Aceite de uso necessário',
      tone: 'pending',
      lead: 'Ao confirmar, você registra o aceite desta versão para utilização do Portal.'
    };
  }
  if (mode === 'ACKNOWLEDGMENT') {
    return {
      label: 'Ciência informativa',
      tone: 'info',
      lead: 'Registro de tomada de ciência informativa (não condiciona seu acesso ao Portal).'
    };
  }
  return {
    label: 'Consentimento específico (opcional)',
    tone: 'neutral',
    lead: 'Escolha livre e destacada para finalidade específica, revogável a qualquer tempo em Configurações → Documentos e autorizações.'
  };
}

function safeDocUrl(raw: string | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https:\/\/[^\s]+$/i.test(s) || /^#\/[A-Za-z0-9/_-]+$/.test(s) || /^\/documentos\/[A-Za-z0-9._-]+\.pdf$/i.test(s)) return s;
  return '';
}

export function renderDocumentBody(doc: ManifestationDocView): string {
  const sc = doc.structuredContent;
  const pdfHref = safeDocUrl(doc.publicUrl);
  const parts: string[] = [];
  if (doc.summary) {
    parts.push(`<p class="geapa-manifestation-summary"><strong>Síntese desta edição:</strong> ${esc(doc.summary)}</p>`);
  }
  if (sc?.preamble) {
    parts.push(`<p class="geapa-manifestation-preamble">${esc(sc.preamble)}</p>`);
  }
  if (Array.isArray(sc?.sections) && sc.sections.length) {
    parts.push(
      sc.sections
        .map(
          sec => `<div class="geapa-manifestation-section">
            <h4>${esc(sec.heading)}</h4>
            ${sec.body ? `<p>${esc(sec.body)}</p>` : ''}
            ${Array.isArray(sec.items) && sec.items.length ? `<ul>${sec.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>` : ''}
            ${Array.isArray(sec.links) && sec.links.length
              ? `<p class="geapa-manifestation-links">${sec.links
                  .map(l => {
                    const href = safeDocUrl(l.href);
                    return href
                      ? `<a href="${esc(href)}" ${href.startsWith('https://') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${esc(l.label)}</a>`
                      : `<span>${esc(l.label)}</span>`;
                  })
                  .join(' · ')}</p>`
              : ''}
          </div>`
        )
        .join('')
    );
  }
  if (pdfHref) {
    parts.push(
      `<p class="geapa-manifestation-links"><a class="secondary-button compact-button" href="${esc(pdfHref)}" target="_blank" rel="noopener noreferrer">${icon('externalLink', 14)} <span>Abrir versão oficial completa</span></a></p>`
    );
  }
  if (doc.hasOfficialPdf && doc.officialFileId) {
    parts.push(
      `<p class="geapa-manifestation-links"><button type="button" class="secondary-button compact-button" data-manifest-attachment-download="${esc(doc.instrumentId)}">${icon('fileCheck', 14)} <span>Baixar PDF oficial</span></button> <span class="geapa-detail-note" data-manifest-attachment-slot="${esc(doc.instrumentId)}" role="status"></span></p>`
    );
  }
  if (!parts.length) {
    parts.push('<p class="geapa-detail-note">Consulte o texto integral publicado na área documental do Portal.</p>');
  }
  return parts.join('');
}

export function buildPendingDialogHtml(
  status: ManifestationStatusResponse,
  feedbackHtml = '',
  conflictNotice = ''
): string {
  const pending = status.pending || [];
  const blocking = Boolean(status.restrictions?.blocked);
  const banner = conflictNotice
    ? callout({ tone: 'ineligible', title: 'Versão atualizada durante a leitura', message: conflictNotice, role: 'alert' })
    : blocking
      ? callout({
          tone: 'pending',
          title: 'Confirmação necessária dos Termos de Uso',
          message:
            status.restrictions?.message ||
            'O aceite dos Termos de Uso vigentes é necessário para liberar os módulos administrativos e operacionais gerais. Meu perfil, correções, frequência, justificativas e envio de apresentações continuam disponíveis.',
          role: 'status'
        })
      : callout({
          tone: 'info',
          title: 'Documentos institucionais pendentes de leitura',
          message: 'Cada documento exige leitura e marcação explícita e separada antes da confirmação. Nenhuma opção vem pré-selecionada.',
          role: 'note'
        });

  const cardsHtml = pending
    .map(doc => {
      const meta = modeBadgeMeta(doc.mode);
      const verLabel = doc.versionNumber ? `v${doc.versionNumber}` : doc.versionLabel;
      const choiceHtml =
        doc.mode === 'SPECIFIC_CONSENT'
          ? `<div class="geapa-manifestation-choices" data-manifest-choice-group="${esc(doc.instrumentId)}">
              <div class="geapa-manifestation-purpose">
                <strong>Finalidade específica:</strong> ${esc(doc.purposeSummary || 'Tratamento facultativo especificado nesta versão.')}
              </div>
              <label class="geapa-checkbox-row">
                <input type="checkbox" data-manifest-decision="CONFIRM" data-instrument-id="${esc(doc.instrumentId)}">
                <span>Autorizo esta finalidade específica na versão ${esc(verLabel)}.</span>
              </label>
              <label class="geapa-checkbox-row">
                <input type="checkbox" data-manifest-decision="DECLINE" data-instrument-id="${esc(doc.instrumentId)}">
                <span>Não autorizo (registrar recusa deste consentimento opcional).</span>
              </label>
            </div>`
          : `<div class="geapa-manifestation-choices" data-manifest-choice-group="${esc(doc.instrumentId)}">
              <label class="geapa-checkbox-row">
                <input type="checkbox" data-manifest-decision="CONFIRM" data-instrument-id="${esc(doc.instrumentId)}">
                <span>${doc.mode === 'ACCEPTANCE'
                  ? `Li a íntegra de ${esc(doc.title)} (${esc(verLabel)}) e concordo com os Termos de Uso.`
                  : `Declaro ciência informativa sobre a versão ${esc(verLabel)} de ${esc(doc.title)}.`}</span>
              </label>
            </div>`;

      return `<article class="geapa-manifestation-card" data-manifest-card="${esc(doc.instrumentId)}">
        <header class="geapa-manifestation-card-head">
          <div>
            <h3>${esc(doc.title)}</h3>
            <p class="geapa-detail-note">${esc(meta.lead)}</p>
          </div>
          <div class="geapa-manifestation-badges">
            ${statusBadge(meta.label, meta.tone)}
            ${doc.blocking ? statusBadge('Requer aceite', 'ineligible') : ''}
          </div>
        </header>
        ${detailFacts([
          ['Versão vigente', verLabel],
          ['Início da vigência', formatDatePtBr(doc.effectiveFrom) || doc.effectiveFrom],
          ...(doc.note ? [['Observação', doc.note] as const] : [])
        ])}
        <details class="geapa-manifestation-reader" ${pending.length === 1 ? 'open' : ''}>
          <summary>${icon('book', 15)} <span>Ler íntegra do documento (${esc(verLabel)})</span></summary>
          <div class="geapa-manifestation-reader-body">
            ${renderDocumentBody(doc)}
          </div>
        </details>
        ${choiceHtml}
      </article>`;
    })
    .join('');

  return `<section class="modal-panel geapa-manifestation-modal" role="dialog" aria-modal="true" aria-labelledby="geapa-manifestation-title">
    <header class="modal-topbar">
      <h2 id="geapa-manifestation-title">${icon('fileCheck', 20)} <span>Manifestações institucionais (${pending.length})</span></h2>
      <button type="button" data-admin-modal-close aria-label="Decidir depois">×</button>
    </header>
    ${banner}
    <div class="geapa-manifestation-list">
      ${cardsHtml}
    </div>
    <div class="geapa-manifestation-feedback" data-manifest-feedback role="status" aria-live="polite">${feedbackHtml}</div>
    <footer class="geapa-manifestation-footer">
      <button type="button" class="secondary-button" data-manifest-defer>${blocking ? 'Agora não (manter restrições)' : 'Decidir depois'}</button>
      <button type="button" class="primary-button" data-manifest-submit>Confirmar seleções</button>
    </footer>
  </section>`;
}

export function collectSelectedItems(
  modal: HTMLElement,
  pending: readonly ManifestationDocView[]
): Array<{
  instrumentId: string;
  versionId: string;
  versionBindingKey: string;
  decision: 'CONFIRM' | 'DECLINE';
  purposeId?: string;
}> {
  const docMap = new Map(pending.map(d => [d.instrumentId, d]));
  const items: Array<{
    instrumentId: string;
    versionId: string;
    versionBindingKey: string;
    decision: 'CONFIRM' | 'DECLINE';
    purposeId?: string;
  }> = [];

  for (const box of modal.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-manifest-decision]:checked')) {
    const id = box.dataset.instrumentId || '';
    const decision = box.dataset.manifestDecision === 'DECLINE' ? 'DECLINE' : 'CONFIRM';
    const doc = docMap.get(id);
    if (!doc) continue;
    items.push({
      instrumentId: doc.instrumentId,
      versionId: doc.versionId,
      versionBindingKey: doc.versionBindingKey,
      decision,
      ...(doc.mode === 'SPECIFIC_CONSENT' && doc.purposeId ? { purposeId: doc.purposeId } : {})
    });
  }
  return items;
}

export function createDocumentManifestationController({
  apiGet,
  apiPost,
  getScopeKey = () => String((globalThis as { PortalDevContext?: { identityScope?: string } }).PortalDevContext?.identityScope || '')
}: {
  apiGet: NonNullable<HostApi['apiGet']>;
  apiPost: NonNullable<HostApi['apiPost']>;
  getScopeKey?: () => string;
}) {
  let activeDialog: HTMLElement | undefined;
  let lastStatus: ManifestationStatusResponse | null = null;
  let deferredKey = '';
  let displayedKey = '';
  let inFlightOperation: { sig: string; operationId: string } | null = null;
  let loading = false;

  let pendingUnblockEmit = false;

  const pendingSignature = (st: ManifestationStatusResponse): string =>
    getScopeKey() + '|' + (st.pending || []).map(d => `${d.instrumentId}:${d.versionBindingKey}`).join(',');

  function finalizeClosedModal() {
    displayedKey = '';
    if (pendingUnblockEmit) {
      pendingUnblockEmit = false;
      document.dispatchEvent(new CustomEvent('portal:document-manifestations-updated', {
        detail: { status: lastStatus, blocked: false }
      }));
    }
    document.dispatchEvent(new CustomEvent('portal:document-manifestations-dialog-closed', {
      detail: { status: lastStatus }
    }));
  }

  function closeModal() {
    if (activeDialog) {
      const target = activeDialog;
      activeDialog = undefined;
      closeDetailDialog(target, true);
      target.remove();
    }
    finalizeClosedModal();
  }

  function deferCurrent(st: ManifestationStatusResponse) {
    deferredKey = pendingSignature(st);
    closeModal();
  }

  function renderIntoDialog(
    st: ManifestationStatusResponse,
    opts: { feedbackHtml?: string; conflictNotice?: string } = {}
  ) {
    lastStatus = st;
    if (!st.enabled || !st.pending?.length) {
      closeModal();
      return;
    }
    if (!activeDialog && hasOpenDialog()) return;

    const html = buildPendingDialogHtml(st, opts.feedbackHtml || '', opts.conflictNotice || '');
    displayedKey = pendingSignature(st);
    if (activeDialog) {
      const existingPanel = activeDialog.querySelector<HTMLElement>('.modal-panel, .modal-card');
      const template = document.createElement('div');
      template.innerHTML = html;
      const nextPanel = template.firstElementChild as HTMLElement | null;
      if (existingPanel && nextPanel) {
        existingPanel.innerHTML = nextPanel.innerHTML;
        existingPanel.className = nextPanel.className;
        for (const attr of [...existingPanel.attributes]) {
          if (attr.name !== 'class' && !nextPanel.hasAttribute(attr.name)) {
            existingPanel.removeAttribute(attr.name);
          }
        }
        for (const attr of [...nextPanel.attributes]) {
          if (attr.name !== 'class') existingPanel.setAttribute(attr.name, attr.value);
        }
        const nextFocus =
          existingPanel.querySelector<HTMLElement>('[data-admin-modal-close]') ||
          existingPanel.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
        nextFocus?.focus();
      } else {
        activeDialog.innerHTML = html;
      }
      return;
    }
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.dataset.manifestationDialog = '';
    backdrop.hidden = true;
    backdrop.innerHTML = html;
    document.body.append(backdrop);
    activeDialog = backdrop;
    openDetailDialog(backdrop, () => {
      if (activeDialog === backdrop) activeDialog = undefined;
      backdrop.remove();
      if (lastStatus?.enabled && lastStatus.pending.length > 0) {
        deferredKey = pendingSignature(lastStatus);
      }
      finalizeClosedModal();
    });
    bindModal(backdrop, st);
  }

  function bindModal(modal: HTMLElement, _st: ManifestationStatusResponse) {
    modal.addEventListener('change', ev => {
      const t = ev.target;
      if (!(t instanceof HTMLInputElement) || !t.matches('[data-manifest-decision]')) return;
      const instId = t.dataset.instrumentId;
      if (!instId || !t.checked) return;
      // Keep CONFIRM and DECLINE on the same consent item mutually exclusive without pre-checking either.
      modal.querySelectorAll<HTMLInputElement>(`input[data-manifest-decision][data-instrument-id="${instId}"]`).forEach(other => {
        if (other !== t) other.checked = false;
      });
    });

    modal.addEventListener('click', async ev => {
      const targetEl = ev.target instanceof Element ? ev.target : null;
      if (!targetEl || !lastStatus) return;
      const dlBtn = targetEl.closest<HTMLButtonElement>('[data-manifest-attachment-download]');
      if (dlBtn) {
        const instId = dlBtn.dataset.manifestAttachmentDownload || '';
        const doc = lastStatus.pending.find(d => d.instrumentId === instId);
        const slot = ([...modal.querySelectorAll<HTMLElement>('[data-manifest-attachment-slot]')].find(el => el.dataset.manifestAttachmentSlot === instId)) || null;
        if (!doc || !doc.versionId || !doc.officialFileId || !apiGet) return;
        dlBtn.disabled = true;
        if (slot) slot.textContent = 'Conferindo e preparando PDF…';
        try {
          const res = await apiGet('/documentos/manifestacoes/arquivo', {
            instrumentId: doc.instrumentId,
            versionId: doc.versionId,
            fileId: doc.officialFileId
          });
          if (!res?.ok || !res.data) {
            if (slot) slot.textContent = res?.message || 'Não foi possível obter o PDF oficial.';
            return;
          }
          const d = res.data as { name: string; mime: string; size: number; sha256: string; contentBase64: string };
          const blob = await checkedBlob(d);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = d.name || `${doc.instrumentId}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          if (slot) slot.textContent = `Download preparado: ${d.name}`;
        } catch (err) {
          if (slot) slot.textContent = (err as Error)?.message || 'Falha ao validar o PDF oficial.';
        } finally {
          dlBtn.disabled = false;
        }
        return;
      }
      if (targetEl.closest('[data-manifest-defer]')) {
        deferCurrent(lastStatus);
        return;
      }
      if (!targetEl.closest('[data-manifest-submit]')) return;

      const fb = modal.querySelector<HTMLElement>('[data-manifest-feedback]');
      const submitBtn = modal.querySelector<HTMLButtonElement>('[data-manifest-submit]');
      const deferBtn = modal.querySelector<HTMLButtonElement>('[data-manifest-defer]');
      const items = collectSelectedItems(modal, lastStatus.pending);
      if (!items.length) {
        if (fb) {
          fb.innerHTML = callout({
            tone: 'ineligible',
            message: 'Selecione ao menos uma manifestação antes de confirmar, ou clique em Decidir depois.',
            role: 'status'
          });
        }
        return;
      }
      const sig = getScopeKey() + '|' + JSON.stringify(items);
      if (!inFlightOperation || inFlightOperation.sig !== sig) {
        inFlightOperation = { sig, operationId: crypto.randomUUID().replaceAll('-', '') };
      }
      if (submitBtn) submitBtn.disabled = true;
      if (deferBtn) deferBtn.disabled = true;
      modal.setAttribute('aria-busy', 'true');
      if (fb) fb.textContent = 'Registrando manifestação selecionada…';

      try {
        const res = await apiPost('/documentos/manifestacoes/registrar', {
          payload: JSON.stringify({ operationId: inFlightOperation.operationId, items })
        });
        if (!res?.ok) {
          if (res?.errorCode === 'MANIFESTATION_VERSION_CONFLICT') {
            inFlightOperation = null;
            const fresh = await refreshStatus({ forceOpen: true, conflictNotice: 'Uma nova versão material entrou em vigor enquanto você lia. Revise o conteúdo atualizado antes de confirmar.' });
            if (!fresh) closeModal();
            return;
          }
          if (fb) {
            fb.innerHTML = callout({
              tone: 'unavailable',
              message: res?.message || 'Não foi possível registrar suas manifestações. Tente novamente.'
            });
          }
          return;
        }
        inFlightOperation = null;
        deferredKey = '';
        const data = (res.data || {}) as { status?: ManifestationStatusResponse; operationId?: string; recorded?: Array<unknown> };
        const nextStatus = data.status || null;
        if (nextStatus) lastStatus = nextStatus;
        const nextBlocked = Boolean(nextStatus?.restrictions?.blocked);
        if (nextStatus && nextStatus.enabled && nextStatus.pending.length > 0) {
          pendingUnblockEmit = !nextBlocked;
          const receipt = receiptBox({
            title: 'Manifestação registrada',
            items: [
              ['Registros confirmados', String(Array.isArray(data.recorded) ? data.recorded.length : items.length)],
              ['Recibo operacional', String(data.operationId || '')]
            ]
          });
          renderIntoDialog(nextStatus, { feedbackHtml: receipt });
          if (nextBlocked) {
            document.dispatchEvent(new CustomEvent('portal:document-manifestations-updated', {
              detail: { ...data, blocked: true }
            }));
          }
        } else {
          pendingUnblockEmit = false;
          closeModal();
          document.dispatchEvent(new CustomEvent('portal:document-manifestations-updated', {
            detail: { ...data, blocked: nextBlocked }
          }));
        }
      } finally {
        modal.removeAttribute('aria-busy');
        if (submitBtn) submitBtn.disabled = false;
        if (deferBtn) deferBtn.disabled = false;
      }
    });
  }

  async function refreshStatus({
    forceOpen = false,
    conflictNotice = ''
  }: { forceOpen?: boolean; conflictNotice?: string } = {}): Promise<ManifestationStatusResponse | null> {
    if (loading && !forceOpen) return lastStatus;
    loading = true;
    try {
      const wasBlocked = Boolean(lastStatus?.restrictions?.blocked);
      const res = await apiGet('/documentos/manifestacoes/status', {});
      if (!res?.ok || !res.data) return null;
      lastStatus = res.data;
      if (!res.data.enabled || !res.data.pending?.length) {
        closeModal();
        if (wasBlocked && !res.data.restrictions?.blocked) {
          document.dispatchEvent(new CustomEvent('portal:document-manifestations-updated', {
            detail: { status: res.data, blocked: false }
          }));
        }
        return res.data;
      }
      const sig = pendingSignature(res.data);
      const alreadyShowingSame = Boolean(activeDialog?.isConnected && displayedKey === sig);
      if (alreadyShowingSame && !conflictNotice) {
        return res.data;
      }
      if (forceOpen || deferredKey !== sig) {
        renderIntoDialog(res.data, { conflictNotice });
      }
      return res.data;
    } catch {
      return null;
    } finally {
      loading = false;
    }
  }

  function clearSessionState() {
    deferredKey = '';
    inFlightOperation = null;
    lastStatus = null;
    closeModal();
  }

  return {
    refreshStatus,
    clearSessionState,
    closeModal,
    isBlocked: () => Boolean(lastStatus?.restrictions?.blocked)
  };
}

export function isManifestationBlockedResult(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as { code?: unknown; errorCode?: unknown; reasonCode?: unknown };
  return v.code === 'DOCUMENT_MANIFESTATION_REQUIRED' ||
    v.errorCode === 'DOCUMENT_MANIFESTATION_REQUIRED' ||
    v.reasonCode === 'DOCUMENT_MANIFESTATION_REQUIRED';
}

export function renderManifestationRestrictionNotice(
  opts: { title?: string; message?: string; actionLabel?: string } = {}
): string {
  return `<div data-manifestation-blocked-notice="true">${callout({
    tone: 'pending',
    title: opts.title || 'Aceite pendente dos Termos de Uso',
    message:
      opts.message ||
      'Esta área operacional aguarda seu aceite da versão vigente dos Termos de Uso. Seus dados pessoais, correções, frequência, justificativas e envios de apresentação permanecem liberados.',
    actionHtml: `<button type="button" class="primary-button compact-button" data-open-pending-manifestations>${esc(opts.actionLabel || 'Revisar e aceitar Termos')}</button>`,
    role: 'status'
  })}</div>`;
}

export function bindManifestationRestrictionActions(root: ParentNode | null | undefined): void {
  if (!root || typeof document === 'undefined') return;
  root.querySelectorAll<HTMLElement>('[data-open-pending-manifestations]').forEach(btn => {
    if (btn.dataset.manifestOpenBound === '1') return;
    btn.dataset.manifestOpenBound = '1';
    btn.addEventListener('click', () => {
      const host = globalThis as unknown as {
        PortalDocumentManifestations?: { openPending?: (force?: boolean) => Promise<unknown> };
      };
      void host.PortalDocumentManifestations?.openPending?.(true);
    });
  });
}

export function watchManifestationRestoration({
  container,
  isCurrent,
  onRestore
}: {
  container: HTMLElement | (() => HTMLElement | null);
  isCurrent: () => boolean;
  onRestore: () => void;
}): () => void {
  if (typeof document === 'undefined') return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ blocked?: boolean; status?: ManifestationStatusResponse }>).detail;
    if (detail?.blocked === true || detail?.status?.restrictions?.blocked === true) return;
    if (!isCurrent() || hasOpenDialog()) return;
    const el = typeof container === 'function' ? container() : container;
    if (!el || !el.querySelector('[data-manifestation-blocked-notice]')) return;
    if (el.matches('[data-dirty="true"], [data-geapa-dirty="true"]') || el.querySelector('[data-dirty="true"], [data-geapa-dirty="true"]') || document.querySelector('[data-geapa-protect-draft][data-geapa-dirty="true"]')) return;
    onRestore();
  };
  document.addEventListener('portal:document-manifestations-updated', handler);
  return () => document.removeEventListener('portal:document-manifestations-updated', handler);
}

export function installDocumentManifestationsRuntime(): void {
  if (typeof document === 'undefined') return;
  const host = globalThis as unknown as {
    PortalGeapaApi?: HostApi;
    PortalDocumentManifestations?: {
      openPending: (force?: boolean) => Promise<ManifestationStatusResponse | null>;
      refreshStatus: (opts?: { forceOpen?: boolean }) => Promise<ManifestationStatusResponse | null>;
      isBlocked: () => boolean;
      isManifestationBlockedResult: (value: unknown) => boolean;
      renderRestrictionNotice: typeof renderManifestationRestrictionNotice;
      bindRestrictionActions: typeof bindManifestationRestrictionActions;
      watchRestoration: typeof watchManifestationRestoration;
      mountMemberManifestations?: unknown;
    };
  };
  if (host.PortalDocumentManifestations?.openPending) return;

  let controller: ReturnType<typeof createDocumentManifestationController> | null = null;
  const ensure = () => {
    if (controller) return controller;
    if (!host.PortalGeapaApi?.apiGet || !host.PortalGeapaApi?.apiPost) return null;
    controller = createDocumentManifestationController({
      apiGet: (route, params) => host.PortalGeapaApi!.apiGet!(route, params),
      apiPost: (route, params) => host.PortalGeapaApi!.apiPost!(route, params)
    });
    return controller;
  };

  host.PortalDocumentManifestations = {
    ...(host.PortalDocumentManifestations || {}),
    openPending: (force = true) => ensure()?.refreshStatus({ forceOpen: force }) || Promise.resolve(null),
    refreshStatus: opts => ensure()?.refreshStatus(opts) || Promise.resolve(null),
    isBlocked: () => controller?.isBlocked() === true,
    isManifestationBlockedResult,
    renderRestrictionNotice: renderManifestationRestrictionNotice,
    bindRestrictionActions: bindManifestationRestrictionActions,
    watchRestoration: watchManifestationRestoration
  };

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-open-pending-manifestations]') : null;
    if (!target) return;
    event.preventDefault();
    const hostModal = target.closest<HTMLElement>('.modal-backdrop');
    if (hostModal) {
      const hasDirtyDraft = hostModal.matches('[data-dirty="true"], [data-geapa-dirty="true"]') ||
        Boolean(hostModal.querySelector('[data-dirty="true"], [data-geapa-dirty="true"]'));
      if (hasDirtyDraft) return;
      closeDetailDialog(hostModal, true);
    }
    void host.PortalDocumentManifestations?.openPending(true);
  });
  document.addEventListener('portal:act-context-ready', () => {
    void ensure()?.refreshStatus({ forceOpen: false });
  });
  document.addEventListener('portal:self-session-ready', () => {
    void ensure()?.refreshStatus({ forceOpen: false });
  });
  document.addEventListener('portal:document-manifestation-required', () => {
    void ensure()?.refreshStatus({ forceOpen: true });
  });
  document.addEventListener('portal:act-session-cleared', () => {
    controller?.clearSessionState();
  });
  document.addEventListener('portal:act-session-suspended', () => {
    controller?.closeModal();
  });
}

installDocumentManifestationsRuntime();
