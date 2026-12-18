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

  function readStoredPreference() {
    try {
      var storage = global.localStorage;
      if (!storage || typeof storage.getItem !== 'function') {
        return { ok: false, value: null };
      }
      var raw = storage.getItem(STORAGE_KEY);
      return { ok: true, value: isValidPreference(raw) ? raw : 'system' };
    } catch (_err) {
      return { ok: false, value: null };
    }
  }

  var initialRead = readStoredPreference();
  var currentPreference = initialRead.ok ? initialRead.value : 'system';

  function readPreference() {
    return currentPreference;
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
    var safePref = isValidPreference(pref) ? pref : currentPreference;
    currentPreference = safePref;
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
    currentPreference = safePref;
    try {
      var storage = global.localStorage;
      if (storage && typeof storage.setItem === 'function') {
        storage.setItem(STORAGE_KEY, safePref);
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
    return buildSnapshot(currentPreference, resolveTheme(currentPreference));
  }

  var initial = applyTheme(currentPreference);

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
        if (currentPreference === 'system') {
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
      if (!event) {
        var fallback = readStoredPreference();
        applyTheme(fallback.ok ? fallback.value : currentPreference);
        return;
      }
      if (event.key === STORAGE_KEY) {
        applyTheme(isValidPreference(event.newValue) ? event.newValue : 'system');
        return;
      }
      if (event.key === null) {
        var cleared = readStoredPreference();
        applyTheme(cleared.ok ? cleared.value : 'system');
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
