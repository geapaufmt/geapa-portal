import {
  esc,
  icon,
  callout,
  statusBadge,
  confirmAdministrative,
  emptyState,
  detailFacts,
  techDetails,
  openDetailDialog,
  closeDetailDialog,
  formatDateTimePtBr,
  type StatusTone
} from './design-system.mjs';
import { checkedBlob } from './institutional-document-files.mjs';
import type { ManifestationDocView, ManifestationStructuredContent } from './document-manifestations-dialog.mjs';

const MEANING_LABELS: Record<string, string> = {
  TERMS_OF_USE_ACCEPTANCE: 'Aceite registrado dos Termos de Uso',
  PRIVACY_POLICY_ACKNOWLEDGMENT_NOT_CONSENT_OR_WAIVER: 'Ciência informativa registrada (não equivale a consentimento genérico)',
  SPECIFIC_CONSENT_GRANTED: 'Consentimento específico concedido para finalidade determinada',
  SPECIFIC_CONSENT_DECLINED: 'Consentimento específico não autorizado (recusa registrada)',
  SPECIFIC_CONSENT_REVOKED: 'Consentimento específico revogado pelo titular',
  MANIFESTATION_DECLINED_NO_ACCEPTANCE: 'Recusa registrada sem aceite',
  MANIFESTATION_DEFERRED: 'Adiamento registrado sem aceite fictício',
  DOCUMENT_MANIFESTATION_CONFIRMED: 'Manifestação documental registrada'
};

export function meaningLabel(raw: string): string {
  return MEANING_LABELS[raw] || raw.replaceAll('_', ' ');
}

export interface MemberManifestationHistoryEntry {
  id: string;
  instrumentId: string;
  versionId: string;
  versionLabel: string;
  versionNumber?: string | null;
  versionBindingKey: string;
  documentTitle: string;
  documentCategory: string;
  documentSubtype?: string | null;
  mode: 'ACCEPTANCE' | 'ACKNOWLEDGMENT' | 'SPECIFIC_CONSENT';
  decision: 'CONFIRM' | 'DECLINE' | 'DEFER' | 'REVOKE';
  meaning: string;
  purposeId?: string | null;
  purposeSummary?: string | null;
  at: number;
  operationId: string;
  lifecycleStatus: 'ACTIVE' | 'DECLINED' | 'REVOKED' | 'SUPERSEDED_BY_MATERIAL_UPDATE' | 'DOCUMENT_INACTIVE' | 'HISTORY_ONLY';
  canRevoke?: boolean;
  accessLevel?: string;
  versionReadable?: boolean;
  canonicalFormat?: string | null;
  structuredContent?: ManifestationStructuredContent | null;
  summary?: string;
  description?: string;
  publicUrl?: string;
  hasOfficialPdf?: boolean;
  officialFileId?: string | null;
}

export interface MemberManifestationHistoryPayload {
  schemaVersion: string;
  enabled: boolean;
  blockingEnforced: boolean;
  history: MemberManifestationHistoryEntry[];
  activeDocuments: ManifestationDocView[];
}

export function lifecycleMeta(status: MemberManifestationHistoryEntry['lifecycleStatus']): { label: string; tone: StatusTone } {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Vigente', tone: 'completed' };
    case 'DECLINED':
      return { label: 'Não autorizado', tone: 'neutral' };
    case 'REVOKED':
      return { label: 'Revogado', tone: 'unavailable' };
    case 'SUPERSEDED_BY_MATERIAL_UPDATE':
      return { label: 'Substituído por atualização material', tone: 'pending' };
    case 'DOCUMENT_INACTIVE':
      return { label: 'Documento encerrado', tone: 'neutral' };
    default:
      return { label: 'Registro histórico', tone: 'info' };
  }
}

export function renderMemberManifestationsHtml(
  data: MemberManifestationHistoryPayload,
  options: { heading?: string | null; bare?: boolean } = {}
): string {
  const headingText = options.heading === undefined ? 'Manifestações documentais e consentimentos' : options.heading;
  const headingHtml = headingText ? `<h3 class="profile-section-title">${esc(headingText)}</h3>` : '';
  const pending = data.enabled ? (data.activeDocuments || []).filter(d => d.status === 'PENDING') : [];
  if (!data.enabled && !data.history?.length) {
    return `${headingHtml}
      <p class="section-note">Nenhuma manifestação documental publicada ou registrada para esta conta até o momento.</p>`;
  }

  const activeConsentMap = data.enabled
    ? new Map(
        (data.activeDocuments || [])
          .filter(d => d.revocable && d.latestRecord?.id)
          .map(d => [d.latestRecord!.id, d])
      )
    : new Map<string, ManifestationDocView>();

  const pendingBanner = pending.length
    ? callout({
        tone: data.activeDocuments.some(d => d.blocking && d.status === 'PENDING') ? 'pending' : 'info',
        title: `${pending.length} documento(s) aguardando sua leitura`,
        message: pending.map(d => d.title).join(' · '),
        actionHtml: '<button type="button" class="secondary-button compact-button" data-member-manifest-open-pending>Revisar pendências</button>',
        role: 'status'
      })
    : '';

  const rowsHtml = data.history?.length
    ? `<div class="geapa-manifestation-history-list">${data.history
        .map(entry => {
          const meta = lifecycleMeta(entry.lifecycleStatus);
          const revocableDoc = data.enabled && entry.canRevoke !== false ? (activeConsentMap.get(entry.id) || null) : null;
          const ver = entry.versionNumber ? `v${entry.versionNumber}` : entry.versionLabel;
          const canReadVersion = entry.versionReadable === true;
          const readAction = canReadVersion
            ? `<button type="button" class="secondary-button compact-button" data-manifest-read-version="${esc(entry.id)}">${icon('fileCheck', 14)} <span>Ler versão manifestada</span></button>`
            : '<span class="geapa-detail-note">Conteúdo desta versão protegido por restrição de acesso atual.</span>';
          return `<article class="geapa-manifestation-history-item" data-manifest-history-id="${esc(entry.id)}">
            <header class="geapa-record-head">
              <div>
                <strong>${esc(entry.documentTitle)} (${esc(ver)})</strong>
                <div class="geapa-detail-note">${esc(meaningLabel(entry.meaning))}</div>
              </div>
              ${statusBadge(meta.label, meta.tone)}
            </header>
            ${detailFacts([
              ['Registrado em', formatDateTimePtBr(entry.at) || '—'],
              ...(entry.purposeSummary ? [['Finalidade específica', entry.purposeSummary] as const] : [])
            ])}
            ${techDetails('Comprovante técnico da manifestação', [['Recibo operacional', entry.operationId]])}
            <div class="profile-form-actions">${readAction}${revocableDoc
              ? `<button type="button" class="secondary-button compact-button" data-manifest-revoke="${esc(revocableDoc.instrumentId)}">Revogar consentimento específico</button>`
              : ''}</div>
          </article>`;
        })
        .join('')}</div>`
    : emptyState({ title: 'Nenhuma manifestação registrada até o momento.', iconName: 'fileCheck' });

  return `${headingHtml}
    <p class="section-note">Registro individual de aceites, ciências informativas e consentimentos específicos vinculados às respectivas versões documentais.</p>
    ${pendingBanner}
    <div data-member-manifest-feedback role="status" aria-live="polite"></div>
    ${rowsHtml}`;
}

function renderVersionStructuredHtml(entry: MemberManifestationHistoryEntry): string {
  const parts: string[] = [];
  if (entry.summary) {
    parts.push(`<p class="geapa-manifestation-summary"><strong>Síntese desta edição:</strong> ${esc(entry.summary)}</p>`);
  } else if (entry.description) {
    parts.push(`<p class="geapa-manifestation-summary">${esc(entry.description)}</p>`);
  }
  const sc = entry.structuredContent;
  if (sc?.preamble) {
    parts.push(`<p class="geapa-manifestation-preamble">${esc(sc.preamble)}</p>`);
  }
  if (Array.isArray(sc?.sections) && sc.sections.length) {
    parts.push(
      sc.sections
        .map(sec => `<div class="geapa-manifestation-section">
          <h4>${esc(sec.heading)}</h4>
          ${sec.body ? `<p>${esc(sec.body)}</p>` : ''}
          ${Array.isArray(sec.items) && sec.items.length ? `<ul>${sec.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>` : ''}
          ${Array.isArray(sec.links) && sec.links.length ? `<p class="geapa-manifestation-links">${sec.links.map(l => `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join(' · ')}</p>` : ''}
        </div>`)
        .join('')
    );
  }
  if (entry.hasOfficialPdf && entry.officialFileId) {
    parts.push(`<p class="geapa-manifestation-links"><button type="button" class="secondary-button compact-button" data-manifest-history-pdf="${esc(entry.id)}">${icon('fileCheck', 14)} <span>Baixar PDF oficial</span></button> <span class="geapa-detail-note" data-manifest-history-pdf-slot role="status"></span></p>`);
  } else if (entry.publicUrl && /^https:\/\//i.test(entry.publicUrl)) {
    parts.push(`<p class="geapa-manifestation-links"><a class="secondary-button compact-button" href="${esc(entry.publicUrl)}" target="_blank" rel="noopener noreferrer">${icon('externalLink', 14)} <span>Abrir versão oficial completa</span></a></p>`);
  }
  if (!parts.length) {
    parts.push('<p class="geapa-detail-note">Versão registrada conforme histórico documental desta edição.</p>');
  }
  return parts.join('');
}

export function mountMemberManifestations(
  target: HTMLElement,
  {
    isCurrent = () => true,
    heading = 'Manifestações documentais e consentimentos',
    bare = false
  }: { isCurrent?: () => boolean; heading?: string | null; bare?: boolean } = {}
): () => void {
  const host = globalThis as unknown as {
    PortalGeapaApi?: {
      apiGet: (route: string, params?: Record<string, unknown>) => Promise<{ ok: boolean; data?: MemberManifestationHistoryPayload; message?: string }>;
      apiPost: (route: string, params?: { payload: string }) => Promise<{ ok: boolean; data?: Record<string, unknown>; message?: string }>;
    };
    PortalDocumentManifestations?: { openPending: (force?: boolean) => Promise<unknown> };
  };

  if (!host.PortalGeapaApi?.apiGet) return () => {};
  const headingHtml = heading ? `<h3 class="profile-section-title">${esc(heading)}</h3>` : '';
  const section = document.createElement('section');
  section.className = bare ? 'geapa-manifestations-profile-host' : 'geapa-profile-card geapa-manifestations-profile-card';
  section.innerHTML = `${headingHtml}<p class="section-note">Consultando registros documentais…</p>`;
  target.append(section);

  let active = true;
  let activeModal: HTMLElement | null = null;
  let latestData: MemberManifestationHistoryPayload | null = null;
  const valid = () => active && isCurrent() && target.contains(section);
  const closeActiveModal = () => {
    if (!activeModal) return;
    const m = activeModal;
    activeModal = null;
    try { closeDetailDialog(m, true); } catch {}
    m.remove();
  };

  const onUpdated = () => {
    if (valid()) void load();
  };
  document.addEventListener('portal:document-manifestations-updated', onUpdated);

  async function load() {
    if (!valid()) return;
    try {
      const res = await host.PortalGeapaApi!.apiGet('/documentos/manifestacoes/historico', {});
      if (!valid()) return;
      if (!res?.ok || !res.data) {
        section.innerHTML = `${headingHtml}<p class="section-note">Não foi possível consultar seu histórico documental neste momento.</p>`;
        return;
      }
      latestData = res.data;
      section.innerHTML = renderMemberManifestationsHtml(res.data, { heading, bare });

      section.querySelector('[data-member-manifest-open-pending]')?.addEventListener('click', () => {
        void host.PortalDocumentManifestations?.openPending(true);
      });

      section.querySelectorAll<HTMLButtonElement>('[data-manifest-read-version]').forEach(btn => {
        btn.addEventListener('click', () => {
          const entryId = btn.dataset.manifestReadVersion || '';
          const entry = latestData?.history.find(h => h.id === entryId);
          if (!entry || entry.versionReadable !== true) return;
          const ver = entry.versionNumber ? `v${entry.versionNumber}` : entry.versionLabel;
          const modal = document.createElement('div');
          modal.className = 'modal-backdrop';
          modal.hidden = true;
          modal.dataset.manifestVersionReader = entry.id;
          modal.innerHTML = `<section class="modal-panel geapa-manifestation-modal" role="dialog" aria-modal="true" aria-labelledby="geapa-manifest-ver-title">
            <header class="modal-topbar">
              <div>
                <h2 id="geapa-manifest-ver-title">${esc(entry.documentTitle)} (${esc(ver)})</h2>
                <p class="geapa-detail-note">${esc(meaningLabel(entry.meaning))} · Registrado em ${esc(formatDateTimePtBr(entry.at) || '—')}</p>
              </div>
              <button type="button" class="secondary-button compact-button" data-admin-modal-close aria-label="Fechar leitura da versão">Fechar</button>
            </header>
            <div class="geapa-manifestation-reader-body">${renderVersionStructuredHtml(entry)}</div>
          </section>`;
          document.body.append(modal);
          closeActiveModal();
          activeModal = modal;
          const pdfBtnEl = modal.querySelector<HTMLButtonElement>('[data-manifest-history-pdf]');
          pdfBtnEl?.addEventListener('click', async () => {
            const slot = modal.querySelector<HTMLElement>('[data-manifest-history-pdf-slot]');
            if (!entry.officialFileId || !valid() || activeModal !== modal) return;
            pdfBtnEl.disabled = true;
            if (slot) slot.textContent = 'Baixando PDF oficial…';
            try {
              const res = await host.PortalGeapaApi!.apiGet('/documentos/manifestacoes/arquivo', {
                instrumentId: entry.instrumentId,
                versionId: entry.versionId,
                fileId: entry.officialFileId
              });
              if (!valid() || activeModal !== modal) return;
              if (!res?.ok || !res.data) {
                if (slot) slot.textContent = res?.message || 'Não foi possível obter o PDF oficial.';
                return;
              }
              const payload = res.data as unknown as { name: string; mime: string; size: number; sha256: string; contentBase64: string };
              const blob = await checkedBlob(payload);
              if (!valid() || activeModal !== modal) return;
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = payload.name || 'documento-oficial.pdf';
              a.rel = 'noopener noreferrer';
              document.body.append(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 60000);
              if (slot) slot.textContent = 'PDF verificado e baixado.';
            } catch {
              if (valid() && activeModal === modal && slot) slot.textContent = 'Não foi possível baixar ou validar o PDF oficial.';
            } finally {
              if (valid() && activeModal === modal) pdfBtnEl.disabled = false;
            }
          });
          openDetailDialog(modal, () => {
            if (activeModal === modal) activeModal = null;
            modal.remove();
          });
          modal.querySelector<HTMLButtonElement>('[data-admin-modal-close]')?.addEventListener('click', () => {
            if (activeModal === modal) activeModal = null;
            closeDetailDialog(modal, true);
            modal.remove();
          });
        });
      });

      section.querySelectorAll<HTMLButtonElement>('[data-manifest-revoke]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const instId = btn.dataset.manifestRevoke || '';
          const doc = latestData?.activeDocuments.find(d => d.instrumentId === instId && d.revocable);
          if (!doc) return;
          const ok = await confirmAdministrative({
            title: 'Revogar consentimento específico',
            message: `Deseja revogar o consentimento específico para "${doc.title}" (${doc.purposeSummary || 'finalidade informada'})? A revogação não impede sua permanência no GEAPA.`,
            confirmLabel: 'Confirmar revogação',
            cancelLabel: 'Manter como está'
          });
          if (!ok || !valid()) return;
          const fb = section.querySelector<HTMLElement>('[data-member-manifest-feedback]');
          btn.disabled = true;
          if (fb) fb.textContent = 'Registrando revogação do consentimento…';
          try {
            const answer = await host.PortalGeapaApi!.apiPost('/documentos/manifestacoes/registrar', {
              payload: JSON.stringify({
                operationId: crypto.randomUUID().replaceAll('-', ''),
                items: [
                  {
                    instrumentId: doc.instrumentId,
                    versionId: doc.versionId,
                    versionBindingKey: doc.versionBindingKey,
                    decision: 'REVOKE',
                    ...(doc.purposeId ? { purposeId: doc.purposeId } : {})
                  }
                ]
              })
            });
            if (!valid()) return;
            if (!answer?.ok) {
              if (fb) fb.textContent = answer?.message || 'Não foi possível revogar este consentimento agora.';
              btn.disabled = false;
              return;
            }
            document.dispatchEvent(new CustomEvent('portal:document-manifestations-updated', { detail: answer.data ?? {} }));
            await load();
          } catch {
            if (valid()) {
              if (fb) fb.textContent = 'Não foi possível revogar este consentimento. Tente novamente.';
              btn.disabled = false;
            }
          }
        });
      });
    } catch {
      if (valid()) {
        section.innerHTML = `${headingHtml}<p class="section-note">Consulta documental temporariamente indisponível.</p>`;
      }
    }
  }

  void load();
  return () => {
    active = false;
    closeActiveModal();
    document.removeEventListener('portal:document-manifestations-updated', onUpdated);
    section.remove();
  };
}

if (typeof globalThis !== 'undefined') {
  const g = globalThis as unknown as {
    PortalDocumentManifestations?: Record<string, unknown>;
  };
  g.PortalDocumentManifestations = {
    ...(g.PortalDocumentManifestations || {}),
    mountMemberManifestations
  };
}
