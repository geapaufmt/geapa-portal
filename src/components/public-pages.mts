import {esc,header,badge,statusBadge,formatDatePtBr,detailFacts} from './design-system.mjs';

export interface PublicInstitutional {
  schemaVersion: string;
  id: string;
  sourceRevision?: number;
  identity: {
    officialName: string;
    officialAcronym: string;
    foundedAt: string;
    institutionalNature: string;
    purposes: string;
    mission: string;
    vision: string;
    values: string;
    slogan: string;
    shortDescription: string;
    institutionalDescription: string;
    logoUrl: string;
    logoAlt: string;
    signatureText: string;
  };
  affiliation: {
    university: string;
    universityAcronym: string;
    campus: string;
    institute: string;
    instituteAcronym: string;
    municipality: string;
    stateCode: string;
    address: string;
    meetingPlace: string;
    primaryCourse: {id: string; name: string; shortName: string} | null;
    institutionalLinks: Array<{id: string; label: string; url: string; unit: string}>;
  };
  channels: Array<{id: string; purpose: string; type: string; label: string; value: string; description: string; order: number}>;
  customFields: Array<{id: string; key: string; label: string; type: string; value: string; scope: string; description: string}>;
}

export function renderPublicContactHtml(inst: PublicInstitutional | null): string {
  if (!inst) {
    return '<div class="geapa-board-notice" role="status"><p>Os canais públicos oficiais e endereços institucionais ainda não foram publicados na Área Pública.</p><p>Consulte a Secretaria ou os documentos oficiais em <a href="#/documentos">Documentos e normas</a>.</p></div>';
  }
  const channels = inst.channels || [];
  const channelCards = channels.length
    ? `<div class="geapa-record-grid">${channels.map(c => {
        const isUrl = /^https:\/\//i.test(c.value);
        const isEmail = c.type === 'EMAIL' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value);
        const valueHtml = isUrl
          ? `<a href="${esc(c.value)}" target="_blank" rel="noopener noreferrer">${esc(c.value)}</a>`
          : isEmail
            ? `<a href="mailto:${esc(c.value)}">${esc(c.value)}</a>`
            : `<strong>${esc(c.value)}</strong>`;
        return `<article class="geapa-record" data-public-channel="${esc(c.id)}"><header class="geapa-record-head"><h3>${esc(c.label)}</h3>${badge(c.purpose === 'PRINCIPAL_CONTACT' ? 'Contato principal' : c.type === 'ADDRESS' ? 'Localização' : 'Canal público')}</header><p>${valueHtml}</p>${c.description ? `<p class="geapa-record-text">${esc(c.description)}</p>` : ''}</article>`;
      }).join('')}</div>`
    : '<p class="geapa-public-empty">Nenhum canal público divulgado no momento.</p>';

  const aff = inst.affiliation;
  const affPairs: Array<[string, string]> = [];
  if (aff.university) affPairs.push(['Universidade', `${aff.university}${aff.universityAcronym ? ' (' + aff.universityAcronym + ')' : ''}`]);
  if (aff.campus) affPairs.push(['Câmpus', aff.campus]);
  if (aff.institute) affPairs.push(['Instituto', `${aff.institute}${aff.instituteAcronym ? ' (' + aff.instituteAcronym + ')' : ''}`]);
  if (aff.primaryCourse?.name) affPairs.push(['Curso de vinculação principal', aff.primaryCourse.name]);
  if (aff.municipality || aff.stateCode) affPairs.push(['Município / UF', [aff.municipality, aff.stateCode].filter(Boolean).join(' – ')]);
  if (aff.address) affPairs.push(['Endereço institucional', aff.address]);
  if (aff.meetingPlace) affPairs.push(['Local de atividades', aff.meetingPlace]);

  const linksHtml = aff.institutionalLinks?.length
    ? `<section class="geapa-card-section"><h3>Links oficiais das unidades vinculadas</h3><ul>${aff.institutionalLinks.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>${l.unit ? ' · ' + esc(l.unit) : ''}</li>`).join('')}</ul></section>`
    : '';

  const customHtml = inst.customFields?.length
    ? `<section class="geapa-card-section"><h3>Informações institucionais complementares</h3>${detailFacts(inst.customFields.map(f => [f.label, f.value]))}</section>`
    : '';

  return `<section class="geapa-card-section" aria-labelledby="contato-channels-heading"><h3 id="contato-channels-heading">Canais oficiais de contato e divulgação</h3>${channelCards}</section>` +
    (affPairs.length ? `<section class="geapa-card-section" aria-labelledby="contato-aff-heading"><h3 id="contato-aff-heading">Vinculação acadêmica e institucional</h3>${detailFacts(affPairs)}</section>` : '') +
    linksHtml + customHtml;
}

export function hydratePublicInstitutionalShell(root: ParentNode | null, inst: PublicInstitutional | null): void {
  if (!root || !inst) return;
  const acronym = inst.identity?.officialAcronym || 'GEAPA';
  const univ = inst.affiliation?.universityAcronym || 'UFMT';
  const brandStrong = root.querySelector('.portal-brand strong');
  if (brandStrong) brandStrong.textContent = `Portal ${acronym}`;
  const brandSmall = root.querySelector('.portal-brand small');
  if (brandSmall) brandSmall.textContent = univ;
  const homeEyebrow = root.querySelector('#tela-inicio .eyebrow');
  if (homeEyebrow && inst.identity?.officialName) homeEyebrow.textContent = `${inst.identity.officialName} · ${univ}`;
  const footerBrand = root.querySelector('.portal-footer > span:first-child');
  if (footerBrand) footerBrand.textContent = inst.identity?.signatureText || `${acronym} · ${univ}`;
}

export const PUBLIC_SCHEMA_VERSION = 'geapa-public-v2.1';
export const PUBLIC_DOCUMENT_SCHEMA_VERSION = 'geapa-public-document-v1';
const ALLOWED_PAGE_IDS = ['home', 'about'];
const ALLOWED_SECTION_TYPES = ['TEXT', 'HERO', 'CTA', 'IMAGE_TEXT', 'DOCUMENT_LIST'];

export interface EditorialSection {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
  text?: string;
  imageUrl?: string;
  imageMediaId?: string;
  imageAlt?: string;
  buttonText?: string;
  buttonUrl?: string;
  order: number;
  published: boolean;
}

export interface PublicPage {
  id: string;
  schemaVersion: string;
  published: boolean;
  sanitized: boolean;
  revision: number;
  title: string;
  subtitle: string;
  sourceHash: string;
  sections: EditorialSection[];
}

export interface TimelineItem {
  id: string;
  schemaVersion: string;
  published: boolean;
  sanitized: boolean;
  year: number;
  date?: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageMediaId?: string;
  imageAlt?: string;
  order: number;
  revision: number;
  sourceHash: string;
}

export interface PublicDocumentStructuredSection {
  id: string;
  heading: string;
  body: string;
  items: readonly string[];
  links: readonly { label: string; href: string }[];
}

export interface PublicDocumentStructuredContent {
  schemaVersion: string;
  format: string;
  preamble?: string;
  sections: readonly PublicDocumentStructuredSection[];
}

export interface PublicDocumentVersion {
  versionId: string;
  versionLabel: string;
  versionNumber?: string;
  officialDenomination?: string;
  editorialRevision: number;
  approvedOn: string;
  effectiveFrom: string;
  publishedAt: number;
  summary: string;
  publicUrl: string;
  structuredContent?: PublicDocumentStructuredContent | null;
  officialSha256?: string;
  status: 'VIGENCIA_FUTURA' | 'HISTORICA' | 'SUBSTITUIDA';
}

export interface PendingEffectiveUpdate {
  operationKind: string;
  effectiveFrom: string;
  approvedOn?: string;
  officialDenomination?: string;
  notice: string;
}

export interface ReplacedPublicInstrument {
  instrumentId: string;
  code: string;
  title: string;
  status: 'SUBSTITUIDA';
  replacedEffectiveFrom: string;
  versions: PublicDocumentVersion[];
}

export interface OfficialFileIntegrity {
  officialSha256: string;
  custodyVerifiedByCore: boolean;
  externalUrlBytesVerified: false;
  correspondenceStatus: 'EXTERNAL_URL_DECLARED_UNVERIFIED_BYTES';
  note: string;
}

export interface PublicDocumentItem {
  id: string;
  schemaVersion: string;
  published: boolean;
  sanitized: boolean;
  type: string;
  documentCategory?: string;
  documentSubtype?: string;
  publicSlug?: string;
  canonicalFormat?: string;
  structuredContent?: PublicDocumentStructuredContent | null;
  manifestationMode?: string;
  parentDocumentId?: string;
  annexLabel?: string;
  versionNumber?: string;
  title: string;
  summary: string;
  status: string;
  year: number;
  publicUrl: string;
  order: number;
  versionLabel?: string;
  officialDenomination?: string;
  editorialRevision?: number;
  approvedOn?: string;
  effectiveFrom?: string;
  publishedAt?: number;
  officialSha256?: string;
  officialFileIntegrity?: OfficialFileIntegrity | null;
  pendingEffectiveUpdate?: PendingEffectiveUpdate | null;
  upcomingVersion?: PublicDocumentVersion | null;
  historicalVersions?: PublicDocumentVersion[];
  replacedInstruments?: ReplacedPublicInstrument[];
}

function sanitizeText(v: unknown, max = 8000): string {
  return String(v ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

function sanitizeUrl(v: unknown, imageOnly = false): string {
  const u = String(v ?? '').trim();
  if (/[\u0000-\u0020\u007f<>"'\\]/.test(u)) return '';
  if (!imageOnly && /^#\/[a-z0-9/-]+(?:\?[a-z0-9=&_-]+)?$/i.test(u)) return u;
  if (!imageOnly && /^\/documentos\/[a-z0-9._-]+\.pdf$/i.test(u)) return u;
  if (imageOnly) {
    return /^https:\/\/firebasestorage\.googleapis\.com(?::443)?(?:[/?#]|$)/i.test(u) && !/^https:\/\/[^/]*@/i.test(u)
      ? u.slice(0, 2000)
      : '';
  }
  return /^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(u) && !/^https:\/\/[^/]*@/i.test(u)
    ? u.slice(0, 2000)
    : '';
}

function sanitizeCivilDate(v: unknown): string {
  if (!v) return '';
  const text = String(v).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (isoMatch) {
    const d = new Date(`${text}T12:00:00Z`);
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text ? text : '';
  }
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (brMatch) {
    const iso = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    const d = new Date(`${iso}T12:00:00Z`);
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : '';
  }
  return '';
}

export function parsePublicSection(raw: unknown): EditorialSection | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('SECTION_INVALID');
  const record = raw as Record<string, unknown>;
  const type = String(record['type'] || 'TEXT');
  if (!ALLOWED_SECTION_TYPES.includes(type)) throw Error('SECTION_TYPE_UNSUPPORTED');
  if (record['published'] !== true) return null;
  const id = sanitizeText(record['id'], 100);
  if (!id) throw Error('SECTION_ID_REQUIRED');
  const order = Number(record['order']);
  if (!Number.isFinite(order)) throw Error('SECTION_ORDER_INVALID');
  const rawMedia = String(record['imageMediaId'] ?? '').trim();
  const imageMediaId = /^edm_[a-f0-9]{28}$/.test(rawMedia) ? rawMedia : '';

  return Object.freeze({
    id,
    type,
    title: sanitizeText(record['title'], 240),
    subtitle: sanitizeText(record['subtitle'], 600),
    text: type === 'DOCUMENT_LIST' ? '' : sanitizeText(record['text'], 8000),
    imageUrl: sanitizeUrl(record['imageUrl'], true),
    imageMediaId,
    imageAlt: sanitizeText(record['imageAlt'], 300),
    buttonText: sanitizeText(record['buttonText'], 100),
    buttonUrl: sanitizeUrl(record['buttonUrl'], false),
    order,
    published: true
  });
}

export function parsePublicPage(raw: unknown, expectedId?: string): PublicPage {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('PAGE_PAYLOAD_INVALID');
  const record = raw as Record<string, unknown>;
  if (expectedId && !ALLOWED_PAGE_IDS.includes(expectedId)) throw Error('PAGE_ID_NOT_PERMITTED');
  if (record['schemaVersion'] !== PUBLIC_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  if (record['published'] !== true || record['sanitized'] !== true) throw Error('PAGE_NOT_PUBLIC');
  const id = sanitizeText(record['id'], 80);
  if (expectedId && id !== expectedId) throw Error('PAGE_ID_MISMATCH');
  const sectionsRaw = record['sections'];
  if (!Array.isArray(sectionsRaw) || sectionsRaw.length > 30) throw Error('PAGE_SECTIONS_LIMIT');

  const sections = sectionsRaw
    .map(parsePublicSection)
    .filter((s): s is EditorialSection => s !== null)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    revision: Number(record['revision'] || 0),
    title: sanitizeText(record['title'], 240),
    subtitle: sanitizeText(record['subtitle'], 600),
    sourceHash: sanitizeText(record['sourceHash'], 100),
    sections
  });
}

export function parseTimelineItem(raw: unknown): TimelineItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('TIMELINE_ITEM_INVALID');
  const record = raw as Record<string, unknown>;
  if (record['schemaVersion'] !== PUBLIC_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  if (record['published'] !== true || record['sanitized'] !== true) return null;
  const id = sanitizeText(record['id'], 100);
  if (!id) throw Error('TIMELINE_ID_REQUIRED');
  const year = Number(record['year']);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw Error('TIMELINE_YEAR_INVALID');
  const order = Number(record['order']);
  if (!Number.isFinite(order)) throw Error('TIMELINE_ORDER_INVALID');
  const rawMedia = String(record['imageMediaId'] ?? '').trim();
  const imageMediaId = /^edm_[a-f0-9]{28}$/.test(rawMedia) ? rawMedia : '';

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    year,
    date: sanitizeCivilDate(record['date']),
    title: sanitizeText(record['title'], 240),
    description: sanitizeText(record['description'], 8000),
    imageUrl: sanitizeUrl(record['imageUrl'], true),
    imageMediaId,
    imageAlt: sanitizeText(record['imageAlt'], 300),
    order,
    revision: Number(record['revision'] || 0),
    sourceHash: sanitizeText(record['sourceHash'], 100)
  });
}

function parseStructuredContent(raw: unknown): PublicDocumentStructuredContent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r['schemaVersion'] !== 'institutional-doc-content-v1' || r['format'] !== 'SECTIONS_V1') return null;
  const rawSections = r['sections'];
  if (!Array.isArray(rawSections) || !rawSections.length || rawSections.length > 40) return null;
  const sections: PublicDocumentStructuredSection[] = [];
  for (const item of rawSections) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const s = item as Record<string, unknown>;
    const id = sanitizeText(s['id'], 48);
    const heading = sanitizeText(s['heading'], 160);
    const body = sanitizeText(s['body'], 8000);
    const items = Array.isArray(s['items']) ? s['items'].slice(0, 40).map(x => sanitizeText(x, 500)).filter(Boolean) : [];
    const links = Array.isArray(s['links'])
      ? s['links'].slice(0, 15).map(l => {
          if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
          const lk = l as Record<string, unknown>;
          const label = sanitizeText(lk['label'], 120);
          const href = sanitizeUrl(lk['href'], false);
          return label && href ? Object.freeze({ label, href }) : null;
        }).filter((x): x is { label: string; href: string } => x !== null)
      : [];
    if (!id || !heading || (!body && !items.length)) continue;
    sections.push(Object.freeze({ id, heading, body, items: Object.freeze(items), links: Object.freeze(links) }));
  }
  if (!sections.length) return null;
  const preamble = sanitizeText(r['preamble'], 2000);
  return Object.freeze({
    schemaVersion: 'institutional-doc-content-v1',
    format: 'SECTIONS_V1',
    ...(preamble ? { preamble } : {}),
    sections: Object.freeze(sections)
  });
}

function isPublicDocUrl(u: string): boolean {
  return u.startsWith('https://') || /^\/documentos\/[a-z0-9._-]+\.pdf$/i.test(u);
}

function parsePublicDocumentVersion(raw: unknown, category = 'NORMATIVE'): PublicDocumentVersion | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const versionId = sanitizeText(record['versionId'], 80);
  const candidateUrl = sanitizeUrl(record['publicUrl'], false);
  const publicUrl = isPublicDocUrl(candidateUrl) ? candidateUrl : '';
  const structuredContent = category !== 'NORMATIVE' ? parseStructuredContent(record['structuredContent']) : null;
  if (!versionId || (!publicUrl && !(category !== 'NORMATIVE' && structuredContent))) return null;
  const sha = /^[a-f0-9]{64}$/.test(String(record['officialSha256'] || '')) ? String(record['officialSha256']) : '';
  return Object.freeze({
    versionId,
    versionLabel: sanitizeText(record['versionLabel'], 40),
    versionNumber: sanitizeText(record['versionNumber'] || '', 24),
    officialDenomination: sanitizeText(record['officialDenomination'] || record['versionLabel'] || '', 200),
    editorialRevision: Number.isInteger(Number(record['editorialRevision'])) && Number(record['editorialRevision']) > 0 ? Number(record['editorialRevision']) : 1,
    approvedOn: sanitizeCivilDate(record['approvedOn']),
    effectiveFrom: sanitizeCivilDate(record['effectiveFrom']),
    publishedAt: Number.isSafeInteger(Number(record['publishedAt'])) ? Number(record['publishedAt']) : 0,
    summary: sanitizeText(record['summary'], 2000),
    publicUrl,
    structuredContent,
    officialSha256: sha,
    status: record['status'] === 'VIGENCIA_FUTURA' ? 'VIGENCIA_FUTURA' : record['status'] === 'SUBSTITUIDA' ? 'SUBSTITUIDA' : 'HISTORICA'
  });
}

function parsePendingEffectiveUpdate(raw: unknown): PendingEffectiveUpdate | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const effectiveFrom = sanitizeCivilDate(record['effectiveFrom']);
  if (!effectiveFrom) return null;
  return Object.freeze({
    operationKind: sanitizeText(record['operationKind'] || 'NORMATIVE_UPDATE', 40),
    effectiveFrom,
    approvedOn: sanitizeCivilDate(record['approvedOn']),
    officialDenomination: sanitizeText(record['officialDenomination'] || '', 200),
    notice: sanitizeText(record['notice'] || 'Há atualização normativa com vigência institucional em curso aguardando conclusão da publicação documental no Portal.', 500)
  });
}

export function parsePublicDocument(raw: unknown): PublicDocumentItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('PUBLIC_DOCUMENT_INVALID');
  const record = raw as Record<string, unknown>;
  if (record['schemaVersion'] !== PUBLIC_DOCUMENT_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  const rawStatus = String(record['status'] || '');
  if (record['published'] !== true || record['sanitized'] !== true || !['VIGENTE', 'VIGENCIA_FUTURA'].includes(rawStatus)) return null;
  const id = sanitizeText(record['id'], 100);
  const rawCat = sanitizeText(record['documentCategory'] || 'NORMATIVE', 32);
  const documentCategory = ['NORMATIVE', 'POLICY', 'GUIDANCE', 'REFERENCE'].includes(rawCat) ? rawCat : 'NORMATIVE';
  const structuredContent = documentCategory !== 'NORMATIVE' ? parseStructuredContent(record['structuredContent']) : null;
  const candidateUrl = sanitizeUrl(record['publicUrl'], false);
  const publicUrl = isPublicDocUrl(candidateUrl) ? candidateUrl : '';
  if (!id || (!publicUrl && !(documentCategory !== 'NORMATIVE' && structuredContent))) return null;
  const year = Number(record['year']);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) return null;
  const order = Number(record['order']);
  if (!Number.isFinite(order)) return null;
  const upcomingVersion = record['upcomingVersion'] ? parsePublicDocumentVersion(record['upcomingVersion'], documentCategory) : null;
  const historicalVersions = Array.isArray(record['historicalVersions'])
    ? record['historicalVersions'].slice(0, 30).map(v => parsePublicDocumentVersion(v, documentCategory)).filter((v): v is PublicDocumentVersion => v !== null)
    : [];
  const pendingEffectiveUpdate = record['pendingEffectiveUpdate'] ? parsePendingEffectiveUpdate(record['pendingEffectiveUpdate']) : null;
  const replacedInstruments = Array.isArray(record['replacedInstruments'])
    ? record['replacedInstruments'].slice(0, 20).map(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
        const r = item as Record<string, unknown>;
        const rid = sanitizeText(r['instrumentId'], 80);
        if (!rid) return null;
        return Object.freeze({
          instrumentId: rid,
          code: sanitizeText(r['code'], 40),
          title: sanitizeText(r['title'], 240),
          status: 'SUBSTITUIDA' as const,
          replacedEffectiveFrom: sanitizeCivilDate(r['replacedEffectiveFrom']),
          versions: Array.isArray(r['versions']) ? r['versions'].slice(0, 20).map(v => parsePublicDocumentVersion(v, 'NORMATIVE')).filter((v): v is PublicDocumentVersion => v !== null) : []
        });
      }).filter((x): x is ReplacedPublicInstrument => x !== null)
    : [];
  const officialSha256 = /^[a-f0-9]{64}$/.test(String(record['officialSha256'] || '')) ? String(record['officialSha256']) : '';
  const rawInt = record['officialFileIntegrity'] && typeof record['officialFileIntegrity'] === 'object' && !Array.isArray(record['officialFileIntegrity'])
    ? (record['officialFileIntegrity'] as Record<string, unknown>)
    : null;
  const officialFileIntegrity: OfficialFileIntegrity | null = officialSha256
    ? Object.freeze({
        officialSha256,
        custodyVerifiedByCore: rawInt ? rawInt['custodyVerifiedByCore'] === true : true,
        externalUrlBytesVerified: false as const,
        correspondenceStatus: 'EXTERNAL_URL_DECLARED_UNVERIFIED_BYTES' as const,
        note: sanitizeText(rawInt?.['note'] || 'O SHA-256 certifica exclusivamente o PDF oficial sob custódia imutável do Core; o Core não busca nem verifica os bytes da URL pública externa.', 400)
      })
    : null;

  const rawSlug = sanitizeText(record['publicSlug'] || '', 64);
  const publicSlug = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(rawSlug) ? rawSlug : '';

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_DOCUMENT_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    type: sanitizeText(record['type'], 100),
    documentCategory,
    documentSubtype: sanitizeText(record['documentSubtype'] || '', 64),
    publicSlug,
    canonicalFormat: sanitizeText(record['canonicalFormat'] || '', 32),
    structuredContent,
    manifestationMode: sanitizeText(record['manifestationMode'] || '', 32),
    parentDocumentId: sanitizeText(record['parentDocumentId'] || '', 64),
    annexLabel: sanitizeText(record['annexLabel'] || '', 80),
    versionNumber: sanitizeText(record['versionNumber'] || '', 24),
    title: sanitizeText(record['title'], 240),
    summary: sanitizeText(record['summary'], 2000),
    status: rawStatus,
    year,
    publicUrl,
    order,
    versionLabel: sanitizeText(record['versionLabel'] || '', 40),
    officialDenomination: sanitizeText(record['officialDenomination'] || record['versionLabel'] || '', 200),
    editorialRevision: Number.isInteger(Number(record['editorialRevision'])) && Number(record['editorialRevision']) > 0 ? Number(record['editorialRevision']) : 1,
    approvedOn: sanitizeCivilDate(record['approvedOn']),
    effectiveFrom: sanitizeCivilDate(record['effectiveFrom']),
    publishedAt: Number.isSafeInteger(Number(record['publishedAt'])) ? Number(record['publishedAt']) : 0,
    officialSha256,
    officialFileIntegrity,
    pendingEffectiveUpdate,
    upcomingVersion,
    historicalVersions,
    replacedInstruments
  });
}

function safePreviewSrc(url: string | undefined): string {
  if (!url) return '';
  if (/^https:\/\/firebasestorage\.googleapis\.com(?::443)?(?:[/?#]|$)/i.test(url)) return url;
  if (/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
  return '';
}

export function renderSectionHtml(s: EditorialSection, mediaPreviewUrls?: Record<string, string>): string {
  const previewSrc = s.imageMediaId && mediaPreviewUrls ? safePreviewSrc(mediaPreviewUrls[s.imageMediaId]) : '';
  const displaySrc = previewSrc || (s.imageUrl && /^https:\/\//.test(s.imageUrl) ? s.imageUrl : '');
  const isImage = Boolean(displaySrc);
  const altText = s.imageAlt || s.title;
  const hasButton = Boolean(s.buttonText && s.buttonUrl);
  const buttonExternal = Boolean(s.buttonUrl && /^https:\/\//.test(s.buttonUrl));

  let body = '';
  if (s.title) body += `<h3>${esc(s.title)}</h3>`;
  if (s.subtitle) body += `<p class="geapa-record-subtitle">${esc(s.subtitle)}</p>`;
  if (s.text) body += `<p class="geapa-record-text">${esc(s.text)}</p>`;
  if (isImage) {
    body += `<div class="geapa-record-media"><img src="${esc(displaySrc)}" alt="${esc(altText)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>`;
  }
  if (hasButton) {
    body += `<div class="geapa-record-actions"><a class="secondary-button" href="${esc(s.buttonUrl)}"${buttonExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(s.buttonText)}</a></div>`;
  }

  const typeClass = `geapa-section-${s.type.toLowerCase().replaceAll('_', '-')}`;
  return `<article class="geapa-record geapa-editorial-card ${typeClass}" data-section-id="${esc(s.id)}">${body}</article>`;
}

export function renderPublicPageHtml(page: PublicPage, mediaPreviewUrls?: Record<string, string>): string {
  const renderedSections = page.sections.map(s => renderSectionHtml(s, mediaPreviewUrls)).join('');
  return `<div class="geapa-public-page" data-public-page="${esc(page.id)}">${renderedSections || '<p>Nenhum conteúdo publicado nesta seção.</p>'}</div>`;
}

export function renderHomeEditorialHtml(page: PublicPage, mediaPreviewUrls?: Record<string, string>): string {
  const headerHtml = page.title
    ? `<header class="geapa-home-editorial-head"><h2>${esc(page.title)}</h2>${page.subtitle ? `<p>${esc(page.subtitle)}</p>` : ''}</header>`
    : '';
  return `<section class="geapa-home-editorial-section" aria-label="Destaques institucionais">${headerHtml}${renderPublicPageHtml(page, mediaPreviewUrls)}</section>`;
}

export function renderTimelineHtml(items: TimelineItem[], mediaPreviewUrls?: Record<string, string>): string {
  if (!items.length) {
    return '<p role="status">Nenhum marco institucional publicado na linha do tempo.</p>';
  }

  const cards = items.map(item => {
    const previewSrc = item.imageMediaId && mediaPreviewUrls ? safePreviewSrc(mediaPreviewUrls[item.imageMediaId]) : '';
    const displaySrc = previewSrc || (item.imageUrl && /^https:\/\//.test(item.imageUrl) ? item.imageUrl : '');
    const isImage = Boolean(displaySrc);
    const altText = item.imageAlt || item.title;
    const dateFormatted = item.date ? `<small class="geapa-timeline-date">${esc(formatDatePtBr(item.date, item.date))}</small>` : '';
    return `<article class="geapa-record geapa-timeline-card" data-timeline-id="${esc(item.id)}"><div class="geapa-timeline-badge">${badge(item.year, true)}${dateFormatted}</div><h3>${esc(item.title)}</h3><p class="geapa-record-text">${esc(item.description)}</p>${isImage ? `<div class="geapa-record-media"><img src="${esc(displaySrc)}" alt="${esc(altText)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>` : ''}</article>`;
  }).join('');

  return `<div class="geapa-timeline-grid">${cards}</div>`;
}

function formatBrDate(iso?: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

const PUBLIC_DOC_CATEGORIES: ReadonlyArray<readonly [string, string]> = [
  ['ALL', 'Todas as categorias'],
  ['NORMATIVE', 'Instrumentos normativos'],
  ['POLICY', 'Políticas institucionais'],
  ['GUIDANCE', 'Documentos orientativos'],
  ['REFERENCE', 'Documentos de referência']
];

export function resolvePublicDocumentSlug(hash: string): string {
  const clean = String(hash || '').replace(/^#\/?/, '').trim().split('?')[0] || '';
  if (clean === 'termos-de-uso' || clean === 'politica-de-privacidade') return clean;
  const m = /^(?:documentos|normas)\/([a-z0-9][a-z0-9_-]{1,62}[a-z0-9])$/i.exec(clean);
  return m ? m[1]!.toLowerCase() : '';
}

function renderStructuredContentHtml(sc: PublicDocumentStructuredContent): string {
  return `<div class="geapa-structured-doc" data-public-doc-structured>
    ${sc.preamble ? `<p class="geapa-doc-preamble">${esc(sc.preamble)}</p>` : ''}
    ${sc.sections.map(sec => `<section class="geapa-card-section" aria-labelledby="doc-sec-${esc(sec.id)}">
      <h4 id="doc-sec-${esc(sec.id)}">${esc(sec.heading)}</h4>
      ${sec.body ? `<p class="geapa-record-text">${esc(sec.body)}</p>` : ''}
      ${sec.items.length ? `<ul class="geapa-doc-list">${sec.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>` : ''}
      ${sec.links.length ? `<ul class="geapa-doc-links">${sec.links.map(l => `<li><a href="${esc(l.href)}"${/^https:\/\//i.test(l.href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(l.label)}</a></li>`).join('')}</ul>` : ''}
    </section>`).join('')}
  </div>`;
}

function matchDocumentBySlug(items: ReadonlyArray<PublicDocumentItem>, slug: string): PublicDocumentItem | null {
  if (!slug) return null;
  const exact = items.find(i => i.publicSlug === slug || i.id.toLowerCase() === slug);
  if (exact) return exact;
  if (slug === 'termos-de-uso') return items.find(i => i.documentSubtype === 'TERMOS_DE_USO') || null;
  if (slug === 'politica-de-privacidade') return items.find(i => i.documentSubtype === 'POLITICA_PRIVACIDADE') || null;
  return null;
}

export function renderPublicDocumentsHtml(
  items: PublicDocumentItem[],
  options: { category?: string; slug?: string } = {}
): string {
  const slug = String(options.slug || '').trim().toLowerCase();
  if (slug) {
    const found = matchDocumentBySlug(items, slug);
    if (!found) {
      return `<article class="geapa-card-section geapa-public-empty" data-public-doc-missing="${esc(slug)}" role="status">
        <h3>Documento não publicado no momento</h3>
        <p>Este documento institucional ainda não foi publicado oficialmente pelo GEAPA.</p>
        <p><a class="secondary-button" href="#/documentos">Voltar para Documentos e normas</a></p>
      </article>`;
    }
    const statusLabel = found.status === 'VIGENCIA_FUTURA'
      ? 'Publicada · Vigência futura'
      : found.pendingEffectiveUpdate
        ? 'Edição anterior · Atualização já vigente em publicação'
        : 'Vigente';
    const detailTone = found.status === 'VIGENCIA_FUTURA' || Boolean(found.pendingEffectiveUpdate) ? 'pending' : 'completed';
    const pendingEffectiveHtml = found.pendingEffectiveUpdate
      ? `<div class="geapa-board-notice" role="status" data-document-pending-effective><strong>Atenção — atualização institucional já vigente (${esc(formatBrDate(found.pendingEffectiveUpdate.effectiveFrom))}):</strong> ${esc(found.pendingEffectiveUpdate.notice)}</div>`
      : '';
    const effectiveFormatted = found.effectiveFrom ? (formatDatePtBr(found.effectiveFrom, '') || formatBrDate(found.effectiveFrom)) : '';
    const approvedFormatted = found.approvedOn ? (formatDatePtBr(found.approvedOn, '') || formatBrDate(found.approvedOn)) : '';
    const publishedFormatted = found.publishedAt && found.publishedAt > 0 ? (formatDatePtBr(found.publishedAt, '') || '') : '';
    const detailMeta = [
      approvedFormatted ? `Deliberação: ${approvedFormatted}` : '',
      publishedFormatted ? `Publicado em ${publishedFormatted}` : '',
      effectiveFormatted ? `Vigência a partir de ${effectiveFormatted}` : ''
    ].filter(Boolean);
    const versionDisplay = found.versionNumber ? `v${found.versionNumber}` : (found.officialDenomination || found.versionLabel || '');
    return `<article class="geapa-card-section geapa-public-doc-detail" data-public-doc-detail="${esc(found.id)}">
      <p><a href="#/documentos">← Todos os documentos públicos</a></p>
      <div class="geapa-timeline-badge">${statusBadge(statusLabel, detailTone)}<small>${esc(found.type)} · ${esc(found.year)}${versionDisplay ? ` · ${esc(versionDisplay)}` : ''}</small></div>
      <h3>${esc(found.title)}</h3>
      ${detailMeta.length ? `<p class="geapa-eyebrow">${esc(detailMeta.join(' · '))}</p>` : ''}
      ${pendingEffectiveHtml}
      ${found.summary ? `<p class="geapa-record-text">${esc(found.summary)}</p>` : ''}
      ${found.structuredContent ? renderStructuredContentHtml(found.structuredContent) : ''}
      ${found.officialSha256 && found.officialFileIntegrity?.custodyVerifiedByCore !== false ? `<details class="geapa-tech-details" data-document-sha256><summary>Integridade do PDF oficial (SHA-256)</summary><p class="geapa-detail-note">SHA-256 do PDF oficial custodiado pelo Core: <code>${esc(found.officialSha256)}</code></p></details>` : ''}
      ${found.publicUrl ? `<div class="geapa-record-actions"><a class="secondary-button" href="${esc(found.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir PDF público</a></div>` : ''}
      ${found.historicalVersions?.length ? `<details class="geapa-document-history" data-document-history><summary>Versões históricas anteriores (${found.historicalVersions.length})</summary><ul>${found.historicalVersions.map(h => `<li><strong>${esc(h.versionNumber ? `v${h.versionNumber}` : (h.officialDenomination || h.versionLabel || h.versionId))}</strong> · Histórica${h.effectiveFrom ? ` · Vigência: ${esc(formatBrDate(h.effectiveFrom))}` : ''}${h.summary ? ` — ${esc(h.summary)}` : ''}${h.publicUrl ? ` · <a href="${esc(h.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir PDF</a>` : ''}</li>`).join('')}</ul></details>` : ''}
    </article>`;
  }

  if (!items.length) {
    return '<p role="status" class="geapa-public-empty">Nenhum documento normativo público vigente está disponível no momento.</p>';
  }

  const activeCategory = PUBLIC_DOC_CATEGORIES.some(([c]) => c === options.category) ? (options.category || 'ALL') : 'ALL';
  const filtered = activeCategory === 'ALL'
    ? items
    : items.filter(i => (i.documentCategory || 'NORMATIVE') === activeCategory);

  const filterBar = `<nav class="geapa-module-tabs institutional-tabs" aria-label="Filtrar documentos públicos por categoria" data-public-doc-filters>
    ${PUBLIC_DOC_CATEGORIES.map(([catId, catLabel]) => {
      const count = catId === 'ALL' ? items.length : items.filter(i => (i.documentCategory || 'NORMATIVE') === catId).length;
      if (catId !== 'ALL' && count === 0) return '';
      return `<button type="button" role="tab" aria-selected="${activeCategory === catId ? 'true' : 'false'}" data-public-doc-category="${catId}">${esc(catLabel)} (${count})</button>`;
    }).filter(Boolean).join('')}
  </nav>`;

  const guidanceRef = '<p class="geapa-board-notice">Para consultar o <strong>Guia de Eixos Temáticos</strong> oficial, acesse a página dedicada em <a href="#/eixos-tematicos">Eixos temáticos</a> (fonte pública canônica).</p>';

  const cards = filtered.map(item => {
    const statusLabel = item.status === 'VIGENCIA_FUTURA'
      ? 'Publicada · Vigência futura'
      : item.pendingEffectiveUpdate
        ? 'Edição anterior · Atualização já vigente em publicação'
        : 'Vigente';
    const statusTone = item.status === 'VIGENCIA_FUTURA' || Boolean(item.pendingEffectiveUpdate) ? 'pending' : 'completed';
    const denom = item.versionNumber ? `v${item.versionNumber}` : (item.officialDenomination || (item.versionLabel ? `Versão ${item.versionLabel}` : ''));
    const approvedFormatted = item.approvedOn ? (formatDatePtBr(item.approvedOn, '') || formatBrDate(item.approvedOn)) : '';
    const effectiveFormatted = item.effectiveFrom ? (formatDatePtBr(item.effectiveFrom, '') || formatBrDate(item.effectiveFrom)) : '';
    const metaParts = [
      denom ? `${denom}${item.editorialRevision && item.editorialRevision > 1 ? ` (rev. documental ${item.editorialRevision})` : ''}` : '',
      approvedFormatted ? `Deliberação: ${approvedFormatted}` : '',
      effectiveFormatted ? `Vigência: ${effectiveFormatted}` : ''
    ].filter(Boolean);
    const pendingEffectiveHtml = item.pendingEffectiveUpdate
      ? `<div class="geapa-board-notice" role="status" data-document-pending-effective><strong>Atenção — atualização institucional já vigente (${esc(formatBrDate(item.pendingEffectiveUpdate.effectiveFrom))}):</strong> ${esc(item.pendingEffectiveUpdate.notice)}</div>`
      : '';
    const shaHtml = item.officialSha256 && item.officialFileIntegrity?.custodyVerifiedByCore !== false
      ? `<details class="geapa-tech-details" data-document-sha256><summary>Integridade do PDF oficial (SHA-256)</summary><p class="geapa-detail-note">SHA-256 do PDF oficial custodiado pelo Core: <code>${esc(item.officialSha256)}</code> · Link externo declarado (bytes da URL externa não são verificados automaticamente pelo Core).</p></details>`
      : '';
    const upcomingHtml = item.upcomingVersion
      ? `<div class="geapa-board-notice" data-document-upcoming><strong>Nova versão publicada com vigência futura (${esc(item.upcomingVersion.officialDenomination || item.upcomingVersion.versionLabel)}):</strong> início da vigência em ${esc(formatBrDate(item.upcomingVersion.effectiveFrom))}. ${item.upcomingVersion.summary ? esc(item.upcomingVersion.summary) + ' ' : ''}${item.upcomingVersion.publicUrl ? `<a href="${esc(item.upcomingVersion.publicUrl)}" target="_blank" rel="noopener noreferrer">Consultar versão futura</a>` : ''}</div>`
      : '';
    const historyHtml = item.historicalVersions && item.historicalVersions.length
      ? `<details class="geapa-document-history" data-document-history><summary>Versões históricas anteriores (${item.historicalVersions.length})</summary><ul>${item.historicalVersions.map(h => `<li><strong>${esc(h.versionNumber ? `v${h.versionNumber}` : (h.officialDenomination || h.versionLabel || h.versionId))}</strong> · Histórica${h.effectiveFrom ? ` · Vigência: ${esc(formatBrDate(h.effectiveFrom))}` : ''}${h.summary ? ` — ${esc(h.summary)}` : ''}${h.officialSha256 ? ` · SHA-256: <code>${esc(h.officialSha256.slice(0, 16))}…</code>` : ''}${h.publicUrl ? ` · <a href="${esc(h.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir versão histórica</a>` : ''}</li>`).join('')}</ul></details>`
      : '';
    const replacedHtml = item.replacedInstruments && item.replacedInstruments.length
      ? `<details class="geapa-document-history" data-document-replaced><summary>Instrumentos substituídos (${item.replacedInstruments.length})</summary><ul>${item.replacedInstruments.map(r => `<li><strong>${esc(r.title)} (${esc(r.code)})</strong> · Substituída${r.replacedEffectiveFrom ? ` em ${esc(formatBrDate(r.replacedEffectiveFrom))}` : ''}${r.versions.length ? ' · ' + r.versions.map(v => `<a href="${esc(v.publicUrl)}" target="_blank" rel="noopener noreferrer">${esc(v.officialDenomination || v.versionLabel)}</a>`).join(', ') : ''}</li>`).join('')}</ul></details>`
      : '';
    const detailLink = item.publicSlug || item.structuredContent
      ? `<a class="primary-button compact-button" href="#/documentos/${esc(item.publicSlug || item.id.toLowerCase())}">Ler documento no Portal</a>`
      : '';
    const externalLink = item.publicUrl
      ? `<a class="secondary-button" href="${esc(item.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir documento público</a>`
      : '';
    return `<article class="geapa-record geapa-document-card" data-document-id="${esc(item.id)}" data-document-status="${esc(item.status)}" data-document-category="${esc(item.documentCategory || 'NORMATIVE')}"><div class="geapa-timeline-badge">${statusBadge(statusLabel, statusTone)}<small>${esc(item.type)} · ${esc(item.year)}</small></div><h3>${esc(item.title)}</h3>${metaParts.length ? `<p class="geapa-eyebrow">${esc(metaParts.join(' · '))}</p>` : ''}${pendingEffectiveHtml}${item.summary ? `<p class="geapa-record-text">${esc(item.summary)}</p>` : ''}${shaHtml}<div class="geapa-record-actions">${detailLink}${externalLink}</div>${upcomingHtml}${historyHtml}${replacedHtml}</article>`;
  }).join('');

  return `${filterBar}${guidanceRef}<div class="geapa-record-grid">${cards || '<p role="status">Nenhum documento publicado nesta categoria.</p>'}</div>`;
}

type Host = Window & {
  PortalGeapaNavigation?: {
    getRotaAtual: () => string;
  };
};

let generation = 0;
let shellHydrated = false;
let selectedDocCategory = 'ALL';
let cachedPublicDocs: PublicDocumentItem[] = [];
const route = (): string => (typeof window === 'undefined' ? '' : (window as Host).PortalGeapaNavigation?.getRotaAtual() || '');
const active = (): boolean => ['inicio', 'sobre', 'historia', 'normas', 'contato'].includes(route());

async function load(force = false): Promise<void> {
  const currentRoute = route();
  if (!active()) return;

  const epoch = ++generation;
  try {
    const url = '/assets/act-command/public-pages.mjs';
    const service = await import(url);
    if ((force || !shellHydrated) && typeof service.readPublicInstitutional === 'function') {
      const inst: PublicInstitutional | null = await service.readPublicInstitutional(force).catch(() => null);
      if (epoch !== generation || route() !== currentRoute) return;
      if (inst && typeof document !== 'undefined') {
        hydratePublicInstitutionalShell(document, inst);
        shellHydrated = true;
      }
    }
  } catch { /* fallback static shell preserved */ }
  if (epoch !== generation || route() !== currentRoute) return;

  if (currentRoute === 'inicio') {
    const homeEl = document.getElementById('home-editorial-content');
    if (!homeEl) return;
    try {
      const url = '/assets/act-command/public-pages.mjs';
      const service = await import(url);
      const pageData: PublicPage | null = await service.readPublicPageOptional('home');
      if (epoch !== generation || route() !== 'inicio') return;
      if (!pageData || !pageData.sections.length) {
        homeEl.hidden = true;
        homeEl.replaceChildren();
        homeEl.removeAttribute('data-home-editorial-published');
        return;
      }
      homeEl.innerHTML = renderHomeEditorialHtml(pageData);
      homeEl.hidden = false;
      homeEl.dataset.homeEditorialPublished = 'true';
    } catch {
      if (epoch === generation && route() === 'inicio') {
        homeEl.hidden = true;
        homeEl.replaceChildren();
        homeEl.removeAttribute('data-home-editorial-published');
      }
    }
    return;
  }

  const el = document.getElementById('placeholder-content');
  if (!el) return;
  el.textContent = 'Consultando informações institucionais…';

  try {
    const url = '/assets/act-command/public-pages.mjs';
    const service = await import(url);

    if (currentRoute === 'sobre') {
      const inst: PublicInstitutional | null = typeof service.readPublicInstitutional === 'function' ? await service.readPublicInstitutional(force).catch(() => null) : null;
      if (epoch !== generation || route() !== 'sobre') return;
      const defaultSubtitle = inst?.identity?.shortDescription || 'Grupo de Estudos e Apoio à Produção Agrícola da UFMT.';
      try {
        const pageData: PublicPage = await service.readPublicPage('about');
        if (epoch !== generation || route() !== 'sobre') return;

        el.innerHTML =
          header(
            pageData.title || `Sobre o ${inst?.identity?.officialAcronym || 'GEAPA'}`,
            pageData.subtitle || defaultSubtitle,
            '<button type="button" data-public-refresh>Atualizar</button>',
            'sobre-heading',
            'Área Pública'
          ) +
          '<nav class="geapa-public-shortcuts" aria-label="Navegação rápida"><a href="#/historia">História / Linha do tempo</a> · <a href="#/eixos-tematicos">Eixos temáticos</a> · <a href="#/equipe">Equipe</a> · <a href="#/documentos">Documentos e normas</a> · <a href="#/contato">Contato</a></nav>' +
          renderPublicPageHtml(pageData);
      } catch (inner: unknown) {
        if (epoch !== generation || route() !== 'sobre') return;
        const code = (inner as {code?: string})?.code;
        if (code === 'PAGE_NOT_PUBLISHED') {
          el.innerHTML =
            header(`Sobre o ${inst?.identity?.officialAcronym || 'GEAPA'}`, defaultSubtitle, '<button type="button" data-public-refresh>Atualizar</button>', 'sobre-heading', 'Área Pública') +
            '<nav class="geapa-public-shortcuts" aria-label="Navegação rápida"><a href="#/historia">História / Linha do tempo</a> · <a href="#/eixos-tematicos">Eixos temáticos</a> · <a href="#/equipe">Equipe</a> · <a href="#/documentos">Documentos e normas</a> · <a href="#/contato">Contato</a></nav>' +
            (inst?.identity?.institutionalDescription ? `<section class="geapa-card-section"><p>${esc(inst.identity.institutionalDescription)}</p>${inst.identity.mission ? `<p><strong>Missão:</strong> ${esc(inst.identity.mission)}</p>` : ''}${inst.identity.vision ? `<p><strong>Visão:</strong> ${esc(inst.identity.vision)}</p>` : ''}</section>` : '<p role="status" class="geapa-public-empty">Conteúdo institucional ainda não publicado nesta seção.</p>');
          return;
        }
        throw inner;
      }
    } else if (currentRoute === 'contato') {
      const inst: PublicInstitutional | null = typeof service.readPublicInstitutional === 'function' ? await service.readPublicInstitutional(force).catch(() => null) : null;
      if (epoch !== generation || route() !== 'contato') return;
      el.innerHTML =
        header(
          'Contato e referências institucionais',
          `${inst?.identity?.officialName || 'GEAPA'} · ${[inst?.affiliation?.universityAcronym || 'UFMT', inst?.affiliation?.campus].filter(Boolean).join(' — ')}`,
          '<button type="button" data-public-refresh>Atualizar</button>',
          'contato-heading',
          'Área Pública'
        ) +
        '<nav class="geapa-public-shortcuts" aria-label="Navegação rápida"><a href="#/sobre">Sobre</a> · <a href="#/equipe">Equipe</a> · <a href="#/documentos">Documentos e normas</a> · <a href="#/eixos-tematicos">Eixos temáticos</a></nav>' +
        renderPublicContactHtml(inst);
    } else if (currentRoute === 'historia') {
      const timelineItems: TimelineItem[] = await service.readPublicTimeline();
      if (epoch !== generation || route() !== 'historia') return;

      el.innerHTML =
        header(
          'História e Linha do Tempo',
          'Conheça a trajetória e os principais marcos históricos do GEAPA.',
          '<button type="button" data-public-refresh>Atualizar</button>',
          'historia-heading',
          'Área Pública'
        ) +
        renderTimelineHtml(timelineItems);
    } else if (currentRoute === 'normas') {
      const documents: PublicDocumentItem[] = await service.readPublicDocuments();
      if (epoch !== generation || route() !== 'normas') return;
      cachedPublicDocs = documents;
      const slug = typeof window !== 'undefined' ? resolvePublicDocumentSlug(window.location.hash) : '';

      el.innerHTML =
        header(
          'Documentos e normas',
          'Instrumentos normativos, políticas institucionais e documentos públicos vigentes do GEAPA.',
          '<button type="button" data-public-refresh>Atualizar</button>',
          'normas-heading',
          'Área Pública'
        ) +
        '<p class="geapa-board-notice">Documentos públicos vigentes, versões com vigência futura e histórico consolidado pelo Core.</p>' +
        renderPublicDocumentsHtml(documents, { category: selectedDocCategory, slug });
    }
  } catch {
    if (epoch === generation && active()) {
      el.innerHTML =
        '<p role="alert">Conteúdo institucional temporariamente indisponível. Você pode continuar navegando pelo Portal.</p>' +
        '<button type="button" class="secondary-button" data-public-refresh>Tentar novamente</button>';
    }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('portal:navigationchange', () => {
    generation++;
    if (active()) void load();
  });

  document.addEventListener('portal:public-content-updated', () => {
    generation++;
    shellHydrated = false;
    if (active()) void load(true);
  });

  document.addEventListener('click', e => {
    if (!active() || !(e.target instanceof Element)) return;
    if (e.target.closest('[data-public-refresh]')) {
      shellHydrated = false;
      void load(true);
      return;
    }
    const catBtn = e.target.closest<HTMLElement>('[data-public-doc-category]');
    if (catBtn && route() === 'normas') {
      selectedDocCategory = catBtn.dataset.publicDocCategory || 'ALL';
      const el = document.getElementById('placeholder-content');
      if (el) {
        const slug = typeof window !== 'undefined' ? resolvePublicDocumentSlug(window.location.hash) : '';
        el.innerHTML =
          header(
            'Documentos e normas',
            'Instrumentos normativos, políticas institucionais e documentos públicos vigentes do GEAPA.',
            '<button type="button" data-public-refresh>Atualizar</button>',
            'normas-heading',
            'Área Pública'
          ) +
          '<p class="geapa-board-notice">Documentos públicos vigentes, versões com vigência futura e histórico consolidado pelo Core.</p>' +
          renderPublicDocumentsHtml(cachedPublicDocs, { category: selectedDocCategory, slug });
      }
    }
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
      if (route() === 'normas') void load();
    });
  }

  if (active()) void load();
}
