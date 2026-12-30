'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const CHANGELOG_PATH = path.join(ROOT, 'public', 'changelog.json');
const PENDING_PATH = path.join(ROOT, 'docs', 'editorial', 'pending-release-notes.json');

const ALLOWED_CATEGORIES = {
  design: 'Design e experiência',
  functional: 'Melhorias funcionais',
  technical: 'Melhorias técnicas'
};

const VALID_PENDING_STATUSES = new Set([
  'READY_FOR_PROD_PROMOTION',
  'GATED_BY_CONTROL',
  'PUBLISHED'
]);

const USER_FACING_PATTERNS = [
  /^src\//,
  /^public\//,
  /^config\/variants\//
];

const IGNORED_USER_FACING_PATTERNS = [
  /^public\/changelog\.json$/
];

const LEAK_PATTERN = /apiKey|Bearer|@gmail\.com|@ufmt\.br|geapacommand|firestore|cloud\s*run|firebase|\bPR\s*#\d+|\bCAMP-\d+|\bcommit\s+[0-9a-f]{7,}|\bmemberPermissionsControl\b|\bpeopleCadastralControl\b|\bpeopleDirectoryControl\b|\binstitutionalGovernanceControl\b/i;

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function compareEntriesDesc(a, b) {
  const dateCmp = String(b.publishedDate || '').localeCompare(String(a.publishedDate || ''));
  if (dateCmp !== 0) return dateCmp;
  return String(b.id || '').localeCompare(String(a.id || ''), 'pt-BR', { numeric: true });
}

function validateEditorialText(text, label, errors) {
  if (LEAK_PATTERN.test(text)) {
    const match = text.match(LEAK_PATTERN);
    errors.push(`${label}: contains forbidden technical/internal reference "${match ? match[0] : ''}"`);
  }
}

function validateCategories(categories, label, errors) {
  if (!categories || typeof categories !== 'object' || Array.isArray(categories)) {
    errors.push(`${label}: categories must be an object`);
    return;
  }
  const keys = Object.keys(categories);
  if (!keys.length) {
    errors.push(`${label}: categories must have at least one category`);
    return;
  }
  for (const key of keys) {
    if (!Object.hasOwn(ALLOWED_CATEGORIES, key)) {
      errors.push(`${label}: invalid category key "${key}" (allowed: ${Object.keys(ALLOWED_CATEGORIES).join(', ')})`);
      continue;
    }
    const cat = categories[key];
    if (!cat || typeof cat !== 'object' || Array.isArray(cat)) {
      errors.push(`${label}.categories.${key}: must be an object`);
      continue;
    }
    if (cat.label !== ALLOWED_CATEGORIES[key]) {
      errors.push(`${label}.categories.${key}: label must be "${ALLOWED_CATEGORIES[key]}" (got "${cat.label}")`);
    }
    if (!Array.isArray(cat.items) || !cat.items.length) {
      errors.push(`${label}.categories.${key}: items must be a non-empty array`);
      continue;
    }
    cat.items.forEach((item, idx) => {
      if (typeof item !== 'string' || !item.trim()) {
        errors.push(`${label}.categories.${key}.items[${idx}]: must be a non-empty string`);
      } else {
        validateEditorialText(item, `${label}.categories.${key}.items[${idx}]`, errors);
      }
    });
  }
}

function validateChangelogManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ok: false, errors: ['changelog.json must be a JSON object'] };
  }
  if (manifest.schemaVersion !== 1) {
    errors.push(`schemaVersion must be 1 (got ${JSON.stringify(manifest.schemaVersion)})`);
  }
  if (!Array.isArray(manifest.updates) || !manifest.updates.length) {
    errors.push('updates must be a non-empty array');
    return { ok: false, errors };
  }

  const seenIds = new Set();
  const seenRefs = new Set();
  manifest.updates.forEach((entry, idx) => {
    const label = `updates[${idx}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${label}: must be an object`);
      return;
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const ref = typeof entry.releaseRef === 'string' ? entry.releaseRef.trim() : '';
    if (!id) errors.push(`${label}.id: required non-empty string`);
    else if (!/^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(id)) errors.push(`${label}.id: must match YYYY.MM.DD[.N] (got "${id}")`);
    else if (seenIds.has(id)) errors.push(`${label}.id: duplicate id "${id}"`);
    else seenIds.add(id);

    if (!ref) errors.push(`${label}.releaseRef: required non-empty string`);
    else if (seenRefs.has(ref)) errors.push(`${label}.releaseRef: duplicate releaseRef "${ref}"`);
    else seenRefs.add(ref);

    if (!isIsoDate(entry.publishedDate)) {
      errors.push(`${label}.publishedDate: invalid ISO date "${entry.publishedDate}"`);
    }
    if (typeof entry.title !== 'string' || entry.title.trim().length < 5) {
      errors.push(`${label}.title: required string with at least 5 characters`);
    } else {
      validateEditorialText(entry.title, `${label}.title`, errors);
    }
    if (typeof entry.summary !== 'string' || entry.summary.trim().length < 15) {
      errors.push(`${label}.summary: required string with at least 15 characters`);
    } else {
      validateEditorialText(entry.summary, `${label}.summary`, errors);
    }
    validateCategories(entry.categories, label, errors);
  });

  // Strict descending chronological ordering (date desc, numeric id desc)
  for (let i = 1; i < manifest.updates.length; i++) {
    const prev = manifest.updates[i - 1];
    const curr = manifest.updates[i];
    if (compareEntriesDesc(prev, curr) > 0) {
      errors.push(`updates order violation at index ${i}: "${prev.id}" (${prev.publishedDate}) must come after "${curr.id}" (${curr.publishedDate})`);
    }
  }

  const currentId = typeof manifest.currentEditorialId === 'string' ? manifest.currentEditorialId.trim() : '';
  if (!currentId) {
    errors.push('currentEditorialId: required non-empty string');
  } else if (!seenIds.has(currentId)) {
    errors.push(`currentEditorialId "${currentId}" not found in updates`);
  } else if (manifest.updates[0]?.id !== currentId) {
    errors.push(`currentEditorialId "${currentId}" must match most recent update "${manifest.updates[0]?.id}"`);
  }

  return { ok: errors.length === 0, errors };
}

function validatePendingNotes(pendingDoc) {
  const errors = [];
  if (!pendingDoc || typeof pendingDoc !== 'object' || Array.isArray(pendingDoc)) {
    return { ok: false, errors: ['pending-release-notes.json must be a JSON object'] };
  }
  if (pendingDoc.schemaVersion !== 1) {
    errors.push(`pending schemaVersion must be 1 (got ${JSON.stringify(pendingDoc.schemaVersion)})`);
  }
  if (!Array.isArray(pendingDoc.pending)) {
    errors.push('pending must be an array');
    return { ok: false, errors };
  }

  const seenIds = new Set();
  pendingDoc.pending.forEach((item, idx) => {
    const label = `pending[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${label}: must be an object`);
      return;
    }
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || !/^[a-z0-9][a-z0-9-]{2,80}$/.test(id)) {
      errors.push(`${label}.id: must match lowercase slug /^[a-z0-9][a-z0-9-]{2,80}$/`);
    } else if (seenIds.has(id)) {
      errors.push(`${label}.id: duplicate pending id "${id}"`);
    } else {
      seenIds.add(id);
    }

    if (!VALID_PENDING_STATUSES.has(item.status)) {
      errors.push(`${label}.status: invalid status "${item.status}"`);
    }
    if (!Array.isArray(item.originRepos) || !item.originRepos.length || !item.originRepos.every((r) => ['geapa-core', 'geapa-portal'].includes(r))) {
      errors.push(`${label}.originRepos: must list geapa-core and/or geapa-portal`);
    }
    if (typeof item.activationGate !== 'string' || item.activationGate.trim().length < 10) {
      errors.push(`${label}.activationGate: required description`);
    }
    const draft = item.draft;
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
      errors.push(`${label}.draft: required object`);
      return;
    }
    if (typeof draft.title !== 'string' || draft.title.trim().length < 5) {
      errors.push(`${label}.draft.title: required string`);
    } else {
      validateEditorialText(draft.title, `${label}.draft.title`, errors);
    }
    if (typeof draft.summary !== 'string' || draft.summary.trim().length < 15) {
      errors.push(`${label}.draft.summary: required string`);
    } else {
      validateEditorialText(draft.summary, `${label}.draft.summary`, errors);
    }
    validateCategories(draft.categories, `${label}.draft`, errors);
  });

  return { ok: errors.length === 0, errors };
}

function isUserFacingPortalFile(filePath) {
  const norm = filePath.replaceAll('\\', '/');
  if (IGNORED_USER_FACING_PATTERNS.some((rx) => rx.test(norm))) return false;
  return USER_FACING_PATTERNS.some((rx) => rx.test(norm));
}

function evaluatePrEditorialCompliance({ changedFiles, prBody = '', pendingIds = [] }) {
  const normFiles = changedFiles.map((f) => f.replaceAll('\\', '/'));
  const userFacing = normFiles.filter(isUserFacingPortalFile);
  if (!userFacing.length) {
    return { ok: true, mode: 'NO_USER_FACING_CHANGES', reason: 'No user-facing Portal files changed.' };
  }

  if (normFiles.includes('public/changelog.json')) {
    return { ok: true, mode: 'CHANGELOG_UPDATED', reason: 'public/changelog.json updated in PR.' };
  }

  const noImpactMatch = String(prBody || '').match(/^(?:Editorial-Impact:[ \t]*none|Impacto-Editorial:[ \t]*nenhum)[ \t]*(?:—|--|-|:)[ \t]*([^\r\n]+)$/im);
  if (noImpactMatch && noImpactMatch[1].trim().length >= 15) {
    return { ok: true, mode: 'NO_IMPACT_JUSTIFIED', reason: noImpactMatch[1].trim() };
  }

  if (normFiles.includes('docs/editorial/pending-release-notes.json')) {
    return { ok: true, mode: 'PENDING_NOTES_UPDATED', reason: 'docs/editorial/pending-release-notes.json updated in PR.' };
  }

  const pendingMatch = String(prBody || '').match(/^(?:Editorial-Pending|Pendencia-Editorial):[ \t]*([a-z0-9][a-z0-9-]{2,80})[ \t]*$/im);
  if (pendingMatch && pendingIds.includes(pendingMatch[1].trim())) {
    return { ok: true, mode: 'PENDING_NOTE_REFERENCED', reason: pendingMatch[1].trim() };
  }

  return {
    ok: false,
    mode: 'MISSING_EDITORIAL_DECLARATION',
    userFacing,
    reason: 'User-facing files changed without updating public/changelog.json, docs/editorial/pending-release-notes.json, or declaring Editorial-Impact / Editorial-Pending in the PR description.'
  };
}

function evaluatePreProdReadiness(pendingDoc) {
  const valid = validatePendingNotes(pendingDoc);
  if (!valid.ok) return { ok: false, errors: valid.errors, readyToPromote: [], gated: [] };
  const readyToPromote = pendingDoc.pending.filter((p) => p.status === 'READY_FOR_PROD_PROMOTION').map((p) => p.id);
  const gated = pendingDoc.pending.filter((p) => p.status === 'GATED_BY_CONTROL').map((p) => p.id);
  return {
    ok: readyToPromote.length === 0,
    errors: readyToPromote.length ? [`Pending notes ready for PROD must be promoted to public/changelog.json before PROD release: ${readyToPromote.join(', ')}`] : [],
    readyToPromote,
    gated
  };
}

function gitChangedFiles(baseSha, headSha) {
  const range = baseSha && headSha ? `${baseSha}...${headSha}` : 'origin/main...HEAD';
  const out = cp.execFileSync('git', ['diff', '--name-only', range], { cwd: ROOT, encoding: 'utf8' });
  return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

function runCli(argv) {
  const modeValidateOnly = argv.includes('--validate-only');
  const modePrCheck = argv.includes('--pr-check');
  const modePreProd = argv.includes('--pre-prod-check');

  const changelog = JSON.parse(fs.readFileSync(CHANGELOG_PATH, 'utf8'));
  const pendingDoc = JSON.parse(fs.readFileSync(PENDING_PATH, 'utf8'));

  const chCheck = validateChangelogManifest(changelog);
  const pdCheck = validatePendingNotes(pendingDoc);
  const allErrors = [...chCheck.errors, ...pdCheck.errors];
  if (allErrors.length) {
    console.error('EDITORIAL_GOVERNANCE_FAIL');
    for (const err of allErrors) console.error(' - ' + err);
    process.exit(1);
  }

  if (modePreProd) {
    const pre = evaluatePreProdReadiness(pendingDoc);
    console.log(JSON.stringify({ mode: 'pre-prod-check', currentEditorialId: changelog.currentEditorialId, entries: changelog.updates.length, ...pre }));
    if (!pre.ok) process.exit(1);
    return;
  }

  if (modePrCheck) {
    const changedFiles = gitChangedFiles(process.env.BASE_SHA, process.env.HEAD_SHA);
    const prResult = evaluatePrEditorialCompliance({
      changedFiles,
      prBody: process.env.PR_BODY || '',
      pendingIds: pendingDoc.pending.map((p) => p.id)
    });
    console.log(JSON.stringify({ mode: 'pr-check', currentEditorialId: changelog.currentEditorialId, entries: changelog.updates.length, ...prResult }));
    if (!prResult.ok) process.exit(1);
    return;
  }

  if (modeValidateOnly || !argv.length) {
    console.log(JSON.stringify({
      ok: true,
      mode: 'validate-only',
      currentEditorialId: changelog.currentEditorialId,
      entries: changelog.updates.length,
      pendingReady: pendingDoc.pending.filter((p) => p.status === 'READY_FOR_PROD_PROMOTION').length,
      pendingGated: pendingDoc.pending.filter((p) => p.status === 'GATED_BY_CONTROL').length
    }));
  }
}

module.exports = {
  ALLOWED_CATEGORIES,
  validateChangelogManifest,
  validatePendingNotes,
  isUserFacingPortalFile,
  evaluatePrEditorialCompliance,
  evaluatePreProdReadiness
};

if (require.main === module) {
  runCli(process.argv.slice(2));
}
