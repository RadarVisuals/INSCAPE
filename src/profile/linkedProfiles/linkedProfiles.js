import { normalizeProfileAddress } from '../../library/config.js';
import { LINKED_PROFILES_LIMIT } from './linkedProfilesKey.js';

export const LINK_STATUS = Object.freeze({
  // Both profiles list each other: the same person, confirmed from both sides.
  LINKED: 'LINKED',
  // This profile lists the other, the other has not confirmed yet.
  WAITING: 'WAITING',
  // The other profile lists this one, this one has not confirmed yet.
  INVITED: 'INVITED',
});

// What each profile in view means to `ownAddress`, given every profile's own list.
// `listsByAddress` maps a profile address to the addresses it lists.
export function linkStatuses(ownAddress, listsByAddress, candidates = []) {
  const own = normalizeProfileAddress(ownAddress);
  const ownList = listsByAddress.get(own) || [];
  const listsOwn = address => (listsByAddress.get(address) || []).includes(own);
  const links = ownList.map(address => ({
    address,
    status: listsOwn(address) ? LINK_STATUS.LINKED : LINK_STATUS.WAITING,
  }));
  const invitations = [...new Set(candidates.map(normalizeProfileAddress))]
    .filter(address => address && address !== own && !ownList.includes(address) && listsOwn(address))
    .map(address => ({ address, status: LINK_STATUS.INVITED }));
  return [...links, ...invitations];
}

// The confirmed links only: what a visitor may be shown.
export function confirmedLinks(ownAddress, listsByAddress) {
  return linkStatuses(ownAddress, listsByAddress)
    .filter(link => link.status === LINK_STATUS.LINKED)
    .map(link => link.address);
}

export function addLinkedProfile(list, ownAddress, address) {
  const own = normalizeProfileAddress(ownAddress);
  const added = normalizeProfileAddress(address);
  if (!added) throw new Error('That is not a Universal Profile address.');
  if (added === own) throw new Error('This is the profile you are signed in with.');
  if (list.includes(added)) throw new Error('This profile is already on your list.');
  if (list.length >= LINKED_PROFILES_LIMIT) throw new Error(`You can link up to ${LINKED_PROFILES_LIMIT} profiles.`);
  return [...list, added];
}

export function removeLinkedProfile(list, address) {
  const removed = normalizeProfileAddress(address);
  return list.filter(item => item !== removed);
}
