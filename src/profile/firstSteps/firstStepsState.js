import { useSyncExternalStore } from 'react';

const HIDDEN_KEY = 'inscape:first-steps-hidden', LOOKED_KEY = 'inscape:first-steps-looked';
const listeners = new Set();

function read(key) {
  try {
    return globalThis.localStorage?.getItem(key) === 'yes';
  } catch {
    return false;
  }
}

function write(key, value) {
  try {
    if (value) globalThis.localStorage?.setItem(key, 'yes');
    else globalThis.localStorage?.removeItem(key);
  } catch {
    // Without storage the choice holds until Inscape is closed.
  }
}

// `asked`: opened from Help, so the steps also show once a page is published.
let state = { looked: read(LOOKED_KEY), asked: false, hidden: read(HIDDEN_KEY) };

function update(change) {
  state = { ...state, ...change };
  listeners.forEach(listener => listener());
}

export function lookedAtPage() {
  write(LOOKED_KEY, true);
  update({ looked: true });
}

export function hideFirstSteps() {
  write(HIDDEN_KEY, true);
  update({ hidden: true, asked: false });
}

export function askFirstSteps() {
  write(HIDDEN_KEY, false);
  write(LOOKED_KEY, false);
  update({ looked: false, hidden: false, asked: true });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFirstStepsState() {
  return useSyncExternalStore(subscribe, () => state);
}
