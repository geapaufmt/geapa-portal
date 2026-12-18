// Loopback-only visual fixture server. No Firebase SDK, credentials or remote API.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.env.PREVIEW_ROOT || path.join(__dirname, '../../dist/dev'));
const fixtures = __dirname;

const LOCAL_FIXTURES = new Set([
  '/design-system-gallery.html', '/design-system-gallery.mjs',
  '/parameters.html', '/parameters-preview.mjs',
  '/pia.html', '/pia-preview.mjs',
  '/cycle-parameters.html', '/cycle-parameters-preview.mjs',
  '/board-options.html', '/board-options-preview.mjs',
  '/session-regression.html', '/session-regression.mjs',
  '/session-soak.html', '/session-soak.mjs',
  '/norms.html', '/norms-preview.mjs', '/norms-fixture.json',
  '/navigation.html', '/navigation-preview.mjs',
  '/institutional-edit.html', '/institutional-edit-preview.mjs',
  '/institutional.html', '/institutional-preview.mjs',
  '/institutional-mobile.html',
  '/board.html', '/board-preview.mjs',
  '/members.html', '/members-preview.mjs',
  '/unified.html', '/unified-preview.mjs',
  '/convergencia-preview.mjs', '/preview.mjs',
  '/settings-preview.html', '/settings-preview.mjs', '/settings-preview.css', '/settings-theme-init.js'
]);

const CONVERGENCIA_ALIASES = new Set([
  '/convergencia.html', '/convergencia-preview.html', '/notificacoes',
  '/area-publica', '/editorial', '/eixos', '/registro-administrativo'
]);

function contentType(p) {
  if (p.endsWith('.css')) return 'text/css; charset=utf-8';
  if (/\.m?js$/.test(p)) return 'text/javascript; charset=utf-8';
  if (p.endsWith('.woff2')) return 'font/woff2';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.svg')) return 'image/svg+xml';
  if (p.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'text/html; charset=utf-8';
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p = url.pathname === '/'
    ? path.join(fixtures, 'admin-panels.html')
    : LOCAL_FIXTURES.has(url.pathname)
      ? path.join(fixtures, url.pathname.slice(1))
      : CONVERGENCIA_ALIASES.has(url.pathname)
        ? path.join(fixtures, 'convergencia-preview.html')
        : path.resolve(root, '.' + url.pathname);
  if (!(p.startsWith(root + path.sep) || p.startsWith(fixtures + path.sep))) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const b = fs.readFileSync(p);
    res.setHeader('Content-Type', contentType(p));
    res.setHeader('Cache-Control', 'no-store');
    res.end(b);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(Number(process.env.PREVIEW_PORT || 4178), '127.0.0.1', () => {
  console.log('Synthetic preview: http://127.0.0.1:4178');
});
