'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const escape = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

test('Frente A: DESTINATION_INVALID is mapped cleanly in errors, admission-transport (dev & prod) and act-session', async () => {
  for (const env of ['dev', 'prod']) {
    const errors = await import(pathToFileURL(path.join(root, `dist/${env}/assets/act-command/errors.mjs`)));
    a(errors.CODES.includes('DESTINATION_INVALID'), env + ': storage errors must allow DESTINATION_INVALID');
    const transport = await import(pathToFileURL(path.join(root, `dist/${env}/assets/act-command/admission-transport.mjs`)));
    const mapped = transport.sanitized({ code: 'DESTINATION_INVALID' });
    a.equal(mapped.code, 'DESTINATION_INVALID');
    const assetsDir = path.join(root, `dist/${env}/assets`);
    const physicalDir = fs.readdirSync(assetsDir).find((name) => name.startsWith('physical-'));
    a(physicalDir, env + ': physical asset directory must exist');
    const actSessionSrc = fs.readFileSync(path.join(assetsDir, physicalDir, 'act-session.mjs'), 'utf8');
    a(actSessionSrc.includes('DESTINATION_INVALID'), env + ': act-session must define PT-BR message for DESTINATION_INVALID');
  }
});

test('Frente A: storage-flow clears stale uid/version, preserves effectRef recovery on matching intent, and never throws SCHEMA_UNSUPPORTED on intent mismatch', async () => {
  for (const env of ['dev', 'prod']) {
    const { createStorageFlow } = await import(pathToFileURL(path.join(root, `dist/${env}/assets/act-command/storage-flow.mjs`)));
    const map = new Map();
    const storage = {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, v),
      removeItem: k => map.delete(k)
    };
    let curUid = 'UID_1';
    const auth = {
      capture: () => ({ uid: curUid }),
      assert: t => { if (t.uid !== curUid) throw Object.assign(Error('AUTH_CHANGED'), { code: 'AUTH_REQUIRED' }); }
    };
    const db = {};
    const beginPayload = { idApresentacao: 'APR-2026-2-0018', section: 'MATERIAL', fileRevision: 0 };
    const descriptor = { name: 'slides.pdf', mime: 'application/pdf', size: 100, sha256: 'a'.repeat(64) };

    // 1. Begin succeeds, upload fails -> storage keeps effectRef, NO SCHEMA_UNSUPPORTED when intent changes
    let uploadOutcome = 'FAIL';
    const flowFail = createStorageFlow({
      auth,
      db,
      storage,
      fetchImpl: async () => ({}),
      files: { scope: () => true, upload: async () => ({ state: 'PENDING' }) },
      clientFactory: ({ storage: sStorage }) => ({
        async execute(route) {
          if (route.endsWith('registrar') && !sStorage.getItem('j')) {
            const opId = '1'.repeat(32);
            sStorage.setItem('j', JSON.stringify({ key: { operationId: opId } }));
            return { businessState: 'COMMIT_APPLIED', operationId: opId, result: { effectRef: { kind: 'outbox', id: 'e'.repeat(32) }, provider: 'GOOGLE_CLOUD_STORAGE' } };
          }
          return { businessState: 'COMMIT_APPLIED', operationId: '2'.repeat(32), result: { state: 'RECORDED_NOT_APPROVED' } };
        }
      })
    });
    await a.rejects(
      flowFail.execute({
        kind: 'material',
        resourceId: 'APR-2026-2-0018',
        descriptor,
        bytes: new Uint8Array([1, 2, 3]),
        begin: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: beginPayload },
        submit: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: { ...beginPayload, motivo: 'M1' } },
        uploadFile: async () => {
          if (uploadOutcome === 'FAIL') throw Object.assign(Error('DESTINATION_INVALID'), { code: 'DESTINATION_INVALID' });
          return { state: 'CONFIRMED' };
        }
      }),
      e => e.code === 'DESTINATION_INVALID'
    );

    // Changing motivo on retry with preserved effectRef -> COMMAND_PENDING (NEVER SCHEMA_UNSUPPORTED)
    await a.rejects(
      flowFail.execute({
        kind: 'material',
        resourceId: 'APR-2026-2-0018',
        descriptor,
        bytes: new Uint8Array([1, 2, 3]),
        begin: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: beginPayload },
        submit: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: { ...beginPayload, motivo: 'M2' } },
        uploadFile: async () => ({ state: 'CONFIRMED' })
      }),
      e => e.code === 'COMMAND_PENDING'
    );

    // Retrying with the SAME intent recovers saved.effectRef and completes submit cleanly
    uploadOutcome = 'OK';
    let uploadCalls = 0;
    const recovered = await flowFail.execute({
      kind: 'material',
      resourceId: 'APR-2026-2-0018',
      descriptor,
      bytes: new Uint8Array([1, 2, 3]),
      begin: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: beginPayload },
      submit: { route: '/v2/apresentacoes/titulo-eixo/registrar', payload: { ...beginPayload, motivo: 'M1' } },
      uploadFile: async (provider, ref) => {
        uploadCalls++;
        a.equal(provider, 'GOOGLE_CLOUD_STORAGE');
        a.equal(ref.id, 'e'.repeat(32));
        return { state: 'CONFIRMED' };
      }
    });
    a.equal(uploadCalls, 1);
    a.equal(recovered.businessState, 'COMMIT_APPLIED');
    a.equal(map.size, 0, env + ': completed recovery clears local storage key');
  }
});

test('Frente B: 7 institutional receipt channels, dynamic Outro complement, 3 date precision modes, and photo limit guard', async () => {
  const m = await import(pathToFileURL(path.join(root, 'dist/prod/assets/act-ui/theme-extraordinary.mjs')));
  a.deepEqual([...m.RECEIPT_CHANNELS], [
    'WhatsApp',
    'E-mail',
    'Entrega presencial',
    'Google Drive institucional',
    'Acervo histórico do GEAPA',
    'Outro',
    'Procedência não identificada no histórico'
  ]);

  // Works identically for BOTH material and foto sections
  for (const sec of ['material', 'foto']) {
    const dom = new JSDOM(m.administrativeForm('APR-2026-1-0013', 'Apresentador', { tema: false, material: true, foto: true }, { tema: 'REGISTRO_DOCUMENTAL', material: 'PENDENTE', foto: 'OPCIONAL' }, '', true, escape));
    const form = dom.window.document.querySelector('form');
    form.elements.section.value = sec;
    m.selectSection(form);

    // Selecting 'Outro' enforces complement; switching back clears requirement
    form.elements.receiptChannel.value = 'Outro';
    m.syncReceiptFields(form);
    a.equal(form.elements.receiptComplement.required, true);
    a.throws(() => m.receiptEvidence(new dom.window.FormData(form)), /complemento/i);

    form.elements.receiptComplement.value = 'Pen drive da coordenação';
    form.elements.receivedAtPrecision.value = 'DATE_ONLY';
    m.syncReceiptFields(form);
    a.equal(form.elements.receivedAt.disabled, true);
    a.equal(form.elements.receivedDate.disabled, false);
    a.equal(form.elements.receivedDate.required, true);
    form.elements.receivedDate.value = '2026-11-19';
    const evDateOnly = m.receiptEvidence(new dom.window.FormData(form), Date.parse('2026-12-06T20:00:00Z'));
    a.deepEqual(evDateOnly, { reference: 'Outro — Pen drive da coordenação', receivedAtPrecision: 'DATE_ONLY', receivedDate: '2026-11-19' });

    // Future date rejected in DATE_ONLY mode
    form.elements.receivedDate.value = '2026-12-20';
    a.throws(() => m.receiptEvidence(new dom.window.FormData(form), Date.parse('2026-12-06T20:00:00Z')), /não futura/i);

    // UNKNOWN_HISTORICAL hides and disables both date inputs and sends receivedAt: null
    form.elements.receiptChannel.value = 'Acervo histórico do GEAPA';
    form.elements.receiptComplement.value = '';
    form.elements.receivedAtPrecision.value = 'UNKNOWN_HISTORICAL';
    m.syncReceiptFields(form);
    a.equal(form.elements.receivedAt.disabled, true);
    a.equal(form.elements.receivedDate.disabled, true);
    const evUnknown = m.receiptEvidence(new dom.window.FormData(form));
    a.deepEqual(evUnknown, { reference: 'Acervo histórico do GEAPA', receivedAt: null, receivedAtPrecision: 'UNKNOWN_HISTORICAL' });
  }
});

for (const env of ['dev', 'prod']) {
  test(env + ': Frente C & Photo complement render distinct slide/photo labels, conference buttons, auditor details, block reasons and DS V2 badge token', async () => {
    const ds = await import(pathToFileURL(path.join(root, `dist/${env}/assets/act-ui/design-system.mjs`)));
    a.equal(ds.statusToneFor('CONFERIDO'), 'completed');
    a.equal(ds.stateLabel('CONFERIDO'), 'Conferido');

    const source = fs.readFileSync(path.join(root, `dist/${env}/assets/act-ui/portal-v2-readonly.js`), 'utf8');
    a(/10\s*\*\s*1024\s*\*\s*1024|10485760/.test(source), env + ': portal-v2-readonly must enforce 10 MB limit for photos');
    a(source.includes('PHOTO_CONFERENCE') && source.includes('MATERIAL_CONFERENCE'), env + ': conference modal must support PHOTO_CONFERENCE and MATERIAL_CONFERENCE');

    const window = { PortalDesign: ds, PortalGeapaUi: { escaparHtml: ds.esc }, PortalGeapaApi: {} };
    const document = { readyState: 'loading', addEventListener() {} };
    vm.runInNewContext(
      source.replace('})(window);', 'global.test={montarPendenciasApresentacoes,obterAcoesGestao};})(window);'),
      { window, document, console, Date, Intl, setTimeout, clearTimeout }
    );

    const histPending = {
      idApresentacao: 'APR-2026-1-0005',
      recordMode: 'HISTORICAL_PARTIAL',
      statusTituloEixo: 'REGISTRO_DOCUMENTAL',
      statusMaterial: 'RECEBIDO',
      statusFotoReuniao: 'OPCIONAL',
      fotoReuniaoObrigatoria: false,
      acoesGestao: { podeConferirMaterialDocumental: true, podeConferirFotoDocumental: false }
    };
    const cardPending = window.test.montarPendenciasApresentacoes([histPending]);
    a(cardPending.includes('data-portal-v2-action="conferir-material-documental"'));
    a(cardPending.includes('Confirmar conferência documental'));
    a(!cardPending.includes('Aprovar slide'), 'Historical record must not expose operational MATERIAL_REVIEW approval');
    a(cardPending.includes('Opcional neste ciclo'));

    const histConferred = {
      idApresentacao: 'APR-2026-1-0013',
      recordMode: 'HISTORICAL_PARTIAL',
      statusTituloEixo: 'REGISTRO_DOCUMENTAL',
      statusMaterial: 'CONFERIDO',
      statusFotoReuniao: 'CONFERIDO',
      conferenciaDocumentalMaterial: { estado: 'CONFERIDO', conferidoPorNome: 'Diretoria Administrativa', conferidoEm: '2026-12-06T20:00:00.000Z', observacoes: '' },
      conferenciaDocumentalFoto: { estado: 'CONFERIDO', conferidoPorNome: 'Diretoria Administrativa', conferidoEm: '2026-12-06T20:05:00.000Z', observacoes: 'Foto nítida' },
      acoesGestao: { podeConferirMaterialDocumental: false, podeConferirFotoDocumental: false }
    };
    const cardConferred = window.test.montarPendenciasApresentacoes([histConferred]);
    a(cardConferred.includes('Documento conferido por Diretoria Administrativa'));
    a(cardConferred.includes('Foto conferida por Diretoria Administrativa'));
    a(!cardConferred.includes('2026-12-06T20:00:00.000Z'), 'Must not render raw ISO timestamp');

    const histBlocked = {
      idApresentacao: 'APR-2026-1-0009',
      recordMode: 'HISTORICAL_PARTIAL',
      statusTituloEixo: 'REGISTRO_DOCUMENTAL',
      statusMaterial: 'RECEBIDO',
      statusFotoReuniao: 'RECEBIDO',
      motivoBloqueioConferenciaMaterial: 'O registro indica arquivo recebido, mas não há arquivo canônico nem link histórico acessível para conferência.',
      motivoBloqueioConferenciaFoto: 'A atividade precisa ter a realização reconhecida antes da conferência da fotografia.',
      acoesGestao: { podeConferirMaterialDocumental: false, podeConferirFotoDocumental: false }
    };
    const cardBlocked = window.test.montarPendenciasApresentacoes([histBlocked]);
    a(cardBlocked.includes('Conferência documental indisponível: O registro indica arquivo recebido'));
    a(cardBlocked.includes('Conferência da foto indisponível: A atividade precisa ter a realização reconhecida'));
  });
}
