'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('PortalPermissionsClient is wired in both PROD and DEV act-browser-client and lifecycle-managed in act-session', () => {
  const prodClient = fs.readFileSync(path.join(ROOT, 'src/services/act-browser-client.mjs'), 'utf8');
  const devClient = fs.readFileSync(path.join(ROOT, 'config/variants/dev/src/services/act-browser-client.mjs'), 'utf8');
  const session = fs.readFileSync(path.join(ROOT, 'src/session/act-session.mjs'), 'utf8');

  for (const [label, src] of [['PROD', prodClient], ['DEV', devClient]]) {
    assert.match(src, /import\s*\{createPermissionsClient\}\s*from\s*'\.\.\/act-ui\/permissions-client\.mjs'/, `${label} must import createPermissionsClient`);
    assert.match(src, /const\s+permissionsClient=createPermissionsClient\(/, `${label} must instantiate permissionsClient`);
    assert.match(src, /return\s+frozen\(\{permissionsClient,/, `${label} must expose permissionsClient`);
  }

  assert.match(session, /if\(client\.permissionsClient\)window\.PortalPermissionsClient=client\.permissionsClient;/, 'act-session must attach window.PortalPermissionsClient when authenticated');
  const clears = session.match(/window\.PortalPermissionsClient=null;/g) || [];
  assert.ok(clears.length >= 4, 'act-session must clear window.PortalPermissionsClient on renewal invalidate, transient suspend, hard clear, and dispose');
  assert.match(session, /ADVISOR_RESPONSIBILITY_UNRESOLVED/, 'act-session must translate ADVISOR_RESPONSIBILITY_UNRESOLVED');
});

test('Gerenciar permissoes deep-links to perfis-permissoes via queueAccessCatalogFocus instead of /configuracoes', () => {
  const boardComp = fs.readFileSync(path.join(ROOT, 'src/components/board-competencies.mts'), 'utf8');
  const accessCat = fs.readFileSync(path.join(ROOT, 'src/components/access-catalog.mts'), 'utf8');

  assert.doesNotMatch(boardComp, /if\(act==='permissions'\)\{location\.hash='\/configuracoes'/, 'must not redirect to /configuracoes root');
  assert.match(boardComp, /queueAccessCatalogFocus\(\{tab:'individuais',personId:adv\.personId,functionId:adv\.functionId,boardId:adv\.boardId,areaScopeKey:adv\.scopeKey\}\)/);
  assert.match(boardComp, /location\.hash='\/admin\/pessoas\/perfis-permissoes'/);
  assert.match(accessCat, /export function queueAccessCatalogFocus/);
  assert.match(accessCat, /pendingAccessFocus = undefined;/);
});

test('UI fixes remove raw RECORDED/AREA defaults and show human labels, grantSummary, and historical advisor guidance', () => {
  const boardProc = fs.readFileSync(path.join(ROOT, 'src/components/board-procedures.mts'), 'utf8');
  const boardComp = fs.readFileSync(path.join(ROOT, 'src/components/board-competencies.mts'), 'utf8');

  assert.doesNotMatch(boardProc, /Toda a área autorizada/, 'must not offer Toda a área autorizada for explicit-resource capabilities');
  assert.doesNotMatch(boardProc, /grantScopeMode:g\.resource\?'EXPLICIT_RESOURCE':'AREA'/, 'must not fall back to AREA');
  assert.doesNotMatch(boardComp, /grantScopeMode:'AREA'/, 'coordinated replacement must not hardcode AREA');
  assert.match(boardProc, /RECORDED:'Pronto para efetivação'/);
  assert.match(boardProc, /Retomar somente delegações pendentes/);
  assert.match(boardProc, /Atribuições ainda não especificadas/);
  assert.match(boardComp, /Atribuições ainda não especificadas/);
  assert.match(boardComp, /Assessor Administrativo/);
  assert.match(boardComp, /data-advisor-historical-banner/);
  assert.match(boardComp, /s\?\.status==='RESTRICTED'\)return 'Restrito'/);
  assert.match(boardComp, /s\?\.status==='UNAVAILABLE'\)return 'Indisponível'/);
});
