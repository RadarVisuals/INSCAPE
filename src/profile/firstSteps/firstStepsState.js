import { useSyncExternalStore } from 'react';

const HIDDEN_KEY = 'inscape:first-steps-hidden';
const listeners = new Set();

function readHidden() {
  try {
    return globalThis.localStorage?.getItem(HIDDEN_KEY) === 'yes';
  } catch {
    return false;
  }
}

function writeHidden(hidden) {
  try {
    if (hidden) globalThis.localStorage?.setItem(HIDDEN_KEY, 'yes');
    else globalThis.localStorage?.removeItem(HIDDEN_KEY);
  } catch {
    // Without storage the choice holds until Inscape is closed.
  }
}

// `asked`: opened from Help, so the steps also show once a page is published.
let state = { looked: false, asked: false, hidden: readHidden() };

function update(change) {
  state = { ...state, ...change };
  listeners.forEach(listener => listener());
}

export const lookedAtPage = () => update({ looked: true });

export function hideFirstSteps() {
  writeHidden(true);
  update({ hidden: true, asked: false });
}

export function askFirstSteps() {
  writeHidden(false);
  update({ looked: false, hidden: false, asked: true });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFirstStepsState() {
  return useSyncExternalStore(subscribe, () => state);
}
