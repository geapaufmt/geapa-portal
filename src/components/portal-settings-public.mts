import { callout, detailFacts, esc, formatDatePtBr, icon } from './design-system.mjs';
import { openChangelogDialog, readEditorialVersionFromMetaSafe } from './portal-settings-public-helpers.mjs';
import { findPublishedPolicyLinks } from './portal-footer.mjs';
import type { PublicDocumentItem, PublicInstitutional } from './public-pages.mjs';

export interface PublicSettingsData {
  inst: PublicInstitutional | null;
  docs: PublicDocumentItem[];
  editorialVersion: string;
}

let cachedData: PublicSettingsData | null = null;
let loadedOnce = false;

export function clearPublicSettingsCache(): void {
  cachedData = null;
  loadedOnce = false;
}

export async function loadPublicSettingsData(force = false): Promise<PublicSettingsData> {
  const editorialVersion = typeof document !== 'undefined' ? readEditorialVersionFromMetaSafe(document) : '';
  if (loadedOnce && !force && cachedData) {
    return { ...cachedData, editorialVersion };
  }
  let inst: PublicInstitutional | null = cachedData?.inst ?? null;
  let docs: PublicDocumentItem[] = cachedData?.docs ?? [];
  try {
    const url = '/assets/act-command/public-pages.mjs';
    const service = await import(url);
    const [instRes, docsRes] = await Promise.all([
      typeof service.readPublicInstitutional === 'function' ? service.readPublicInstitutional(force).catch(() => null) : Promise.resolve(null),
      typeof service.readPublicDocuments === 'function' ? service.readPublicDocuments(force).catch(() => []) : Promise.resolve([])
    ]);
    if (instRes) inst = instRes;
    if (Array.isArray(docsRes)) docs = docsRes;
    loadedOnce = true;
    cachedData = { inst, docs, editorialVersion };
  } catch {
    /* Non-blocking static institutional fallback */
  }
  return { inst, docs, editorialVersion };
}

export function renderAboutSettingsHtml(data: PublicSettingsData): string {
  const acronym = data.inst?.identity?.officialAcronym || 'GEAPA';
  const officialName = data.inst?.identity?.officialName || 'Grupo de Estudos e Apoio à Produção Agrícola';
  const univ = data.inst?.affiliation?.universityAcronym || 'UFMT';
  const campus = data.inst?.affiliation?.campus || '';
  const loc = [data.inst?.affiliation?.municipality, data.inst?.affiliation?.stateCode].filter(Boolean).join(' – ');
  const version = data.editorialVersion ? `v${data.editorialVersion}` : 'Não informada';

  return `
    <section class="geapa-settings-section" aria-labelledby="settings-about-heading">
      <div class="geapa-settings-section-head">
        <h3 class="geapa-settings-section-title" id="settings-about-heading">${icon('info', 18)} Sobre o Portal</h3>
        <p class="geapa-theme-help">Informações públicas da versão atual do Portal GEAPA e da entidade responsável.</p>
      </div>
      ${detailFacts([
        ['Entidade', `${acronym} — ${officialName}`],
        ['Vinculação institucional', [univ, campus, loc].filter(Boolean).join(' · ') || univ],
        ['Versão editorial', version]
      ])}
      <div class="geapa-settings-actions">
        <button type="button" class="primary-button compact-button" data-settings-open-changelog>${icon('history', 16)} Ver notas de atualização</button>
        <a class="secondary-button compact-button" href="#/sobre">${icon('globe', 16)} Sobre o GEAPA</a>
        <a class="secondary-button compact-button" href="#/contato">${icon('inbox', 16)} Contato público</a>
      </div>
    </section>
  `;
}

export function renderPublicDocsSettingsHtml(data: PublicSettingsData): string {
  const policies = findPublishedPolicyLinks(data.docs);
  return `
    <section class="geapa-settings-section" aria-labelledby="settings-public-docs-heading">
      <div class="geapa-settings-section-head">
        <h3 class="geapa-settings-section-title" id="settings-public-docs-heading">${icon('fileCheck', 18)} Documentos institucionais públicos</h3>
        <p class="geapa-theme-help">Acesse normas, documentos orientativos e políticas formalmente publicadas. Documentos em revisão interna permanecem ocultos até aprovação e publicação.</p>
      </div>
      <div class="geapa-settings-link-list">
        <a class="geapa-settings-link-row" href="#/documentos">
          <span class="geapa-settings-link-copy">
            <strong>Documentos e normas públicas</strong>
            <span>Catálogo oficial de instrumentos normativos, referências e orientações publicados.</span>
          </span>
          ${icon('chevronRight', 16)}
        </a>
        ${policies.map(p => {
          const statusCopy = p.status === 'VIGENCIA_FUTURA'
            ? (p.effectiveFrom
                ? `Publicada com vigência a partir de ${formatDatePtBr(p.effectiveFrom) || p.effectiveFrom} — disponível para consulta.`
                : 'Publicada com vigência futura — disponível para consulta.')
            : 'Versão pública vigente disponível para consulta.';
          return `
          <a class="geapa-settings-link-row" href="${esc(p.href)}" data-settings-policy-link="${esc(p.slug)}">
            <span class="geapa-settings-link-copy">
              <strong>${esc(p.label)}</strong>
              <span>${esc(statusCopy)}</span>
            </span>
            ${icon('chevronRight', 16)}
          </a>
        `;
        }).join('')}
      </div>
      ${policies.length ? '' : callout({
        tone: 'info',
        title: 'Políticas institucionais em apreciação',
        message: 'Os Termos de Uso e a Política de Privacidade ainda não possuem versão pública publicada e permanecerão disponíveis aqui assim que formalizados pela Diretoria.'
      })}
    </section>
  `;
}

export function renderPrivacyContactSettingsHtml(authenticatedEligible: boolean): string {
  return `
    <section class="geapa-settings-section" aria-labelledby="settings-privacy-contact-heading">
      <div class="geapa-settings-section-head">
        <h3 class="geapa-settings-section-title" id="settings-privacy-contact-heading">${icon('shield', 18)} Canal de atendimento de privacidade</h3>
        <p class="geapa-theme-help">Canal oficial para dúvidas, solicitações de direitos do titular (LGPD, art. 18) e atendimento a egressos, desligados ou pessoas sem conta ativa no Portal.</p>
      </div>
      ${detailFacts([
        ['Canal oficial (e-mail)', 'secretaria.geapaufmt@gmail.com'],
        ['Atendimento sem conta ativa', 'Disponível diretamente pelo canal oficial institucional']
      ])}
      <div class="geapa-settings-actions">
        <a class="primary-button compact-button" href="mailto:secretaria.geapaufmt@gmail.com">${icon('inbox', 16)} Enviar e-mail à Secretaria</a>
        <a class="secondary-button compact-button" href="#/contato">${icon('globe', 16)} Ver canais públicos</a>
        ${authenticatedEligible
          ? `<button type="button" class="secondary-button compact-button" data-settings-jump-category="meus-dados">${icon('lock', 16)} Abrir Meus dados</button>`
          : `<a class="secondary-button compact-button" href="#/login">${icon('users', 16)} Entrar para acessar Meus dados</a>`}
      </div>
    </section>
  `;
}

export function bindPublicSettingsActions(root: HTMLElement): void {
  root.querySelector('[data-settings-open-changelog]')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget as HTMLElement | null;
    void openChangelogDialog({ triggerEl: btn });
  });
}
