/* Motor único autoritativo de aparência do Portal GEAPA (síncrono, CSP-safe, sem dependências externas). */
(function initGeapaTheme(global) {
  'use strict';

  var STORAGE_KEY = 'geapa.ui.theme';
  var VALID = ['light', 'dark', 'system'];
  var META_COLORS = { light: '#183F32', dark: '#112A22' };
  var doc = global.document;
  var root = doc && doc.documentElement;
  var listeners = new Set();
  var mediaQuery = null;

  function isValidPreference(value) {
    return value === 'light' || value === 'dark' || value === 'system';
  }

  function readPreference() {
    try {
      var raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
      return isValidPreference(raw) ? raw : 'system';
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
    var safePref = isValidPreference(pref) ? pref : 'system';
    return safePref === 'system' ? getSystemTheme() : safePref;
  }

  function syncThemeColorMeta(effective) {
    if (!doc || typeof doc.querySelector !== 'function') return;
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', META_COLORS[effective] || META_COLORS.light);
    }
  }

  function buildSnapshot(pref, effective) {
    return {
      preference: pref,
      effective: effective,
      systemTheme: getSystemTheme()
    };
  }

  function notify(snapshot) {
    listeners.forEach(function invokeListener(fn) {
      try {
        fn(snapshot);
      } catch (_err) {
        /* Isola falhas de ouvintes para não interromper sincronização entre abas. */
      }
    });
  }

  function applyTheme(pref) {
    var safePref = isValidPreference(pref) ? pref : readPreference();
    var effective = resolveTheme(safePref);
    if (root && root.dataset) {
      root.dataset.themePref = safePref;
      root.dataset.theme = effective;
    }
    syncThemeColorMeta(effective);
    var snapshot = buildSnapshot(safePref, effective);
    notify(snapshot);
    return snapshot;
  }

  function setPreference(pref) {
    var safePref = isValidPreference(pref) ? pref : 'system';
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, safePref);
      }
    } catch (_err) {
      /* Preferência visual local não deve bloquear navegação em armazenamento restrito. */
    }
    return applyTheme(safePref);
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      return function noop() {};
    }
    listeners.add(listener);
    return function unsubscribe() {
      listeners.delete(listener);
    };
  }

  function getSnapshot() {
    var pref = readPreference();
    return buildSnapshot(pref, resolveTheme(pref));
  }

  var initial = applyTheme(readPreference());

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('DOMContentLoaded', function onReady() {
      var currentEffective = (root && root.dataset && root.dataset.theme) || initial.effective;
      syncThemeColorMeta(currentEffective);
    });
  }

  try {
    mediaQuery = typeof global.matchMedia === 'function' ? global.matchMedia('(prefers-color-scheme: dark)') : null;
    if (mediaQuery) {
      var onMediaChange = function handleSystemThemeChange() {
        if (readPreference() === 'system') {
          applyTheme('system');
        } else {
          notify(getSnapshot());
        }
      };
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', onMediaChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(onMediaChange);
      }
    }
  } catch (_err) {
    mediaQuery = null;
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('storage', function handleStorageSync(event) {
      if (!event || event.key === STORAGE_KEY || event.key === null) {
        applyTheme(readPreference());
      }
    });
  }

  global.GeapaTheme = Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    VALID_PREFERENCES: Object.freeze(VALID.slice()),
    META_COLORS: Object.freeze({ light: META_COLORS.light, dark: META_COLORS.dark }),
    readPreference: readPreference,
    getSystemTheme: getSystemTheme,
    resolveTheme: resolveTheme,
    applyTheme: applyTheme,
    setPreference: setPreference,
    getSnapshot: getSnapshot,
    subscribe: subscribe
  });
})(typeof window !== 'undefined' ? window : globalThis);
