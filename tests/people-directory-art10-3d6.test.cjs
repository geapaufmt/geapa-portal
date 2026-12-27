'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Portal allowlists wire /admin/pessoas/rga alongside /admin/pessoas/dados-cadastrais', () => {
  const memberOps = fs.readFileSync(path.join(ROOT, 'src/services/member-operations.mjs'), 'utf8');
  const specCfg = fs.readFileSync(path.join(ROOT, 'src/services/specialized-readers-config.mjs'), 'utf8');
  const adminMod = fs.readFileSync(path.join(ROOT, 'src/modules/admin-membros.js'), 'utf8');
  assert.ok(memberOps.includes("'/admin/pessoas/rga'"));
  assert.ok(specCfg.includes('"/admin/pessoas/rga"'));
  assert.ok(adminMod.includes("'/admin/pessoas/rga'"));
  assert.ok(adminMod.includes('[data-person-rga-root]'));
  assert.ok(adminMod.includes('delete rgaState.data.rga'));
  assert.ok(adminMod.includes('var rgaTimer = null;'));
  assert.ok(adminMod.includes('var rgaGeneration = 0;'));
  assert.ok(adminMod.includes('function scheduleRgaExpiry('));
});

test('people-directory.mts separates GEAPA entry date, institution entry semester, academic period and gated RGA', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/people-directory.mts'), 'utf8');
  assert.ok(src.includes('Data de ingresso no GEAPA'));
  assert.ok(src.includes('Semestre de ingresso na instituição'));
  assert.ok(src.includes('Semestre letivo de referência'));
  assert.ok(src.includes('Semestre aplicável'));
  assert.ok(!src.includes('Origem do cálculo'));
  assert.ok(!src.includes('Situação da revisão'));
  assert.ok(src.includes('Data de entrada no GEAPA'));
  assert.ok(src.includes('Informações acadêmicas (Diretório Interno)'));
  assert.ok(src.includes('rgaConsultationAvailable===true'));
  assert.ok(src.includes('permanece oculto por padrão no Diretório Interno'));
  assert.ok(src.includes('data-rga-consult'));
  assert.ok(src.includes('data-rga-hide'));
  // Zero functional emojis or raw hex colors
  assert.equal(/#[0-9a-fA-F]{3,6}\b/.test(src), false);
});
