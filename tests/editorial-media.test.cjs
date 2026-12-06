const {test} = require('node:test');
const a = require('node:assert/strict');
const p = require('path');
const {pathToFileURL} = require('url');
const {JSDOM} = require('jsdom');

function makeWebpHeader(size = 256) {
  const buf = new Uint8Array(size);
  const hdr = [0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];
  buf.set(hdr, 0);
  return buf;
}

function makePngHeader(size = 256) {
  const buf = new Uint8Array(size);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d], 0);
  return buf;
}

function makeFileLike(name, type, bytes) {
  return {
    name,
    type,
    size: bytes.length,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  };
}

test('editorial-image-processor validates magic bytes, rejects spoofed/SVG/oversized inputs, crops cleanly and compresses WebP under limits', async () => {
  const proc = await import(pathToFileURL(p.resolve(__dirname, '../dist/prod/assets/act-command/editorial-image-processor.mjs')));

  a.equal(proc.sniffImageMime(makePngHeader()), 'image/png');
  a.equal(proc.sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7])), 'image/jpeg');
  a.equal(proc.sniffImageMime(makeWebpHeader()), 'image/webp');
  a.equal(proc.sniffImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), '');

  const crop169 = proc.computeCropRect(1000, 1000, '16:9');
  a.equal(crop169.sw, 1000);
  a.equal(crop169.sh, 563);
  a.equal(crop169.sy, 218);

  const scaled = proc.computeTargetSize(3200, 2400, 1600, 6_000_000);
  a.deepEqual(scaled, {width: 1600, height: 1200});

  // Spoofed extension / active SVG markup is rejected before decoding
  await a.rejects(
    proc.processEditorialImage(makeFileLike('evil.png', 'image/png', Buffer.from('<svg><script>alert(1)</script></svg>'))),
    e => e.code === 'MEDIA_FORMAT_UNSUPPORTED'
  );
  await a.rejects(
    proc.processEditorialImage(makeFileLike('too-big.png', 'image/png', makePngHeader(64)), {mediaConfig: {hardMaxRawBytes: 500}})
  );

  // Oversized file ceiling check using mock file size
  await a.rejects(
    proc.processEditorialImage({name: 'huge.png', type: 'image/png', size: 16 * 1024 * 1024, arrayBuffer: async () => makePngHeader(128).buffer}),
    e => e.code === 'MEDIA_RAW_LIMIT'
  );

  // Adaptive quality step-down & thumbnail generation with synthetic Canvas
  const drawCalls = [];
  const encodeCalls = [];
  const res = await proc.processEditorialImage(
    makeFileLike('campo.jpg', 'image/png', makePngHeader(4096)),
    {
      cropMode: '16:9',
      mediaConfig: {maxFileBytes: 150 * 1024, maxResolutionPx: 1600, webpQuality: 82},
      decodeImage: async () => ({source: {id: 'bmp'}, width: 2400, height: 1600, close() {}}),
      createCanvas: (w, h) => ({
        width: w,
        height: h,
        getContext(kind, opts) {
          a.equal(kind, '2d');
          a.equal(opts.alpha, true); // Preserves alpha channel
          return {
            clearRect() {},
            drawImage(_src, sx, sy, sw, sh, _dx, _dy, dw, dh) {
              drawCalls.push({sx, sy, sw, sh, dw, dh});
            }
          };
        },
        async convertToBlob({type, quality}) {
          a.equal(type, 'image/webp');
          encodeCalls.push({w, h, quality});
          // First attempt slightly exceeds 150KB to prove retry step-down works
          const len = w > 500 && quality >= 0.8 ? 190 * 1024 : (w <= 480 ? 1800 : 1200);
          const out = makeWebpHeader(len);
          return {arrayBuffer: async () => out.buffer};
        }
      })
    }
  );
  a.equal(res.name, 'campo.webp');
  a.equal(res.width, 1600);
  a.equal(res.height, 900);
  a.equal(res.thumbWidth, 480);
  a.equal(res.thumbHeight, 270);
  a.equal(res.compressedBytes, 1200);
  a.equal(res.thumbSize, 1800);
  a.equal(res.qualityUsed, 70);
  a(encodeCalls.length >= 3);
  a(/^[a-f0-9]{64}$/.test(res.sha256));
  a(/^[a-f0-9]{64}$/.test(res.thumbSha256));
});

test('DEV and PROD storage-client implement chunked editorial upload, abort cancel, finalize and SHA-256 asset verification', async () => {
  for (const rel of ['../dist/prod/assets/act-command/storage-client.mjs', '../dist/dev/assets/act-command/storage-client.mjs']) {
    const isDev = rel.includes('/dev/');
    const projectId = isDev ? 'geapa-convergencia-dev' : 'portal-geapa';
    const endpoint = isDev
      ? 'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app'
      : 'https://southamerica-east1-portal-geapa.cloudfunctions.net/geapaCommand';
    const {createStorageClient} = await import(pathToFileURL(p.resolve(__dirname, rel)));
    const calls = [];
    const payload = new Uint8Array(600 * 1024); // Forces 2 chunks (512 KiB + 88 KiB)
    payload.fill(7);
    const thumb = makeWebpHeader(400);
    const thumbHash = Buffer.from(await crypto.subtle.digest('SHA-256', thumb)).toString('hex');

    let serverOffset = 0;
    const client = createStorageClient({
      auth: {capture: () => ({uid: 'U1'}), assert() {}, token: async () => 'tok', pending: new Set(), listeners: new Set()},
      db: {app: {options: {projectId}}},
      config: {enabled: true, projectId, endpoint, siteKey: 's', actorUids: []},
      editorialConfig: {enabled: true, projectId, endpoint, siteKey: 'ed'},
      attest: async () => 'app',
      editorialAttest: async () => 'ed-app',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        calls.push(body);
        if (body.action === 'editorialMediaTransfer') {
          if (body.request.step === 'start') {
            return {ok: true, json: async () => ({result: {state: 'UPLOADING', offset: serverOffset, outboxId: body.request.outboxId}})};
          }
          if (body.request.step === 'chunk') {
            const raw = Buffer.from(body.request.contentBase64, 'base64');
            serverOffset += raw.length;
            return {
              ok: true,
              json: async () => ({result: {state: serverOffset >= payload.length ? 'UPLOADED' : 'UPLOADING', offset: serverOffset}})
            };
          }
          return {ok: true, json: async () => ({result: {state: 'UPLOADED', offset: serverOffset}})};
        }
        if (body.action === 'editorialMediaFinalize') {
          return {ok: true, json: async () => ({result: {state: 'COMPLETED', media: {id: 'edm_' + 'a'.repeat(28)}}})};
        }
        if (body.action === 'editorialMediaAsset') {
          const fakeSha = body.request.mediaId.endsWith('f'.repeat(4)) ? '0'.repeat(64) : thumbHash;
          return {
            ok: true,
            json: async () => ({
              result: {
                mediaId: body.request.mediaId, kind: 'thumb', name: 'foto.webp', mime: 'image/webp',
                size: thumb.length, sha256: fakeSha, contentBase64: Buffer.from(thumb).toString('base64')
              }
            })
          };
        }
        throw Error('unexpected action ' + body.action);
      }
    });

    const pcts = [];
    const outboxId = 'a'.repeat(32);
    const up = await client.uploadEditorial(outboxId, payload, {onProgress: x => pcts.push(x.loaded)});
    a.equal(up.state, 'UPLOADED');
    a.equal(pcts.at(-1), payload.length);
    a.equal(calls.filter(c => c.action === 'editorialMediaTransfer' && c.request.step === 'chunk').length, 2);

    const fin = await client.finalizeEditorial({operationId: 'b'.repeat(32), outboxId, thumbBase64: Buffer.from(thumb).toString('base64')});
    a.equal(fin.media.id, 'edm_' + 'a'.repeat(28));

    const asset = await client.fetchEditorialAsset({mediaId: 'edm_' + 'a'.repeat(28), kind: 'thumb'});
    a.equal(asset.size, thumb.length);

    // Tampered SHA-256 fails loudly
    await a.rejects(
      client.fetchEditorialAsset({mediaId: 'edm_' + 'f'.repeat(28), kind: 'thumb'}),
      e => e.code === 'UNRESOLVED_DEPENDENCY'
    );

    // Caller AbortController stops transfer cleanly
    const ctrl = new AbortController();
    ctrl.abort();
    await a.rejects(client.uploadEditorial(outboxId, payload, {signal: ctrl.signal}));
  }
});

test('public-admin-editor JSDOM flow: upload deduplication, paginated library selection/archive, private preview and session-clear isolation', async () => {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="public-admin-content"></div></body></html>',
    {url: 'https://portal.geapa.test/#/admin/conteudo-publico'}
  );
  const original = {
    window: global.window,
    document: global.document,
    HTMLElement: global.HTMLElement,
    HTMLInputElement: global.HTMLInputElement,
    HTMLTextAreaElement: global.HTMLTextAreaElement,
    HTMLSelectElement: global.HTMLSelectElement,
    HTMLFormElement: global.HTMLFormElement,
    Element: global.Element
  };
  Object.assign(global, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    Element: dom.window.Element
  });

  try {
    const mediaId = 'edm_' + '9'.repeat(28);
    const thumbB64 = Buffer.from(makeWebpHeader(64)).toString('base64');
    const summary = {
      id: mediaId, revision: 1, name: 'colheita.webp', mime: 'image/webp', size: 80000, sha256: 'c'.repeat(64),
      width: 1200, height: 800, thumbMime: 'image/webp', thumbSize: 64, thumbSha256: 'd'.repeat(64),
      altText: 'Colheita experimental', status: 'AVAILABLE', draftTargetsCount: 0, publishedTargetsCount: 0, historyRefCount: 0,
      createdAt: 1764000000000, updatedAt: 1764000000000
    };
    const apiCalls = [];
    const viewFixture = {
      schemaVersion: 'editorial-admin-view-v1',
      controlRevision: 5,
      epoch: 1,
      canManagePages: true,
      canManageTimeline: true,
      pages: {
        home: {
          schemaVersion: 'geapa-public-v2.1', id: 'home', revision: 1, draftRevision: 1, publishedRevision: 0,
          hasDraft: true, published: false,
          draft: {
            title: 'Início', subtitle: 'Sub', sourceHash: 'h',
            sections: [{id: 'sec-1', type: 'IMAGE_TEXT', title: 'Campo', subtitle: '', text: 'Desc', imageUrl: '', imageMediaId: '', imageAlt: '', buttonText: '', buttonUrl: '', order: 1, published: true}]
          },
          publishedSnapshot: null, updatedAt: 1764000000000, updatedByPersonId: 'P1'
        }
      },
      timeline: {revision: 1, items: []},
      history: {home: [], about: [], timeline: []},
      mediaConfig: {maxFileBytes: 1536 * 1024, maxResolutionPx: 1600, webpQuality: 82, libraryPageSize: 8},
      mediaRefs: {},
      validUntil: Date.now() + 120000
    };

    dom.window.PortalDevContext = {
      authenticated: true,
      accessPending: false,
      identityScope: 'UID_A',
      act: {available: true, navigation: {routes: {'admin-conteudo-publico': true}, validUntil: Date.now() + 120000}}
    };
    dom.window.PortalGeapaNavigation = {getRotaAtual: () => 'admin-conteudo-publico'};
    dom.window.PortalGeapaApi = {
      async apiGet(route, params) {
        apiCalls.push(['GET', route, params]);
        if (params?.view === 'mediaLibrary') {
          return {
            ok: true,
            data: {schemaVersion: 'editorial-media-library-v1', indexRevision: 2, items: [summary], total: 1, page: 1, pages: 1, pageSize: 8, statusFilter: params.statusFilter || 'ALL', query: params.query || ''}
          };
        }
        return {ok: true, data: JSON.parse(JSON.stringify(viewFixture))};
      },
      async apiPost(route, params) {
        apiCalls.push(['POST', route, params]);
        if (route === '/admin/conteudo-publico/editar') {
          const parsed = JSON.parse(params.payload);
          if (parsed.phase === 'preview') {
            return {ok: true, data: {request: {operationId: 'e'.repeat(32), digest: 'f'.repeat(64), validUntil: Date.now() + 60000, input: parsed.payload}}};
          }
          const action = parsed.payload.input.action;
          if (action === 'MEDIA_UPLOAD_PREPARE') {
            return {ok: true, data: {state: 'COMPLETED', deduplicated: true, media: summary, outboxId: null}};
          }
          return {ok: true, data: {state: 'COMPLETED', action}};
        }
        if (route === '/admin/conteudo-publico/midia') {
          const parsed = JSON.parse(params.payload);
          if (parsed.phase === 'asset') {
            return {ok: true, data: {mediaId, kind: parsed.payload.kind, name: 'colheita.webp', mime: 'image/webp', size: 64, sha256: 'd'.repeat(64), contentBase64: thumbB64}};
          }
        }
        return {ok: true, data: {}};
      }
    };

    const mod = await import(pathToFileURL(p.resolve(__dirname, '../dist/prod/assets/act-ui/public-admin-editor.mjs')) + '?t=' + Date.now());
    mod.resetEditorialStateForTest();
    mod.setEditorialProcessorForTest(async () => ({
      processEditorialImage: async () => ({
        name: 'colheita.webp', mime: 'image/webp', thumbMime: 'image/webp',
        originalBytes: 250000, compressedBytes: 80000, thumbSize: 64,
        width: 1200, height: 800, sha256: 'c'.repeat(64), thumbSha256: 'd'.repeat(64),
        masterBytes: makeWebpHeader(256), thumbBase64: thumbB64, savingsPercent: 68, processingMs: 12
      })
    }));
    mod.setEditorialViewForTest(viewFixture);
    dom.window.document.getElementById('public-admin-content').innerHTML = mod.renderEditorialShell();

    // 1. Upload deduplicated image into section:0
    await mod.runEditorialUploadForTest('section:0', makeFileLike('colheita.jpg', 'image/jpeg', new Uint8Array(64)));
    a(dom.window.document.getElementById('public-admin-content').innerHTML.includes('colheita.webp'));
    a(dom.window.document.querySelector('#public-editor-form').dataset.geapaDirty === 'true');

    // 2. Open library modal & archive available item cleanly (Design System V2 dialog)
    const openBtn = dom.window.document.querySelector('[data-editor-action="media-open-library"]');
    openBtn.focus();
    openBtn.click();
    await new Promise(r => setTimeout(r, 20));
    const libModal = dom.window.document.getElementById('editorial-media-library');
    a(libModal);
    a.equal(libModal.hidden, false);
    a(libModal.classList.contains('modal-backdrop'));
    a(libModal.querySelector('.modal-panel'));
    a(dom.window.document.querySelector('[data-editor-action="media-library-archive"]'));

    dom.window.document.querySelector('[data-editor-action="media-library-archive"]').click();
    await new Promise(r => setTimeout(r, 20));
    a(apiCalls.some(([, r, prm]) => r === '/admin/conteudo-publico/editar' && prm.payload.includes('MEDIA_ARCHIVE')));

    // Escape closes modal cleanly via PortalDesign dialog runtime
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    a.equal(dom.window.document.getElementById('editorial-media-library'), null);
    a.equal(dom.window.document.activeElement, openBtn);

    // 3. Logout wipes UI & private state cleanly
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:act-session-cleared'));
    a.equal(dom.window.document.getElementById('public-admin-content').innerHTML, '');
  } finally {
    Object.assign(global, original);
    dom.window.close();
  }
});
