'use strict';
// Servidor HTTP local e isolado para os protótipos do Design System V2.
// Sem Firebase, sem chamadas externas e sem acesso a PROD/DEV.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PROTO_ROOT = __dirname;
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_ICONS = path.join(REPO_ROOT, 'public', 'assets', 'icons');
const PORT = Number(process.env.PORT || 4190);
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8'
};

function safeResolve(baseDir, relPath) {
  const cleaned = relPath.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  let target = null;

  if (url.pathname === '/' || url.pathname === '/index.html') {
    target = path.join(PROTO_ROOT, 'index.html');
  } else if (url.pathname.startsWith('/assets/icons/')) {
    const iconName = url.pathname.slice('/assets/icons/'.length);
    target = safeResolve(PUBLIC_ICONS, iconName);
  } else {
    target = safeResolve(PROTO_ROOT, url.pathname);
  }

  if (!target) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Acesso negado.');
  }

  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Arquivo não encontrado.');
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Protótipo Design System V2 (GEAPA) disponível em: http://${HOST}:${PORT}`);
  console.log('Modo isolado: dados sintéticos locais, sem conexão com Firebase/PROD.');
});
