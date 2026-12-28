import { callout, closeDetailDialog, esc, icon } from './design-system.mjs';
import type { PrivacySettingsScope } from './member-privacy-section.mjs';

export type PersonalSettingsCategory =
  | 'notificacoes'
  | 'privacidade'
  | 'meus-dados'
  | 'documentos-autorizacoes'
  | 'minhas-permissoes';

interface HostWithModules {
  PortalDevContext?: {
    authenticated?: boolean;
    enrollment?: boolean;
    technicalAccount?: boolean;
    identityScope?: string | null;
    members?: { restrictedTracking?: boolean } | null;
    act?: { institutionalOnly?: boolean } | null;
  };
  PortalPrivacySelf?: {
    mountMemberPrivacyCategory?: (
      target: HTMLElement,
      opts: {
        scope: PrivacySettingsScope;
        isCurrent?: () => boolean;
        showHeader?: boolean;
        heading?: string;
        getSessionKey?: () => string;
      }
    ) => () => void;
    clearPrivacySelfCache?: () => void;
  };
  PortalDocumentManifestations?: {
    mountMemberManifestations?: (
      target: HTMLElement,
      opts: { isCurrent?: () => boolean; heading?: string | null; bare?: boolean }
    ) => () => void;
  };
  PortalMemberPermissions?: {
    mountMemberPermissionsSection?: (
      target: HTMLElement,
      opts: { isCurrent?: () => boolean; getSessionKey?: () => string }
    ) => () => void;
    clearMemberPermissionsCache?: () => void;
  };
}

export function isPersonalSettingsEligible(): boolean {
  if (typeof document === 'undefined') return false;
  const host = globalThis as unknown as HostWithModules;
  const ctx = host.PortalDevContext;
  if (ctx?.authenticated !== true) return false;
  if (ctx.enrollment === true) return false;
  if (ctx.technicalAccount === true) return false;
  if (ctx.members?.restrictedTracking === true) return false;
  if (ctx.act?.institutionalOnly === true) return false;
  const estado = document.getElementById('estado-acesso');
  if (estado?.dataset?.state !== 'READY') return false;
  if (String(estado.dataset.accessState || '').toLowerCase() === 'conta técnica') return false;
  return true;
}

export function closePrivateSettingsModals(): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll<HTMLElement>('[data-manifest-version-reader]').forEach((modal) => {
    try { closeDetailDialog(modal, true); } catch {}
    modal.remove();
  });
}

export function clearPersonalSettingsState(): void {
  const host = globalThis as unknown as HostWithModules;
  host.PortalPrivacySelf?.clearPrivacySelfCache?.();
  host.PortalMemberPermissions?.clearMemberPermissionsCache?.();
}

function resolveScopeMeta(category: PersonalSettingsCategory): { title: string; subtitle: string; iconName: 'bell' | 'shield' | 'lock' | 'fileCheck' | 'key'; privacyScope?: PrivacySettingsScope } {
  switch (category) {
    case 'notificacoes':
      return {
        title: 'Notificações e comunicações',
        subtitle: 'Gerencie suas preferências de comunicações facultativas e canais permitidos. Avisos institucionais essenciais permanecem ativos.',
        iconName: 'bell',
        privacyScope: 'communications'
      };
    case 'privacidade':
      return {
        title: 'Privacidade e visibilidade',
        subtitle: 'Controle a exibição pública do seu perfil, autorizações de uso de imagem e disponibilização de materiais de apresentação.',
        iconName: 'shield',
        privacyScope: 'privacy'
      };
    case 'meus-dados':
      return {
        title: 'Meus dados',
        subtitle: 'Consulte informações de tratamento, exporte seus dados próprios em JSON e acompanhe solicitações formais (LGPD, art. 18).',
        iconName: 'lock',
        privacyScope: 'my-data'
      };
    case 'documentos-autorizacoes':
      return {
        title: 'Documentos e autorizações',
        subtitle: 'Consulte seu histórico de manifestações documentais, versões vinculadas e consentimentos específicos revogáveis.',
        iconName: 'fileCheck'
      };
    case 'minhas-permissoes':
      return {
        title: 'Minhas permissões',
        subtitle: 'Consulte suas funções vigentes, delegações recebidas, solicite permissões elegíveis e acompanhe decisões da sua área.',
        iconName: 'key'
      };
  }
}

export function mountPersonalSettingsCategory(
  panelEl: HTMLElement,
  category: PersonalSettingsCategory,
  { isCurrent }: { isCurrent: () => boolean }
): () => void {
  const meta = resolveScopeMeta(category);
  const host = globalThis as unknown as HostWithModules;

  panelEl.innerHTML = `
    <section class="geapa-settings-section" aria-labelledby="settings-personal-heading">
      <div class="geapa-settings-section-head">
        <h3 class="geapa-settings-section-title" id="settings-personal-heading">${icon(meta.iconName, 18)} ${esc(meta.title)}</h3>
        <p class="geapa-theme-help">${esc(meta.subtitle)}</p>
      </div>
      <div data-settings-personal-mount></div>
    </section>
  `;

  const mountSlot = panelEl.querySelector<HTMLElement>('[data-settings-personal-mount]');
  if (!mountSlot || !isPersonalSettingsEligible()) {
    panelEl.innerHTML = callout({
      tone: 'info',
      title: 'Autenticação necessária',
      message: 'Entre com uma conta institucional elegível para consultar e gerenciar esta categoria.'
    });
    return () => {};
  }

  let active = true;
  let innerDispose: (() => void) | null = null;
  const checkCurrent = () => active && isCurrent() && isPersonalSettingsEligible() && panelEl.contains(mountSlot);

  const attach = async () => {
    try {
      if (meta.privacyScope) {
        if (!host.PortalPrivacySelf?.mountMemberPrivacyCategory) {
          await import('./member-privacy-section.mjs');
        }
        if (!checkCurrent()) return;
        const mounter = host.PortalPrivacySelf?.mountMemberPrivacyCategory;
        if (!mounter) {
          mountSlot.innerHTML = '<p class="section-note">Controles de privacidade indisponíveis após inicialização da sessão.</p>';
          return;
        }
        innerDispose = mounter(mountSlot, {
          scope: meta.privacyScope,
          isCurrent: checkCurrent,
          showHeader: false,
          heading: meta.title,
          getSessionKey: () => host.PortalDevContext?.identityScope || 'session'
        });
      } else if (category === 'minhas-permissoes') {
        if (!host.PortalMemberPermissions?.mountMemberPermissionsSection) {
          await import('./member-permissions-section.mjs');
        }
        if (!checkCurrent()) return;
        const mounter = host.PortalMemberPermissions?.mountMemberPermissionsSection;
        if (!mounter) {
          mountSlot.innerHTML = '<p class="section-note">Consulta de permissões indisponível após inicialização da sessão.</p>';
          return;
        }
        innerDispose = mounter(mountSlot, {
          isCurrent: checkCurrent,
          getSessionKey: () => host.PortalDevContext?.identityScope || 'session'
        });
      } else {
        if (!host.PortalDocumentManifestations?.mountMemberManifestations) {
          await import('./member-manifestations-section.mjs');
        }
        if (!checkCurrent()) return;
        const mounter = host.PortalDocumentManifestations?.mountMemberManifestations;
        if (!mounter) {
          mountSlot.innerHTML = '<p class="section-note">Histórico documental indisponível após inicialização da sessão.</p>';
          return;
        }
        innerDispose = mounter(mountSlot, {
          isCurrent: checkCurrent,
          heading: null,
          bare: true
        });
      }
    } catch {
      if (checkCurrent()) {
        mountSlot.innerHTML = '<p class="section-note">Não foi possível carregar esta categoria neste momento.</p>';
      }
    }
  };

  void attach();

  return () => {
    active = false;
    innerDispose?.();
    innerDispose = null;
    if (panelEl.contains(mountSlot)) {
      mountSlot.innerHTML = '';
    }
  };
}
