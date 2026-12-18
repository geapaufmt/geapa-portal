/* Inicialização síncrona e CSP-safe do tema (prévia isolada SET-01) */
(function initGeapaTheme(global) {
  'use strict';

  var STORAGE_KEY = 'geapa.ui.theme';
  var VALID = new Set(['light', 'dark', 'system']);
  var META_COLORS = { light: '#183F32', dark: '#112A22' };
  var doc = global.document;
  var root = doc && doc.documentElement;

  function readPreference() {
    try {
      var raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
      return VALID.has(raw) ? raw : 'system';
    } catch (_err) {
      return 'system';
    }
  }

  function getSystemTheme() {
    try {
      return typeof global.matchMedia === 'function' && global.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    } catch (_err) {
      return 'light';
    }
  }

  function resolveTheme(pref) {
    var safePref = VALID.has(pref) ? pref : 'system';
    return safePref === 'system' ? getSystemTheme() : safePref;
  }

  function syncThemeColorMeta(effective) {
    if (!doc) return;
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', META_COLORS[effective] || META_COLORS.light);
    }
  }

  function applyTheme(pref) {
    var safePref = VALID.has(pref) ? pref : readPreference();
    var effective = resolveTheme(safePref);
    if (root) {
      root.dataset.themePref = safePref;
      root.dataset.theme = effective;
    }
    syncThemeColorMeta(effective);
    return { preference: safePref, effective: effective };
  }

  function savePreference(pref) {
    var safePref = VALID.has(pref) ? pref : 'system';
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, safePref);
      }
    } catch (_err) {
      /* Falha silenciosa em navegadores com armazenamento restrito. */
    }
    return applyTheme(safePref);
  }

  var initial = applyTheme(readPreference());
  if (doc) {
    doc.addEventListener('DOMContentLoaded', function onReady() {
      syncThemeColorMeta(root && root.dataset.theme ? root.dataset.theme : initial.effective);
    });
  }

  global.GeapaThemeProto = {
    STORAGE_KEY: STORAGE_KEY,
    VALID: VALID,
    META_COLORS: META_COLORS,
    readPreference: readPreference,
    getSystemTheme: getSystemTheme,
    resolveTheme: resolveTheme,
    applyTheme: applyTheme,
    savePreference: savePreference
  };
})(window);
