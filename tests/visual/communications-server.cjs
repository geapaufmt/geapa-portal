'use strict';
// Loopback-only local synthetic demo server for Central de Comunicações V2 (CAMP-10).
// Binds strictly to 127.0.0.1. Zero external network calls or remote Firebase access.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createDemoState } = require('./communications-fixture.cjs');

const ROOT = path.resolve(__dirname, '../..');
const DIST_DEV = path.join(ROOT, 'dist/dev');
const VISUAL_DIR = __dirname;

const LOCAL_FILES = new Map([
  ['/', path.join(VISUAL_DIR, 'communications.html')],
  ['/communications.html', path.join(VISUAL_DIR, 'communications.html')],
  ['/communications-demo.mjs', path.join(VISUAL_DIR, 'communications-demo.mjs')]
]);

function contentType(filePath) {
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (/\.m?js$/.test(filePath)) return 'text/javascript; charset=utf-8';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.woff2')) return 'font/woff2';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  return 'text/html; charset=utf-8';
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function startCommunicationsDemoServer(opts = {}) {
  const port = opts.port ?? Number(process.env.PORT || 4287);
  const demo = await createDemoState();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');

      if (url.pathname === '/api/demo/status' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, data: demo.status() });
      }
      if (url.pathname === '/api/demo/control' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, data: demo.toggleControl(body.enabled) });
      }
      if (url.pathname === '/api/demo/run-due' && req.method === 'POST') {
        return sendJson(res, 200, { ok: true, data: await demo.runDemoDue() });
      }
      if (url.pathname === '/api/demo/query' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const data = await demo.query(body.profile || 'dir_com', body.request || {});
        return sendJson(res, 200, { ok: true, data });
      }
      if (url.pathname === '/api/demo/command' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const data = await demo.command(body.profile || 'dir_com', body.request || {});
        return sendJson(res, 200, { ok: true, data });
      }
      if (url.pathname === '/api/demo/bell' && req.method === 'GET') {
        const profile = url.searchParams.get('profile') || 'member';
        return sendJson(res, 200, { ok: true, data: demo.getBell(profile) });
      }
      if (url.pathname === '/api/demo/bell/read' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, data: demo.markBellRead(body.profile || 'member', body.notificationId || 'ALL') });
      }
      if (url.pathname === '/api/demo/prefs' && req.method === 'GET') {
        const profile = url.searchParams.get('profile') || 'member';
        return sendJson(res, 200, { ok: true, data: demo.getPrefs(profile) });
      }
      if (url.pathname === '/api/demo/prefs' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, data: demo.savePrefs(body.profile || 'member', body.patch || {}) });
      }

      let filePath = LOCAL_FILES.get(url.pathname) || path.resolve(DIST_DEV, '.' + url.pathname);
      if (!(filePath.startsWith(DIST_DEV + path.sep) || filePath.startsWith(VISUAL_DIR + path.sep))) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        return res.end('Not found');
      }
      res.writeHead(200, {
        'Content-Type': contentType(filePath),
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      const code = err?.code || err?.message || 'DEMO_ERROR';
      const status = /AUTHZ|AUTHORIZATION_DENIED|BINDING_STALE/.test(code) ? 403 : 400;
      return sendJson(res, status, { ok: false, code, message: String(err?.message || code) });
    }
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    server,
    baseUrl,
    port: addr.port,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  };
}

if (require.main === module) {
  startCommunicationsDemoServer()
    .then(({ baseUrl }) => {
      console.log(`Central de Comunicações V2 (demo sintética local): ${baseUrl}`);
      console.log('Modo: 100% local/offline · Core compilado real · Nenhum dado institucional real.');
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { startCommunicationsDemoServer };
