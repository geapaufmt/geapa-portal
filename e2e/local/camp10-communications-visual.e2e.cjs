'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchBrowser } = require('../browser-helper.cjs');
const { startCommunicationsDemoServer } = require('../../tests/visual/communications-server.cjs');

const SHOT_DIR = process.env.CAMP10_SCREENSHOT_DIR
  ? path.resolve(process.env.CAMP10_SCREENSHOT_DIR)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'camp10-comm-shots-'));

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

test('CAMP-10 visual E2E: desktop & mobile, Light & Dark, both flows, role matrix, a11y dialog & offline isolation', { timeout: 120000 }, async () => {
  ensureDir(SHOT_DIR);
  const server = await startCommunicationsDemoServer({ port: 0 });
  const browser = await launchBrowser();
  const consoleErrors = [];
  const pageErrors = [];
  const externalRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const loc = msg.location()?.url || '';
        // Ignore expected 403 console messages when testing Editor de Páginas Públicas denied access
        if (!msg.text().includes('403') && !loc.includes('/api/demo/query')) {
          consoleErrors.push(msg.text());
        }
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith(server.baseUrl) && !url.startsWith('data:') && !url.startsWith('about:')) {
        externalRequests.push(url);
      }
    });

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[data-tab="ANNOUNCE"]');

    // Fill title/body & run dual preview for crisp Desktop screenshots
    await page.fill('input[name="title"]', 'Dia de Campo · Fazenda Experimental UFMT');
    await page.fill('textarea[name="body"]', 'Convite sintético aos membros efetivos e ingressantes para a aula prática de campo.');
    await page.click('button[data-action="preview"]');
    await page.waitForSelector('iframe[sandbox=""]');
    await page.waitForTimeout(250);

    // 1) Desktop Light — Comunicados + crisp isolated email preview
    await page.locator('iframe[sandbox=""]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('iframe[sandbox=""]').screenshot({ path: path.join(SHOT_DIR, 'desktop-light-email-preview.png') });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-comunicados.png'), fullPage: true });

    // Accessible alertdialog test via Escape + focus return
    const sendBtn = page.locator('button[data-action="sendNow"]');
    await sendBtn.focus();
    await sendBtn.click();
    await page.waitForSelector('[role="alertdialog"]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="alertdialog"]'));

    // 2) Desktop Dark — Comunicados + crisp isolated email preview
    await page.click('#demo-theme');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
    await page.locator('iframe[sandbox=""]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('iframe[sandbox=""]').screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-email-preview.png') });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-comunicados.png'), fullPage: true });

    // 3) Desktop Dark — Comunicações automáticas (36-key catalog)
    await page.click('button[data-tab="RULES"]');
    await page.waitForFunction(() => document.body.textContent.includes('ENROLLMENT_COMPLETED'));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-dark-automaticas.png'), fullPage: true });

    // 4) Desktop Light — Comunicações automáticas
    await page.click('#demo-theme');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== 'dark');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-automaticas.png'), fullPage: true });

    // Verify role switching: Assessor Delegado, Diretor Administrativo, Presidência, Editor (denied), Membro (bell)
    await page.selectOption('#demo-profile', 'advisor');
    await page.waitForFunction(() => document.body.textContent.includes('Minutas atribuídas') || document.body.textContent.includes('Dia de Campo'));
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-assessor-delegado.png'), fullPage: true });

    await page.selectOption('#demo-profile', 'dir_adm');
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => document.body.textContent.includes('Comunicações automáticas') || document.body.textContent.includes('Diagnóstico')));

    await page.selectOption('#demo-profile', 'pres');
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => document.body.textContent.includes('Presidência') || document.body.textContent.includes('Histórico') || document.body.textContent.includes('Comunicações')));

    await page.selectOption('#demo-profile', 'pub_ed');
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => /negado|indisponível|AUTHORIZATION_DENIED|Acesso/i.test(document.body.textContent)));

    await page.selectOption('#demo-profile', 'member');
    await page.waitForSelector('.demo-bell-list');
    assert.ok(await page.evaluate(() => document.body.textContent.includes('Sininho único de notificações')));
    await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-light-membro-sininho.png'), fullPage: true });

    // Mobile viewport (390x844) — Light & Dark + zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.selectOption('#demo-profile', 'dir_com');
    await page.waitForSelector('button[data-tab="ANNOUNCE"]');
    await page.waitForTimeout(250);

    const overflowLight = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflowLight, false, 'Mobile Light must not overflow horizontally');
    await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-light-comunicados.png'), fullPage: true });

    await page.click('#demo-theme');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
    await page.waitForTimeout(150);
    const overflowDark = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflowDark, false, 'Mobile Dark must not overflow horizontally');
    await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-comunicados.png'), fullPage: true });

    await page.click('button[data-tab="RULES"]');
    await page.waitForFunction(() => document.body.textContent.includes('ENROLLMENT_COMPLETED'));
    await page.waitForTimeout(150);
    const overflowRules = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflowRules, false, 'Mobile Dark Rules must not overflow horizontally');
    await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-dark-automaticas.png'), fullPage: true });

    await context.close();
  } finally {
    await browser.close();
    await server.close();
  }

  assert.deepEqual(externalRequests, [], `Unexpected external requests: ${externalRequests.join(', ')}`);
  assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`);
});
