import { normalizeProfileAddress } from '../../library/config.js';

// Kept beside the drafts, not in them: drafts and backups keep their format.
// When it is missing or unreadable, Inscape only knows less and asks more.
export const emptyBasis = () => ({ items: {}, sent: null });
const KINDS = ['scapes', 'writing'];
const storageKey = (kind, profileAddress) => `inscape.online-basis.v1:${kind}:${normalizeProfileAddress(profileAddress)}`;

const isBasis = value => Boolean(value?.items && typeof value.items === 'object'
  && (value.sent === null || value.sent?.items && typeof value.sent.publication === 'string'));

export function readOnlineBasis(kind, profileAddress) {
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(storageKey(kind, profileAddress)));
    return isBasis(stored) ? stored : emptyBasis();
  } catch { return emptyBasis(); }
}

export function saveOnlineBasis(kind, profileAddress, basis) {
  try {
    const key = storageKey(kind, profileAddress), raw = JSON.stringify(basis);
    if (globalThis.localStorage.getItem(key) !== raw) globalThis.localStorage.setItem(key, raw);
  } catch { /* Publish then asks which version to keep. */ }
}

// A restored backup can be older than what this device knew.
export function forgetOnlineBasis(profileAddress) {
  for (const kind of KINDS) {
    try { globalThis.localStorage.removeItem(storageKey(kind, profileAddress)); }
    catch { /* Without storage nothing was remembered either. */ }
  }
}
