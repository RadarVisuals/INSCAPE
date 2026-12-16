import { createContext } from 'react';

// Signing out and straight back in as another of the owner's profiles, for
// steps that need that profile's own transaction (confirming a link). Null
// where the wallet belongs to a LUKSO host page and cannot be switched here.
export const ProfileSwitch = createContext(null);

// The link the next profile is asked to confirm once it has signed in. Kept
// for this tab only: the chain still decides whether there is anything to confirm.
const CONFIRM_KEY = 'inscape.confirmLinkAfterSwitch';

export function rememberLinkToConfirm(from, to, storage = globalThis.sessionStorage) {
  try { storage?.setItem(CONFIRM_KEY, JSON.stringify({ from, to })); } catch { /* blocked */ }
}

export function takeLinkToConfirm(to, normalize, storage = globalThis.sessionStorage) {
  try {
    const stored = JSON.parse(storage?.getItem(CONFIRM_KEY) || 'null');
    if (!stored || normalize(stored.to) !== normalize(to)) return null;
    storage.removeItem(CONFIRM_KEY);
    return normalize(stored.from);
  } catch { return null; }
}
