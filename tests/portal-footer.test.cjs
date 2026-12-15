'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const loadFooter = () => import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/portal-footer.mjs')).href);

function sampleInstitutional() {
  return {
    schemaVersion: 'geapa-public-institutional-v1',
    id: 'current',
    identity: {
      officialName: 'Grupo de Estudos e Apoio à Produção Agrícola',
      officialAcronym: 'GEAPA',
      foundedAt: '2022-05-18',
      institutionalNature: 'Grupo acadêmico',
      purposes: 'Ensino, pesquisa e extensão',
      mission: 'Missão.',
      vision: 'Visão.',
      values: 'Valores.',
      slogan: 'Slogan',
      shortDescription: 'GEAPA · UFMT',
      institutionalDescription: 'Descrição',
      logoUrl: '',
      logoAlt: 'GEAPA',
      signatureText: 'GEAPA · UFMT — Câmpus Universitário de Sinop'
    },
    affiliation: {
      university: 'Universidade Federal de Mato Grosso',
      universityAcronym: 'UFMT',
      campus: 'Câmpus Universitário de Sinop',
      institute: 'ICAA',
      instituteAcronym: 'ICAA',
      municipality: 'Sinop',
      stateCode: 'MT',
      address: 'Av. Alexandre Ferronato, 1200',
      meetingPlace: 'ICAA',
      primaryCourse: { id: 'AGRO', name: 'Agronomia', shortName: 'Agronomia' },
      institutionalLinks: [{ id: 'L1', label: 'Portal UFMT', url: 'https://www.ufmt.br', unit: 'UFMT' }]
    },
    channels: [
      { id: 'CH_PUB', purpose: 'PRINCIPAL_CONTACT', type: 'EMAIL', label: 'E-mail oficial', value: 'contato@example.org', description: '', order: 1 },
      { id: 'CH_INSTA', purpose: 'PUBLIC_SOCIAL', type: 'INSTAGRAM', label: 'Instagram institucional', value: 'https://instagram.com/geapa', description: '', order: 2 },
      { id: 'CH_ADDR', purpose: 'PHYSICAL_ADDRESS', type: 'ADDRESS', label: 'Sede acadêmica', value: 'Av. Alexandre Ferronato, 1200', description: '', order: 3 },
      { id: 'CH_BOARD', visibility: 'BOARD', purpose: 'WHATSAPP_BOARD_GROUP', type: 'WHATSAPP_GROUP', label: 'Diretoria privado', value: 'https://chat.whatsapp.com/SECRET', description: '', order: 4 },
      { id: 'CH_MEM', visibility: 'MEMBERS', showInPublic: false, purpose: 'MEMBERS_FORUM', type: 'LINK', label: 'Fórum interno', value: 'https://example.org/interno', description: '', order: 5 }
    ],
    customFields: []
  };
}

function makeFooterDom() {
  return new JSDOM(`<!doctype html><html><body>
    <main id="portal-app" data-route-public="true" data-route-id="inicio"></main>
    <footer class="portal-footer" data-footer-variant="public">
      <span data-footer-brand>GEAPA</span>
      <div class="geapa-footer-dynamic" data-footer-dynamic></div>
      <div class="geapa-footer-meta">
        <button type="button" data-footer-changelog>O que há de novo</button>
        <span data-footer-version></span>
        <strong class="environment-badge" data-environment-badge hidden></strong>
      </div>
    </footer>
  </body></html>`);
}

test('Public footer hides unpublished legal links, displays public channels only, and preserves environment badge and brand span', async () => {
  const mod = await loadFooter();
  const dom = makeFooterDom();
  const footer = dom.window.document.querySelector('.portal-footer');
  const badge = dom.window.document.querySelector('[data-environment-badge]');
  badge.hidden = false;
  badge.textContent = 'DEV';

  mod.applyFooterState(footer, {
    isPublic: true,
    inst: sampleInstitutional(),
    docs: [],
    editorialVersion: '2026.12.15.1'
  });

  assert.equal(footer.dataset.footerVariant, 'public');
  assert.equal(footer.querySelector(':scope > span:first-child').textContent, 'GEAPA · UFMT — Câmpus Universitário de Sinop');
  assert(footer.querySelector('img.geapa-footer-logo')?.getAttribute('src') === '/assets/icons/icon-192.png');
  assert(footer.textContent.includes('contato@example.org'));
  assert(footer.textContent.includes('Instagram institucional'));
  assert(footer.querySelector('svg.geapa-svg-icon'));
  assert(!footer.innerHTML.includes('Alexandre Ferronato'));
  assert(!footer.innerHTML.includes('SECRET'));
  assert(!footer.innerHTML.includes('Fórum interno'));
  assert(footer.textContent.includes('v2026.12.15.1'));
  assert(!footer.innerHTML.includes('Termos de Uso'));
  assert(!footer.innerHTML.includes('Política de Privacidade'));
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, 'DEV');
  dom.window.close();
});

test('Public and authenticated footers dynamically surface published policy links and preserve non-fixed layout rules', async () => {
  const mod = await loadFooter();
  const dom = makeFooterDom();
  const footer = dom.window.document.querySelector('.portal-footer');

  const docs = [
    {
      id: 'POL_TERMOS',
      schemaVersion: 'geapa-public-document-v1',
      published: true,
      sanitized: true,
      type: 'Política Institucional',
      documentCategory: 'POLICY',
      documentSubtype: 'TERMOS_DE_USO',
      publicSlug: 'termos-de-uso',
      title: 'Termos de Uso',
      summary: 'Vigentes.',
      status: 'VIGENTE',
      year: 2026,
      publicUrl: '',
      order: 1
    }
  ];

  mod.applyFooterState(footer, {
    isPublic: false,
    inst: sampleInstitutional(),
    docs,
    editorialVersion: '2026.12.15.1'
  });

  assert.equal(footer.dataset.footerVariant, 'authenticated');
  assert(footer.innerHTML.includes('href="#/documentos/termos-de-uso"'));
  assert(footer.innerHTML.includes('Termos de Uso'));
  assert(!footer.innerHTML.includes('Política de Privacidade'));
  assert(footer.querySelector('[data-footer-changelog]'));

  const css = fs.readFileSync(path.join(root, 'src/styles/design-system.css'), 'utf8');
  assert(css.includes('.portal-footer {') && css.includes('position: static;'));
  assert(css.includes('@media (max-width: 899px)') && css.includes('@media (max-width: 599px)') && css.includes('@media (max-width: 359px)'));
  assert(css.includes('@media (pointer: coarse)') && css.includes('min-height: var(--geapa-control-min-height)'));
  assert(css.includes('.geapa-footer-identity') && css.includes('grid-column: 1 / -1'));
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  assert(!html.includes('secondary-button compact-button geapa-footer-changelog-btn'));
  dom.window.close();
});
