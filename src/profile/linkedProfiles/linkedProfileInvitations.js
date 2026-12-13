import { normalizeProfileAddress } from '../../library/config.js';

// Remembers, in this browser only, which profile invited which. When the
// owner then switches to the other profile, Inscape can offer to confirm.
// The chain stays the only proof: an invitation is checked there first.
const STORAGE_KEY = 'inscape.linkedProfileInvitations';
const LIMIT = 32;

function read(storage) {
  try {
    const value = JSON.parse(storage?.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function rememberInvitation(from, to, storage = globalThis.localStorage) {
  const record = { from: normalizeProfileAddress(from), to: normalizeProfileAddress(to) };
  if (!record.from || !record.to) return;
  const others = read(storage).filter(item => item.from !== record.from || item.to !== record.to);
  try { storage?.setItem(STORAGE_KEY, JSON.stringify([...others, record].slice(-LIMIT))); } catch { /* full or blocked */ }
}

export function invitationsFor(address, storage = globalThis.localStorage) {
  const to = normalizeProfileAddress(address);
  return read(storage).filter(item => item.to === to).map(item => normalizeProfileAddress(item.from)).filter(Boolean);
}
