'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_PUBLIC_PDFS = [
  {
    name: 'termos-de-uso-v1.1.pdf',
    sha256: '23d7600a08c921c1d1dde791ddbbf9d03b6f7ab5b0336feb1007a531577f9b26'
  },
  {
    name: 'politica-de-privacidade-v1.1.pdf',
    sha256: '8d787eb78f96608d3a48409c75eea7892a9c9bd17c101234303898230ad18936'
  }
];
const FORBIDDEN_INTERNAL_SHA256 = '363ad111367b5f3099425cf3a51b87e2c1ac81258e6521de8f9e66951abf1c88';

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test('Only the two verified PUBLIC PDFs exist in public/, dist/dev/ and dist/prod/; zero Política Interna v2.2', () => {
  for (const base of ['public/documentos', 'dist/dev/documentos', 'dist/prod/documentos']) {
    const dir = path.join(ROOT, base);
    a.ok(fs.existsSync(dir), `${base} must exist`);
    for (const spec of EXPECTED_PUBLIC_PDFS) {
      const full = path.join(dir, spec.name);
      a.ok(fs.existsSync(full), `${base}/${spec.name} must exist`);
      a.equal(sha256File(full), spec.sha256, `${base}/${spec.name} SHA-256 mismatch`);
    }
    const files = fs.readdirSync(dir);
    a.deepEqual(files.sort(), EXPECTED_PUBLIC_PDFS.map(s => s.name).sort(), `${base} must only contain the two public PDFs`);
  }

  for (const rootDir of ['public', 'dist', 'src']) {
    for (const file of walkFiles(path.join(ROOT, rootDir))) {
      const base = path.basename(file).toLowerCase();
      a.ok(!/politica[-_ ]interna/.test(base), `Forbidden internal policy filename in ${file}`);
      if (base.endsWith('.pdf')) {
        a.notEqual(sha256File(file), FORBIDDEN_INTERNAL_SHA256, `Forbidden Política Interna v2.2 PDF detected in ${file}`);
      }
    }
  }
});

test('People directory shows separated academic reference and GEAPA entry date labels', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/people-directory.mts'), 'utf8');
  a.ok(src.includes("'Semestre aplicável'"));
  a.ok(!src.includes("'Origem do cálculo'"));
  a.ok(!src.includes("'Situação da revisão'"));
  a.ok(src.includes("'Semestre letivo de referência'"));
  a.ok(src.includes("'Semestre de ingresso na instituição'"));
  a.ok(src.includes("'Data de entrada no GEAPA'"));
  a.ok(!src.includes("'Período acadêmico atual'"));
});

test('Modal coordination: manifestation dialog emits close event and notifications bell listens to it', () => {
  const dlgSrc = fs.readFileSync(path.join(ROOT, 'src/components/document-manifestations-dialog.mts'), 'utf8');
  a.ok(dlgSrc.includes("portal:document-manifestations-dialog-closed"));
  a.ok(dlgSrc.includes('^\\/documentos\\/[A-Za-z0-9._-]+\\.pdf$'));
  const bellSrc = fs.readFileSync(path.join(ROOT, 'src/components/notifications-bell.mts'), 'utf8');
  a.ok(bellSrc.includes("portal:document-manifestations-dialog-closed"));
});

test('Sidebar hides Gestão Institucional for EGRESSO without board/institutional hints', () => {
  const adminSrc = fs.readFileSync(path.join(ROOT, 'dist/prod/assets/act-ui/admin-navigation.mjs'), 'utf8')
    .replace(/^import .*;$/mg, '')
    .replace(/export (function|const)/g, '$1');
  const adminCtx = vm.createContext({
    window: { PortalDevContext: { authenticated: true, accessPending: false, act: { available: true, board: false, navigation: { schemaVersion: 'admin-navigation-hints-v1', director: false, validUntil: Date.now() + 60000, routes: {} } } } },
    document: { getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] },
    esc: v => v, openDetailDialog() {}, closeDetailDialog() {}, setTimeout: () => 1, clearTimeout() {}, Date
  });
  vm.runInContext(adminSrc, adminCtx);

  const window = {
    location: { hash: '' },
    addEventListener() {},
    PortalAdminNavigation: adminCtx.window.PortalAdminNavigation,
    PortalDevContext: {
      authenticated: true,
      accessPending: false,
      members: { available: true, canReadDirectory: false },
      act: { available: true, board: false, institutionalOnly: false, navigation: { schemaVersion: 'admin-navigation-hints-v1', director: false, validUntil: Date.now() + 60000, routes: {} } }
    }
  };
  const navEl = { innerHTML: '', children: [], querySelector: () => null, querySelectorAll: () => [] };
  const document = {
    readyState: 'loading',
    addEventListener() {},
    getElementById: () => null,
    querySelector: sel => (sel === '[data-portal-nav]' ? navEl : null),
    querySelectorAll: () => [],
    dispatchEvent() {}
  };
  const c = vm.createContext({ window, document, CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } }, accessIsPending: () => false, Date });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/session/navigation.mjs'), 'utf8').replace(/^import .*;\r?\n/, ''), c);
  window.PortalGeapaNavigation.atualizarMenu();
  a.equal(navEl.innerHTML.includes('Gestão Institucional'), false, 'Sidebar must hide Gestão Institucional for EGRESSO');
  a.equal(navEl.innerHTML.includes('institutional-'), false, 'Sidebar must not expose institutional-* routes to EGRESSO');
});

test('Visitor #/configuracoes hides #estado-acesso BLOCKED banner and #personal-toggle uses strong border token', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/design-system.css'), 'utf8');
  a.ok(css.includes('#portal-app[data-route-id="configuracoes"][data-route-public="true"] #estado-acesso[data-state="BLOCKED"]'));
  a.match(css, /#personal-toggle\s*\{[^}]*--geapa-border-control/);
});

test('Both public-pages normalization layers preserve same-origin /documentos/*.pdf URLs', () => {
  const svcSrc = fs.readFileSync(path.join(ROOT, 'src/services/public-pages.mjs'), 'utf8');
  const cmpSrc = fs.readFileSync(path.join(ROOT, 'src/components/public-pages.mts'), 'utf8');
  a.ok(svcSrc.includes('function isPublicDocUrl('));
  a.ok(!svcSrc.includes("candidateUrl.startsWith('https://')"));
  a.ok(cmpSrc.includes('function isPublicDocUrl('));
  a.ok(!cmpSrc.includes("candidateUrl.startsWith('https://')"));
  a.ok(cmpSrc.includes('^\\/documentos\\/[a-z0-9._-]+\\.pdf$'));
});

test('notifications-bell defers dialog sync via setTimeout and member-privacy-section keeps reqGen + queuedRefresh', () => {
  const bellSrc = fs.readFileSync(path.join(ROOT, 'src/components/notifications-bell.mts'), 'utf8');
  a.match(bellSrc, /portal:document-manifestations-dialog-closed[\s\S]{0,120}setTimeout/);
  const privSrc = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  a.ok(privSrc.includes('let queuedRefresh = false;'));
  a.ok(privSrc.includes('const reqGen = privacyCacheGeneration;'));
  a.ok(privSrc.includes('const isReqValid = () => active && reqGen === privacyCacheGeneration'));
});

test('Documentary UI separates deliberation date (optional/indeterminate), evidence recording, publication and vigência', () => {
  const wsSrc = fs.readFileSync(path.join(ROOT, 'src/components/institutional-documents-workspace.mts'), 'utf8');
  a.ok(wsSrc.includes('name="approvedOn"'));
  a.ok(wsSrc.includes('Indeterminada na evidência registrada'));
  a.ok(wsSrc.includes("['Registro da evidência', fmtTs(v.evidenceRecordedAt)]"));
  a.ok(wsSrc.includes("['Publicado em', fmtTs(v.publishedAt)]"));
  a.ok(wsSrc.includes("['Início da vigência', fmtCivil(v.effectiveFrom)]"));
  a.ok(wsSrc.includes("...(category === 'POLICY' ? { approvalReference: val('approvalReference') || null, approvedOn: val('approvedOn') || null } : {})"));

  const pubSrc = fs.readFileSync(path.join(ROOT, 'src/components/public-pages.mts'), 'utf8');
  a.ok(pubSrc.includes('Deliberação: ${approvedFormatted}'));
  a.ok(!pubSrc.includes('Aprovação: ${approvedFormatted}'));
  a.ok(pubSrc.includes('Publicado em ${publishedFormatted}'));
  a.ok(pubSrc.includes('Vigência a partir de ${effectiveFormatted}'));
});

test('Settings public docs shortcut distinguishes VIGENCIA_FUTURA from VIGENTE, and OFFICIAL_PDF hides structured block', () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/components/portal-settings-public.mts'), 'utf8');
  a.ok(settingsSrc.includes("p.status === 'VIGENCIA_FUTURA'"));
  a.ok(settingsSrc.includes('Publicada com vigência a partir de'));
  a.ok(settingsSrc.includes('Versão pública vigente disponível para consulta.'));
  const footerSrc = fs.readFileSync(path.join(ROOT, 'src/components/portal-footer.mts'), 'utf8');
  a.ok(footerSrc.includes('effectiveFrom: terms.effectiveFrom'));
  a.ok(footerSrc.includes('effectiveFrom: privacy.effectiveFrom'));

  const wsSrc = fs.readFileSync(path.join(ROOT, 'src/components/institutional-documents-workspace.mts'), 'utf8');
  a.ok(wsSrc.includes('[data-doc-structured-block]'));
  a.ok(wsSrc.includes("const isPdfOnly = fmt === 'OFFICIAL_PDF';"));
  a.ok(wsSrc.includes('el.hidden = isPdfOnly;'));
  a.ok(wsSrc.includes("const structuredContent = canonicalFormat === 'OFFICIAL_PDF' ? null : parseStructuredSections(form);"));
});
