import { useSyncExternalStore } from 'react';

// The place in the editor's header where the first steps stand, so they never
// cover the page the maker is arranging. Outside the editor there is none.
let slot = null;
const listeners = new Set();

export function firstStepsSlot(node) {
  slot = node;
  listeners.forEach(listener => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useFirstStepsSlot = () => useSyncExternalStore(subscribe, () => slot);
