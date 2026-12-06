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

test('[FIX-4.5] pending editorial media recovery binds to stable target across page switch, section reorder, timeline switch, reload, revision change and missing destination', async () => {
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
    const mediaId = 'edm_' + '7'.repeat(28);
    const outboxId = '7'.repeat(32);
    const thumbB64 = Buffer.from(makeWebpHeader(64)).toString('base64');
    const summary = {
      id: mediaId, revision: 1, name: 'target-safe.webp', mime: 'image/webp', size: 64000, sha256: 'e'.repeat(64),
      width: 1200, height: 800, thumbMime: 'image/webp', thumbSize: 64, thumbSha256: 'f'.repeat(64),
      altText: 'Target safe alt', status: 'AVAILABLE', draftTargetsCount: 0, publishedTargetsCount: 0, historyRefCount: 0,
      createdAt: 1764000000000, updatedAt: 1764000000000
    };
    const mkView = (homeRev = 2, tlRev = 3) => ({
      schemaVersion: 'editorial-admin-view-v1',
      controlRevision: 5,
      epoch: 1,
      canManagePages: true,
      canManageTimeline: true,
      pages: {
        home: {
          schemaVersion: 'geapa-public-v2.1', id: 'home', revision: homeRev, draftRevision: homeRev, publishedRevision: 0,
          hasDraft: true, published: false,
          draft: {
            title: 'Início', subtitle: 'Sub', sourceHash: 'h',
            sections: [
              {id: 'sec-1', type: 'IMAGE_TEXT', title: 'Bloco 1', subtitle: '', text: 'Texto 1', imageUrl: '', imageMediaId: '', imageAlt: '', buttonText: '', buttonUrl: '', order: 1, published: true},
              {id: 'sec-2', type: 'IMAGE_TEXT', title: 'Bloco 2', subtitle: '', text: 'Texto 2', imageUrl: '', imageMediaId: '', imageAlt: '', buttonText: '', buttonUrl: '', order: 2, published: true}
            ]
          },
          publishedSnapshot: null, updatedAt: 1764000000000, updatedByPersonId: 'P1'
        },
        about: {
          schemaVersion: 'geapa-public-v2.1', id: 'about', revision: 1, draftRevision: 1, publishedRevision: 0,
          hasDraft: true, published: false,
          draft: {
            title: 'Sobre', subtitle: 'Sub', sourceHash: 'ha',
            sections: [
              {id: 'about-sec-1', type: 'IMAGE_TEXT', title: 'Sobre 1', subtitle: '', text: 'Desc', imageUrl: '', imageMediaId: '', imageAlt: '', buttonText: '', buttonUrl: '', order: 1, published: true}
            ]
          },
          publishedSnapshot: null, updatedAt: 1764000000000, updatedByPersonId: 'P1'
        }
      },
      timeline: {
        revision: tlRev,
        items: [
          {
            schemaVersion: 'geapa-public-v2.1', id: 'MARCO_2022', revision: 2, draftRevision: 2, publishedRevision: 0,
            hasDraft: true, published: false,
            draft: {year: 2022, date: '2022-05-10', title: 'Marco 2022', description: 'Desc 1', imageUrl: '', imageMediaId: '', imageAlt: '', order: 1},
            publishedSnapshot: null, updatedAt: 1764000000000, updatedByPersonId: 'P1'
          },
          {
            schemaVersion: 'geapa-public-v2.1', id: 'MARCO_2023', revision: 4, draftRevision: 4, publishedRevision: 0,
            hasDraft: true, published: false,
            draft: {year: 2023, date: '2023-06-11', title: 'Marco 2023', description: 'Desc 2', imageUrl: '', imageMediaId: '', imageAlt: '', order: 2},
            publishedSnapshot: null, updatedAt: 1764000000000, updatedByPersonId: 'P1'
          }
        ]
      },
      history: {home: [], about: [], timeline: []},
      mediaConfig: {maxFileBytes: 1536 * 1024, maxResolutionPx: 1600, webpQuality: 82, libraryPageSize: 8},
      mediaRefs: {},
      validUntil: Date.now() + 120000
    });

    let pauseTransfer = null;
    let currentView = mkView(2, 3);
    dom.window.PortalDevContext = {
      authenticated: true,
      accessPending: false,
      identityScope: 'UID_A',
      act: {available: true, navigation: {routes: {'admin-conteudo-publico': true}, validUntil: Date.now() + 120000}}
    };
    dom.window.PortalGeapaNavigation = {getRotaAtual: () => 'admin-conteudo-publico'};
    dom.window.PortalGeapaApi = {
      async apiGet(_route, _params) {
        return {ok: true, data: JSON.parse(JSON.stringify(currentView))};
      },
      async apiPost(route, params) {
        if (route === '/admin/conteudo-publico/editar') {
          const parsed = JSON.parse(params.payload);
          if (parsed.phase === 'preview') {
            return {ok: true, data: {request: {operationId: 'e'.repeat(32), digest: 'f'.repeat(64), validUntil: Date.now() + 60000, input: parsed.payload}}};
          }
          return {ok: true, data: {state: 'RESERVED', deduplicated: false, outboxId, mediaId}};
        }
        if (route === '/admin/conteudo-publico/midia') {
          const parsed = params.payload ? JSON.parse(params.payload) : params;
          if (parsed.phase === 'transfer') {
            if (pauseTransfer) await pauseTransfer();
            return {ok: true, data: {state: 'UPLOADED', offset: 256}};
          }
          if (parsed.phase === 'progress') {
            return {ok: true, data: {state: 'UPLOADED', outboxId: parsed.payload.outboxId}};
          }
          if (parsed.phase === 'finalize') {
            return {ok: true, data: {state: 'COMPLETED', media: summary}};
          }
          if (parsed.phase === 'asset') {
            return {ok: true, data: {mediaId, kind: parsed.payload.kind, name: summary.name, mime: 'image/webp', size: 64, sha256: 'f'.repeat(64), contentBase64: thumbB64}};
          }
        }
        return {ok: true, data: {}};
      }
    };

    const mod = await import(pathToFileURL(p.resolve(__dirname, '../dist/prod/assets/act-ui/public-admin-editor.mjs')) + '?t=' + Date.now());
    const processorStub = async () => ({
      processEditorialImage: async () => ({
        name: 'target-safe.webp', mime: 'image/webp', thumbMime: 'image/webp',
        originalBytes: 120000, compressedBytes: 64000, thumbSize: 64,
        width: 1200, height: 800, sha256: 'e'.repeat(64), thumbSha256: 'f'.repeat(64),
        masterBytes: makeWebpHeader(256), thumbBase64: thumbB64, savingsPercent: 47, processingMs: 8
      })
    });

    // 1. Page switch during upload: upload starts in home sec-1, switches to about before transfer finishes -> about/section:0 must NOT receive the image
    mod.resetEditorialStateForTest();
    mod.setEditorialProcessorForTest(processorStub);
    mod.setEditorialViewForTest(mkView(2, 3));
    let releaseT1;
    pauseTransfer = () => new Promise(r => { releaseT1 = r; });
    const up1 = mod.runEditorialUploadForTest('section:0', makeFileLike('a.png', 'image/png', makePngHeader(64)));
    await new Promise(r => setTimeout(r, 15));
    mod.setEditorialTabForTest('about');
    a(!mod.renderEditorialShell().includes('media-recovery-box'), 'Recovery banner from home must not show on about');
    releaseT1();
    await up1;
    let snap = mod.getEditorialDraftSnapshotForTest();
    a.equal(snap.tab, 'about');
    a.equal(snap.pageDraft.sections[0].imageMediaId, '', 'Page switch must prevent auto-applying media to wrong page');
    a.equal(snap.messageKind, 'alert');

    // 2. Section reordering + 4. Reload persistence with valid target:
    mod.resetEditorialStateForTest();
    mod.setEditorialProcessorForTest(processorStub);
    const storageKey = 'geapa.editorial.media.v1.UID_A';
    dom.window.sessionStorage.setItem(storageKey, JSON.stringify({
      slotKey: 'section:0',
      target: {kind: 'page-section', pageId: 'home', sectionId: 'sec-1', contentRevision: 2},
      outboxId,
      operationId: '1'.repeat(32),
      mediaId,
      name: 'target-safe.webp',
      size: 64000,
      width: 1200,
      height: 800,
      altText: 'Target safe alt',
      thumbBase64: thumbB64,
      createdAt: Date.now()
    }));
    mod.acceptEditorialViewForTest(mkView(2, 3));
    dom.window.document.getElementById('public-admin-content').innerHTML = mod.renderEditorialShell();
    // Initially sec-1 is at index 0 -> resume box appears on section:0
    a(dom.window.document.querySelector('[data-media-field="section:0"] .media-recovery-box'));
    a(!dom.window.document.querySelector('[data-media-field="section:1"] .media-recovery-box'));

    // Reorder sec-1 down to index 1 -> sec-2 is now index 0, sec-1 is index 1
    dom.window.document.querySelector('[data-editor-action="section-down"][data-index="0"]').click();
    await new Promise(r => setTimeout(r, 10));
    a(!dom.window.document.querySelector('[data-media-field="section:0"] .media-recovery-box'), 'Recovery must leave old index section:0 (now sec-2)');
    a(dom.window.document.querySelector('[data-media-field="section:1"] .media-recovery-box'), 'Recovery must follow sec-1 to new index section:1');
    dom.window.document.querySelector('[data-media-field="section:1"] [data-editor-action="media-resume"]').click();
    await new Promise(r => setTimeout(r, 25));
    snap = mod.getEditorialDraftSnapshotForTest();
    a.equal(snap.pageDraft.sections[0].id, 'sec-2');
    a.equal(snap.pageDraft.sections[0].imageMediaId, '', 'sec-2 must stay untouched');
    a.equal(snap.pageDraft.sections[1].id, 'sec-1');
    a.equal(snap.pageDraft.sections[1].imageMediaId, mediaId, 'sec-1 must receive resumed media after reorder');

    // 3. Timeline item switch during upload: upload starts on MARCO_2022, user switches to MARCO_2023 before finalize -> MARCO_2023 stays untouched
    mod.resetEditorialStateForTest();
    mod.setEditorialProcessorForTest(processorStub);
    mod.setEditorialViewForTest(mkView(2, 3));
    mod.setEditorialTabForTest('timeline');
    mod.selectTimelineForTest('MARCO_2022');
    let releaseT2;
    pauseTransfer = () => new Promise(r => { releaseT2 = r; });
    const up2 = mod.runEditorialUploadForTest('timeline', makeFileLike('b.png', 'image/png', makePngHeader(64)));
    await new Promise(r => setTimeout(r, 15));
    mod.selectTimelineForTest('MARCO_2023');
    a(!mod.renderEditorialShell().includes('media-recovery-box'), 'Recovery banner from MARCO_2022 must not show on MARCO_2023');
    releaseT2();
    await up2;
    snap = mod.getEditorialDraftSnapshotForTest();
    a.equal(snap.timelineDraft.id, 'MARCO_2023');
    a.equal(snap.timelineDraft.imageMediaId, '', 'Timeline switch must block auto-apply to MARCO_2023');

    // 4b. Legacy sessionStorage record without target is rejected cleanly on reload
    dom.window.sessionStorage.setItem(storageKey, JSON.stringify({
      slotKey: 'section:0', outboxId, operationId: '2'.repeat(32), mediaId,
      name: 'legacy.webp', size: 64000, width: 1200, height: 800, altText: '', thumbBase64: thumbB64, createdAt: Date.now()
    }));
    mod.resetEditorialStateForTest();
    mod.acceptEditorialViewForTest(mkView(2, 3));
    a.equal(mod.getEditorialDraftSnapshotForTest().pendingRecovery, null);

    // 5. Revision change invalidates pending recovery (contentRevision 2 vs view revision 3)
    pauseTransfer = null;
    dom.window.sessionStorage.setItem(storageKey, JSON.stringify({
      slotKey: 'section:0',
      target: {kind: 'page-section', pageId: 'home', sectionId: 'sec-1', contentRevision: 2},
      outboxId, operationId: '3'.repeat(32), mediaId,
      name: 'stale-rev.webp', size: 64000, width: 1200, height: 800, altText: '', thumbBase64: thumbB64, createdAt: Date.now()
    }));
    mod.resetEditorialStateForTest();
    mod.acceptEditorialViewForTest(mkView(3, 3));
    a(!mod.renderEditorialShell().includes('media-recovery-box'), 'Changed revision must hide recovery banner');

    // 6. Missing / deleted section refuses recovery
    dom.window.sessionStorage.setItem(storageKey, JSON.stringify({
      slotKey: 'section:0',
      target: {kind: 'page-section', pageId: 'home', sectionId: 'sec-deleted', contentRevision: 2},
      outboxId, operationId: '4'.repeat(32), mediaId,
      name: 'missing-sec.webp', size: 64000, width: 1200, height: 800, altText: '', thumbBase64: thumbB64, createdAt: Date.now()
    }));
    mod.resetEditorialStateForTest();
    mod.acceptEditorialViewForTest(mkView(2, 3));
    dom.window.document.getElementById('public-admin-content').innerHTML = mod.renderEditorialShell();
    a(!mod.renderEditorialShell().includes('media-recovery-box'), 'Missing sectionId must hide recovery banner');
    a.equal(mod.getEditorialDraftSnapshotForTest().pageDraft.sections[0].imageMediaId, '');
  } finally {
    Object.assign(global, original);
    dom.window.close();
  }
});
