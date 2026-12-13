'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

async function loadBuiltModules() {
  const namesUrl = pathToFileURL(path.join(root, 'dist/dev/assets/act-ui/ds-names.mjs')).href;
  const procUrl = pathToFileURL(path.join(root, 'dist/dev/assets/act-ui/board-procedures.mjs')).href;
  const dirUrl = pathToFileURL(path.join(root, 'dist/dev/assets/act-ui/people-directory.mjs')).href;
  const shellUrl = pathToFileURL(path.join(root, 'dist/dev/assets/act-ui/global-shell.mjs')).href;
  const m12Url = pathToFileURL(path.join(root, 'dist/dev/assets/physical-560120e5c1fbb33e/m12-dtos.mjs')).href;
  const pfUrl = pathToFileURL(path.join(root, 'src/services/profile-fields.mjs')).href;
  const profUrl = pathToFileURL(path.join(root, 'src/session/profile.mjs')).href;
  return {
    names: await import(namesUrl),
    proc: await import(procUrl),
    dir: await import(dirUrl),
    shell: await import(shellUrl),
    m12: await import(m12Url),
    profileFields: await import(pfUrl),
    profile: await import(profUrl)
  };
}

test('ds-names: formats First + Last preserving Portuguese particles, suffixes, accents, compound and single names', async () => {
  const { names } = await loadBuiltModules();

  assert.equal(names.shortName('Gabriel Henrique de Almeida'), 'Gabriel Almeida');
  assert.equal(names.shortName('Maria Eduarda Rodrigues Santos'), 'Maria Santos');
  assert.equal(names.shortName('João Pedro da Silva'), 'João Silva');
  assert.equal(names.shortName('Carlos Eduardo da Silva Júnior'), 'Carlos Silva Júnior');
  assert.equal(names.shortName('Álvaro Émerson dos Anjos Neto'), 'Álvaro Anjos Neto');
  assert.equal(names.shortName('Ana'), 'Ana');
  assert.equal(names.shortName(''), '');
  // Preferred name support (never mutates stored formal name)
  assert.equal(names.shortName('Gabriela de Souza Almeida', 'Gabi'), 'Gabi Almeida');
  assert.equal(names.shortName('Maria Eduarda Costa', 'Duda Costa'), 'Duda Costa');
  assert.equal(names.greetingName('Gabriel Henrique de Almeida'), 'Gabriel');
  assert.equal(names.greetingName('Gabriel Henrique de Almeida', 'Gabi'), 'Gabi');
});

test('ds-names: disambiguates shared first names, shared first+last names, and full homonyms without exposing PII', async () => {
  const { names } = await loadBuiltModules();

  const list = [
    { id: 'P_111', name: 'Gabriel Henrique de Almeida', institutionalCode: 'GEAPA-000097' },
    { id: 'P_222', name: 'Gabriel Augusto de Almeida', institutionalCode: 'GEAPA-000102' },
    { id: 'P_333', name: 'Lucas Pereira Costa', institutionalCode: 'GEAPA-000103' },
    { id: 'P_444', name: 'Mariana Souza', institutionalCode: 'GEAPA-000104' },
    { id: 'P_555', name: 'Mariana Souza', institutionalCode: 'GEAPA-000105' },
    { id: 'P_666', name: 'Clarice Oliveira' } // transition record without code
  ];

  const resolved = names.disambiguateShortNames(list, { admin: true });
  assert.equal(resolved[0], 'Gabriel Henrique de Almeida');
  assert.equal(resolved[1], 'Gabriel Augusto de Almeida');
  assert.equal(resolved[2], 'Lucas Costa');
  assert.equal(resolved[3], 'Mariana Souza · GEAPA-000104');
  assert.equal(resolved[4], 'Mariana Souza · GEAPA-000105');
  assert.equal(resolved[5], 'Clarice Oliveira');

  // Same input reordered stays stable per person
  const reversed = names.disambiguateShortNames([...list].reverse(), { admin: true }).reverse();
  assert.deepEqual(reversed, resolved);
});

test('adminOptionLabel and board-procedures selector: shows Nome completo · GEAPA-XXXXXX while preserving value=idPessoa and transition fallback', async () => {
  const { names, proc } = await loadBuiltModules();

  assert.equal(names.adminOptionLabel('Gabriel Henrique Almeida', 'GEAPA-000097'), 'Gabriel Henrique Almeida · GEAPA-000097');
  assert.equal(names.adminOptionLabel('Pessoa Transição'), 'Pessoa Transição');

  const html = proc.procedureFields(
    'ADVISOR_APPOINTMENT',
    [
      {
        personId: 'P_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        name: 'Gabriel Henrique Almeida',
        institutionalCode: 'GEAPA-000097',
        eligible: false,
        state: 'MEMBRO_INGRESSANTE',
        eligibleTypes: ['ADVISOR_APPOINTMENT'],
        links: [{ id: 'V1', type: 'MEMBRO_INGRESSANTE' }],
        functions: []
      },
      {
        personId: 'PES-000002',
        name: 'Maria Clara Sem Código',
        eligible: true,
        state: 'MEMBRO_EFETIVO',
        eligibleTypes: ['ADVISOR_APPOINTMENT'],
        links: [{ id: 'V2', type: 'MEMBRO_EFETIVO' }],
        functions: []
      }
    ],
    { roles: [], responsibleFunctions: [{ id: 'F1', boardId: 'B1', personId: 'PES-000001', label: 'Dir · PRESIDENTE' }] },
    'B1'
  );
  assert.ok(html.includes('value="P_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa">Gabriel Henrique Almeida · GEAPA-000097</option>'));
  assert.ok(html.includes('value="PES-000002">Maria Clara Sem Código</option>'));
  assert.equal(html.includes('2026'), false);

  const homonymHtml = proc.procedureFields(
    'ADVISOR_APPOINTMENT',
    ['PES-000010', 'PES-000011'].map(personId => ({
      personId,
      name: 'Maria Silva',
      eligible: true,
      state: 'MEMBRO_EFETIVO',
      eligibleTypes: ['ADVISOR_APPOINTMENT'],
      links: [{ id: 'V_' + personId, type: 'MEMBRO_EFETIVO' }],
      functions: []
    })),
    { roles: [], responsibleFunctions: [{ id: 'F1', boardId: 'B1', personId: 'PES-000001', label: 'Dir · PRESIDENTE' }] },
    'B1'
  );
  assert.ok(homonymHtml.includes('value="PES-000010">Maria Silva · PES-000010</option>'));
  assert.ok(homonymHtml.includes('value="PES-000011">Maria Silva · PES-000011</option>'));
});

test('m12-dtos & profile-fields: accept optional institutionalCode and preferredName while rejecting invalid codes or unknown fields', async () => {
  const { m12, profileFields } = await loadBuiltModules();
  const stamp = { toMillis: () => 1763500000000, toDate: () => new Date(1763500000000) };

  const profWithoutOpt = m12.decode({
    schemaVersion: 'safe-profile-v11',
    idPessoa: 'PES-000001',
    displayLabel: 'Ana Paula Silva',
    sourceRevision: 2
  });
  assert.equal(profWithoutOpt.displayLabel, 'Ana Paula Silva');

  const profWithOpt = m12.decode({
    schemaVersion: 'safe-profile-v11',
    idPessoa: 'P_61091a24b0b046d6b539c4348abbd446',
    displayLabel: 'Helena Silva Costa',
    preferredName: 'Lena',
    institutionalCode: 'GEAPA-000105',
    sourceRevision: 3
  });
  assert.equal(profWithOpt.institutionalCode, 'GEAPA-000105');
  assert.equal(profWithOpt.preferredName, 'Lena');

  const statusWithCode = m12.decode({
    schemaVersion: 'safe-status-v11',
    idPessoa: 'P_61091a24b0b046d6b539c4348abbd446',
    state: 'MEMBRO_INGRESSANTE',
    egressEndsAtExclusive: null,
    institutionalCode: 'GEAPA-000105',
    sourceRevision: 3
  });
  assert.equal(statusWithCode.institutionalCode, 'GEAPA-000105');

  assert.throws(() => m12.decode({
    schemaVersion: 'safe-profile-v11',
    idPessoa: 'PES-000001',
    displayLabel: 'Ana',
    institutionalCode: 'GEAPA-000000',
    sourceRevision: 1
  }), /SCHEMA_UNSUPPORTED/);

  assert.throws(() => m12.decode({
    schemaVersion: 'safe-profile-v11',
    idPessoa: 'PES-000001',
    displayLabel: 'Ana',
    injectedField: 'nope',
    sourceRevision: 1
  }), /SCHEMA_UNSUPPORTED/);

  const ownProfile = profileFields.decodeProfileDetails({
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'P_61091a24b0b046d6b539c4348abbd446',
    displayLabel: 'Helena Silva Costa',
    preferredName: 'Lena',
    institutionalCode: 'GEAPA-000105',
    sourceRevision: 3,
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 1,
      personRevision: 3,
      cpf: null,
      rga: null,
      courseLabel: null,
      missing: [],
      editableFields: ['preferredName'],
      fields: {
        contactEmail: 'helena@example.invalid',
        academicReference: '20261234',
        phone: '',
        preferredName: 'Lena',
        instagram: '',
        lattes: '',
        orcid: '',
        linkedin: '',
        website: '',
        photoUrl: '',
        academicBio: '',
        interestAxisIds: [],
        optionalCommunications: false,
        stateCode: '',
        city: '',
        municipalityCode: '',
        birthDate: null,
        countryCode: '',
        courseId: ''
      }
    }
  });
  assert.equal(ownProfile.institutionalCode, 'GEAPA-000105');
});

test('atividades.js presenter selector does not expose RGA publicly and uses adminOptionLabel/GEAPA code', () => {
  const src = fs.readFileSync(path.join(root, 'src/modules/atividades.js'), 'utf8');
  assert.equal(src.includes("member.rga ? ' (' + member.rga + ')'"), false);
  assert.ok(src.includes('adminOptionLabel'));
  assert.equal(src.includes('O RGA aparece apenas para conferencia'), false);
});

test('people-directory & profile: render GEAPA code cleanly when present and preserve transition fallback', async () => {
  const { dir, profile, shell } = await loadBuiltModules();
  const greet = shell.greeting('Gabriel Henrique de Almeida', 'Gabi');
  assert.equal(greet.label, 'Olá, Gabi');
  assert.equal(greet.initial, 'G');

  const cardsHtml = dir.peopleCards([
    { idPessoa: 'P_1', displayLabel: 'Gabriel Henrique de Almeida', institutionalCode: 'GEAPA-000102', state: 'MEMBRO_EFETIVO', categories: ['MEMBER'] },
    { idPessoa: 'PES-000003', displayLabel: 'Maria Eduarda Santos', state: 'MEMBRO_INGRESSANTE', categories: ['MEMBER'] }
  ]);
  assert.ok(cardsHtml.includes('Gabriel Henrique de Almeida'));
  assert.ok(cardsHtml.includes('GEAPA-000102'));
  assert.ok(cardsHtml.includes('Código em regularização'));
  assert.equal(cardsHtml.includes('<small class="geapa-record-id">P_1</small>'), false);
  assert.equal(cardsHtml.includes('<small class="geapa-record-id">PES-000003</small>'), false);
  assert.ok(cardsHtml.includes('data-admin-member-detail="P_1"'));
  assert.ok(cardsHtml.includes('data-admin-member-detail="PES-000003"'));
  assert.ok(cardsHtml.includes('Maria Eduarda Santos'));

  const detailHtml = dir.peopleDetail({
    idPessoa: 'P_1',
    displayLabel: 'Gabriel Henrique de Almeida',
    institutionalCode: 'GEAPA-000102',
    preferredName: 'Biel',
    state: 'MEMBRO_EFETIVO',
    categories: ['MEMBER']
  });
  assert.ok(detailHtml.includes('GEAPA-000102'));
  assert.ok(detailHtml.includes('Biel'));

  const ownProfHtml = profile.renderProfile({
    idPessoa: 'P_1',
    displayLabel: 'Gabriel Henrique de Almeida',
    institutionalCode: 'GEAPA-000102',
    sourceRevision: 1
  });
  assert.ok(ownProfHtml.includes('GEAPA-000102'));
});

test('ds-names & profile-fields Etapa 2A: compound surnames (São José), mononyms, nickname, passive socialName, legacy preferredName, and structured own-profile v2', async () => {
  const { names, profileFields, profile } = await loadBuiltModules();
  assert.equal(names.composeFullName('Beatriz', 'Oliveira de São José'), 'Beatriz Oliveira de São José');
  assert.equal(names.composeFullName('Zumbi', null), 'Zumbi');
  assert.equal(names.everydayName({ givenNames: 'Beatriz', familyNames: 'Oliveira de São José' }), 'Beatriz São José');
  assert.equal(names.everydayName({ givenNames: 'Carlos Henrique', familyNames: 'Ferreira Neto' }), 'Carlos Ferreira Neto');
  assert.equal(names.everydayName({ givenNames: 'Ana', familyNames: 'São José Neto' }), 'Ana São José Neto');
  assert.equal(names.everydayName({ givenNames: 'Zumbi', familyNames: null }), 'Zumbi');
  assert.equal(names.everydayName({ givenNames: 'Gabriela', familyNames: 'de Souza', nickname: 'Gabi', preferredName: 'Outro' }), 'Gabi');
  assert.equal(names.everydayName({ givenNames: 'Registro Civil', familyNames: 'Silva', socialName: 'Lucas Andrade Silva' }), 'Lucas Silva');
  assert.equal(names.everydayName({ givenNames: 'Silva Maria', familyNames: 'Silva' }), 'Silva');
  assert.equal(names.everydayName({ givenNames: 'São', familyNames: 'São José' }), 'São José');
  assert.equal(names.everydayName({ socialName: 'Santa Clara' }), 'Santa Clara');
  assert.equal(names.everydayName({ givenNames: 'Ana Maria', familyNames: null, preferredName: 'Nina' }), 'Nina');
  assert.equal(names.everydayName({ givenNames: 'João Santa', familyNames: 'Cruz', preferredName: 'Juca' }), 'Juca Cruz');
  assert.equal(names.greetingName({ name: 'Gabriel Henrique' }), 'Gabriel');
  assert.equal(names.greetingName({ givenNames: 'Gabriel', familyNames: 'Almeida', nickname: 'Biel' }), 'Biel');

  const ownV2 = profileFields.decodeProfileDetails({
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'PES-000015',
    displayLabel: 'Beatriz Oliveira de São José',
    fullName: 'Beatriz Oliveira de São José',
    givenNames: 'Beatriz',
    familyNames: 'Oliveira de São José',
    nickname: 'Bia',
    everydayName: 'Bia São José',
    greetingName: 'Bia',
    institutionalCode: 'GEAPA-000015',
    sourceRevision: 4,
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 2,
      personRevision: 4,
      cpf: null,
      rga: null,
      courseLabel: null,
      missing: [],
      editableFields: ['nickname', 'phone'],
      fields: {
        contactEmail: 'bia@example.invalid',
        academicReference: '20261234',
        phone: '',
        nickname: 'Bia',
        preferredName: '',
        instagram: '',
        lattes: '',
        orcid: '',
        linkedin: '',
        website: '',
        photoUrl: '',
        academicBio: '',
        interestAxisIds: [],
        optionalCommunications: false,
        stateCode: '',
        city: '',
        municipalityCode: '',
        birthDate: null,
        countryCode: '',
        courseId: ''
      }
    }
  });
  assert.equal(ownV2.everydayName, 'Bia São José');
  const html = profile.renderProfile(ownV2);
  assert.ok(html.includes('Bia São José'));
  assert.ok(html.includes('Nome(s)'));
  assert.ok(html.includes('Oliveira de São José'));
  assert.equal(html.includes('Nome de preferência (legado)'), false);

  // 1:1 privacy-safe homonym disambiguation & Core everydayName prioritization parity
  const privacySafe = names.disambiguateShortNames([
    { id: 'P_S1', givenNames: 'CivilUm', familyNames: 'RegistroUm', socialName: 'Samira Andrade Costa', institutionalCode: 'GEAPA-000201' },
    { id: 'P_S2', givenNames: 'CivilDois', familyNames: 'RegistroDois', socialName: 'Samira Andrade Costa', institutionalCode: 'GEAPA-000202' },
    { id: 'P_S3', givenNames: 'CivilTres', familyNames: 'RegistroTres', socialName: 'Samira Ferreira Costa', institutionalCode: 'GEAPA-000203' },
    { id: 'P_N1', givenNames: 'João Civil', familyNames: 'Oliveira', nickname: 'Juca', institutionalCode: 'GEAPA-000204' },
    { id: 'P_N2', givenNames: 'Pedro Civil', familyNames: 'Oliveira', nickname: 'Juca', institutionalCode: 'GEAPA-000205' },
    { id: 'P_N3', givenNames: 'Lucas', familyNames: 'Mendes', nickname: 'Juca', institutionalCode: 'GEAPA-000206' },
    { id: 'P_P1', givenNames: 'Maria Civil', familyNames: 'Costa Lima', preferredName: 'Duda Costa', institutionalCode: 'GEAPA-000207' },
    { id: 'P_P2', givenNames: 'Helena Civil', familyNames: 'Santos Silva', preferredName: 'Duda Costa', institutionalCode: 'GEAPA-000208' },
    { id: 'P_P3', givenNames: 'Gabriela Civil', familyNames: 'Almeida Souza', preferredName: 'Gabi', institutionalCode: 'GEAPA-000209' },
    { id: 'P_P4', givenNames: 'Giovana Civil', familyNames: 'Lima Souza', preferredName: 'Gabi', institutionalCode: 'GEAPA-000210' },
    { id: 'P_M1', givenNames: 'Cher', familyNames: null, institutionalCode: 'GEAPA-000211' },
    { id: 'P_M2', givenNames: 'Cher', familyNames: null, institutionalCode: 'GEAPA-000212' },
    { id: 'P_D1', name: 'Nome Civil Oculto', everydayName: 'Bia Core', institutionalCode: 'GEAPA-000213' },
    { id: 'P_D2', name: 'Outro Civil Oculto', preferredName: 'Gabi', everydayName: 'Bia Core', institutionalCode: 'GEAPA-000214' },
    { id: 'P_DL1', displayLabel: 'Ana Maria1 Silva', institutionalCode: 'GEAPA-000215' },
    { id: 'P_DL2', displayLabel: 'Ana Maria2 Silva', institutionalCode: 'GEAPA-000216' }
  ], { admin: true });

  assert.equal(privacySafe[0], 'Samira Andrade Costa · GEAPA-000201');
  assert.equal(privacySafe[1], 'Samira Andrade Costa · GEAPA-000202');
  assert.equal(privacySafe[2], 'Samira Ferreira Costa');
  assert.equal(privacySafe[3], 'Juca · GEAPA-000204');
  assert.equal(privacySafe[4], 'Juca · GEAPA-000205');
  assert.equal(privacySafe[5], 'Juca · GEAPA-000206');
  assert.equal(privacySafe[6], 'Duda Costa · GEAPA-000207');
  assert.equal(privacySafe[7], 'Duda Costa · GEAPA-000208');
  assert.equal(privacySafe[8], 'Gabi Souza · GEAPA-000209');
  assert.equal(privacySafe[9], 'Gabi Souza · GEAPA-000210');
  assert.equal(privacySafe[10], 'Cher · GEAPA-000211');
  assert.equal(privacySafe[11], 'Cher · GEAPA-000212');
  assert.equal(privacySafe[12], 'Bia Core · GEAPA-000213');
  assert.equal(privacySafe[13], 'Bia Core · GEAPA-000214');
  assert.equal(privacySafe[14], 'Ana Maria1 Silva');
  assert.equal(privacySafe[15], 'Ana Maria2 Silva');
  for (const label of privacySafe) {
    assert.equal(/Civil|Oculto|Oliveira|Mendes|Almeida|Lima/.test(label), false);
  }
});
