'use strict';
// Local-only build. Never calls Firebase or deploys a release.
const fs = require('node:fs');
const p = require('node:path');
const c = require('node:crypto');
const ts = require('typescript');
const cp = require('node:child_process');

const root = p.resolve(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args[i + 1];
};
const env = arg('--env');
const overlayPath = arg('--overlay') || process.env.GEAPA_PRIVATE_OVERLAY;
if (env && !['dev', 'prod'].includes(env)) throw Error('INVALID_ENVIRONMENT');

const hash = (b) => c.createHash('sha256').update(b).digest('hex');
const manifest = require('../config/assets.json');
const keys = require('../config/private-parameters.json').keys;

let values = {};
if (overlayPath) {
  const v = JSON.parse(fs.readFileSync(p.resolve(overlayPath)));
  if (v.schemaVersion !== 1 || !v.values || Object.keys(v.values).sort().join() !== keys.join()) {
    throw Error('PRIVATE_OVERLAY_SCHEMA');
  }
  for (const k of keys) {
    if (typeof v.values[k] !== 'string' || !v.values[k] || !/^[A-Za-z0-9_/-]+$/.test(v.values[k])) {
      throw Error('PRIVATE_OVERLAY_VALUE');
    }
  }
  values = v.values;
}

const file = p.join(root, 'tsconfig.json');
const config = ts.readConfigFile(file, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const diagnostics = [...(config.error ? [config.error] : []), ...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
if (diagnostics.length) {
  throw Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: (x) => x,
    getCurrentDirectory: () => root,
    getNewLine: () => '\n'
  }));
}

const emitted = program.emit(undefined, (name, content) => {
  fs.mkdirSync(p.dirname(name), { recursive: true });
  fs.writeFileSync(name, '// Generated from TypeScript; edit src/*.mts and run npm run build.\n' + content);
});
if (emitted.emitSkipped) throw Error('TYPECHECK_FAILED');

// Bundle internal DS modules into build/typescript/design-system.mjs for legacy eval compatibility.
{
  const tsOut = p.join(root, 'build/typescript');
  const parts = ['ds-icons.mjs', 'ds-names.mjs', 'ds-status.mjs', 'ds-primitives.mjs', 'ds-dialogs.mjs', 'design-system.mjs'];
  const body = parts
    .map((f) => fs.readFileSync(p.join(tsOut, f), 'utf8')
      .replace(/^\/\/ Generated from TypeScript.*\r?\n/, '')
      .replace(/^(?:import|export)\s+\{[^}]*\}\s+from\s+['"]\.\/ds-[^'"]+['"];\r?\n?/gm, '')
      .replace(/^export\s+\{[^}]+\};\r?\n?/gm, ''))
    .join('\n') + '\nexport function install(){return installDialogRuntime();}\n';
  fs.writeFileSync(p.join(tsOut, 'design-system.mjs'), '// Generated from TypeScript; edit src/*.mts and run npm run build.\n' + body);
}

// Locked jsPDF runtime for the derived axis guide. No CDN or private overlay.
fs.mkdirSync(p.join(root, 'build/vendor'), { recursive: true });
fs.copyFileSync(p.join(root, 'node_modules/jspdf/dist/jspdf.umd.min.js'), p.join(root, 'build/vendor/jspdf.umd.min.js'));

const commit = cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const DEFERRED_URLS = new Set(['/assets/act-ui/tokens.css', '/index.html', '/membros.html', '/service-worker.js', '/release-version.json']);

function resolveSource(row, target) {
  const source = row.generated || (target === 'dev' ? row.devSource : row.source);
  if (!source || source.includes('..') || !row.url.startsWith('/') || row.url.includes('..')) {
    throw Error('ASSET_PATH');
  }
  return source;
}

function readResolvedBuffer(source) {
  let b = fs.readFileSync(p.join(root, source));
  if (source.endsWith('.template')) {
    const s = b.toString('utf8').replace(/@@PRIVATE:(P_[a-f0-9]+)@@/g, (_, key) => {
      if (!keys.includes(key)) throw Error('UNKNOWN_PRIVATE_KEY');
      return values[key] ?? '';
    });
    if (s.includes('@@PRIVATE:')) throw Error('UNRESOLVED_TEMPLATE');
    b = Buffer.from(s);
  }
  return b;
}

function extractStaticPathsFromSw(swSource) {
  const match = /const\s+STATIC\s*=\s*new\s+Set\(\[([\s\S]*?)\]\);/.exec(swSource);
  if (!match) throw Error('SW_STATIC_ALLOWLIST_NOT_FOUND');
  return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]).sort();
}

function injectFontVersions(cssText, assetHashes) {
  return cssText.replace(/url\((['"]?)(\/assets\/fonts\/[^'"?)]+)(?:\?v=[a-f0-9]+)?\1\)/g, (full, quote, fontPath) => {
    const ver = assetHashes.get(fontPath);
    return ver ? `url(${quote}${fontPath}?v=${ver}${quote})` : full;
  });
}

function stampHtmlAssets(html, assetHashes, releaseId, editorialReleaseId) {
  const releaseMetas = `<meta name="geapa-release" content="${releaseId}">\n    <meta name="geapa-editorial-release" content="${editorialReleaseId || ''}">`;
  let stamped = html.replace(/(<meta\s+name=["']theme-color["'][^>]*>)/i, `$1\n    ${releaseMetas}`);
  if (!stamped.includes('name="geapa-release"')) {
    stamped = stamped.replace('</head>', `  ${releaseMetas}\n</head>`);
  }
  stamped = stamped.replace(/(<(?:link|script|img)\b[^>]*?\b(?:href|src)=["'])([^"']+)(["'])/gi, (full, prefix, rawUrl, suffix) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(rawUrl)) return full;
    const base = rawUrl.split('?')[0];
    const lookupUrl = base.startsWith('/') ? base : '/' + base;
    const ver = assetHashes.get(lookupUrl);
    if (!ver) return full;
    return `${prefix}${base}?v=${ver}${suffix}`;
  });
  return stamped;
}

function readEditorialReleaseId(changelogBuf) {
  const parsedChangelog = JSON.parse(changelogBuf.toString('utf8'));
  if (parsedChangelog?.schemaVersion !== 1 || !Array.isArray(parsedChangelog.updates)) {
    throw Error('CHANGELOG_SCHEMA');
  }
  const currentId = typeof parsedChangelog.currentEditorialId === 'string' && parsedChangelog.currentEditorialId.trim()
    ? parsedChangelog.currentEditorialId.trim()
    : null;
  if (currentId && !parsedChangelog.updates.some((u) => u && u.id === currentId)) {
    throw Error('CHANGELOG_UNKNOWN_CURRENT_ID: ' + currentId);
  }
  return currentId;
}

for (const target of env ? [env] : ['dev', 'prod']) {
  const out = p.resolve(root, 'dist', target);
  if (!out.startsWith(root + p.sep + 'dist' + p.sep)) throw Error('OUTPUT_FENCE');
  fs.mkdirSync(out, { recursive: true });

  const targetRows = manifest.assets.filter((r) => r.environments.includes(target));
  const allowed = new Set(targetRows.map((r) => r.url.slice(1)));
  for (const entry of fs.readdirSync(out, { recursive: true })) {
    const full = p.join(out, entry);
    if (fs.lstatSync(full).isSymbolicLink()) throw Error('OUTPUT_SYMLINK');
    if (fs.statSync(full).isFile() && !allowed.has(entry.replaceAll('\\', '/'))) {
      throw Error('UNEXPECTED_OUTPUT_FILE: ' + entry);
    }
  }

  const files = [];
  const assetHashes = new Map();
  const publicFingerprintPairs = [];

  const writeOut = (urlPath, buf, { includeInFingerprint = true } = {}) => {
    const dest = p.join(out, urlPath);
    fs.mkdirSync(p.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    const digest = hash(buf);
    files.push({ path: urlPath, bytes: buf.length, sha256: digest });
    assetHashes.set(urlPath, digest.slice(0, 12));
    if (includeInFingerprint) publicFingerprintPairs.push(`${urlPath}:${digest}`);
    return digest;
  };

  // Phase 1: Regular static/code assets (excluding deferred HTML/tokens/SW/version files).
  for (const row of targetRows) {
    if (DEFERRED_URLS.has(row.url)) continue;
    const source = resolveSource(row, target);
    const buf = readResolvedBuffer(source);
    const isPrivateOrTemplate = source.endsWith('.template') || row.url === '/firebase-config.json';
    writeOut(row.url, buf, { includeInFingerprint: !isPrivateOrTemplate });
  }

  // Phase 2: tokens.css (stamps ?v= on local Inter font URLs after fonts are hashed).
  const tokensRow = targetRows.find((r) => r.url === '/assets/act-ui/tokens.css');
  if (tokensRow) {
    const source = resolveSource(tokensRow, target);
    const rawCss = readResolvedBuffer(source).toString('utf8');
    const stampedCss = injectFontVersions(rawCss, assetHashes);
    writeOut(tokensRow.url, Buffer.from(stampedCss, 'utf8'));
  }

  // Compute deterministic releaseId from all public assets + raw HTML/SW templates.
  const rowByUrl = new Map(targetRows.map((r) => [r.url, r]));
  for (const htmlOrSwUrl of ['/index.html', '/membros.html', '/service-worker.js']) {
    const row = rowByUrl.get(htmlOrSwUrl);
    if (!row) continue;
    const source = resolveSource(row, target);
    const rawBuf = readResolvedBuffer(source);
    publicFingerprintPairs.push(`${htmlOrSwUrl}:raw:${hash(rawBuf)}`);
  }
  const releaseId = hash(publicFingerprintPairs.sort().join('\n')).slice(0, 12);

  // Phase 3: Static asset version map & deterministic /release-version.json.
  const swRow = rowByUrl.get('/service-worker.js');
  if (!swRow) throw Error('SW_ASSET_ROW_MISSING');
  const swSource = readResolvedBuffer(resolveSource(swRow, target)).toString('utf8');
  const staticVersions = {};
  for (const staticPath of extractStaticPathsFromSw(swSource)) {
    const ver = assetHashes.get(staticPath);
    if (!ver) throw Error('SW_STATIC_ASSET_MISSING: ' + staticPath);
    staticVersions[staticPath] = ver;
  }

  const changelogRow = rowByUrl.get('/changelog.json');
  const editorialReleaseId = changelogRow
    ? readEditorialReleaseId(readResolvedBuffer(resolveSource(changelogRow, target)))
    : null;

  const releasePayload = Buffer.from(JSON.stringify({
    schemaVersion: 1,
    environment: target,
    releaseId,
    editorialReleaseId,
    cacheName: 'geapa-static-' + releaseId,
    assets: staticVersions
  }, null, 2) + '\n', 'utf8');
  fs.mkdirSync(p.join(root, 'build'), { recursive: true });
  fs.writeFileSync(p.join(root, 'build', `release-version-${target}.json`), releasePayload);
  const rvRow = rowByUrl.get('/release-version.json');
  if (rvRow) writeOut(rvRow.url, releasePayload, { includeInFingerprint: false });

  // Phase 4: Stamp HTML documents with <meta name="geapa-release"> and ?v=<sha12> asset queries.
  for (const htmlUrl of ['/index.html', '/membros.html']) {
    const row = rowByUrl.get(htmlUrl);
    if (!row) continue;
    const rawHtml = readResolvedBuffer(resolveSource(row, target)).toString('utf8');
    const stampedHtml = stampHtmlAssets(rawHtml, assetHashes, releaseId, editorialReleaseId);
    writeOut(row.url, Buffer.from(stampedHtml, 'utf8'), { includeInFingerprint: false });
  }

  // Phase 5: Stamp /service-worker.js with deterministic build cache ID & static versions map.
  const stampedSw = swSource
    .replace('@@BUILD_RELEASE_ID@@', releaseId)
    .replace('/*@@STATIC_VERSIONS_JSON@@*/ {}', JSON.stringify(staticVersions));
  if (stampedSw.includes('@@BUILD_RELEASE_ID@@') || stampedSw.includes('@@STATIC_VERSIONS_JSON@@')) {
    throw Error('UNRESOLVED_SW_PLACEHOLDERS');
  }
  writeOut(swRow.url, Buffer.from(stampedSw, 'utf8'), { includeInFingerprint: false });

  const release = {
    schemaVersion: 1,
    environment: target,
    projectId: target === 'prod' ? 'portal-geapa' : 'geapa-convergencia-dev',
    sourceCommit: commit,
    privateOverlayApplied: !!overlayPath,
    deployAuthorized: false,
    files: files.sort((a, b) => a.path.localeCompare(b.path))
  };
  fs.mkdirSync(p.join(root, 'build'), { recursive: true });
  fs.writeFileSync(p.join(root, 'build', `${target}-manifest.json`), JSON.stringify(release, null, 2) + '\n');
  console.log(JSON.stringify({
    environment: target,
    releaseId,
    assets: files.length,
    typecheck: 'PASS',
    mode: overlayPath ? 'private-release' : 'closed-preview',
    deploy: false
  }));
}
