'use strict';

// Static guardrails (Onda 2R) for geapaufmt/geapa-portal.
// Uses TypeScript's official parser/scanner so string literals and https:// URLs
// are never corrupted by regex comment stripping.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const BASELINE = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests/fixtures/onda2r-legacy-baseline.json'), 'utf8')
);

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'legacy'].includes(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (!exts || exts.some((e) => ent.name.toLowerCase().endsWith(e))) out.push(full);
  }
  return out;
}

function loadNavigationContract() {
  const raw = fs.readFileSync(path.join(ROOT, 'src/session/navigation.mjs'), 'utf8');
  const stripped = raw
    .replace(/^\s*import\s+[^;]+;\s*/gm, '')
    .replace('accessIsPending(perfil)', 'false');
  const location = { hash: '', href: 'https://portal-geapa.web.app/' };
  const window = { PortalGeapaModel: {}, addEventListener() {}, removeEventListener() {}, scrollTo() {}, location };
  vm.runInNewContext(stripped, {
    window,
    global: window,
    globalThis: window,
    document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener() {}, dispatchEvent() {}, body: { dataset: {} }, title: '' },
    location,
    history: { replaceState() {}, pushState() {} },
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    console
  });
  const nav = window.PortalGeapaNavigation;
  assert.ok(nav && Array.isArray(nav.ROTAS_PORTAL) && typeof nav.getRequestedRoute === 'function');
  return { nav, location };
}

function resolveHashLink(rawHash, ctx) {
  let clean = rawHash.replace(/^#\/?/, '').split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (!clean) return 'inicio';
  ctx.location.hash = rawHash;
  return ctx.nav.getRequestedRoute() || null;
}

function analyzeHashLinks(entries, ctx, instructionalBaseline = []) {
  const { nav } = ctx;
  const invalid = [];
  const instrCounts = new Map();
  for (const { file, content } of entries) {
    // Capture string-delimited and HTML attribute hash links such as '#/rota' or href="#/rota"
    const re = /(?:href\s*=\s*["']|['"`])(#\/[A-Za-z0-9_./:-]*)/g;
    let m;
    while ((m = re.exec(content))) {
      const hash = m[1];
      const ctxStart = Math.max(0, m.index - 40);
      const snippetCtx = content.slice(ctxStart, Math.min(content.length, m.index + hash.length + 40)).replace(/\s+/g, ' ');
      const baselineMatch = instructionalBaseline.find(
        (b) => b.file === file && hash === b.token && snippetCtx.includes(b.match)
      );
      if (baselineMatch) {
        instrCounts.set(baselineMatch.id, (instrCounts.get(baselineMatch.id) || 0) + 1);
        continue;
      }
      if (!resolveHashLink(hash, ctx)) {
        invalid.push({ file, hash, context: snippetCtx.slice(0, 120) });
      }
    }
    const rtRe = /data-route-target\s*=\s*["']([^"'${}]+)["']/g;
    while ((m = rtRe.exec(content))) {
      const target = m[1].trim();
      const exists = nav.ROTAS_PORTAL.some((r) => r.id === target || r.path === target) ||
        Boolean(resolveHashLink('#/' + target, ctx));
      if (!exists) {
        invalid.push({ file, hash: `data-route-target="${target}"`, context: target });
      }
    }
  }
  for (const b of instructionalBaseline) {
    const count = instrCounts.get(b.id) || 0;
    if (count > b.maxCount) {
      invalid.push({ file: b.file, hash: b.token, context: `Exceeded baseline maxCount (${count} > ${b.maxCount})` });
    }
  }
  return invalid;
}

function findNativeConfirmCalls(file, content) {
  const kind = file.endsWith('.ts') || file.endsWith('.mts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, kind);
  const hits = [];
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      let isNative = false;
      if (ts.isIdentifier(expr) && expr.text === 'confirm') {
        isNative = true;
      } else if (
        ts.isPropertyAccessExpression(expr) &&
        expr.name.text === 'confirm' &&
        ts.isIdentifier(expr.expression) &&
        ['window', 'global', 'globalThis', 'self'].includes(expr.expression.text)
      ) {
        isNative = true;
      }
      if (isNative) {
        const snippet = content.slice(node.getStart(sf), node.getEnd()).replace(/\s+/g, ' ');
        hits.push({ file, snippet });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

function validateConfirmBaseline(entries, baselineEntries) {
  const counts = new Map();
  const unexpected = [];
  for (const { file, content } of entries) {
    const calls = findNativeConfirmCalls(file, content);
    for (const c of calls) {
      const base = baselineEntries.find((b) => b.file === c.file && c.snippet.includes(b.match));
      if (!base) {
        unexpected.push(c);
      } else {
        counts.set(base.id, (counts.get(base.id) || 0) + 1);
      }
    }
  }
  for (const b of baselineEntries) {
    const count = counts.get(b.id) || 0;
    if (count > b.maxCount) {
      unexpected.push({ file: b.file, snippet: `Baseline ${b.id} exceeded (${count} > ${b.maxCount})` });
    }
  }
  return unexpected;
}

function findAmbiguousDirtyMarkers(entries, baselineEntries) {
  const unexpected = [];
  const baseCounts = new Map();
  for (const { file, content } of entries) {
    if (!content.includes('geapa-dirty') && !content.includes('geapaDirty')) continue;
    // Check setAttribute('data-geapa-dirty', <arg>)
    const setAttrRe = /setAttribute\(\s*['"]data-geapa-dirty['"]\s*,\s*([^)]+)\)/g;
    let m;
    while ((m = setAttrRe.exec(content))) {
      const val = m[1].trim();
      const snippet = m[0].replace(/\s+/g, '');
      const valid =
        /^['"](true|false)['"]$/.test(val) ||
        /\?\s*['"]true['"]\s*:\s*['"]false['"]/.test(val);
      if (!valid) {
        const base = baselineEntries.find((b) => b.file === file && snippet.includes(b.match.replace(/\s+/g, '')));
        if (base) baseCounts.set(base.id, (baseCounts.get(base.id) || 0) + 1);
        else unexpected.push({ file, snippet: m[0] });
      }
    }
    // Check HTML attribute literals data-geapa-dirty="..."
    const htmlAttrRe = /data-geapa-dirty\s*=\s*["']([^"']*)["']/g;
    while ((m = htmlAttrRe.exec(content))) {
      const val = m[1].trim();
      const valid =
        val === 'true' ||
        val === 'false' ||
        (/\?\s*['"]true['"]\s*:\s*['"]false['"]/.test(val));
      if (!valid && !val.startsWith('${') && !content.slice(Math.max(0, m.index - 20), m.index).includes('[')) {
        unexpected.push({ file, snippet: m[0] });
      }
    }
    // Check dataset.geapaDirty = <expr> assignments (ignore === comparisons)
    const dsRe = /dataset\.geapaDirty\s*(?<![=!])=(?!=)\s*([^;]+)/g;
    while ((m = dsRe.exec(content))) {
      const val = m[1].trim();
      const valid =
        /^['"](true|false)['"]$/.test(val) ||
        /\?\s*['"]true['"]\s*:\s*['"]false['"]/.test(val);
      if (!valid) unexpected.push({ file, snippet: m[0] });
    }
  }
  for (const b of baselineEntries) {
    const count = baseCounts.get(b.id) || 0;
    if (count > b.maxCount) unexpected.push({ file: b.file, snippet: `Baseline ${b.id} exceeded (${count} > ${b.maxCount})` });
  }
  return unexpected;
}

function stripCommentsPreservingStringsAndUrls(file, content) {
  if (/\.(js|mjs|mts|ts)$/i.test(file)) {
    const kind = file.endsWith('.ts') || file.endsWith('.mts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const sf = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, false, kind);
    const regexStarts = new Set();
    const templateContinuations = new Set();
    const walkAst = (node) => {
      if (ts.isRegularExpressionLiteral(node)) {
        regexStarts.add(node.getStart(sf));
      } else if (ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        templateContinuations.add(node.getStart(sf));
      }
      ts.forEachChild(node, walkAst);
    };
    walkAst(sf);

    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, content);
    let out = '';
    let last = 0;
    while (true) {
      let tok = scanner.scan();
      if ((tok === ts.SyntaxKind.SlashToken || tok === ts.SyntaxKind.SlashEqualsToken) && regexStarts.has(scanner.getTokenStart())) {
        tok = scanner.reScanSlashToken();
      } else if (tok === ts.SyntaxKind.CloseBraceToken && templateContinuations.has(scanner.getTokenStart())) {
        tok = scanner.reScanTemplateToken(false);
      }
      if (tok === ts.SyntaxKind.EndOfFileToken) {
        out += content.slice(last);
        break;
      }
      if (tok === ts.SyntaxKind.SingleLineCommentTrivia || tok === ts.SyntaxKind.MultiLineCommentTrivia) {
        out += content.slice(last, scanner.getTokenStart());
        last = scanner.getTextPos();
      }
    }
    return out;
  }
  if (/\.html?$/i.test(file)) {
    return content.replace(/<!--[\s\S]*?-->/g, '');
  }
  return content;
}

function checkProdBundleHygiene(prodFiles, allowlists) {
  const forbiddenEverywhere = ['base DEV', 'Apps Script', 'geapaCommandDevPilot'];
  const envBranchTokens = Object.keys(allowlists);
  const violations = [];

  for (const { file, content } of prodFiles) {
    const cleaned = stripCommentsPreservingStringsAndUrls(file, content);
    for (const token of forbiddenEverywhere) {
      if (cleaned.includes(token)) {
        violations.push({ file, token, reason: 'Forbidden DEV/legacy token in PROD artifact' });
      }
    }
    for (const token of envBranchTokens) {
      if (cleaned.includes(token)) {
        const allowed = allowlists[token] || [];
        if (!allowed.includes(file)) {
          violations.push({ file, token, reason: 'Unexpected DEV/demo project identifier in PROD artifact' });
        }
      }
    }
  }
  return violations;
}

function findEmptyOrJsHashLinks(entries, legacyHrefBaseline) {
  const unexpected = [];
  const counts = new Map();
  for (const { file, content } of entries) {
    const emptyRe = /href\s*=\s*["']\s*#\s*["'](?:\s+data-portal-v2-action\s*=\s*["'][^"']*["'])?/g;
    let m;
    while ((m = emptyRe.exec(content))) {
      const snippet = m[0].replace(/\s+/g, ' ');
      const base = legacyHrefBaseline.find((b) => b.file === file && snippet.includes(b.match));
      if (base) counts.set(base.id, (counts.get(base.id) || 0) + 1);
      else unexpected.push({ file, snippet });
    }
    if (/href\s*=\s*["']\s*javascript:/i.test(content)) {
      unexpected.push({ file, snippet: 'href="javascript:..."' });
    }
  }
  for (const b of legacyHrefBaseline) {
    const count = counts.get(b.id) || 0;
    if (count > b.maxCount) unexpected.push({ file: b.file, snippet: `Baseline ${b.id} exceeded (${count} > ${b.maxCount})` });
  }
  return unexpected;
}

test('Onda 2R Portal Guardrail 1: internal #/... hash links and data-route-target resolve against navigation.mjs', () => {
  const ctx = loadNavigationContract();
  const files = [...walkFiles(path.join(ROOT, 'src'), ['.js', '.mjs', '.mts', '.ts', '.html']), ...walkFiles(path.join(ROOT, 'public'), ['.html', '.json']), ...walkFiles(path.join(ROOT, 'config'), ['.json'])]
    .map((f) => ({ file: path.relative(ROOT, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  const invalid = analyzeHashLinks(files, ctx, BASELINE.instructionalHashPlaceholders);
  assert.deepEqual(invalid, [], `Invalid internal hash/route links detected: ${JSON.stringify(invalid)}`);
});

test('Onda 2R Portal Guardrail 2: native confirm() calls stay bounded to individualized Onda 5 baseline', () => {
  const files = walkFiles(path.join(ROOT, 'src'), ['.js', '.mjs', '.mts', '.ts'])
    .map((f) => ({ file: path.relative(ROOT, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  const unexpected = validateConfirmBaseline(files, BASELINE.nativeConfirmCalls);
  assert.deepEqual(unexpected, [], `New or exceeding native confirm() call detected: ${JSON.stringify(unexpected)}`);
});

test('Onda 2R Portal Guardrail 3: [data-geapa-dirty] and dataset.geapaDirty avoid ambiguous empty/numeric values', () => {
  const files = [...walkFiles(path.join(ROOT, 'src'), ['.js', '.mjs', '.mts', '.ts', '.html']), ...walkFiles(path.join(ROOT, 'public'), ['.html'])]
    .map((f) => ({ file: path.relative(ROOT, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  const unexpected = findAmbiguousDirtyMarkers(files, BASELINE.ambiguousDirtyMarkers);
  assert.deepEqual(unexpected, [], `Ambiguous data-geapa-dirty marker detected: ${JSON.stringify(unexpected)}`);
});

test('Onda 2R Portal Guardrail 4: dist/prod contains no operational DEV/AppsScript leakage after comment-safe scan', () => {
  const distProd = path.join(ROOT, 'dist/prod');
  assert.equal(fs.existsSync(distProd), true, 'dist/prod must exist before PROD hygiene verification');
  const prodFiles = walkFiles(distProd, ['.js', '.mjs', '.html', '.json', '.webmanifest'])
    .map((f) => ({ file: path.relative(distProd, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  const violations = checkProdBundleHygiene(prodFiles, BASELINE.allowedProdRuntimeEnvBranchGuards);
  assert.deepEqual(violations, [], `PROD artifact hygiene violation: ${JSON.stringify(violations)}`);
});

test('Onda 2R Portal Guardrail 5: unsupported cotas/incidencia routes remain excluded from active routes and PROD route catalog', () => {
  const { nav } = loadNavigationContract();
  for (const r of nav.ROTAS_PORTAL) {
    assert.ok(!/\/(cotas|incidencia)(\/|$)/.test(r.path), `Unsupported route registered: ${r.path}`);
  }
  const devFlowRoutes = fs.readFileSync(path.join(ROOT, 'config/variants/dev/src/services/act-flow-executor-routes.json'), 'utf8');
  assert.equal(devFlowRoutes.includes('/admin/apresentacoes/cotas'), false);
  assert.equal(devFlowRoutes.includes('/admin/apresentacoes/incidencia'), false);

  const distProd = path.join(ROOT, 'dist/prod');
  const prodJsonFiles = walkFiles(distProd, ['.json'])
    .map((f) => fs.readFileSync(f, 'utf8'));
  for (const rawJson of prodJsonFiles) {
    assert.equal(rawJson.includes('/admin/apresentacoes/cotas'), false);
    assert.equal(rawJson.includes('/admin/apresentacoes/incidencia'), false);
  }
  const prodFiles = walkFiles(distProd, ['.js', '.mjs', '.html', '.json'])
    .map((f) => ({ file: path.relative(distProd, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  for (const { file, content } of prodFiles) {
    if (BASELINE.allowedUnsupportedRouteBlocklistFiles.includes(file)) continue;
    const cleaned = stripCommentsPreservingStringsAndUrls(file, content);
    assert.equal(cleaned.includes('/admin/apresentacoes/cotas'), false, `Unexpected cotas reference in ${file}`);
    assert.equal(cleaned.includes('/admin/apresentacoes/incidencia'), false, `Unexpected incidencia reference in ${file}`);
  }
});

test('Onda 2R Portal Guardrail 6: Design System & accessibility invariants (href="#" baseline, no javascript: URLs, modal keyboard/ARIA)', () => {
  const files = [...walkFiles(path.join(ROOT, 'src'), ['.js', '.mjs', '.mts', '.ts', '.html']), ...walkFiles(path.join(ROOT, 'public'), ['.html'])]
    .map((f) => ({ file: path.relative(ROOT, f).replace(/\\/g, '/'), content: fs.readFileSync(f, 'utf8') }));
  const unexpectedLinks = findEmptyOrJsHashLinks(files, BASELINE.legacyEmptyHashActionLinks);
  assert.deepEqual(unexpectedLinks, [], `Unexpected empty # or javascript: link: ${JSON.stringify(unexpectedLinks)}`);

  const dialogsSrc = fs.readFileSync(path.join(ROOT, 'src/components/ds-dialogs.mts'), 'utf8');
  assert.equal(dialogsSrc.includes('role="alertdialog"'), true);
  assert.equal(dialogsSrc.includes('aria-modal="true"'), true);
  assert.equal(dialogsSrc.includes('Escape'), true);
  assert.equal(dialogsSrc.includes('entry.origin.focus'), true);
});

test('Onda 2R Portal Guardrails negative & false-positive controls', () => {
  const ctx = loadNavigationContract();

  // Negative 1: invalid hash route detected; valid alias '#/historia' accepted; https URL with #/ untouched
  const hashBad = analyzeHashLinks([{ file: 'src/fake.mts', content: `<a href="#/admin/rota-fantasma">x</a>` }], ctx);
  assert.equal(hashBad.length, 1);
  const hashOk = analyzeHashLinks([{ file: 'src/fake.mts', content: `<a href="#/historia">h</a> const u = 'https://portal-geapa.web.app/#/login';` }], ctx);
  assert.deepEqual(hashOk, []);

  // Negative 2: native confirm() / window.confirm() detected while PortalDesign.confirm() & comment ignored
  const confHits = validateConfirmBaseline([{
    file: 'src/fake.mts',
    content: `
      // window.confirm('ignored comment')
      await PortalDesign.confirm('safe custom method');
      if (window.confirm('native!')) doSomething();
      confirm('bare native!');
    `
  }], []);
  assert.equal(confHits.length, 2);

  // Negative 3: ambiguous data-geapa-dirty="" detected while 'true'/'false' accepted
  const dirtyBad = findAmbiguousDirtyMarkers([{
    file: 'src/fake.mts',
    content: `el.setAttribute('data-geapa-dirty', ''); ok.setAttribute('data-geapa-dirty', 'true');`
  }], []);
  assert.equal(dirtyBad.length, 1);

  // Negative 4: comment stripping preserves https:// URLs, regex literals & templates while removing comments and detecting PROD leakage
  const sampleJs = `// https://example.com base DEV\nconst url = "https://portal-geapa.web.app/#/login";\nconst leak = "base DEV";`;
  const stripped = stripCommentsPreservingStringsAndUrls('assets/app.mjs', sampleJs);
  assert.equal(stripped.includes('https://portal-geapa.web.app/#/login'), true);
  const prodLeaks = checkProdBundleHygiene([{ file: 'assets/app.mjs', content: sampleJs }], BASELINE.allowedProdRuntimeEnvBranchGuards);
  assert.equal(prodLeaks.length, 1);

  // Negative 4b: regex literal containing // and template tail with // must not be misread as single-line comment
  const regexLeakJs = `const re = /https?:\\/\\//; const leak = "base DEV";\nconst tpl = \`prefix \${1 + 1} // ok\`; const second = "/admin/apresentacoes/cotas";`;
  const regexStripped = stripCommentsPreservingStringsAndUrls('assets/re.mjs', regexLeakJs);
  assert.equal(regexStripped.includes('const leak = "base DEV";'), true);
  assert.equal(regexStripped.includes('const second = "/admin/apresentacoes/cotas";'), true);
  const regexProdLeaks = checkProdBundleHygiene([{ file: 'assets/re.mjs', content: regexLeakJs }], BASELINE.allowedProdRuntimeEnvBranchGuards);
  assert.equal(regexProdLeaks.length, 1);
  assert.equal(regexProdLeaks[0].token, 'base DEV');

  // Negative 6: empty href="#" without baseline rejected
  const badHref = findEmptyOrJsHashLinks([{ file: 'src/fake.mts', content: `<a href="#">bad</a>` }], BASELINE.legacyEmptyHashActionLinks);
  assert.equal(badHref.length, 1);
});
