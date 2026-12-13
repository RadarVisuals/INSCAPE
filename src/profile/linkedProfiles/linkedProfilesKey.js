import { decodeAbiParameters, encodeAbiParameters } from 'viem';
import { normalizeProfileAddress } from '../../library/config.js';

// The other Universal Profiles this profile says belong to the same person.
// A link only counts when both profiles list each other: only a profile's
// own controllers can write here, so nobody can claim someone else's profile.
export const LINKED_PROFILES_KEY_NAME = 'INSCAPELinkedProfiles';
export const LINKED_PROFILES_KEY =
  '0x4784bf66e63257c25fcba99610f34495e0ad38d523ee67fcb6185d2a7e3342db';

export const LINKED_PROFILES_KEY_SCHEMA = Object.freeze({
  name: LINKED_PROFILES_KEY_NAME,
  key: LINKED_PROFILES_KEY,
  keyType: 'Singleton',
  valueType: 'address[]',
  valueContent: 'Address',
});

export const LINKED_PROFILES_LIMIT = 8;

const ADDRESS_LIST = [{ type: 'address[]' }];

export function encodeLinkedProfiles(addresses) {
  return encodeAbiParameters(ADDRESS_LIST, [addresses]);
}

// An empty or unreadable value means no links; never more than the limit.
export function decodeLinkedProfiles(value, ownAddress) {
  if (!value || value === '0x') return [];
  let decoded;
  try { [decoded] = decodeAbiParameters(ADDRESS_LIST, value); } catch { return []; }
  const own = normalizeProfileAddress(ownAddress);
  const seen = new Set();
  for (const item of decoded) {
    const address = normalizeProfileAddress(item);
    if (address && address !== own) seen.add(address);
    if (seen.size === LINKED_PROFILES_LIMIT) break;
  }
  return [...seen];
}
