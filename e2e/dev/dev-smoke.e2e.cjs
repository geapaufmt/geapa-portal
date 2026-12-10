'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launchBrowser } = require('../browser-helper.cjs');

const DEV_ORIGIN = process.env.GEAPA_DEV_ORIGIN || 'https://geapa-convergencia-dev.web.app';

test('DEV real browser smoke: release match, active Service Worker, changelog and no false PWA lock on public portal', async (t) => {
  const browser = await launchBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  const failedAssets = [];

  t.after(async () => {
    await browser.close().catch(() => {});
  });

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(DEV_ORIGIN) && res.status() >= 400 && !url.includes('/__')) {
      failedAssets.push(`${res.status()} ${url}`);
    }
  });

  await page.goto(DEV_ORIGIN + '/', { waitUntil: 'load' });
  await page.waitForFunction(async () => {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.ready.catch(() => null) : null;
    return Boolean(document.querySelector('meta[name="geapa-release"]') && (!('serviceWorker' in navigator) || reg?.active?.state === 'activated'));
  });

  const info = await page.evaluate(async () => {
    const releaseMeta = document.querySelector('meta[name="geapa-release"]')?.getAttribute('content') || '';
    const editorialMeta = document.querySelector('meta[name="geapa-editorial-release"]')?.getAttribute('content') || '';
    const verRes = await fetch('/release-version.json', { cache: 'no-store' });
    const verJson = await verRes.json();
    const chRes = await fetch('/changelog.json', { cache: 'no-store' });
    const chJson = await chRes.json();
    let swInfo = { count: 0, controller: null, states: [] };
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      const regs = await navigator.serviceWorker.getRegistrations();
      swInfo = {
        count: regs.length,
        hasController: Boolean(navigator.serviceWorker.controller),
        activeState: reg?.active?.state || null,
        hasWaiting: Boolean(reg?.waiting)
      };
    }
    const banner = document.getElementById('geapa-pwa-update-banner');
    return {
      releaseMeta,
      editorialMeta,
      publishedRelease: verJson.releaseId,
      publishedEditorial: verJson.editorialReleaseId,
      changelogEditorial: chJson.currentEditorialId,
      swInfo,
      bannerVisible: Boolean(banner && !banner.hidden),
      bannerText: banner?.textContent || ''
    };
  });

  assert.equal(info.releaseMeta, info.publishedRelease, 'Loaded release meta must match live /release-version.json');
  assert.equal(info.editorialMeta, info.publishedEditorial, 'Loaded editorial meta must match /release-version.json');
  assert.equal(info.publishedEditorial, info.changelogEditorial, 'Changelog editorial ID must match /release-version.json');
  assert(info.swInfo.count >= 1 && info.swInfo.activeState === 'activated', 'Service Worker must register and activate');
  assert.equal(info.swInfo.hasWaiting, false, 'Fresh session on current DEV should not have stuck waiting worker');
  assert.equal(info.bannerVisible, false, `Idle current DEV session must not show banner: ${info.bannerText}`);
  assert.deepEqual(failedAssets, []);
  assert.deepEqual(pageErrors, []);

  // Also check /membros.html serves matching release metadata cleanly
  await page.goto(DEV_ORIGIN + '/membros.html', { waitUntil: 'domcontentloaded' });
  const membrosRelease = await page.getAttribute('meta[name="geapa-release"]', 'content');
  assert.equal(membrosRelease, info.publishedRelease);
});
