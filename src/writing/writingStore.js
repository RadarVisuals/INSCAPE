import { useCallback, useSyncExternalStore } from 'react';
import { authoredStorage, browserStorage } from '../studio/saving/workspace/profileWorkspace.js';
import { normalizeProfileAddress } from '../library/config.js';
import { readWriting } from './domain/writingCollection.js';

// Writing lives in the profile workspace (IndexedDB) under this key. Read it
// only inside a WorkspaceBoundary, after the workspace has been hydrated.
export const writingStorageKey = profile => 'inscape.writing.v1:' + normalizeProfileAddress(profile);

const listeners = new Set();
const cache = new Map();
const notify = () => listeners.forEach(listener => listener());

function subscribe(listener) {
  listeners.add(listener);
  const changed = event => { if (event.detail?.kind === 'writing') notify(); };
  globalThis.addEventListener?.('inscape-workspace-change', changed);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.('inscape-workspace-change', changed);
  };
}

const storage = () => authoredStorage(browserStorage());

// One parsed snapshot per stored text, so React sees a stable value.
function snapshot(profile) {
  const raw = storage().getItem(writingStorageKey(profile));
  const known = cache.get(profile);
  if (known && known.raw === raw) return known.value;
  let value;
  try { value = { writing: readWriting(raw, profile), error: null }; }
  catch (error) { value = { writing: null, error: 'Your Writing could not be read. ' + error.message }; }
  cache.set(profile, { raw, value });
  return value;
}

// What is saved here was checked when it was made; it need not be read back.
export function saveWriting(profile, writing) {
  const raw = JSON.stringify(writing);
  storage().setItem(writingStorageKey(profile), raw);
  cache.set(profile, { raw, value: { writing, error: null } });
  notify();
}

export function useWriting(profileAddress) {
  const profile = normalizeProfileAddress(profileAddress);
  const state = useSyncExternalStore(subscribe, () => snapshot(profile));
  // Every change starts from what is stored now, never from a stale render.
  const update = useCallback(change => {
    const current = snapshot(profile).writing;
    if (!current) throw new Error('Your Writing could not be read.');
    const next = change(current);
    if (next !== current) saveWriting(profile, next);
    return next;
  }, [profile]);
  return { ...state, update };
}
