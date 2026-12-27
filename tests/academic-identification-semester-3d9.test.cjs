'use strict';

// CAMP-07 Revisão 2 — Portal tests for Section 3 (Decisions 16 & 09).
// Verifies: dynamic academic identifier labels (UFMT, other acronym, default
// without guessing), profile period origin + "Contestar semestre" button,
// admin corrections masking & self-decision block, directory 3-actor visibility
// (zero raw RGA / proof / justification), and Design System V2 semantic tokens.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PORTAL = path.resolve(__dirname, '..');

async function loadEsm(relPath) {
  return import(pathToFileURL(path.join(PORTAL, relPath)).href);
}

test('Portal Decision 16: dynamic academicIdLabel resolution and profile/enrollment rendering without guessing RGA', async () => {
  const pf = await loadEsm('src/services/profile-fields.mjs');
  const prof = await loadEsm('src/session/profile.mjs');
  const enr = await loadEsm('src/session/enrollment.mjs');

  assert.equal(pf.DEFAULT_ACADEMIC_ID_LABEL, 'Código de identificação acadêmica');
  assert.equal(pf.resolveAcademicIdLabel(null), 'Código de identificação acadêmica');
  assert.equal(pf.resolveAcademicIdLabel({}), 'Código de identificação acadêmica');
  assert.equal(pf.resolveAcademicIdLabel({ academicIdLabel: 'Código de identificação acadêmica (RGA)' }), 'Código de identificação acadêmica (RGA)');
  assert.equal(pf.resolveAcademicIdLabel({ academicIdMeta: { label: 'Código de identificação acadêmica (RA)' } }), 'Código de identificação acadêmica (RA)');

  const makeProfile = (detailsExtra) => ({
    schemaVersion: 'safe-own-profile-v2',
    idPessoa: 'SYN-PES-01',
    displayLabel: 'Pessoa Sintetica',
    sourceRevision: 1,
    profileDetails: {
      schemaVersion: 'member-own-profile-details-v1',
      profileRevision: 1,
      personRevision: 1,
      cpf: '11122233344',
      rga: '202311801999',
      courseLabel: 'Agronomia',
      courseInstitution: 'UFMT',
      courseCampus: 'Sinop',
      editableFields: ['nickname'],
      missing: [],
      fields: {
        contactEmail: 'syn@example.test',
        phone: '+5566999999999',
        preferredName: '',
        nickname: '',
        instagram: '',
        lattes: '',
        orcid: '',
        linkedin: '',
        website: '',
        photoUrl: '',
        academicBio: '',
        interestAxisIds: [],
        optionalCommunications: false,
        birthDate: null,
        countryCode: 'BR',
        stateCode: 'MT',
        city: 'Sinop',
        municipalityCode: '',
        courseId: 'AGRO_UFMT',
        entrySemester: '2023/1',
        academicReference: ''
      },
      ...detailsExtra
    }
  });

  // decodeProfileDetails validates optional academicIdLabel, academicIdMeta, and academicSemester
  const evalDto = {
    schemaVersion: 'academic-semester-evaluation-v1',
    personId: 'SYN-PES-01',
    referenceDate: '2027-01-25',
    referencePeriod: '2026/2',
    referenceSemesterId: 'SEM_2026_2',
    applicableSemester: 7,
    applicableSemesterLabel: '7º semestre',
    origin: 'VERIFIED_CONTESTATION_PROGRESSION',
    originLabel: 'Semestre conferido por contestação deferida (com progressão automática)',
    entrySemester: '2023/1',
    entrySemesterSource: 'RGA_DERIVED',
    reviewStatus: 'APPROVED_OVERRIDE',
    hasPendingContestation: false,
    decisionReference: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    electoralHoldRecommended: false,
    needsAdministrativeVerification: false,
    isRegularEnrollmentProof: false,
    electoralSufficiencyNote: 'Estimativa ou progressão cadastral não comprova matrícula regular; a suficiência eleitoral depende do critério admitido pela Diretoria (Regimento Interno, art. 28, § 8º).'
  };
  const ufmtProfile = makeProfile({
    academicIdLabel: 'Código de identificação acadêmica (RGA)',
    academicIdMeta: { schemaVersion: 'academic-id-nomenclature-v1', label: 'Código de identificação acadêmica (RGA)' },
    academicSemester: evalDto
  });
  assert.doesNotThrow(() => pf.decodeProfileDetails(ufmtProfile));
  const ufmtHtml = prof.renderProfile(ufmtProfile);
  assert.ok(ufmtHtml.includes('Código de identificação acadêmica (RGA)'));
  assert.ok(ufmtHtml.includes('7º semestre'));
  assert.ok(ufmtHtml.includes('2026/2'));
  assert.ok(ufmtHtml.includes('Semestre conferido por contestação deferida'));
  assert.ok(ufmtHtml.includes('data-profile-correction="academicSemester"'));
  assert.ok(ufmtHtml.includes('Contestar semestre'));
  assert.ok(ufmtHtml.includes('art. 28, § 8º'));

  // Missing denomination falls back to generic label without guessing RGA
  const unknownProfile = makeProfile({});
  const unknownHtml = prof.renderProfile(unknownProfile);
  assert.ok(unknownHtml.includes('<dt>Código de identificação acadêmica</dt>'));
  assert.ok(!unknownHtml.includes('<dt>RGA</dt>'));

  // Pending contestation hides duplicate contest button
  const pendingHtml = prof.renderProfile(makeProfile({ academicSemester: { ...evalDto, reviewStatus: 'PENDING_CONTESTATION', hasPendingContestation: true } }));
  assert.ok(!pendingHtml.includes('data-profile-correction="academicSemester"'));
  assert.ok(pendingHtml.includes('Contestação pendente'));

  // Enrollment uses dynamic label and defaults to generic
  const enrBase = {
    enrollmentId: 'e1', revision: 1, status: 'INVITED',
    registration: { fullName: 'Pessoa Teste', email: 't@example.test', rga: 'IFMT2024AB12', phone: '+5566999999999' },
    membershipType: 'MEMBRO_INGRESSANTE',
    expiresAt: Date.now() + 86400000,
    courses: [], missing: [], profile: {}
  };
  const enrDefaultHtml = enr.enrollmentHtml(enrBase);
  assert.ok(enrDefaultHtml.includes('<dt>Código de identificação acadêmica</dt>'));
  assert.ok(!enrDefaultHtml.includes('<dt>RGA</dt>'));
  const enrOtherHtml = enr.enrollmentHtml({ ...enrBase, academicIdLabel: 'Código de identificação acadêmica (RA)' });
  assert.ok(enrOtherHtml.includes('<dt>Código de identificação acadêmica (RA)</dt>'));
});

test('Portal Decision 09: profile corrections labels & formatting, admin self-decision block, and directory isolation', async () => {
  const corr = await loadEsm('src/session/profile-corrections.mjs');
  const html = corr.renderCorrections({
    fields: ['rga', 'academicSemester'],
    academicIdLabel: 'Código de identificação acadêmica (RA)',
    items: [{
      id: '11111111111111111111111111111111',
      revision: 1,
      field: 'academicSemester',
      status: 'PENDENTE',
      valorSolicitado: '7º semestre (2026/2)',
      contestationDetails: {
        correctedSemester: 7,
        referencePeriod: '2026/2',
        evidenceType: 'ACADEMIC_DECLARATION',
        evidenceReference: 'Protocolo interno SIGA-2026-0001'
      },
      historicoDecisoes: [],
      canCancel: true,
      canComplement: false
    }]
  });
  assert.ok(html.includes('Protocolo: <code>11111111111111111111111111111111</code>'));
  assert.ok(html.includes('Corrigir Código de identificação acadêmica (RA)'));
  assert.ok(html.includes('Contestar semestre'));
  assert.ok(html.includes('7º semestre (2026/2)'));
  assert.ok(html.includes('SIGA-2026-0001'));

  const corrSrc = fs.readFileSync(path.join(PORTAL, 'src/session/profile-corrections.mjs'), 'utf8');
  assert.ok(corrSrc.includes('atestado acadêmico de matrícula'));
  assert.ok(corrSrc.includes('Não envie links públicos nem atestado médico'));

  // Check admin-correcoes-cadastrais.js contains selfDecisionBlocked guard, Protocolo vinculável & SEMESTRE_ACADEMICO
  const adminCorrSrc = fs.readFileSync(path.join(PORTAL, 'src/modules/admin-correcoes-cadastrais.js'), 'utf8');
  assert.ok(adminCorrSrc.includes('SEMESTRE_ACADEMICO'));
  assert.ok(adminCorrSrc.includes('selfDecisionBlocked'));
  assert.ok(adminCorrSrc.includes('Impedimento de autodecisão'));
  assert.ok(adminCorrSrc.includes('Protocolo vinculável'));
  assert.ok(adminCorrSrc.includes('canal institucional restrito'));

  // Check admin-cadastro-membros.js defaults to generic label (never guesses RGA before inspection)
  const adminCadSrc = fs.readFileSync(path.join(PORTAL, 'src/modules/admin-cadastro-membros.js'), 'utf8');
  assert.ok(adminCadSrc.includes("field('rga', 'Código de identificação acadêmica'"));

  // Check people-directory.mts omits origin, originLabel and contestation status in the Directory summary
  const dirSrc = fs.readFileSync(path.join(PORTAL, 'src/components/people-directory.mts'), 'utf8');
  assert.ok(dirSrc.includes('Código de identificação acadêmica'));
  assert.ok(!dirSrc.includes('Origem do cálculo'));
  assert.ok(!dirSrc.includes('Situação da revisão'));
  assert.ok(!dirSrc.includes('REVIEW_LABELS'));
  assert.ok(dirSrc.includes('electoralSufficiencyNote'));
  assert.ok(!dirSrc.includes('evidenceReference'));

  // Check course-catalog.mts supports INSTITUTION_UPSERT and per-course overrides
  const catSrc = fs.readFileSync(path.join(PORTAL, 'src/components/course-catalog.mts'), 'utf8');
  assert.ok(catSrc.includes('INSTITUTION_UPSERT'));
  assert.ok(catSrc.includes('academicIdDenomination'));
  assert.ok(catSrc.includes('academicIdAcronym'));
  // No raw hex colors added in any edited file
  for (const rel of [
    'src/services/profile-fields.mjs',
    'src/session/profile.mjs',
    'src/session/profile-corrections.mjs',
    'src/session/enrollment.mjs',
    'src/modules/admin-cadastro-membros.js',
    'src/modules/admin-correcoes-cadastrais.js',
    'src/components/people-directory.mts',
    'src/components/course-catalog.mts'
  ]) {
    const content = fs.readFileSync(path.join(PORTAL, rel), 'utf8');
    assert.ok(!/#[0-9a-fA-F]{6}\b/.test(content), `Raw hex color found in ${rel}`);
  }
});

test('Portal built-bundle guardrail: dist/prod profile.mjs and profile-corrections.mjs resolve cleanly without ../services/ imports', async () => {
  const pf = await loadEsm('src/services/profile-fields.mjs');
  const builtCorr = await loadEsm('dist/prod/assets/physical-560120e5c1fbb33e/profile-corrections.mjs');
  const builtProf = await loadEsm('dist/prod/assets/physical-560120e5c1fbb33e/profile.mjs');
  assert.equal(typeof builtCorr.renderCorrections, 'function');
  assert.equal(typeof builtProf.renderProfile, 'function');
  assert.equal(builtCorr.DEFAULT_ACADEMIC_ID_LABEL, pf.DEFAULT_ACADEMIC_ID_LABEL);
  assert.deepEqual(builtCorr.CONTESTATION_EVIDENCE_OPTIONS, pf.CONTESTATION_EVIDENCE_OPTIONS);
  assert.deepEqual(builtCorr.SEMESTER_REVIEW_STATUS_LABELS, pf.SEMESTER_REVIEW_STATUS_LABELS);
  assert.equal(builtCorr.resolveAcademicIdLabel(null), pf.resolveAcademicIdLabel(null));
  const distProfSrc = fs.readFileSync(path.join(PORTAL, 'dist/prod/assets/physical-560120e5c1fbb33e/profile.mjs'), 'utf8');
  const distCorrSrc = fs.readFileSync(path.join(PORTAL, 'dist/prod/assets/physical-560120e5c1fbb33e/profile-corrections.mjs'), 'utf8');
  assert.ok(!distProfSrc.includes('../services/profile-fields.mjs'));
  assert.ok(!distCorrSrc.includes('../services/profile-fields.mjs'));
});
