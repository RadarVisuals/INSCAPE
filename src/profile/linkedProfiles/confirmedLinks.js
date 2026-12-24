import { normalizeProfileAddress } from '../../library/config.js';

// The confirmed links read so far in this page, by profile address.
const confirmed = new Map();

export const confirmedLinksOf = address => confirmed.get(normalizeProfileAddress(address)) || [];
export const areLinkedProfiles = (from, to) => confirmedLinksOf(from).includes(normalizeProfileAddress(to));
export function rememberConfirmedLinks(address, links) {
  const normalized = normalizeProfileAddress(address);
  confirmed.set(normalized, links);
  // A confirmed link counts from both sides, so the other profile's page can
  // show it at once, before it has read its own list.
  for (const link of links) if (!confirmed.has(link)) confirmed.set(link, [normalized]);
}

// This profile first, then the others. The order is one ring, the same from
// every profile, so swiping on meets each of them.
export function swipeOrder(address, links) {
  const ring = [address, ...links].sort();
  const here = ring.indexOf(address);
  return [...ring.slice(here), ...ring.slice(0, here)];
}
