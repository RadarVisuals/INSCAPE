import { toHex } from 'viem';
import { LSP0_ERC165_INTERFACE_ID, normalizeProfileAddress } from '../../library/config.js';

// The other Universal Profiles this profile says belong to the same person.
// A link only counts when both profiles list each other: only a profile's
// own controllers can write here, so nobody can claim someone else's profile.
// Stored the way LUKSO stores LSP12 issued assets: an LSP2 Array with one
// data key per profile, plus a Map so anyone can check one address at once.
export const LINKED_PROFILES_ARRAY_KEY_NAME = 'LinkedProfiles[]';
export const LINKED_PROFILES_ARRAY_KEY =
  '0xd462dd4a84e0b00c60c03dd8550c7fddd07e1ce8f8a037194ee5d45ddd257ded';
export const LINKED_PROFILES_MAP_KEY_NAME = 'LinkedProfilesMap:<address>';
export const LINKED_PROFILES_MAP_KEY_PREFIX = '0x8f0921cca2973ba17f3d';

export const LINKED_PROFILES_SCHEMA = Object.freeze([
  Object.freeze({
    name: LINKED_PROFILES_ARRAY_KEY_NAME,
    key: LINKED_PROFILES_ARRAY_KEY,
    keyType: 'Array',
    valueType: 'address',
    valueContent: 'Address',
  }),
  Object.freeze({
    name: LINKED_PROFILES_MAP_KEY_NAME,
    key: `${LINKED_PROFILES_MAP_KEY_PREFIX}0000<address>`,
    keyType: 'Mapping',
    valueType: '(bytes4,uint128)',
    valueContent: '(Bytes4,Number)',
  }),
]);

export const LINKED_PROFILES_LIMIT = 8;

const strip = hex => hex.slice(2);
const uint128 = value => toHex(value, { size: 16 });

export function linkedProfileElementKey(index) {
  return `${LINKED_PROFILES_ARRAY_KEY.slice(0, 34)}${strip(uint128(index))}`;
}

export function linkedProfileMapKey(address) {
  return `${LINKED_PROFILES_MAP_KEY_PREFIX}0000${strip(normalizeProfileAddress(address))}`;
}

export function encodeLinkedProfilesLength(length) {
  return uint128(length);
}

// The Map value: the linked contract's interface (an LSP0 profile) and its index.
export function encodeLinkedProfileMapValue(index) {
  return `${LSP0_ERC165_INTERFACE_ID}${strip(uint128(index))}`;
}

// Only a value written as a link counts as one, not any leftover bytes.
export function isLinkedProfileMapValue(value) {
  return typeof value === 'string' && value.length === 42
    && value.slice(0, 10).toLowerCase() === LSP0_ERC165_INTERFACE_ID.toLowerCase() && /^0x[0-9a-f]{40}$/iu.test(value);
}

export function decodeLinkedProfilesLength(value) {
  if (!value || value === '0x') return 0;
  if (!/^0x[0-9a-f]{32}$/iu.test(value)) return 0;
  const length = Number(BigInt(value));
  return Number.isSafeInteger(length) ? length : 0;
}

// Element values are 20-byte addresses; anything else is skipped. Never
// more than the limit, never the profile itself and never twice.
export function decodeLinkedProfileElements(values, ownAddress) {
  const own = normalizeProfileAddress(ownAddress);
  const seen = new Set();
  for (const value of values) {
    const address = normalizeProfileAddress(value);
    if (address && address !== own) seen.add(address);
    if (seen.size === LINKED_PROFILES_LIMIT) break;
  }
  return [...seen];
}

// Every data key and value needed to replace the stored list `previous` with
// `next` in one setDataBatch: the length, each element, each Map entry, and
// emptied keys for whatever is no longer there.
export function linkedProfilesChanges(previous, next) {
  const keys = [LINKED_PROFILES_ARRAY_KEY];
  const values = [encodeLinkedProfilesLength(next.length)];
  next.forEach((address, index) => {
    keys.push(linkedProfileElementKey(index), linkedProfileMapKey(address));
    values.push(address, encodeLinkedProfileMapValue(index));
  });
  for (let index = next.length; index < previous.length; index++) {
    keys.push(linkedProfileElementKey(index));
    values.push('0x');
  }
  for (const address of previous.filter(item => !next.includes(item))) {
    keys.push(linkedProfileMapKey(address));
    values.push('0x');
  }
  return { keys, values };
}

