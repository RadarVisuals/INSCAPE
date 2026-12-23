import { createContext, useContext, useEffect, useState } from 'react';
import { normalizeProfileAddress } from '../../library/config.js';
import { linkedProfilesRepository } from './linkedProfilesRepository.js';
import { confirmedLinksOf, rememberConfirmedLinks, swipeOrder } from './confirmedLinks.js';

// The confirmed personas of the profile a visitor is looking at, and how to
// open one of them. A published page provides it, and Studio's Preview, which
// shows the other profile without leaving Studio.
const LinkedProfiles = createContext(null);

function useConfirmedLinkedProfiles(address) {
  const normalized = normalizeProfileAddress(address);
  const [links, setLinks] = useState(() => confirmedLinksOf(normalized));
  useEffect(() => {
    if (!normalized) return undefined;
    const controller = new AbortController();
    setLinks(confirmedLinksOf(normalized));
    linkedProfilesRepository.resolveConfirmed(normalized, { signal: controller.signal })
      .then(next => { rememberConfirmedLinks(normalized, next); if (!controller.signal.aborted) setLinks(next); })
      // Unreadable links leave the card as it is.
      .catch(() => {});
    return () => controller.abort();
  }, [normalized]);
  return links;
}

export function LinkedProfilesProvider({ address, onVisit, children }) {
  const links = useConfirmedLinkedProfiles(address);
  const value = links.length && onVisit ? { address: normalizeProfileAddress(address), links, onVisit } : null;
  return <LinkedProfiles.Provider value={value}>{children}</LinkedProfiles.Provider>;
}

// The maker's other profiles where the card only shows them, as in the
// Studio, and nothing leads to them.
export function useOtherPersonas(address) {
  const links = useConfirmedLinkedProfiles(address);
  return links.length ? swipeOrder(normalizeProfileAddress(address), links).slice(1) : links;
}

// The personas in swipe order, this profile first.
export function useLinkedPersonas(address) {
  const context = useContext(LinkedProfiles);
  if (!context || context.address !== normalizeProfileAddress(address)) return null;
  return { personas: swipeOrder(context.address, context.links), visit: context.onVisit };
}
