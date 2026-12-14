'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('DEV and PROD profile.mjs mirror remains byte-identical and includes 6 sections + 3-tier completeness + 1-click phone confirmation', async () => {
  const prodSrc = fs.readFileSync(path.join(root, 'src', 'session', 'profile.mjs'), 'utf8').replace(/\r\n/g, '\n');
  const devSrc = fs.readFileSync(path.join(root, 'config', 'variants', 'dev', 'src', 'session', 'profile.mjs'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(prodSrc, devSrc);

  const profileMod = await import('../src/session/profile.mjs');
  const view = {
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'PES-000010',
    displayLabel: 'Lucas Ferreira Neto',
    fullName: 'Lucas Ferreira Neto',
    givenNames: 'Lucas',
    familyNames: 'Ferreira Neto',
    everydayName: 'Lucas Ferreira Neto',
    institutionalCode: 'GEAPA-000010',
    sourceRevision: 3,
    authEmail: 'lucas@example.invalid',
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 2,
      personRevision: 3,
      cpf: '52998224725',
      rga: '202411801001',
      courseLabel: 'Agronomia',
      courseInstitution: 'UFMT',
      courseCampus: 'Sinop',
      derivedEntrySemester: '2024/1',
      missing: ['sex', 'birthDate'],
      completeness: {
        status: 'VALID_COMPLEMENTARY_PENDING',
        essentialMissing: [],
        complementaryMissing: ['sex', 'birthDate'],
        declinedComplementary: []
      },
      editableFields: ['contactEmail', 'phone', 'phoneConfirmationStatus', 'socialName', 'nickname', 'sex', 'birthplace', 'declinedComplementary', 'academicHistory'],
      fields: {
        contactEmail: 'lucas@example.invalid',
        academicReference: '2024/1',
        phone: '+5566999990001',
        phoneConfirmationStatus: 'HISTORICAL_UNCONFIRMED',
        preferredName: '',
        nickname: '',
        socialName: null,
        instagram: '',
        lattes: '',
        orcid: '',
        linkedin: '',
        website: '',
        photoUrl: '',
        academicBio: '',
        academicHistory: '',
        interestAxisIds: [],
        optionalCommunications: false,
        stateCode: 'MT',
        city: 'Sinop',
        municipalityCode: '5107909',
        birthDate: null,
        countryCode: 'BR',
        courseId: 'AGRO',
        entrySemester: '2024/1'
      }
    }
  };

  const html = profileMod.renderProfile(view);
  assert.ok(html.includes('1. Identificação'));
  assert.ok(html.includes('2. Informações acadêmicas'));
  assert.ok(html.includes('3. Contato'));
  assert.ok(html.includes('4. Dados demográficos e naturalidade'));
  assert.ok(html.includes('5. Perfil acadêmico e profissional'));
  assert.ok(html.includes('6. Preferências individuais'));
  assert.ok(html.includes('VALID_COMPLEMENTARY_PENDING'));
  assert.ok(html.includes('data-phone-confirm-oneclick'));

  const dom = new JSDOM('<main></main>');
  const target = dom.window.document.querySelector('main');
  target.innerHTML = html;
  let savedPayload = null;
  let reloaded = 0;
  profileMod.bindProfile(target, view, {
    save: async (payload) => { savedPayload = payload; return { ok: true }; },
    reload: async () => { reloaded++; }
  });
  target.querySelector('[data-phone-confirm-oneclick]').click();
  await new Promise(setImmediate);
  assert.deepEqual(savedPayload.patch, { phoneConfirmationStatus: 'CONFIRMED' });
  assert.equal(reloaded, 1);

  const editHtml = profileMod.profileEditHtml(view);
  assert.ok(editHtml.includes('data-use-auth-email="lucas@example.invalid"'));
  assert.ok(editHtml.includes('data-geo-picker-root'));
  dom.window.close();
});

test('people-directory filters allowedRevealPurposes dynamically (RH 5 purposes vs DA 6) and standalone course-catalog stays Group A isolated', async () => {
  const dirUrl = pathToFileURL(path.join(root, 'dist', 'prod', 'assets', 'act-ui', 'people-directory.mjs')).href;
  const dirMod = await import(dirUrl);

  const rhHtml = dirMod.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-000010',
      authorizedFields: ['displayName', 'givenNames', 'familyNames', 'cpfMasked', 'entrySemester', 'phoneConfirmationStatus', 'profileCompleteness'],
      allowedRevealPurposes: ['CIVIL_IDENTITY_VERIFICATION', 'CADASTRAL_REGULARIZATION', 'DUPLICATE_VERIFICATION', 'INGRESS_PROCEDURES', 'TENURE_MANAGEMENT'],
      canRevealCpf: true,
      cpfRevealed: false,
      fields: {
        displayName: 'Lucas Ferreira Neto',
        givenNames: 'Lucas',
        familyNames: 'Ferreira Neto',
        entrySemester: '2024/1',
        phoneConfirmationStatus: 'CONFIRMED',
        cpfMasked: '***.***.***-25',
        profileCompleteness: { status: 'COMPLETE', complete: true }
      }
    }
  });
  assert.ok(rhHtml.includes('CIVIL_IDENTITY_VERIFICATION'));
  assert.equal(rhHtml.includes('DOCUMENT_AND_CERTIFICATE_ISSUANCE'), false);
  assert.ok(rhHtml.includes('2024/1'));

  const daHtml = dirMod.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-000010',
      authorizedFields: ['displayName', 'cpfMasked'],
      allowedRevealPurposes: ['CIVIL_IDENTITY_VERIFICATION', 'CADASTRAL_REGULARIZATION', 'DUPLICATE_VERIFICATION', 'INGRESS_PROCEDURES', 'TENURE_MANAGEMENT', 'DOCUMENT_AND_CERTIFICATE_ISSUANCE'],
      canRevealCpf: true,
      cpfRevealed: false,
      fields: { displayName: 'Lucas Ferreira Neto', cpfMasked: '***.***.***-25' }
    }
  });
  assert.ok(daHtml.includes('DOCUMENT_AND_CERTIFICATE_ISSUANCE'));

  const ccSrc = fs.readFileSync(path.join(root, 'src', 'components', 'course-catalog.mts'), 'utf8');
  assert.equal(/institutionalIdentity|publicInstitutional|conteudo-publico|institutional-directory/.test(ccSrc), false);
});

test('enrollment allows non-blocking opt-out of complementary demographics while keeping essential fields enforced', async () => {
  const { enrollmentProfile, enrollmentHtml } = await import('../src/session/enrollment.mjs');
  const v = {
    status: 'ACCEPTED',
    revision: 2,
    enrollmentId: 'syn-1',
    membershipType: 'MEMBRO_INGRESSANTE',
    registration: { fullName: 'Pessoa Sintética', givenNames: 'Pessoa', familyNames: 'Sintética', email: 'pessoa@example.invalid', rga: '202611801001', phone: '+5566999990000' },
    entrySemester: { year: 2026, semester: 1 },
    expiresAt: Date.now() + 100000,
    profile: { courseId: 'AGRO', optionalCommunications: false },
    courses: [{ id: 'AGRO', name: 'Agronomia', institution: 'UFMT', campus: 'Sinop' }],
    courseConfirmed: true,
    missing: ['cpf'],
    norms: [{ id: 'REG', version: 'V1', label: 'Regimento vigente', pdfUrl: 'https://example.invalid/reg' }],
    normTermVersion: 'V1',
    acknowledgement: 'Ciência'
  };
  const html = enrollmentHtml(v);
  assert.ok(html.includes('declineSex'));
  assert.ok(html.includes('declineBirthDate'));
  assert.ok(html.includes('declineBirthplace'));

  const prof = enrollmentProfile([
    ['cpf', '52998224725'],
    ['declineSex', 'true'],
    ['declineBirthDate', 'true'],
    ['declineBirthplace', 'true'],
    ['countryCode', 'BR'],
    ['city', 'Sinop']
  ], v.profile, false);
  assert.deepEqual(prof.declinedComplementary, ['sex', 'birthDate', 'birthplace']);
  assert.equal(prof.birthplace, null);
  assert.equal(prof.city, '');
});

test('Review fixes: foreign subdivision PT-11 passes enrollmentFieldErrors, alphanumeric RGA + MIGRATED/UNCONFIRMED pass profile-fields, and profile allows declineBirthDate + sex opt-out', async () => {
  const { enrollmentFieldErrors } = await import('../src/session/enrollment.mjs');
  const { decodeProfileDetails, validateProfilePatch } = await import('../src/services/profile-fields.mjs');
  const { profileEditHtml, profilePatch } = await import('../src/session/profile.mjs');

  assert.deepEqual(enrollmentFieldErrors({ countryCode: 'PT', stateCode: 'PT-11', entrySemester: '2025/1' }), {});
  assert.equal(Boolean(enrollmentFieldErrors({ countryCode: 'BR', stateCode: 'PT-11' }).stateCode), true);

  validateProfilePatch({ phoneConfirmationStatus: 'UNCONFIRMED', entrySemesterSource: 'MIGRATED', academicHistory: 'A'.repeat(3000) }, false);
  const decoded = decodeProfileDetails({
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'PES-000099',
    displayLabel: 'Pessoa Teste',
    sourceRevision: 1,
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 1,
      personRevision: 1,
      cpf: null,
      rga: 'UNEMAT202401',
      courseLabel: 'Zootecnia',
      missing: [],
      editableFields: ['sex', 'declinedComplementary'],
      fields: {
        contactEmail: 'pessoa@example.invalid',
        academicReference: 'UNEMAT202401',
        phone: '',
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
        stateCode: 'PT-11',
        city: 'Lisboa',
        municipalityCode: '',
        birthDate: null,
        countryCode: 'PT',
        courseId: ''
      }
    }
  });
  assert.equal(decoded.profileDetails.rga, 'UNEMAT202401');

  const editHtml = profileEditHtml({
    profileDetails: {
      editableFields: ['sex', 'declinedComplementary'],
      declinedComplementary: [],
      fields: { sex: 'Masculino', declinedComplementary: [], birthDate: null }
    }
  });
  assert.ok(editHtml.includes('declineBirthDate'));

  const optOutPatch = profilePatch([['declineSex', 'true'], ['declineBirthDate', 'true'], ['sex', 'Masculino']], {
    editableFields: ['sex', 'declinedComplementary'],
    declinedComplementary: [],
    fields: { sex: 'Masculino', birthDate: null }
  });
  assert.deepEqual(optOutPatch.declinedComplementary, ['birthDate', 'sex']);
  assert.equal(optOutPatch.sex, '');
});
