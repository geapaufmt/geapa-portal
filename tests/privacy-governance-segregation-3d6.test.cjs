'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('G6 admin-privacy-governance.mts respects permissions segregation and removes RH from incident responsibleRole', () => {
  const adminUi = fs.readFileSync(path.join(ROOT, 'src/components/admin-privacy-governance.mts'), 'utf8');
  assert.ok(adminUi.includes('summary.permissions.canManageIncidents === true'));
  assert.ok(adminUi.includes('summary.permissions.canCreateRequests === true'));
  assert.ok(adminUi.includes('Escopo restrito à sua atribuição (Art. 14.3)'));
  assert.ok(adminUi.includes('OTHER_RIGHT_15_DAYS'));
  // Incident responsibleRole select must NOT list DIRETOR_RECURSOS_HUMANOS
  const incModalStart = adminUi.indexOf('function openNewIncidentModal()');
  const incModalEnd = adminUi.indexOf('function openIncidentDetailModal(');
  const incModalSlice = adminUi.slice(incModalStart, incModalEnd);
  assert.equal(incModalSlice.includes('DIRETOR_RECURSOS_HUMANOS'), false);
  assert.ok(incModalSlice.includes('DIRETOR_ADMINISTRATIVO'));
  assert.ok(incModalSlice.includes('PRESIDENCIA'));
});

test('G6 member-privacy-section.mts and client expose Art. 19 deadlineMode options', () => {
  const client = fs.readFileSync(path.join(ROOT, 'src/components/privacy-governance-client.mts'), 'utf8');
  const selfUi = fs.readFileSync(path.join(ROOT, 'src/components/member-privacy-section.mts'), 'utf8');
  assert.ok(client.includes("'OTHER_RIGHT_15_DAYS'"));
  assert.ok(client.includes('permissions?:'));
  assert.ok(selfUi.includes('name="deadlineMode"'));
  assert.ok(selfUi.includes('SIMPLIFIED_IMMEDIATE'));
  assert.ok(selfUi.includes('COMPLETE_15_DAYS'));
  assert.ok(selfUi.includes('OTHER_RIGHT_15_DAYS'));
});
