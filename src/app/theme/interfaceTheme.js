import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_PALETTE, paintOf } from './pageColours.js';

export const INTERFACE_THEME_KEY = 'inscape:interface-theme';
const FALLBACK_MODE = 'dark';
const isMode = value => ['dark', 'light'].includes(value);

// Dark or light belongs to the device. The colours belong to the maker whose
// page is in view, and to every tab around it.
export function createInterfaceThemeStore({ storage, target, events } = {}) {
  const listeners = new Set();
  // Who shows which colours, in the order they opened: the last one covers the rest.
  const shown = new Map();
  let snapshot = { mode: FALLBACK_MODE, colours: DEFAULT_PALETTE, error: null };
  let painted = [];
  function paintColours() {
    const { palette, style } = paintOf(snapshot.colours, snapshot.mode);
    target.dataset.palette = palette;
    painted.filter(name => !Object.hasOwn(style, name)).forEach(name => target.style.removeProperty(name));
    painted = Object.keys(style);
    painted.forEach(name => target.style.setProperty(name, style[name]));
  }
  function refresh(change, paint = update => update()) {
    snapshot = { ...snapshot, ...change };
    if (target) {
      paint(() => {
        target.dataset.interfaceTheme = snapshot.mode;
        paintColours();
      });
    }
    listeners.forEach(listener => listener());
  }
  function refreshColours() {
    const colours = [...shown.values()].findLast(value => value !== null) ?? DEFAULT_PALETTE;
    if (colours !== snapshot.colours) refresh({ colours });
  }
  try {
    const stored = storage.getItem(INTERFACE_THEME_KEY);
    refresh(isMode(stored) ? { mode: stored } : {});
  } catch { refresh({ error: 'Appearance could not be loaded on this device.' }); }
  function sync(event) {
    if (event.storageArea && event.storageArea !== storage) return;
    if (event.key !== null && event.key !== INTERFACE_THEME_KEY) return;
    refresh({ mode: isMode(event.newValue) ? event.newValue : FALLBACK_MODE, error: null });
  }
  events?.addEventListener('storage', sync);
  return {
    getSnapshot: () => snapshot,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    setMode(mode, paint) {
      if (!isMode(mode)) throw new TypeError('Choose Dark or Light.');
      let error = null;
      try { storage.setItem(INTERFACE_THEME_KEY, mode); } catch {
        error = 'Appearance changed, but could not be saved on this device. Select it again to retry.';
      }
      refresh({ mode, error }, paint);
    },
    // `owner` is any object of the caller's; null colours leave what is underneath.
    showColours(owner, colours) { shown.set(owner, colours); refreshColours(); },
    hideColours(owner) { shown.delete(owner); refreshColours(); },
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
// While mounted, everything stands in these page colours; null leaves them as they are.
export function useShownPageColours(colours) {
  const [owner] = useState(() => ({}));
  useLayoutEffect(() => { interfaceTheme.showColours(owner, colours); }, [owner, colours]);
  useLayoutEffect(() => () => interfaceTheme.hideColours(owner), [owner]);
}
