import {
  esc,
  callout,
  statusBadge,
  confirmAdministrative,
  emptyState,
  detailFacts,
  techDetails,
  formatDateTimePtBr,
  type StatusTone
} from './design-system.mjs';
import type { ManifestationDocView } from './document-manifestations-dialog.mjs';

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

export function renderMemberManifestationsHtml(data: MemberManifestationHistoryPayload): string {
  const pending = (data.activeDocuments || []).filter(d => d.status === 'PENDING');
  if (!data.enabled && !data.history?.length) {
    return `<h3 class="profile-section-title">7. Manifestações documentais e consentimentos</h3>
      <p class="section-note">Nenhuma manifestação documental publicada ou registrada para esta conta até o momento.</p>`;
  }

  const activeConsentMap = new Map(
    (data.activeDocuments || [])
      .filter(d => d.revocable && d.latestRecord?.id)
      .map(d => [d.latestRecord!.id, d])
  );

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
          const revocableDoc = activeConsentMap.get(entry.id) || null;
          const ver = entry.versionNumber ? `v${entry.versionNumber}` : entry.versionLabel;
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
            ${revocableDoc
              ? `<div class="profile-form-actions"><button type="button" class="secondary-button compact-button" data-manifest-revoke="${esc(revocableDoc.instrumentId)}">Revogar consentimento específico</button></div>`
              : ''}
          </article>`;
        })
        .join('')}</div>`
    : emptyState({ title: 'Nenhuma manifestação registrada até o momento.', iconName: 'fileCheck' });

  return `<h3 class="profile-section-title">7. Manifestações documentais e consentimentos</h3>
    <p class="section-note">Registro individual de aceites, ciências informativas e consentimentos específicos vinculados às respectivas versões documentais.</p>
    ${pendingBanner}
    <div data-member-manifest-feedback role="status" aria-live="polite"></div>
    ${rowsHtml}`;
}

export function mountMemberManifestations(
  target: HTMLElement,
  { isCurrent = () => true }: { isCurrent?: () => boolean } = {}
): () => void {
  const host = globalThis as unknown as {
    PortalGeapaApi?: {
      apiGet: (route: string, params?: Record<string, unknown>) => Promise<{ ok: boolean; data?: MemberManifestationHistoryPayload; message?: string }>;
      apiPost: (route: string, params?: { payload: string }) => Promise<{ ok: boolean; data?: Record<string, unknown>; message?: string }>;
    };
    PortalDocumentManifestations?: { openPending: (force?: boolean) => Promise<unknown> };
  };

  if (!host.PortalGeapaApi?.apiGet) return () => {};
  const section = document.createElement('section');
  section.className = 'geapa-profile-card geapa-manifestations-profile-card';
  section.innerHTML = `<h3 class="profile-section-title">7. Manifestações documentais e consentimentos</h3><p class="section-note">Consultando registros documentais…</p>`;
  target.append(section);

  let active = true;
  let latestData: MemberManifestationHistoryPayload | null = null;
  const valid = () => active && isCurrent() && target.contains(section);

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
        section.innerHTML = `<h3 class="profile-section-title">7. Manifestações documentais e consentimentos</h3><p class="section-note">Não foi possível consultar seu histórico documental neste momento.</p>`;
        return;
      }
      latestData = res.data;
      section.innerHTML = renderMemberManifestationsHtml(res.data);

      section.querySelector('[data-member-manifest-open-pending]')?.addEventListener('click', () => {
        void host.PortalDocumentManifestations?.openPending(true);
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
        section.innerHTML = `<h3 class="profile-section-title">7. Manifestações documentais e consentimentos</h3><p class="section-note">Consulta documental temporariamente indisponível.</p>`;
      }
    }
  }

  void load();
  return () => {
    active = false;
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
