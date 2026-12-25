import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {initializeFirestore,doc,getDocFromServer,collection,query,where,limit,getDocsFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {loadConfig,PROJECT} from '../physical-560120e5c1fbb33e/config.mjs';
import {devAppCheck} from './dev-app-check.mjs';
import {specializedReadersConfig} from './specialized-readers-config.mjs';

export const PUBLIC_SCHEMA_VERSION = 'geapa-public-v2.1';
export const PUBLIC_DOCUMENT_SCHEMA_VERSION = 'geapa-public-document-v1';
export const PUBLIC_INSTITUTIONAL_SCHEMA_VERSION = 'geapa-public-institutional-v1';
const ALLOWED_PAGE_IDS = ['home', 'about'];
const ALLOWED_SECTION_TYPES = ['TEXT', 'HERO', 'CTA', 'IMAGE_TEXT', 'DOCUMENT_LIST'];

function sanitizeText(v, max = 8000) {
  return String(v ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

function sanitizeUrl(v, imageOnly = false) {
  const u = String(v ?? '').trim();
  if (/[\u0000-\u0020\u007f<>"'\\]/.test(u)) return '';
  if (!imageOnly && /^#\/[a-z0-9/-]+(?:\?[a-z0-9=&_-]+)?$/i.test(u)) return u;
  if (!imageOnly && /^\/documentos\/[a-z0-9._-]+\.pdf$/i.test(u)) return u;
  if (imageOnly) {
    return /^https:\/\/firebasestorage\.googleapis\.com(?::443)?(?:[/?#]|$)/i.test(u) && !/^https:\/\/[^/]*@/i.test(u)
      ? u.slice(0, 2000) : '';
  }
  return /^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(u) && !/^https:\/\/[^/]*@/i.test(u)
    ? u.slice(0, 2000) : '';
}

function sanitizeCivilDate(v) {
  if (!v) return '';
  const text = String(v).trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    if (br) match = [text, br[3], br[2], br[1]];
  }
  if (!match) return '';
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : '';
}

export function normalizePublicSection(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('SECTION_INVALID');
  const type = String(raw.type || 'TEXT');
  if (!ALLOWED_SECTION_TYPES.includes(type)) throw Error('SECTION_TYPE_UNSUPPORTED');
  if (raw.published !== true) return null;
  const id = sanitizeText(raw.id, 100);
  if (!id) throw Error('SECTION_ID_REQUIRED');
  const order = Number(raw.order);
  if (!Number.isFinite(order)) throw Error('SECTION_ORDER_INVALID');
  const rawMedia = String(raw.imageMediaId ?? '').trim();
  const imageMediaId = /^edm_[a-f0-9]{28}$/.test(rawMedia) ? rawMedia : '';

  return Object.freeze({
    id,
    type,
    title: sanitizeText(raw.title, 240),
    subtitle: sanitizeText(raw.subtitle, 600),
    text: type === 'DOCUMENT_LIST' ? '' : sanitizeText(raw.text, 8000),
    imageUrl: sanitizeUrl(raw.imageUrl, true),
    imageMediaId,
    imageAlt: sanitizeText(raw.imageAlt, 300),
    buttonText: sanitizeText(raw.buttonText, 100),
    buttonUrl: sanitizeUrl(raw.buttonUrl, false),
    order,
    published: true
  });
}

export function normalizePublicPage(raw, expectedId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('PAGE_PAYLOAD_INVALID');
  if (expectedId && !ALLOWED_PAGE_IDS.includes(expectedId)) throw Error('PAGE_ID_NOT_PERMITTED');
  if (raw.schemaVersion !== PUBLIC_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  if (raw.published !== true || raw.sanitized !== true) throw Error('PAGE_NOT_PUBLIC');
  const id = sanitizeText(recordId(raw), 80);
  if (expectedId && id !== expectedId) throw Error('PAGE_ID_MISMATCH');
  if (!Array.isArray(raw.sections) || raw.sections.length > 30) throw Error('PAGE_SECTIONS_LIMIT');

  const sections = raw.sections
    .map(normalizePublicSection)
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    revision: Number(raw.revision || 0),
    title: sanitizeText(raw.title, 240),
    subtitle: sanitizeText(raw.subtitle, 600),
    sourceHash: sanitizeText(raw.sourceHash, 100),
    sections
  });
}

function recordId(raw) {
  return raw.id;
}

export function normalizeTimelineItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('TIMELINE_ITEM_INVALID');
  if (raw.schemaVersion !== PUBLIC_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  if (raw.published !== true || raw.sanitized !== true) return null;
  const id = sanitizeText(raw.id, 100);
  if (!id) throw Error('TIMELINE_ID_REQUIRED');
  const year = Number(raw.year);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw Error('TIMELINE_YEAR_INVALID');
  const order = Number(raw.order);
  if (!Number.isFinite(order)) throw Error('TIMELINE_ORDER_INVALID');
  const rawMedia = String(raw.imageMediaId ?? '').trim();
  const imageMediaId = /^edm_[a-f0-9]{28}$/.test(rawMedia) ? rawMedia : '';

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    year,
    date: sanitizeCivilDate(raw.date),
    title: sanitizeText(raw.title, 240),
    description: sanitizeText(raw.description, 8000),
    imageUrl: sanitizeUrl(raw.imageUrl, true),
    imageMediaId,
    imageAlt: sanitizeText(raw.imageAlt, 300),
    order,
    revision: Number(raw.revision || 0),
    sourceHash: sanitizeText(raw.sourceHash, 100)
  });
}

function sanitizeStructuredContent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.schemaVersion !== 'institutional-doc-content-v1' || raw.format !== 'SECTIONS_V1') return null;
  if (!Array.isArray(raw.sections) || !raw.sections.length || raw.sections.length > 40) return null;
  const sections = raw.sections.map(s => {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    const id = sanitizeText(s.id, 48);
    const heading = sanitizeText(s.heading, 160);
    const body = sanitizeText(s.body, 8000);
    const items = Array.isArray(s.items) ? s.items.slice(0, 40).map(x => sanitizeText(x, 500)).filter(Boolean) : [];
    const links = Array.isArray(s.links) ? s.links.slice(0, 15).map(l => {
      if (!l || typeof l !== 'object') return null;
      const label = sanitizeText(l.label, 120);
      const href = sanitizeUrl(l.href, false);
      return label && href ? Object.freeze({ label, href }) : null;
    }).filter(Boolean) : [];
    if (!id || !heading || (!body && !items.length)) return null;
    return Object.freeze({ id, heading, body, items: Object.freeze(items), links: Object.freeze(links) });
  }).filter(Boolean);
  if (!sections.length) return null;
  const preamble = sanitizeText(raw.preamble, 2000);
  return Object.freeze({
    schemaVersion: 'institutional-doc-content-v1',
    format: 'SECTIONS_V1',
    ...(preamble ? { preamble } : {}),
    sections: Object.freeze(sections)
  });
}

function isPublicDocUrl(u) {
  return u.startsWith('https://') || /^\/documentos\/[a-z0-9._-]+\.pdf$/i.test(u);
}

function normalizePublicDocumentVersion(raw, category = 'NORMATIVE') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidateUrl = sanitizeUrl(raw.publicUrl, false);
  const publicUrl = isPublicDocUrl(candidateUrl) ? candidateUrl : '';
  const versionId = sanitizeText(raw.versionId, 80);
  const structuredContent = category !== 'NORMATIVE' ? sanitizeStructuredContent(raw.structuredContent) : null;
  const hasStructured = !!structuredContent;
  if (!versionId || (!publicUrl && !(category !== 'NORMATIVE' && hasStructured))) return null;
  const sha = /^[a-f0-9]{64}$/.test(String(raw.officialSha256 || '')) ? String(raw.officialSha256) : '';
  return Object.freeze({
    versionId,
    versionLabel: sanitizeText(raw.versionLabel, 40),
    versionNumber: sanitizeText(raw.versionNumber, 24),
    officialDenomination: sanitizeText(raw.officialDenomination || raw.versionLabel || '', 200),
    editorialRevision: Number.isInteger(raw.editorialRevision) && raw.editorialRevision > 0 ? raw.editorialRevision : 1,
    approvedOn: sanitizeCivilDate(raw.approvedOn),
    effectiveFrom: sanitizeCivilDate(raw.effectiveFrom),
    publishedAt: Number.isSafeInteger(raw.publishedAt) ? raw.publishedAt : 0,
    summary: sanitizeText(raw.summary, 2000),
    publicUrl,
    structuredContent,
    officialSha256: sha,
    status: raw.status === 'VIGENCIA_FUTURA' ? 'VIGENCIA_FUTURA' : raw.status === 'SUBSTITUIDA' ? 'SUBSTITUIDA' : 'HISTORICA'
  });
}

function normalizePendingEffectiveUpdate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const effectiveFrom = sanitizeCivilDate(raw.effectiveFrom);
  if (!effectiveFrom) return null;
  return Object.freeze({
    operationKind: sanitizeText(raw.operationKind || 'NORMATIVE_UPDATE', 40),
    effectiveFrom,
    approvedOn: sanitizeCivilDate(raw.approvedOn),
    officialDenomination: sanitizeText(raw.officialDenomination || '', 200),
    notice: sanitizeText(raw.notice || 'Há atualização normativa com vigência institucional em curso aguardando conclusão da publicação documental no Portal.', 500)
  });
}

export function normalizePublicDocument(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('PUBLIC_DOCUMENT_INVALID');
  if (raw.schemaVersion !== PUBLIC_DOCUMENT_SCHEMA_VERSION) throw Error('SCHEMA_VERSION_MISMATCH');
  if (raw.published !== true || raw.sanitized !== true || !['VIGENTE', 'VIGENCIA_FUTURA'].includes(raw.status)) return null;
  const id = sanitizeText(raw.id, 100);
  const rawCat = sanitizeText(raw.documentCategory || 'NORMATIVE', 32);
  const documentCategory = ['NORMATIVE', 'POLICY', 'GUIDANCE', 'REFERENCE'].includes(rawCat) ? rawCat : 'NORMATIVE';
  const structuredContent = documentCategory !== 'NORMATIVE' ? sanitizeStructuredContent(raw.structuredContent) : null;
  const candidateUrl = sanitizeUrl(raw.publicUrl, false);
  const publicUrl = isPublicDocUrl(candidateUrl) ? candidateUrl : '';
  if (!id || (!publicUrl && !(documentCategory !== 'NORMATIVE' && structuredContent))) return null;
  const year = Number(raw.year);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) return null;
  const order = Number(raw.order);
  if (!Number.isFinite(order)) return null;
  const upcomingVersion = raw.upcomingVersion ? normalizePublicDocumentVersion(raw.upcomingVersion, documentCategory) : null;
  const historicalVersions = Array.isArray(raw.historicalVersions)
    ? raw.historicalVersions.slice(0, 30).map(v => normalizePublicDocumentVersion(v, documentCategory)).filter(Boolean)
    : [];
  const pendingEffectiveUpdate = raw.pendingEffectiveUpdate ? normalizePendingEffectiveUpdate(raw.pendingEffectiveUpdate) : null;
  const replacedInstruments = Array.isArray(raw.replacedInstruments)
    ? raw.replacedInstruments.slice(0, 20).map(r => {
        if (!r || typeof r !== 'object') return null;
        const rid = sanitizeText(r.instrumentId, 80);
        if (!rid) return null;
        return Object.freeze({
          instrumentId: rid,
          code: sanitizeText(r.code, 40),
          title: sanitizeText(r.title, 240),
          status: 'SUBSTITUIDA',
          replacedEffectiveFrom: sanitizeCivilDate(r.replacedEffectiveFrom),
          versions: Array.isArray(r.versions) ? r.versions.slice(0, 20).map(v => normalizePublicDocumentVersion(v, 'NORMATIVE')).filter(Boolean) : []
        });
      }).filter(Boolean)
    : [];
  const officialSha256 = /^[a-f0-9]{64}$/.test(String(raw.officialSha256 || '')) ? String(raw.officialSha256) : '';
  const rawInt = raw.officialFileIntegrity && typeof raw.officialFileIntegrity === 'object' ? raw.officialFileIntegrity : null;
  const officialFileIntegrity = officialSha256 ? Object.freeze({
    officialSha256,
    custodyVerifiedByCore: rawInt ? rawInt.custodyVerifiedByCore === true : true,
    externalUrlBytesVerified: false,
    correspondenceStatus: 'EXTERNAL_URL_DECLARED_UNVERIFIED_BYTES',
    note: sanitizeText(rawInt?.note || 'O SHA-256 certifica exclusivamente o PDF oficial sob custódia imutável do Core; o Core não busca nem verifica os bytes da URL pública externa.', 400)
  }) : null;
  const rawSlug = sanitizeText(raw.publicSlug || '', 64);
  const publicSlug = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(rawSlug) ? rawSlug : '';

  return Object.freeze({
    id,
    schemaVersion: PUBLIC_DOCUMENT_SCHEMA_VERSION,
    published: true,
    sanitized: true,
    type: sanitizeText(raw.type, 100),
    documentCategory,
    documentSubtype: sanitizeText(raw.documentSubtype || '', 64),
    publicSlug,
    canonicalFormat: sanitizeText(raw.canonicalFormat || '', 32),
    structuredContent,
    manifestationMode: sanitizeText(raw.manifestationMode || '', 32),
    parentDocumentId: sanitizeText(raw.parentDocumentId || '', 64),
    annexLabel: sanitizeText(raw.annexLabel || '', 80),
    versionNumber: sanitizeText(raw.versionNumber || '', 24),
    title: sanitizeText(raw.title, 240),
    summary: sanitizeText(raw.summary, 2000),
    status: raw.status,
    validityState: raw.status,
    year,
    publicUrl,
    order,
    versionLabel: sanitizeText(raw.versionLabel || '', 40),
    officialDenomination: sanitizeText(raw.officialDenomination || raw.versionLabel || '', 200),
    editorialRevision: Number.isInteger(raw.editorialRevision) && raw.editorialRevision > 0 ? raw.editorialRevision : 1,
    approvedOn: sanitizeCivilDate(raw.approvedOn),
    effectiveFrom: sanitizeCivilDate(raw.effectiveFrom),
    publishedAt: Number.isSafeInteger(raw.publishedAt) ? raw.publishedAt : 0,
    officialSha256,
    officialFileIntegrity,
    pendingEffectiveUpdate,
    upcomingVersion,
    historicalVersions,
    replacedInstruments
  });
}

export function createPublicPagesReader({db, sdk}) {
  if (!db || !sdk) throw Error('READER_DEPENDENCIES_REQUIRED');
  return Object.freeze({
    async getPage(id) {
      if (!ALLOWED_PAGE_IDS.includes(id)) throw Error('PAGE_NOT_FOUND');
      const snap = await sdk.getDocFromServer(sdk.doc(db, 'publicPages/' + id));
      if (!snap.exists()) {
        const err = Error('Conteúdo da página ainda não publicado.');
        err.code = 'PAGE_NOT_PUBLISHED';
        throw err;
      }
      return normalizePublicPage(snap.data(), id);
    },
    async getPageOptional(id) {
      if (!ALLOWED_PAGE_IDS.includes(id)) throw Error('PAGE_NOT_FOUND');
      const snap = await sdk.getDocFromServer(sdk.doc(db, 'publicPages/' + id));
      if (!snap.exists()) return null;
      return normalizePublicPage(snap.data(), id);
    },
    async getTimeline() {
      const q = sdk.query(
        sdk.collection(db, 'publicTimeline'),
        sdk.where('published', '==', true),
        sdk.where('sanitized', '==', true),
        sdk.where('schemaVersion', '==', PUBLIC_SCHEMA_VERSION),
        sdk.limit(101)
      );
      const snap = await sdk.getDocsFromServer(q);
      if (snap.size > 100) throw Error('TIMELINE_LIMIT_EXCEEDED');
      return snap.docs
        .map(d => normalizeTimelineItem(d.data()))
        .filter(Boolean)
        .sort((a, b) => a.order - b.order || a.year - b.year || a.id.localeCompare(b.id));
    },
    async getDocuments() {
      const buildQuery = (status) => sdk.query(
        sdk.collection(db, 'publicDocuments'),
        sdk.where('published', '==', true),
        sdk.where('sanitized', '==', true),
        sdk.where('schemaVersion', '==', PUBLIC_DOCUMENT_SCHEMA_VERSION),
        sdk.where('status', '==', status),
        sdk.limit(101)
      );
      const vigentesSnap = await sdk.getDocsFromServer(buildQuery('VIGENTE'));
      if (vigentesSnap.size > 100) throw Error('DOCUMENTS_LIMIT_EXCEEDED');
      let futureDocs = [];
      try {
        const futureSnap = await sdk.getDocsFromServer(buildQuery('VIGENCIA_FUTURA'));
        if (futureSnap.size <= 100) futureDocs = futureSnap.docs;
      } catch {
        // Backward compatible with rulesets restricted to VIGENTE only.
      }
      const byId = new Map();
      for (const d of [...vigentesSnap.docs, ...futureDocs]) {
        const parsed = normalizePublicDocument(d.data());
        if (parsed) byId.set(parsed.id, parsed);
      }
      return [...byId.values()]
        .sort((a, b) => a.order - b.order || b.year - a.year || a.id.localeCompare(b.id));
    },
    async getInstitutional() {
      try {
        const snap = await sdk.getDocFromServer(sdk.doc(db, 'publicInstitutional', 'current'));
        if (!snap.exists()) return null;
        const d = snap.data();
        if (!d || d.schemaVersion !== PUBLIC_INSTITUTIONAL_SCHEMA_VERSION || d.published !== true || d.sanitized !== true) return null;
        const safeChannels = (Array.isArray(d.channels) ? d.channels : [])
          .filter(c => c && c.type !== 'WHATSAPP_GROUP' && !String(c.purpose || '').startsWith('WHATSAPP_') && !/(?:chat\.whatsapp\.com|joinchat|token=|invite\?)/i.test(String(c.value || '')))
          .map(c => Object.freeze({
            id: sanitizeText(c.id, 64),
            purpose: sanitizeText(c.purpose, 64),
            type: sanitizeText(c.type, 32),
            label: sanitizeText(c.label, 120),
            value: sanitizeText(c.value, 500),
            description: sanitizeText(c.description, 400),
            order: Number(c.order || 0)
          }))
          .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        const aff = d.affiliation || {};
        const ident = d.identity || {};
        return Object.freeze({
          schemaVersion: PUBLIC_INSTITUTIONAL_SCHEMA_VERSION,
          id: 'current',
          sourceRevision: Number(d.sourceRevision || 0),
          identity: Object.freeze({
            officialName: sanitizeText(ident.officialName, 200),
            officialAcronym: sanitizeText(ident.officialAcronym, 40),
            foundedAt: sanitizeCivilDate(ident.foundedAt),
            institutionalNature: sanitizeText(ident.institutionalNature, 500),
            purposes: sanitizeText(ident.purposes, 3000),
            mission: sanitizeText(ident.mission, 1500),
            vision: sanitizeText(ident.vision, 1500),
            values: sanitizeText(ident.values, 1500),
            slogan: sanitizeText(ident.slogan, 300),
            shortDescription: sanitizeText(ident.shortDescription, 600),
            institutionalDescription: sanitizeText(ident.institutionalDescription, 4000),
            logoUrl: sanitizeUrl(ident.logoUrl, false),
            logoAlt: sanitizeText(ident.logoAlt, 180),
            signatureText: sanitizeText(ident.signatureText, 300)
          }),
          affiliation: Object.freeze({
            university: sanitizeText(aff.university, 200),
            universityAcronym: sanitizeText(aff.universityAcronym, 40),
            campus: sanitizeText(aff.campus, 180),
            institute: sanitizeText(aff.institute, 200),
            instituteAcronym: sanitizeText(aff.instituteAcronym, 40),
            municipality: sanitizeText(aff.municipality, 120),
            stateCode: sanitizeText(aff.stateCode, 4),
            address: sanitizeText(aff.address, 400),
            meetingPlace: sanitizeText(aff.meetingPlace, 240),
            primaryCourse: aff.primaryCourse ? Object.freeze({ id: sanitizeText(aff.primaryCourse.id, 64), name: sanitizeText(aff.primaryCourse.name, 160), shortName: sanitizeText(aff.primaryCourse.shortName, 60) }) : null,
            institutionalLinks: (Array.isArray(aff.institutionalLinks) ? aff.institutionalLinks : []).map(l => ({ id: sanitizeText(l.id, 64), label: sanitizeText(l.label, 120), url: sanitizeUrl(l.url, false), unit: sanitizeText(l.unit, 120) })).filter(l => l.url)
          }),
          channels: Object.freeze(safeChannels),
          customFields: Object.freeze((Array.isArray(d.customFields) ? d.customFields : []).map(f => ({ id: sanitizeText(f.id, 64), key: sanitizeText(f.key, 64), label: sanitizeText(f.label, 120), type: sanitizeText(f.type, 32), value: sanitizeText(f.value, 500), scope: sanitizeText(f.scope, 32), description: sanitizeText(f.description, 300) })))
        });
      } catch {
        return null;
      }
    }
  });
}

let readyReader;
async function getReader() {
  return readyReader ??= (async () => {
    const config = await loadConfig();
    if (config.projectId !== PROJECT) throw Error('DESTINATION_INVALID');
    const app = getApps().find(a => a.name === 'GEAPA_PUBLIC_PAGES') || initializeApp(config, 'GEAPA_PUBLIC_PAGES');
    await devAppCheck(app, specializedReadersConfig.siteKey);
    const db = initializeFirestore(app, {experimentalForceLongPolling: true});
    return createPublicPagesReader({
      db,
      sdk: {doc, getDocFromServer, collection, query, where, limit, getDocsFromServer}
    });
  })().catch(e => {
    readyReader = null;
    throw e;
  });
}

export async function readPublicPage(pageId) {
  const reader = await getReader();
  return reader.getPage(pageId);
}

export async function readPublicPageOptional(pageId) {
  const reader = await getReader();
  return reader.getPageOptional(pageId);
}

export async function readPublicTimeline() {
  const reader = await getReader();
  return reader.getTimeline();
}

export async function readPublicDocuments(_force = false) {
  const reader = await getReader();
  return reader.getDocuments();
}

let cachedInstitutional;
export async function readPublicInstitutional(force = false) {
  if (!force && cachedInstitutional) return cachedInstitutional;
  const req = (async () => {
    try {
      const reader = await getReader();
      const res = await reader.getInstitutional();
      if (!res && cachedInstitutional === req) cachedInstitutional = null;
      return res;
    } catch {
      if (cachedInstitutional === req) cachedInstitutional = null;
      return null;
    }
  })();
  cachedInstitutional = req;
  return req;
}
