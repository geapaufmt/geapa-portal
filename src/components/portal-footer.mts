import { esc, icon } from './design-system.mjs';
import { openChangelogDialog } from './changelog-viewer.mjs';
import type { PublicDocumentItem, PublicInstitutional } from './public-pages.mjs';

export interface FooterRenderState {
  isPublic: boolean;
  inst: PublicInstitutional | null;
  docs: ReadonlyArray<PublicDocumentItem>;
  editorialVersion: string;
}

export function findPublishedPolicyLinks(docs: ReadonlyArray<PublicDocumentItem>): Array<{ label: string; href: string; slug: string }> {
  const active = (docs || []).filter(
    d => d && d.published === true && d.sanitized === true && ['VIGENTE', 'VIGENCIA_FUTURA'].includes(d.status)
  );
  const links: Array<{ label: string; href: string; slug: string }> = [];
  const terms = active.find(d => d.documentSubtype === 'TERMOS_DE_USO' || d.publicSlug === 'termos-de-uso');
  if (terms) {
    const slug = terms.publicSlug || 'termos-de-uso';
    links.push({ label: 'Termos de Uso', href: `#/documentos/${slug}`, slug });
  }
  const privacy = active.find(d => d.documentSubtype === 'POLITICA_PRIVACIDADE' || d.publicSlug === 'politica-de-privacidade');
  if (privacy) {
    const slug = privacy.publicSlug || 'politica-de-privacidade';
    links.push({ label: 'Política de Privacidade', href: `#/documentos/${slug}`, slug });
  }
  return links;
}

function renderPublicChannelLink(ch: PublicInstitutional['channels'][number]): string {
  const val = String(ch.value || '').trim();
  if (!val) return '';
  if (/^https:\/\//i.test(val)) {
    return `<li><a href="${esc(val)}" target="_blank" rel="noopener noreferrer">${esc(ch.label)}</a></li>`;
  }
  if (ch.type === 'EMAIL' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
    return `<li><a href="mailto:${esc(val)}">${esc(ch.label)}: ${esc(val)}</a></li>`;
  }
  return `<li><span>${esc(ch.label)}: ${esc(val)}</span></li>`;
}

export function renderPublicFooterBodyHtml(state: FooterRenderState): string {
  const { inst, docs } = state;
  const acronym = inst?.identity?.officialAcronym || 'GEAPA';
  const officialName = inst?.identity?.officialName || 'Grupo de Estudos e Apoio à Produção Agrícola';
  const univ = inst?.affiliation?.universityAcronym || 'UFMT';
  const campus = inst?.affiliation?.campus || '';
  const location = [inst?.affiliation?.municipality, inst?.affiliation?.stateCode].filter(Boolean).join(' – ');
  const logoHtml = inst?.identity?.logoUrl && /^https:\/\//i.test(inst.identity.logoUrl)
    ? `<img class="geapa-footer-logo" src="${esc(inst.identity.logoUrl)}" alt="${esc(inst.identity.logoAlt || `Logotipo ${acronym}`)}" loading="lazy">`
    : '';
  const policyLinks = findPublishedPolicyLinks(docs);
  const publicChannels = (inst?.channels || [])
    .filter(ch => {
      if (!ch || !ch.value) return false;
      const raw = ch as unknown as Record<string, unknown>;
      if (raw.visibility && raw.visibility !== 'PUBLIC') return false;
      if (raw.showInPublic === false) return false;
      return ch.type !== 'WHATSAPP_GROUP' && !/^WHATSAPP_/i.test(ch.purpose || '');
    })
    .slice(0, 6);
  const channelHtml = publicChannels.map(renderPublicChannelLink).filter(Boolean).join('');
  const instLinks = (inst?.affiliation?.institutionalLinks || [])
    .filter(l => l && /^https:\/\//i.test(l.url || ''))
    .slice(0, 4);

  return `<div class="geapa-footer-public-grid" data-footer-mode="public">
    <section class="geapa-footer-col geapa-footer-identity">
      <div class="geapa-footer-brand-row">
        ${logoHtml}
        <div>
          <strong class="geapa-footer-title">${esc(acronym)} · ${esc(univ)}</strong>
          <p class="geapa-footer-sub">${esc(officialName)}</p>
        </div>
      </div>
      ${campus || location ? `<p class="geapa-footer-location">${icon('globe', 14)} <span>${esc([campus, location].filter(Boolean).join(' · '))}</span></p>` : ''}
      ${inst?.affiliation?.address ? `<p class="geapa-footer-address">${esc(inst.affiliation.address)}</p>` : ''}
    </section>
    <nav class="geapa-footer-col" aria-label="Navegação institucional do rodapé">
      <h2 class="geapa-footer-heading">Institucional</h2>
      <ul class="geapa-footer-links">
        <li><a href="#/sobre">Sobre o ${esc(acronym)}</a></li>
        <li><a href="#/historia">História e marcos</a></li>
        <li><a href="#/eixos-tematicos">Eixos temáticos</a></li>
        <li><a href="#/equipe">Equipe</a></li>
        <li><a href="#/contato">Contato</a></li>
      </ul>
    </nav>
    <nav class="geapa-footer-col" aria-label="Transparência e documentos públicos">
      <h2 class="geapa-footer-heading">Documentos e transparência</h2>
      <ul class="geapa-footer-links">
        <li><a href="#/documentos">Documentos e normas</a></li>
        ${policyLinks.map(l => `<li><a href="${esc(l.href)}" data-footer-policy-link="${esc(l.slug)}">${esc(l.label)}</a></li>`).join('')}
        ${instLinks.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a></li>`).join('')}
      </ul>
    </nav>
    <section class="geapa-footer-col">
      <h2 class="geapa-footer-heading">Canais públicos</h2>
      ${channelHtml ? `<ul class="geapa-footer-links">${channelHtml}</ul>` : '<p class="geapa-footer-empty">Consulte <a href="#/contato">Contato</a> para referências oficiais.</p>'}
    </section>
  </div>`;
}

export function renderAuthenticatedFooterLinksHtml(state: FooterRenderState): string {
  const policyLinks = findPublishedPolicyLinks(state.docs);
  return `<nav class="geapa-footer-auth-nav" data-footer-mode="authenticated" aria-label="Links institucionais do rodapé">
    <a href="#/documentos">Documentos e normas</a>
    ${policyLinks.map(l => `<a href="${esc(l.href)}" data-footer-policy-link="${esc(l.slug)}">${esc(l.label)}</a>`).join('')}
    <a href="#/eixos-tematicos">Eixos temáticos</a>
    <a href="#/contato">Suporte e contato</a>
  </nav>`;
}

export function applyFooterState(footerEl: HTMLElement | null, state: FooterRenderState): void {
  if (!footerEl) return;
  const brandSpan = footerEl.querySelector<HTMLElement>(':scope > span:first-child');
  const dynamicSlot = footerEl.querySelector<HTMLElement>('[data-footer-dynamic]');
  const versionSpan = footerEl.querySelector<HTMLElement>('[data-footer-version]');

  const acronym = state.inst?.identity?.officialAcronym || 'GEAPA';
  const univ = state.inst?.affiliation?.universityAcronym || 'UFMT';
  const year = new Date().getFullYear();
  if (brandSpan) {
    brandSpan.textContent = state.inst?.identity?.signatureText || `© ${year} ${acronym} · ${univ}`;
  }
  if (versionSpan) {
    versionSpan.textContent = state.editorialVersion ? `v${state.editorialVersion}` : '';
  }
  footerEl.dataset.footerVariant = state.isPublic ? 'public' : 'authenticated';

  if (dynamicSlot) {
    dynamicSlot.innerHTML = state.isPublic
      ? renderPublicFooterBodyHtml(state)
      : renderAuthenticatedFooterLinksHtml(state);
  }
}

export function readEditorialVersionFromMeta(doc: Document): string {
  const ed = doc.querySelector<HTMLMetaElement>('meta[name="geapa-editorial-release"]')?.content?.trim();
  if (ed) return ed;
  return doc.querySelector<HTMLMetaElement>('meta[name="geapa-release"]')?.content?.trim() || '';
}

export function isCurrentRoutePublic(doc: Document): boolean {
  const app = doc.getElementById('portal-app');
  if (!app) return true;
  if (app.dataset.routePublic === 'true') return true;
  const routeId = app.dataset.routeId || '';
  return ['inicio', 'sobre', 'historia', 'normas', 'contato', 'eixos-tematicos', 'equipe', 'processo-seletivo', 'parceiros'].includes(routeId);
}

let mounted = false;
export function mountPortalFooter(): void {
  if (mounted || typeof document === 'undefined') return;
  const footerEl = document.querySelector<HTMLElement>('.portal-footer');
  if (!footerEl) return;
  mounted = true;

  let cachedInst: PublicInstitutional | null = null;
  let cachedDocs: PublicDocumentItem[] = [];
  let loadedOnce = false;

  const paint = () => {
    applyFooterState(footerEl, {
      isPublic: isCurrentRoutePublic(document),
      inst: cachedInst,
      docs: cachedDocs,
      editorialVersion: readEditorialVersionFromMeta(document)
    });
  };

  const refreshData = async (force = false) => {
    if (loadedOnce && !force) {
      paint();
      return;
    }
    try {
      const url = '/assets/act-command/public-pages.mjs';
      const service = await import(url);
      const [instRes, docsRes] = await Promise.all([
        typeof service.readPublicInstitutional === 'function' ? service.readPublicInstitutional(force).catch(() => null) : Promise.resolve(null),
        typeof service.readPublicDocuments === 'function' ? service.readPublicDocuments().catch(() => []) : Promise.resolve([])
      ]);
      if (instRes) cachedInst = instRes;
      if (Array.isArray(docsRes)) cachedDocs = docsRes;
      loadedOnce = true;
    } catch {
      /* Preserve non-blocking static footer fallback */
    }
    paint();
  };

  footerEl.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    const btn = e.target.closest<HTMLElement>('[data-footer-changelog]');
    if (btn) {
      void openChangelogDialog({ triggerEl: btn });
    }
  });

  document.addEventListener('portal:navigationchange', () => paint());
  document.addEventListener('portal:menuupdated', () => paint());
  document.addEventListener('portal:public-content-updated', () => { void refreshData(true); });

  paint();
  void refreshData(false);
}
