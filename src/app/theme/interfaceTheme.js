import { useLayoutEffect, useSyncExternalStore } from 'react';
import { DEFAULT_PALETTE, isPalette, paintOf } from './pageColours.js';

export const INTERFACE_THEME_KEY = 'inscape:interface-theme';
export const INTERFACE_PALETTE_KEY = 'inscape:interface-palette';
const preferences = {
  mode: { key: INTERFACE_THEME_KEY, fallback: 'dark', valid: value => ['dark', 'light'].includes(value) },
  palette: { key: INTERFACE_PALETTE_KEY, fallback: DEFAULT_PALETTE, valid: isPalette },
};

// Interface preferences belong to the device, independently of the artwork or profile.
export function createInterfaceThemeStore({ storage, target, events } = {}) {
  const listeners = new Set();
  const errors = {};
  let snapshot = { mode: 'dark', palette: DEFAULT_PALETTE, page: null, error: null };
  let painted = [];
  // A maker's page is shown in its own colours, everything else in this device's.
  function paintPalette() {
    const { palette, style } = paintOf(snapshot.page ?? snapshot.palette, snapshot.mode);
    target.dataset.palette = palette;
    painted.filter(name => !Object.hasOwn(style, name)).forEach(name => target.style.removeProperty(name));
    painted = Object.keys(style);
    painted.forEach(name => target.style.setProperty(name, style[name]));
  }
  function refresh(paint = update => update()) {
    snapshot = { ...snapshot, error: errors.mode || errors.palette || null };
    if (target) {
      paint(() => {
        target.dataset.interfaceTheme = snapshot.mode;
        paintPalette();
      });
    }
    listeners.forEach(listener => listener());
  }
  for (const [name, pref] of Object.entries(preferences)) {
    try {
      const stored = storage.getItem(pref.key);
      if (pref.valid(stored)) snapshot[name] = stored;
    } catch { errors[name] = 'Appearance could not be loaded on this device.'; }
  }
  refresh();
  function sync(event) {
    if (event.storageArea && event.storageArea !== storage) return;
    const entries = Object.entries(preferences).filter(([, pref]) => event.key === null || event.key === pref.key);
    if (!entries.length) return;
    for (const [name, pref] of entries) {
      snapshot = { ...snapshot, [name]: pref.valid(event.newValue) ? event.newValue : pref.fallback };
      delete errors[name];
    }
    refresh();
  }
  events?.addEventListener('storage', sync);
  function save(name, value, paint) {
    try {
      storage.setItem(preferences[name].key, value);
      delete errors[name];
    } catch { errors[name] = 'Appearance changed, but could not be saved on this device. Select it again to retry.'; }
    snapshot = { ...snapshot, [name]: value };
    refresh(paint);
  }
  return {
    getSnapshot: () => snapshot,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    setMode(mode, paint) {
      if (!preferences.mode.valid(mode)) throw new TypeError('Choose Dark or Light.');
      save('mode', mode, paint);
    },
    setPalette(palette) {
      if (!preferences.palette.valid(palette)) throw new TypeError('Choose an Inscape palette.');
      save('palette', palette);
    },
    // The colours of the page in view (pageColours.js), or null. Never stored here.
    showPage(page) {
      if (page === snapshot.page) return;
      snapshot = { ...snapshot, page };
      refresh();
    },
    dispose: () => { events?.removeEventListener('storage', sync); listeners.clear(); },
  };
}

let storage;
try { storage = globalThis.localStorage; } catch { /* The session still has a usable theme. */ }
export const interfaceTheme = createInterfaceThemeStore({ storage, target: globalThis.document?.documentElement, events: globalThis.window });
// Only an explicit appearance change animates. Startup and cross-tab synchronization stay immediate.
export function changeInterfaceMode(mode) {
  const active = document.activeViewTransition;
  if (mode === interfaceTheme.getSnapshot().mode || matchMedia('(prefers-reduced-motion: reduce)').matches
    || !document.startViewTransition || !globalThis.ViewTransition?.prototype || !('types' in ViewTransition.prototype)
    || (active && !active.types.has('interface-theme'))) {
    interfaceTheme.setMode(mode);
    return;
  }
  interfaceTheme.setMode(mode, update => {
    const transition = document.startViewTransition({ types: ['interface-theme'], update });
    transition.ready.catch(() => {});
  });
}
export function useInterfaceTheme() {
  return useSyncExternalStore(interfaceTheme.subscribe, interfaceTheme.getSnapshot, interfaceTheme.getSnapshot);
}
// While mounted, everything stands in a maker's page colours; null leaves this device's.
export function useShownPageColours(colours) {
  useLayoutEffect(() => {
    if (colours === null) return undefined;
    interfaceTheme.showPage(colours);
    return () => interfaceTheme.showPage(null);
  }, [colours]);
}
