'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

function sampleRegistryView(overrides = {}) {
  return {
    schemaVersion: 'institutional-registry-view-v1',
    configured: true,
    registryEnabled: true,
    publicationEnabled: true,
    revision: 3,
    policyRevision: 2,
    identity: {
      officialName: 'Grupo de Estudos e Apoio à Produção Agrícola',
      officialAcronym: 'GEAPA',
      foundedAt: '2022-05-18',
      institutionalNature: 'Grupo de estudos acadêmico sem fins lucrativos vinculado à UFMT.',
      purposes: 'Ensino, pesquisa e extensão em produção agrícola.',
      mission: 'Articular conhecimento técnico e prático.',
      vision: 'Referência regional em ciências agrárias.',
      values: 'Ética, rigor e transparência.',
      slogan: '"Cultivar o Conhecimento Para Colher Sabedoria"',
      shortDescription: 'GEAPA · UFMT Sinop (ICAA).',
      institutionalDescription: 'Grupo de estudos fundado em Sinop-MT.',
      logoUrl: 'https://example.org/logo.png',
      logoAlt: 'Logotipo oficial do GEAPA',
      brandIdentity: {
        primaryColor: '#167d0a',
        secondaryColor: '#5c371a',
        accentColor: '#183f32',
        darkColor: '#163226',
        signatureText: 'GEAPA · UFMT — Câmpus Universitário de Sinop'
      }
    },
    affiliation: {
      university: 'Universidade Federal de Mato Grosso',
      universityAcronym: 'UFMT',
      campus: 'Câmpus Universitário de Sinop',
      institute: 'Instituto de Ciências Agrárias e Ambientais',
      instituteAcronym: 'ICAA',
      primaryCourseId: 'AGRONOMIA_UFMT_SINOP',
      otherAffiliations: [],
      municipality: 'Sinop',
      stateCode: 'MT',
      address: 'Av. Alexandre Ferronato, nº 1.200, Sinop–MT',
      meetingPlace: 'ICAA — Bloco B',
      institutionalLinks: [{ id: 'LNK_1', label: 'Portal UFMT', url: 'https://www.ufmt.br', unit: 'UFMT' }],
      publicVisibility: { showAddress: true, showUniversity: true, showInstitute: true, showPrimaryCourse: true }
    },
    channels: [
      {
        id: 'CH_PRINCIPAL_EMAIL',
        purpose: 'PRINCIPAL_CONTACT',
        type: 'EMAIL',
        label: 'Secretaria GEAPA',
        value: 'secretaria@ufmt.example.org',
        redacted: false,
        description: 'Canal institucional principal.',
        visibility: 'PUBLIC',
        active: true,
        essential: true,
        order: 0,
        showInPublic: true,
        showInMemberArea: true,
        showInCommunications: true,
        audienceTypes: ['MEMBRO_EFETIVO', 'MEMBRO_INGRESSANTE']
      },
      {
        id: 'CH_WA_BOARD',
        purpose: 'WHATSAPP_BOARD_GROUP',
        type: 'WHATSAPP_GROUP',
        label: 'Grupo Diretoria',
        value: null,
        redacted: true,
        description: 'Restrito à Diretoria.',
        visibility: 'BOARD',
        active: true,
        essential: false,
        order: 1,
        showInPublic: false,
        showInMemberArea: false,
        showInCommunications: false,
        audienceTypes: ['MEMBRO_EFETIVO']
      }
    ],
    customFields: [
      {
        id: 'CF_1',
        key: 'horario_reunioes',
        label: 'Horário das reuniões',
        type: 'TEXT',
        value: 'Segundas-feiras às 18h',
        scope: 'IDENTITY',
        tier: 'OPTIONAL',
        visibility: 'PUBLIC',
        order: 0,
        active: true,
        description: 'Agenda regular'
      }
    ],
    courses: [
      {
        id: 'AGRONOMIA_UFMT_SINOP',
        revision: 2,
        name: 'Agronomia',
        shortName: 'Agronomia',
        institution: 'UFMT',
        campus: 'Câmpus Universitário de Sinop',
        academicUnit: 'ICAA',
        level: 'GRADUACAO',
        patterns: [
          {
            id: 'PAT_801',
            courseId: 'AGRONOMIA_UFMT_SINOP',
            institution: 'UFMT',
            campus: 'Câmpus Universitário de Sinop',
            mask: '######801###',
            length: 12,
            active: true,
            applicableFrom: null,
            applicableTo: null,
            provenance: 'EVIDENCIA_UFMT',
            history: [{ action: 'PATTERN_CREATE', at: Date.parse('2026-12-01T10:00:00Z'), mask: '######801###', active: true }]
          }
        ],
        rgaCodes: [{ code: '801', active: true }],
        active: true,
        eligibleForIngress: true,
        definedEligible: true,
        isPrimaryAffiliation: true,
        supportsDocumentaryIdentification: false,
        normativeBasis: 'Ata AGE 26/11/2026',
        history: [{ action: 'COURSE_UPSERT', at: Date.parse('2026-12-01T10:00:00Z'), basis: 'Inicialização V1', eligibleForIngress: true }]
      },
      {
        id: 'ZOOTECNIA_HISTORICA',
        revision: 1,
        name: 'Zootecnia (Histórico)',
        shortName: 'Zootecnia',
        institution: 'UFMT',
        campus: 'Câmpus Universitário de Sinop',
        academicUnit: 'ICAA',
        level: 'GRADUACAO',
        patterns: [],
        rgaCodes: [],
        active: false,
        eligibleForIngress: false,
        definedEligible: false,
        isPrimaryAffiliation: false,
        supportsDocumentaryIdentification: false,
        normativeBasis: 'Inativado após revisão cadastral',
        history: []
      }
    ],
    primaryCourseId: 'AGRONOMIA_UFMT_SINOP',
    warnings: [],
    history: [{ action: 'IDENTITY_EDITORIAL_UPDATE', section: 'identity', targetId: 'current', roleKey: 'DIRETOR_COMUNICACAO', at: Date.parse('2026-12-02T14:00:00Z'), basis: '' }],
    editingPermissions: {
      canEditEditorialIdentity: true,
      canEditConstitutiveIdentity: false,
      canManageChannels: true,
      canManageBoardChannels: false,
      canEditAffiliation: false,
      canManageCourses: true,
      effectiveRoleKey: 'DIRETOR_COMUNICACAO',
      substitutionKind: null,
      substitutionRequiredHint: false
    },
    ...overrides
  };
}

test('admin workspace renders all 4 sub-areas, configurable mask strip, auto length, and redacted board channels', async () => {
  const dirMod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-directory.mjs')).href);
  const wsMod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-registry-workspace.mjs')).href);

  const htmlId = dirMod.renderInstitutionalDirectory({
    schemaVersion: 'institutional-consultation-v1',
    section: 'identity',
    revision: 3,
    nature: 'CANONICAL',
    sourceHash: 'a'.repeat(64),
    items: [],
    total: 0,
    page: 1,
    pages: 1,
    kinds: [],
    editingEnabled: true,
    validUntil: Date.now() + 60000,
    registry: sampleRegistryView()
  }, '', '', 'identity');
  assert(htmlId.includes('Identidade e referências institucionais'));
  assert(htmlId.includes('data-registry-editorial-form'));
  assert(htmlId.includes('Horário das reuniões'));
  assert(!htmlId.includes('data-registry-constitutive-form')); // hidden for Dir. Comunicação

  const htmlChannels = wsMod.renderRegistryWorkspace(sampleRegistryView(), 'channels');
  assert(htmlChannels.includes('Secretaria GEAPA'));
  assert(htmlChannels.includes('Valor restrito ao escopo autorizado'));
  assert(!htmlChannels.includes('PRIVATE_SECRET_LINK'));

  const htmlAff = wsMod.renderRegistryWorkspace(sampleRegistryView({
    affiliation: {
      ...sampleRegistryView().affiliation,
      otherAffiliations: [{ id: 'AFF_1', label: 'Núcleo Parceiro', acronym: '', unitType: 'LABORATORIO', url: 'https://example.org/lab', notes: '' }]
    }
  }), 'affiliation');
  assert(htmlAff.includes('Universidade Federal de Mato Grosso'));
  assert(htmlAff.includes('ICAA'));
  assert(htmlAff.includes('Núcleo Parceiro |  | LABORATORIO | https://example.org/lab'), 'Positional empty columns must be preserved in textarea');

  const htmlCourses = wsMod.renderRegistryWorkspace(sampleRegistryView(), 'courses');
  assert(htmlCourses.includes('Catálogo Acadêmico Institucional'));
  assert(htmlCourses.includes('data-registry-courses-mount'));
  assert(!htmlCourses.includes('data-registry-course-form'), 'Registry workspace must delegate course CRUD to canonical course-catalog module');

  const viceHint = wsMod.renderRegistryWorkspace(sampleRegistryView({
    editingPermissions: {
      canEditEditorialIdentity: false,
      canEditConstitutiveIdentity: false,
      canManageChannels: false,
      canManageBoardChannels: false,
      canEditAffiliation: false,
      canManageCourses: false,
      effectiveRoleKey: null,
      substitutionKind: null,
      substitutionRequiredHint: true
    }
  }), 'identity');
  assert(viceHint.includes('vacância presidencial ou substituição regularmente constituída'));
});

test('public #/contato and shell hydration exclude WhatsApp invite links and gracefully handle missing projection', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/public-pages.mjs')).href);

  const missingHtml = mod.renderPublicContactHtml(null);
  assert(missingHtml.includes('ainda não foram publicados'));

  const inst = {
    schemaVersion: 'geapa-public-institutional-v1',
    id: 'current',
    identity: {
      officialName: 'Grupo de Estudos e Apoio à Produção Agrícola',
      officialAcronym: 'GEAPA-SINOP',
      foundedAt: '2022-05-18',
      institutionalNature: 'Acadêmico',
      purposes: 'Pesquisa e extensão',
      mission: '',
      vision: '',
      values: '',
      slogan: '',
      shortDescription: '',
      institutionalDescription: '',
      logoUrl: '',
      logoAlt: '',
      signatureText: 'GEAPA · UFMT Sinop'
    },
    affiliation: {
      university: 'UFMT',
      universityAcronym: 'UFMT',
      campus: 'Sinop',
      institute: 'ICAA',
      instituteAcronym: 'ICAA',
      municipality: 'Sinop',
      stateCode: 'MT',
      address: 'Av. Alexandre Ferronato, 1200',
      meetingPlace: 'ICAA',
      primaryCourse: { id: 'AGRONOMIA_UFMT_SINOP', name: 'Agronomia', shortName: 'Agronomia' },
      institutionalLinks: [{ id: 'L1', label: 'Site UFMT', url: 'https://www.ufmt.br', unit: 'UFMT' }]
    },
    channels: [
      { id: 'C1', purpose: 'PRINCIPAL_CONTACT', type: 'EMAIL', label: 'E-mail Oficial', value: 'contato@ufmt.example.org', description: 'Atendimento', order: 0 },
      { id: 'C2', purpose: 'PUBLIC_SOCIAL', type: 'INSTAGRAM', label: 'Instagram', value: 'https://instagram.com/geapa.ufmt', description: '', order: 1 }
    ],
    customFields: [{ id: 'CF1', key: 'sala', label: 'Sala', type: 'TEXT', value: 'Bloco ICAA', scope: 'IDENTITY', description: '' }]
  };

  const html = mod.renderPublicContactHtml(inst);
  assert(html.includes('E-mail Oficial'));
  assert(html.includes('mailto:contato@ufmt.example.org'));
  assert(html.includes('rel="noopener noreferrer"'));
  assert(html.includes('Av. Alexandre Ferronato, 1200'));
  assert(html.includes('Bloco ICAA'));
  assert(!html.includes('chat.whatsapp.com'));

  const dom = new JSDOM('<header><div class="portal-brand"><strong>Portal GEAPA</strong><small>UFMT</small></div></header><section id="tela-inicio"><p class="eyebrow">Antigo</p></section><footer class="portal-footer"><span>GEAPA</span></footer>');
  mod.hydratePublicInstitutionalShell(dom.window.document, inst);
  assert.equal(dom.window.document.querySelector('.portal-brand strong').textContent, 'Portal GEAPA-SINOP');
  assert.equal(dom.window.document.querySelector('#tela-inicio .eyebrow').textContent, 'Grupo de Estudos e Apoio à Produção Agrícola · UFMT');
  assert.equal(dom.window.document.querySelector('.portal-footer > span').textContent, 'GEAPA · UFMT Sinop');
});

test('axis guide PDF builder consumes canonical identity with safe fallback', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/axis-directory.mjs')).href);
  const directory = {
    schemaVersion: 'axis-v1',
    revision: 7,
    contentHash: 'b'.repeat(64),
    items: [{
      id: 'E1', code: 'E1', order: 1, roman: 'I', name: 'Eixo Teste', shortName: 'Teste', formLabel: 'Teste', summary: 'Resumo', active: true,
      guide: { scope: 'Escopo', examples: ['Ex'], keywords: ['Key'], disciplines: ['Disc'] }
    }]
  };
  const docFallback = mod.buildOfficialAxisGuideDocument(directory);
  assert.equal(docFallback.documentTitle, 'Guia Oficial de Eixos Temáticos — GEAPA');
  const docCanonical = mod.buildOfficialAxisGuideDocument(directory, { officialName: 'GEAPA Oficial', officialAcronym: 'GEAPA-MT', universityAcronym: 'UFMT', campus: 'Sinop', address: 'Rua X', principalContact: 'sec@ufmt.br' });
  assert.equal(docCanonical.documentTitle, 'Guia Oficial de Eixos Temáticos — GEAPA-MT');
  assert.equal(docCanonical.principalContact, 'sec@ufmt.br');
});

test('vinculo-solicitacoes renders authorized member channels and excludes board channels', async () => {
  const dom = new JSDOM('<div id="meu-vinculo-solicitacoes" hidden></div>');
  const context = {
    window: dom.window,
    document: dom.window.document,
    PortalGeapaConfig: { ENABLE_VINCULO_REQUESTS: true },
    PortalDevContext: { members: { available: true } },
    PortalGeapaUi: { escaparHtml: s => String(s), formatarData: s => String(s || '') },
    PortalGeapaApi: {
      async apiGet(route) {
        if (route === '/meu-vinculo/opcoes') {
          return {
            ok: true,
            data: {
              vinculo: { tipo: 'MEMBRO_EFETIVO', status: 'ATIVO', dataInicio: '2026-01-10' },
              semestre: { idSemestre: '2026/2' },
              opcoes: { suspensaoDisponivel: true, desligamentoDisponivel: true },
              institutionalChannels: [
                { id: 'CH_MEM', purpose: 'WHATSAPP_MEMBERS_GROUP', type: 'WHATSAPP_GROUP', label: 'Grupo de Membros', value: 'https://chat.whatsapp.com/MembrosExemplo', visibility: 'MEMBERS', description: 'Aviso oficial' },
                { id: 'CH_SECRET', purpose: 'WHATSAPP_BOARD_GROUP', type: 'WHATSAPP_GROUP', label: 'Grupo Diretoria', value: 'https://chat.whatsapp.com/DiretoriaSecreto', visibility: 'BOARD' }
              ]
            }
          };
        }
        return { ok: true, data: { items: [] } };
      }
    }
  };
  context.window.PortalGeapaConfig = context.PortalGeapaConfig;
  context.window.PortalDevContext = context.PortalDevContext;
  context.window.PortalGeapaUi = context.PortalGeapaUi;
  context.window.PortalGeapaApi = context.PortalGeapaApi;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/modules/vinculo-solicitacoes.js'), 'utf8'), context);
  dom.window.document.dispatchEvent(new dom.window.Event('portal:members-session-ready'));
  // Wait for navigation/session listener if triggered; verify directly if navigation state is minha-situacao
  context.window.PortalGeapaNavigation = { getRotaAtual: () => 'minha-situacao' };
  dom.window.document.dispatchEvent(new dom.window.Event('portal:members-session-ready'));
  await new Promise(r => setTimeout(r, 20));
  const html = dom.window.document.getElementById('meu-vinculo-solicitacoes').innerHTML;
  assert(html.includes('Canais oficiais do GEAPA'));
  assert(html.includes('Grupo de Membros'));
  assert(html.includes('rel="noopener noreferrer"'));
  assert(!html.includes('DiretoriaSecreto'));
});

test('institutional-directory CSS uses zero hex literals and workspace contains zero emojis', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles/institutional-directory.css'), 'utf8');
  assert(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'CSS cannot contain literal hex colors outside tokens.css');
  const workspaceTs = fs.readFileSync(path.join(root, 'src/components/institutional-registry-workspace.mts'), 'utf8');
  assert(!/[\u{1F300}-\u{1FAFF}]/u.test(workspaceTs), 'Workspace TS must not use functional emojis');
});

test('institutional-directory preserves unsaved registry form edits across tab switches', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="placeholder-content"></div></body></html>', { url: 'https://geapa-convergencia-dev.web.app/#/admin/gestao-institucional' });
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    Element: globalThis.Element,
    HTMLElement: globalThis.HTMLElement,
    HTMLFormElement: globalThis.HTMLFormElement,
    HTMLSelectElement: globalThis.HTMLSelectElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    HTMLTextAreaElement: globalThis.HTMLTextAreaElement,
    CustomEvent: globalThis.CustomEvent,
    FormData: globalThis.FormData
  };
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    CustomEvent: dom.window.CustomEvent,
    FormData: dom.window.FormData
  });
  dom.window.PortalGeapaNavigation = { getRotaAtual: () => 'institutional-identity' };
  dom.window.PortalGeapaApi = {
    apiGet: async () => ({
      ok: true,
      data: {
        schemaVersion: 'institutional-consultation-v1',
        section: 'identity',
        validUntil: Date.now() + 60000,
        revision: 3,
        items: [],
        editingEnabled: true,
        editableFields: [],
        registry: sampleRegistryView()
      }
    }),
    apiPost: async () => ({ ok: true, data: {} })
  };
  try {
    await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/institutional-directory.mjs')).href + '?v=' + Date.now());
    dom.window.document.dispatchEvent(new dom.window.Event('portal:navigationchange'));
    await new Promise(r => setTimeout(r, 30));
    const sloganInput = dom.window.document.querySelector('[data-registry-editorial-form] input[name="slogan"]');
    assert.ok(sloganInput, 'Expected editorial form slogan input');
    sloganInput.value = 'Rascunho não salvo em edição';
    sloganInput.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

    dom.window.document.querySelector('[data-registry-tab="channels"]').click();
    assert.ok(dom.window.document.querySelector('[data-registry-channel-form]'), 'Switches to channels tab');

    dom.window.document.querySelector('[data-registry-tab="identity"]').click();
    const restoredInput = dom.window.document.querySelector('[data-registry-editorial-form] input[name="slogan"]');
    assert.equal(restoredInput.value, 'Rascunho não salvo em edição', 'Unsaved draft value must be preserved when returning to original tab');
  } finally {
    dom.window.document.dispatchEvent(new dom.window.Event('portal:act-session-cleared'));
    for (const [k, v] of Object.entries(prevGlobals)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }
});

test('public #/contato route resolves as accessible without authentication', () => {
  const vm = require('node:vm');
  const navWin = { location: { hash: '#/contato' }, addEventListener() {}, PortalDevContext: { authenticated: false } };
  const navDoc = { readyState: 'loading', addEventListener() {} };
  const ctx = { window: navWin, document: navDoc, accessIsPending: () => false };
  vm.createContext(ctx);
  vm.runInContext(
    fs.readFileSync(path.join(root, 'src/session/navigation.mjs'), 'utf8').replace(/^import .*;\r?\n/, ''),
    ctx
  );
  const nav = navWin.PortalGeapaNavigation;
  const route = nav.getRotas().find(r => r.id === 'contato');
  assert.ok(route, 'contato route must be registered');
  assert.equal(nav.getRequestedRoute(), 'contato');
  const access = nav.resolveRouteAccess({}, route);
  assert.equal(access.ok, true);
  assert.equal(access.reason, '');
});

test('all HTML input pattern attributes across src/ compile under Unicode sets RegExp flag v', () => {
  const vm = require('node:vm');
  const srcRoot = path.join(root, 'src');
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
  const violations = [];
  for (const file of walk(srcRoot)) {
    const content = fs.readFileSync(file, 'utf8');
    // Evaluate literal HTML snippets only by unescaping JS double-backslash inside pattern="..."
    for (const m of content.matchAll(/pattern="([^"]+)"/g)) {
      const rendered = m[1].replaceAll('\\\\', '\\');
      try {
        new RegExp(rendered, 'v');
      } catch (err) {
        violations.push(`${path.relative(root, file)}: ${m[0]} -> rendered "${rendered}": ${err.message}`);
      }
    }
  }
  assert.deepEqual(violations, [], 'Found HTML pattern attributes invalid under RegExp v flag:\n' + violations.join('\n'));
});
