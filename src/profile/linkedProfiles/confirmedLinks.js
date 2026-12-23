import { normalizeProfileAddress } from '../../library/config.js';

// The confirmed links read so far in this page, by profile address.
const confirmed = new Map();

export const confirmedLinksOf = address => confirmed.get(normalizeProfileAddress(address)) || [];
export function rememberConfirmedLinks(address, links) {
  const normalized = normalizeProfileAddress(address);
  confirmed.set(normalized, links);
  // A confirmed link counts from both sides, so the other profile's page can
  // show it at once, before it has read its own list.
  for (const link of links) if (!confirmed.has(link)) confirmed.set(link, [normalized]);
}
