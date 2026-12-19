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
  assert.ok(html.includes('Identificação'));
  assert.ok(html.includes('Informações acadêmicas'));
  assert.ok(html.includes('Contato'));
  assert.ok(html.includes('Dados demográficos e naturalidade'));
  assert.ok(html.includes('Perfil acadêmico e profissional'));
  assert.ok(html.includes('Interesses temáticos'));
  assert.ok(html.includes('Configurações da conta e privacidade'));
  assert.ok(!html.includes('1. Identificação'));
  assert.ok(!html.includes('6. Preferências individuais'));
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

test('Review fixes PR #93: course-catalog P1 journal recovery, profile birthDate opt-out removal, all [data-profile-edit] buttons bound, and enrollment birthplace recovery diff', async () => {
  const { profileEditHtml, profilePatch, bindProfile, renderProfile } = await import('../src/session/profile.mjs');

  // 1. P2: removing birthDate opt-out when birthDate is null and declineBirthDate checkbox is unchecked
  const htmlWithDeclined = profileEditHtml({
    profileDetails: {
      editableFields: ['sex', 'declinedComplementary', 'birthplace', 'contactEmail'],
      declinedComplementary: ['birthDate'],
      fields: { contactEmail: 'a@b.com', sex: '', birthDate: null, declinedComplementary: ['birthDate'] }
    }
  });
  assert.ok(htmlWithDeclined.includes('name="declineBirthDatePresent"'));
  const removedBdPatch = profilePatch([
    ['declineBirthDatePresent', 'true'],
    ['declineSexPresent', 'true'],
    ['declineBirthplacePresent', 'true'],
    ['contactEmail', 'a@b.com']
  ], {
    editableFields: ['sex', 'declinedComplementary', 'birthplace', 'contactEmail'],
    declinedComplementary: ['birthDate'],
    fields: { contactEmail: 'a@b.com', sex: '', birthDate: null, declinedComplementary: ['birthDate'] }
  });
  assert.deepEqual(removedBdPatch.declinedComplementary, []);

  // 2. P2: bindProfile binds both header [data-profile-edit] and completeness banner CTA [data-profile-edit]
  const dom = new JSDOM('<!doctype html><html><body><div id="p"></div><div id="c"></div></body></html>');
  const prevWin = globalThis.window, prevDoc = globalThis.document, prevEl = globalThis.HTMLElement, prevFormData = globalThis.FormData;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.FormData = dom.window.FormData;
  try {
    const pView = {
      schemaVersion: 'safe-own-profile-v2',
      idPessoa: 'PES-000010',
      displayLabel: 'Lucas Ferreira Neto',
      fullName: 'Lucas Ferreira Neto',
      institutionalCode: 'GEAPA-000010',
      sourceRevision: 1,
      profileDetails: {
        schemaVersion: 'member-own-profile-details-v1',
        profileRevision: 1,
        personRevision: 1,
        cpf: null,
        rga: '202411801001',
        courseLabel: 'Agronomia',
        missing: ['phone'],
        completeness: { status: 'ESSENTIAL_PENDING', complete: false, essentialMissing: ['phone'], complementaryMissing: [] },
        editableFields: ['phone'],
        fields: { contactEmail: 'lucas@example.invalid', phone: '', sex: '', birthDate: null, city: '', stateCode: '', municipalityCode: '', countryCode: 'BR', optionalCommunications: false, interestAxisIds: [] }
      }
    };
    const rendered = renderProfile(pView);
    const target = dom.window.document.getElementById('p');
    target.innerHTML = rendered;
    bindProfile(target, pView, { save: async () => ({ ok: true }), reload: async () => {} });
    const btns = target.querySelectorAll('[data-profile-edit]');
    assert.equal(btns.length, 2);
    btns[1].click();
    assert.equal(target.dataset.editing, 'true');

    // 3. P1: course-catalog persists journal before execute, recovers COMPLETED & NOT_ADMITTED via status, and blocks replacement while pending
    const ccUrl = pathToFileURL(path.join(root, 'dist', 'prod', 'assets', 'act-ui', 'course-catalog.mjs')).href;
    const { mountCourseCatalog } = await import(ccUrl);
    const ccRoot = dom.window.document.getElementById('c');
    const storeMap = new Map();
    const fakeStorage = {
      getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
      setItem: (k, v) => { storeMap.set(k, String(v)); },
      removeItem: (k) => { storeMap.delete(k); }
    };
    const calls = [];
    let statusOutcome = { ok: true, data: { state: 'COMPLETED', targetId: 'AGR_NEW' } };
    let execShouldFail = true;
    const reqOpId = 'a'.repeat(32);
    const reqDigest = 'b'.repeat(64);
    const handle = mountCourseCatalog(ccRoot, {
      storage: fakeStorage,
      storageScope: 'scope-a',
      apiGet: async (route, params) => {
        calls.push({ kind: 'get', route });
        if (route === '/admin/ingressos-membros/rga' && params?.rga) {
          return {
            ok: true,
            data: {
              classification: 'ELIGIBLE',
              derivedEntrySemester: '2026/1',
              course: { id: 'AGRONOMIA_UFMT_SINOP', name: 'Engenharia Agronômica', university: 'UFMT', campus: 'Sinop' }
            }
          };
        }
        return {
          ok: true,
          data: { schemaVersion: 'member-course-catalog-view-v1', policyRevision: 1, courses: [], primaryCourseId: null, warnings: [], canManageCourses: true }
        };
      },
      apiPost: async (route, params) => {
        const parsed = JSON.parse(params.payload);
        calls.push({ kind: 'post', phase: parsed.phase, payload: parsed.payload });
        if (parsed.phase === 'preview') {
          return {
            ok: true,
            data: {
              preview: { action: 'COURSE_UPSERT', targetId: 'AGR_NEW', beforeRevision: 0, afterRevision: 1, warnings: [] },
              request: { operationId: reqOpId, digest: reqDigest, input: parsed.payload.input }
            }
          };
        }
        if (parsed.phase === 'execute') {
          assert.ok(storeMap.get('geapa.courseCatalog.pending.v1.scope-a'), 'journal must be written BEFORE execute request');
          if (execShouldFail) return { ok: false, errorCode: 'NETWORK_ERROR', message: 'Timeout' };
          return { ok: true, data: { state: 'COMPLETED' } };
        }
        if (parsed.phase === 'status') {
          return statusOutcome;
        }
        return { ok: false };
      }
    });
    await new Promise((r) => setTimeout(r, 20));
    ccRoot.querySelector('[data-cc-new]').click();
    const form = ccRoot.querySelector('[data-cc-form]');
    form.elements.id.value = 'AGR_NEW';
    form.elements.name.value = 'Agronomia Teste';
    form.elements.primaryMask.value = '######801###';
    form.elements.basis.value = 'Fundamento administrativo valido com mais de dez chars';
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    ccRoot.querySelector('[data-cc-execute]').click();
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(calls.some((c) => c.kind === 'post' && c.phase === 'status'));
    assert.equal(storeMap.get('geapa.courseCatalog.pending.v1.scope-a'), undefined);

    // RGA tester keeps <details class="geapa-cc-help"> open and preserves input value after render()
    ccRoot.querySelector('[data-cc-test-rga]').value = '202611801001';
    ccRoot.querySelector('[data-cc-run-test-rga]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ccRoot.querySelector('details.geapa-cc-help').open, true);
    assert.equal(ccRoot.querySelector('[data-cc-test-rga]').value, '202611801001');
    assert.ok(ccRoot.querySelector('[data-cc-test-output]').textContent.includes('Engenharia Agronômica'));
    assert.ok(ccRoot.querySelector('[data-cc-test-output]').textContent.includes('2026/1'));

    handle.destroy();

    // Unresolved pending journal on mount blocks replacement preview until NOT_ADMITTED clears it
    storeMap.set('geapa.courseCatalog.pending.v1.scope-b', JSON.stringify({ operationId: reqOpId, digest: reqDigest, action: 'COURSE_UPSERT', targetId: 'AGR_NEW', savedAt: Date.now() }));
    statusOutcome = { ok: false, message: 'Temporary unavailable' };
    const blockedCalls = [];
    const handle2 = mountCourseCatalog(ccRoot, {
      storage: fakeStorage,
      storageScope: 'scope-b',
      apiGet: async () => ({ ok: true, data: { schemaVersion: 'member-course-catalog-view-v1', policyRevision: 1, courses: [], primaryCourseId: null, warnings: [], canManageCourses: true } }),
      apiPost: async (route, params) => {
        const parsed = JSON.parse(params.payload);
        blockedCalls.push(parsed.phase);
        return statusOutcome;
      }
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(ccRoot.querySelector('[data-cc-recover]'));
    ccRoot.querySelector('[data-cc-new]').click();
    const f2 = ccRoot.querySelector('[data-cc-form]');
    f2.elements.id.value = 'AGR_OTHER';
    f2.elements.name.value = 'Outro Curso';
    f2.elements.primaryMask.value = '######802###';
    f2.elements.basis.value = 'Fundamento administrativo valido com mais de dez chars';
    f2.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(blockedCalls.includes('preview'), false);
    statusOutcome = { ok: true, data: { state: 'NOT_ADMITTED', operationId: reqOpId } };
    ccRoot.querySelector('[data-cc-recover]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(storeMap.get('geapa.courseCatalog.pending.v1.scope-b'), undefined);
    handle2.destroy();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.HTMLElement = prevEl;
    globalThis.FormData = prevFormData;
    dom.window.close();
  }

  // 4. P2: enrollment recovery draft comparison includes birthplace
  const enrollSrc = fs.readFileSync(path.join(root, 'src', 'session', 'enrollment.mjs'), 'utf8');
  assert.match(enrollSrc, /profileEq=\(a,b\)=>JSON\.stringify\(\{[^}]*b:a\?\.birthplace\?\?null\}\)/);
});

test('Etapa 2B-2D closure UI renders separate academic labels, purpose-gated demographics, declinedComplementary, and socialName priority', async () => {
  const dirUrl = pathToFileURL(path.join(root, 'dist', 'prod', 'assets', 'act-ui', 'people-directory.mjs')).href;
  const dirMod = await import(dirUrl);

  const daDemoHtml = dirMod.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-000010',
      authorizedFields: ['displayName', 'birthDate', 'naturalness', 'sex'],
      allowedRevealPurposes: ['CIVIL_IDENTITY_VERIFICATION', 'CADASTRAL_REGULARIZATION', 'DUPLICATE_VERIFICATION', 'INGRESS_PROCEDURES', 'TENURE_MANAGEMENT', 'DOCUMENT_AND_CERTIFICATE_ISSUANCE'],
      canRevealCpf: true,
      cpfRevealed: false,
      demographicsAccess: { disclosed: false, requiresAdministrativePurpose: true },
      fields: { displayName: 'Lucas Ferreira Neto', birthDate: null, naturalness: null, sex: null }
    }
  });
  assert.ok(daDemoHtml.includes('data-cadastral-demographics-purpose'));
  assert.ok(daDemoHtml.match(/data-cadastral-demographics-purpose[\s\S]*DOCUMENT_AND_CERTIFICATE_ISSUANCE/));

  const hiddenDemoHtml = dirMod.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-000010',
      authorizedFields: ['displayName', 'course', 'birthDate', 'naturalness', 'sex', 'profileCompleteness'],
      canRevealCpf: false,
      cpfRevealed: false,
      demographicsAccess: {
        disclosed: false,
        requiresAdministrativePurpose: true,
        declinedComplementary: ['sex'],
        notice: 'Dados demográficos individuais ocultos por padrão.'
      },
      fields: {
        displayName: 'Lucas Ferreira Neto',
        course: {
          id: 'AGRONOMIA_UFMT_SINOP',
          name: 'Agronomia',
          shortName: 'Agronomia',
          institution: 'UFMT',
          campus: 'Câmpus Universitário de Sinop',
          academicUnit: 'ICAA'
        },
        birthDate: null,
        naturalness: null,
        sex: null,
        profileCompleteness: { status: 'VALID_COMPLEMENTARY_PENDING', essentialMissing: [], complementaryMissing: [], declinedComplementary: ['sex'] }
      }
    }
  });
  assert.ok(hiddenDemoHtml.includes('<dt>Instituição de ensino</dt><dd>UFMT</dd>'));
  assert.ok(hiddenDemoHtml.includes('<dt>Campus</dt><dd>Câmpus Universitário de Sinop</dd>'));
  assert.ok(hiddenDemoHtml.includes('<dt>Curso</dt><dd>Agronomia</dd>'));
  assert.ok(hiddenDemoHtml.includes('<dt>Unidade acadêmica</dt><dd>ICAA</dd>'));
  assert.ok(hiddenDemoHtml.includes('data-cadastral-reveal-demographics'));
  assert.ok(hiddenDemoHtml.includes('Oculto até declaração de finalidade'));
  assert.ok(hiddenDemoHtml.includes('Optou por não informar'));

  const disclosedDemoHtml = dirMod.renderCadastralPanel({
    status: 'ready',
    revealedVisible: false,
    data: {
      schemaVersion: 'people-cadastral-detail-v1',
      idPessoa: 'PES-000010',
      authorizedFields: ['displayName', 'birthDate', 'naturalness', 'sex'],
      canRevealCpf: false,
      cpfRevealed: false,
      demographicsAccess: { disclosed: true, requiresAdministrativePurpose: true, declinedComplementary: ['sex'] },
      fields: {
        displayName: 'Lucas Ferreira Neto',
        birthDate: '2001-05-10',
        naturalness: { municipalityName: 'Sinop', stateCode: 'MT', countryCode: 'BR', label: 'Sinop · MT · BR' },
        sex: null
      }
    }
  });
  assert.ok(disclosedDemoHtml.includes('10/05/2001'));
  assert.ok(disclosedDemoHtml.includes('Sinop · MT · BR'));
  assert.ok(disclosedDemoHtml.includes('Optou por não informar'));
  assert.ok(disclosedDemoHtml.includes('data-cadastral-hide-demographics'));

  const atividadesSrc = fs.readFileSync(path.join(root, 'src', 'modules', 'atividades.js'), 'utf8');
  assert.ok(atividadesSrc.includes('socialNameApresentador'));
  assert.ok(atividadesSrc.includes('x.socialName'));

  const rhSrc = fs.readFileSync(path.join(root, 'src', 'components', 'attendance-rh.mts'), 'utf8');
  assert.ok(rhSrc.includes('row?.everydayName||row?.socialName'));
});

test('decodeProfileDetails and renderProfile support optional purgedIdentifiers (RET-03) and reject invalid entries', async () => {
  const { decodeProfileDetails } = await import('../src/services/profile-fields.mjs');
  const profileMod = await import('../src/session/profile.mjs');
  const baseView = {
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'PES_SYN_PURGE',
    displayLabel: 'Egresso Sintético',
    sourceRevision: 2,
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 1,
      personRevision: 2,
      cpf: null,
      rga: null,
      courseLabel: 'Agronomia',
      missing: [],
      editableFields: [],
      fields: {
        contactEmail: 'egresso@example.invalid',
        academicReference: '',
        phone: '+5566999990001',
        phoneConfirmationStatus: 'CONFIRMED',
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
        stateCode: null,
        city: null,
        municipalityCode: null,
        birthDate: null,
        countryCode: null,
        courseId: 'CRS_AGRO',
        entrySemester: '2022/1'
      }
    }
  };
  // Legacy shape without purgedIdentifiers stays accepted
  assert.equal(decodeProfileDetails(baseView).idPessoa, 'PES_SYN_PURGE');
  // Valid purgedIdentifiers=['CPF','RGA'] accepted and rendered cleanly
  const purgedView = {
    ...baseView,
    profileDetails: { ...baseView.profileDetails, purgedIdentifiers: ['CPF', 'RGA'] }
  };
  assert.deepEqual(decodeProfileDetails(purgedView).profileDetails.purgedIdentifiers, ['CPF', 'RGA']);
  const html = profileMod.renderProfile(purgedView);
  assert.equal((html.match(/Descartado \(RET-03\)/g) || []).length, 2);
  // Invalid values or duplicates rejected
  assert.throws(() => decodeProfileDetails({
    ...baseView,
    profileDetails: { ...baseView.profileDetails, purgedIdentifiers: ['EMAIL'] }
  }));
  assert.throws(() => decodeProfileDetails({
    ...baseView,
    profileDetails: { ...baseView.profileDetails, purgedIdentifiers: ['CPF', 'CPF'] }
  }));
});
