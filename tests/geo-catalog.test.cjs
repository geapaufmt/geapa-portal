'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');

test('public/assets/geo manifest, counts, IBGE integrity and foreign subdivisions match official catalog', () => {
  const geoRoot = path.join(root, 'public', 'assets', 'geo');
  const manifest = JSON.parse(fs.readFileSync(path.join(geoRoot, 'manifest.json'), 'utf8'));
  const countries = JSON.parse(fs.readFileSync(path.join(geoRoot, 'countries.json'), 'utf8'));
  const brStates = JSON.parse(fs.readFileSync(path.join(geoRoot, 'br-states.json'), 'utf8'));
  const foreignSubs = JSON.parse(fs.readFileSync(path.join(geoRoot, 'foreign-subdivisions.json'), 'utf8'));

  assert.equal(countries.length, 249);
  assert.equal(brStates.length, 27);
  assert.equal(Object.keys(foreignSubs).length, 19);
  assert.equal(manifest.counts.brMunicipalities, 5571);
  assert.equal(countries[0].code, 'BR');
  assert.equal(countries[0].name, 'Brasil');

  let totalMun = 0;
  for (const uf of brStates) {
    const file = path.join(geoRoot, 'br', `${uf.code}.json`);
    assert.ok(fs.existsSync(file), `Missing BR municipalities file for ${uf.code}`);
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(list.length > 0);
    totalMun += list.length;
    if (uf.code === 'MT') {
      const sinop = list.find(([code]) => code === '5107909');
      assert.deepEqual(sinop, ['5107909', 'Sinop']);
    }
  }
  assert.equal(totalMun, 5571);

  const assetsCfg = JSON.parse(fs.readFileSync(path.join(root, 'config', 'assets.json'), 'utf8'));
  const urls = new Set(assetsCfg.assets.map((a) => a.url));
  assert.ok(urls.has('/assets/geo/manifest.json'));
  assert.ok(urls.has('/assets/geo/countries.json'));
  assert.ok(urls.has('/assets/geo/br-states.json'));
  assert.ok(urls.has('/assets/geo/foreign-subdivisions.json'));
  assert.ok(urls.has('/assets/geo/br/MT.json'));
  assert.ok(urls.has('/assets/act-ui/ds-geo-picker.mjs'));
  assert.ok(urls.has('/assets/act-ui/course-catalog.mjs'));
});

test('ds-geo-picker renders BR -> UF -> lazy IBGE municipality, skips foreign subdivisions when absent, and supports custom opt-out disabled mode', async () => {
  const geoUrl = pathToFileURL(path.join(root, 'dist', 'prod', 'assets', 'act-ui', 'ds-geo-picker.mjs')).href;
  const geoMod = await import(geoUrl);
  const geoRoot = path.join(root, 'public', 'assets', 'geo');

  const dom = new JSDOM('<!doctype html><html><body><div id="geo"></div></body></html>', {
    url: 'https://portal-geapa.web.app/'
  });
  const origWin = global.window;
  const origDoc = global.document;
  global.window = dom.window;
  global.document = dom.window.document;

  try {
    const fetchMock = async (assetPath) => {
      const rel = String(assetPath).replace(/^\/assets\/geo\//, '');
      const full = path.join(geoRoot, rel);
      const data = JSON.parse(fs.readFileSync(full, 'utf8'));
      return { ok: true, json: async () => data };
    };

    const container = dom.window.document.getElementById('geo');
    const handle = await geoMod.mountGeoPicker(container, {
      fetchImpl: fetchMock,
      initial: { countryCode: 'BR', stateCode: 'MT', municipalityCode: '5107909', municipalityName: 'Sinop' }
    });

    assert.deepEqual(handle.getValue(), {
      countryCode: 'BR',
      stateCode: 'MT',
      subdivisionName: 'Mato Grosso',
      municipalityCode: '5107909',
      municipalityName: 'Sinop',
      regionCode: 'CO',
      isCustom: false
    });
    assert.ok(container.textContent.includes('Sinop · MT'));

    handle.setDisabled(true);
    assert.equal(handle.getValue(), null);
    assert.ok(container.textContent.includes('Optou por não informar'));

    handle.setDisabled(false);
    await handle.setValue({ countryCode: 'PY', stateCode: null, municipalityName: 'Ciudad del Este', isCustom: false });
    assert.equal(handle.getValue().countryCode, 'PY');
    assert.equal(handle.getValue().municipalityName, 'Ciudad del Este');
    handle.destroy();
  } finally {
    global.window = origWin;
    global.document = origDoc;
    dom.window.close();
  }
});
