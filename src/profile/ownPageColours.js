import { useSyncExternalStore } from 'react';
import { isPageColours } from '../app/theme/pageColours.js';
import { normalizeProfileAddress } from '../library/config.js';

// The page colours in the drafts on this device. Studio keeps them here, so that
// a maker's other tabs stand in them without opening the drafts.
const KEY = 'inscape:own-page-colours:';
const keyOf = address => KEY + normalizeProfileAddress(address);
const listeners = new Set();
const current = new Map();

function read(key) {
  if (current.has(key)) return current.get(key);
  let colours = null;
  try { colours = JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null'); } catch { /* the published colours */ }
  current.set(key, isPageColours(colours) ? colours : null);
  return current.get(key);
}

export function rememberOwnPageColours(address, colours) {
  const key = keyOf(address);
  if (read(key) === colours) return;
  current.set(key, colours);
  try {
    if (colours === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(colours));
  } catch { /* Without storage they hold until Inscape is closed. */ }
  listeners.forEach(listener => listener());
}

// Chosen in another tab of this browser.
globalThis.addEventListener?.('storage', event => {
  if (event.key !== null && !event.key.startsWith(KEY)) return;
  current.clear();
  listeners.forEach(listener => listener());
});

const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const useOwnPageColours = address => {
  const get = () => address ? read(keyOf(address)) : null;
  return useSyncExternalStore(subscribe, get, get);
};
