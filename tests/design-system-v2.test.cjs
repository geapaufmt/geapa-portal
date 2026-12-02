'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const la = luminance(hexA);
  const lb = luminance(hexB);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

test('Design System V2 tokens.css loads first with local Inter fonts and zero external CDNs', () => {
  const tokens = read('src/styles/tokens.css');
  assert(tokens.includes('@layer tokens, base, components, layout, modules;'));
  assert(tokens.includes("url('/assets/fonts/inter-latin-wght-normal.woff2')"));
  assert(tokens.includes("url('/assets/fonts/inter-latin-ext-wght-normal.woff2')"));
  assert(!/https?:\/\/fonts\./i.test(tokens), 'External font CDNs are forbidden by CSP');

  for (const rel of ['dist/prod/index.html', 'dist/dev/index.html', 'dist/prod/membros.html', 'dist/dev/membros.html']) {
    const html = read(rel);
    const tokensIdx = html.indexOf('tokens.css');
    const dsIdx = html.indexOf('design-system.css');
    assert(tokensIdx !== -1, `${rel} must link tokens.css`);
    assert(dsIdx !== -1 && tokensIdx < dsIdx, `${rel} must load tokens.css before design-system.css`);
    const styleIdx = html.indexOf('style.');
    if (styleIdx !== -1) assert(tokensIdx < styleIdx, `${rel} must load tokens.css before portal stylesheet`);
  }

  for (const env of ['dev', 'prod']) {
    assert(fs.existsSync(path.join(ROOT, `dist/${env}/assets/fonts/inter-latin-wght-normal.woff2`)));
    assert(fs.existsSync(path.join(ROOT, `dist/${env}/assets/fonts/inter-latin-ext-wght-normal.woff2`)));
  }
});

test('All CSS modules outside tokens.css contain zero hex literals and zero undefined --geapa-* variables', () => {
  const tokens = read('src/styles/tokens.css');
  const defined = new Set([...tokens.matchAll(/(--geapa-[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));
  const cssFiles = fs.readdirSync(path.join(ROOT, 'src/styles')).filter((f) => f.endsWith('.css'));

  for (const file of cssFiles) {
    const raw = read(`src/styles/${file}`);
    assert(/@layer\s+(?:tokens|base|components|layout|modules)\b/.test(raw), `${file} must declare a @layer for deterministic precedence`);
    const clean = stripCssComments(raw);
    if (file !== 'tokens.css') {
      const hexes = clean.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
      assert.deepEqual(hexes, [], `${file} must not contain raw hex color literals`);
    }
    for (const match of clean.matchAll(/var\((--geapa-[a-zA-Z0-9-]+)/g)) {
      assert(defined.has(match[1]), `${file} references undefined token ${match[1]}`);
    }
  }
});

test('Tokens satisfy WCAG 2.2 AA contrast thresholds for text, focus rings, controls, and status badges', () => {
  const tokens = read('src/styles/tokens.css');
  const vars = {};
  for (const m of tokens.matchAll(/(--geapa-[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
    vars[m[1]] = m[2].trim();
  }
  const resolveHex = (name) => {
    let cur = vars[name];
    let guard = 0;
    while (cur && cur.startsWith('var(') && guard++ < 10) {
      const inner = cur.slice(4, cur.indexOf(')')).trim();
      cur = vars[inner];
    }
    assert(/^#[0-9a-fA-F]{6}$/.test(cur || ''), `Expected 6-digit hex for ${name}, got ${cur}`);
    return cur;
  };

  const bgWhite = resolveHex('--geapa-surface-card');
  const bgCanvas = resolveHex('--geapa-surface-canvas');
  const bgDeep = resolveHex('--geapa-surface-nav');
  const primary = resolveHex('--geapa-brand-primary');

  assert(contrastRatio(resolveHex('--geapa-text-primary'), bgWhite) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-text-primary'), bgCanvas) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-text-secondary'), bgWhite) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-text-secondary'), bgCanvas) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-brand-earth-text'), bgWhite) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-brand-earth-text'), bgCanvas) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-text-inverse'), bgDeep) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-text-inverse'), primary) >= 4.5);
  assert(contrastRatio(resolveHex('--geapa-surface-nav-muted'), bgDeep) >= 4.5);

  // Focus & UI component non-text contrast (>= 3.0:1)
  assert(contrastRatio(resolveHex('--geapa-focus-ring-color'), bgWhite) >= 3.0);
  assert(contrastRatio(resolveHex('--geapa-focus-ring-color'), bgCanvas) >= 3.0);
  assert(contrastRatio(resolveHex('--geapa-focus-ring-on-dark'), bgDeep) >= 3.0);
  assert(contrastRatio(resolveHex('--geapa-border-control'), bgWhite) >= 3.0);

  // Status badge pairs
  for (const kind of ['success', 'warning', 'error', 'info', 'neutral']) {
    const fg = resolveHex(`--geapa-status-${kind}-fg`);
    const bg = resolveHex(`--geapa-status-${kind}-bg`);
    assert(contrastRatio(fg, bg) >= 4.5, `${kind} badge fg/bg contrast must be >= 4.5:1`);
  }
});

test('Active UI source contains zero functional emojis, proper SVG accessibility, and no unauthorized inline styles', () => {
  const dirs = ['public', 'config/variants/dev/public', 'src/components', 'src/session', 'src/modules'];
  const emojiRegex = /[🔔🔒ⓘ✓]/g;

  for (const dir of dirs) {
    const fullDir = path.join(ROOT, dir);
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(html|mts|mjs|js)$/.test(entry.name)) continue;
      const rel = path.posix.join(dir, entry.name);
      const content = read(rel);
      const emojis = content.match(emojiRegex) || [];
      assert.deepEqual(emojis, [], `${rel} must not contain functional emojis (${emojis.join(', ')})`);

      if (dir === 'src/components' || dir === 'public') {
        for (const match of content.matchAll(/style\s*=\s*(["'])([\s\S]*?)\1/g)) {
          const val = match[2];
          const allowed = entry.name === 'auth-loading.mts' ||
            /--(?:menu-left|menu-top|portal-header-height)/.test(val);
          assert(allowed, `Unauthorized inline style in ${rel}: ${val}`);
        }
      }
    }
  }

  const iconsSrc = read('src/components/ds-icons.mts');
  assert(iconsSrc.includes('aria-hidden="true"'));
  for (const htmlRel of ['public/index.html', 'config/variants/dev/public/index.html']) {
    const html = read(htmlRel);
    assert(/id="menu-toggle"[^>]*aria-label=/.test(html), `${htmlRel} #menu-toggle needs aria-label`);
    assert(/id="notifications-toggle"[^>]*aria-label=/.test(html), `${htmlRel} notifications toggle needs aria-label`);
    assert(/id="sidebar-collapse-toggle"[^>]*aria-label=/.test(html), `${htmlRel} sidebar toggle needs aria-label`);
  }
});

test('Notifications and Norms never render 1969/1970 on publishedAt: 0, authenticated home hides Entrar, and SW cache is safely scoped', async () => {
  const notif = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/notifications-bell.mjs')).href);
  const formattedZero = notif.formatNotificationDate(0);
  assert.equal(formattedZero, '');
  assert(!formattedZero.includes('1970') && !formattedZero.includes('1969'));

  const navSrc = read('src/session/navigation.mjs');
  assert(navSrc.includes('#tela-inicio [data-home-guest-actions]'));
  assert(navSrc.includes('#tela-inicio [data-home-member-actions]'));
  assert(navSrc.includes('.header-session'));

  const normsSrc = read('src/components/institutional-norm-updates.mts');
  assert(normsSrc.includes('Não comprovada eletronicamente'));
  assert(normsSrc.includes('ms <= 0'));

  const sw = read('public/service-worker.js');
  assert(sw.includes("CACHE_PREFIX = 'geapa-'"));
  assert(sw.includes('/assets/act-ui/tokens.css'));
  assert(sw.includes('/assets/fonts/inter-latin-wght-normal.woff2'));
  assert(!sw.includes("'/index.html'") && !sw.includes('"/index.html"'));
});

test('Etapa 3.1: 7 Page Patterns, statusToneFor semântico e formatação pt-BR sem ISO cru', async () => {
  const ds = await import(pathToFileURL(path.join(ROOT, 'dist/dev/assets/act-ui/design-system.mjs')).href);

  for (const fn of ['patternList', 'patternDetail', 'patternForm', 'patternDashboard', 'patternLibrary', 'patternSettings', 'patternEditorial', 'techDetails', 'statusToneFor', 'formatDatePtBr', 'formatDateTimePtBr']) {
    assert.equal(typeof ds[fn], 'function', `design-system.mjs must export ${fn}`);
  }

  assert.equal(ds.statusToneFor('CADASTRO_INCOMPLETO', 'profile'), 'pending');
  assert.equal(ds.statusToneFor('Sem ocupante informado', 'board'), 'neutral');
  assert.equal(ds.statusToneFor('Vago', 'board'), 'pending');
  assert.equal(ds.statusToneFor('MEMBRO_EFETIVO', 'tenure'), 'completed');
  assert.equal(ds.statusToneFor('EGRESS', 'tenure'), 'neutral');
  assert.equal(ds.statusToneFor('REVOKED', 'norm'), 'unavailable');

  assert.equal(ds.formatDatePtBr('2026-12-02'), '02/12/2026');
  const formattedTs = ds.formatDateTimePtBr('2026-12-02T15:30:00.000Z');
  assert(/02\/12\/2026/.test(formattedTs));
  assert(!/2026-12-02T/.test(formattedTs));

  const tech = ds.techDetails('Referência técnica', [['ID', 'ABC-123']]);
  assert(tech.includes('class="geapa-tech-details"'));
  assert(tech.includes('ABC-123'));

  const settings = ds.patternSettings({ headerHtml: '<h2>Parâmetros</h2>', rowsHtml: '<div class="geapa-setting-row">Linha</div>' });
  assert(settings.includes('geapa-pattern-settings') && settings.includes('geapa-settings-list'));
});

test('Etapa 3.1: sidebar rail 68px, flyout acessível, canvas aberto e abas sem cor marrom', () => {
  const tokensCss = read('src/styles/tokens.css');
  assert(/--geapa-sidebar-collapsed:\s*68px/.test(tokensCss));

  const dsCss = read('src/styles/design-system.css');
  assert(dsCss.includes('#portal-app > section:not(#tela-acesso)'));
  assert(dsCss.includes('.sidebar-collapsed'));
  assert(dsCss.includes('.geapa-sidebar-flyout'));
  assert(dsCss.includes('.geapa-rail-tooltip'));
  assert(dsCss.includes('.geapa-pattern-editorial'));

  const instCss = read('src/styles/institutional-directory.css');
  assert(!/color:\s*#71320b|background:\s*#f9ece3/i.test(instCss));

  const shellSrc = read('src/components/global-shell.mts');
  assert(shellSrc.includes('sidebar-flyout'));
  assert(shellSrc.includes('sidebar-rail-tooltip'));
  assert(shellSrc.includes('ArrowDown'));
  assert(shellSrc.includes('Escape'));

  const readonlySrc = read('src/modules/portal-v2-readonly.js');
  assert(readonlySrc.includes('formatarDataHoraPtBr(ultimaAtualizacao)'));
  assert(readonlySrc.includes('geapa-checklist'));
  assert(readonlySrc.includes('geapa-frequency-table'));

  for (const rel of ['dist/prod/index.html', 'dist/prod/assets/act-ui/public-pages.mjs']) {
    const out = read(rel);
    for (const forbidden of ['Portão B.1', 'prototypes/design-v2', 'v2-proto', '@example.invalid']) {
      assert(!out.includes(forbidden), `${rel} must not contain ${forbidden}`);
    }
  }
});

test('Etapa 3.1: centralização global compartilhada, margens responsivas 32/24/16px e origem uniforme dos Page Patterns', () => {
  const tokensCss = read('src/styles/tokens.css');
  assert(/--geapa-container-max:\s*1200px/.test(tokensCss));
  assert(/--geapa-container-form:\s*820px/.test(tokensCss));
  assert(/--geapa-page-gutter:\s*32px/.test(tokensCss));

  const dsCss = read('src/styles/design-system.css');
  assert(dsCss.includes('--geapa-page-gutter: 16px'));
  assert(dsCss.includes('--geapa-page-gutter: 24px'));
  assert(dsCss.includes('--geapa-page-gutter: 32px'));
  assert(/\.portal-shell\s*\{[^}]*max-width:\s*var\(--geapa-container-max\)[^}]*margin-inline:\s*auto/s.test(dsCss));
  assert(/\.geapa-pattern-settings\s*\{[^}]*margin-inline:\s*0/s.test(dsCss));

  const portalCss = read('src/styles/portal.css');
  assert(!/\.view-inicio,\s*\.view-login\s*\{\s*max-width:\s*760px;/m.test(portalCss));
  assert(!/\.view-placeholder\s*\{\s*max-width:\s*var\(--geapa-container-max\);\s*margin:\s*0;/m.test(portalCss));

  const publicCss = read('src/styles/public-v2.41010cbf44a8da05.css');
  assert(!/\.public-v2\s*\{[^}]*max-width:\s*1120px/s.test(publicCss));

  const doc = read('docs/DESIGN-SYSTEM.md');
  assert(doc.includes('32px') && doc.includes('24px') && doc.includes('16px'));
});
