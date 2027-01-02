import { createContext, startTransition, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { startCardSlide } from '../../profile/cardSlide.js';
import { stepThroughDoor } from '../../profile/doorStep.js';
import { PHONE_WIDTH } from '../../ui/useMediaQuery.js';
import { areLinkedProfiles } from '../../profile/linkedProfiles/confirmedLinks.js';
import { supportsTypedSnapshots } from './typedSnapshots.js';
import { publicSection, resolveApplicationDestination } from './applicationNavigation.js';

export const PageTransition = createContext(null);
const PROFILE_WAIT = 2500;

// Every page with Inscape's tabs above it: the public ones and the studio's overview.
const hasTabs = page => !page.target && !page.worksEditorId;

// Moving between two pages of the same profile dissolves the old page into the
// new one with a browser snapshot; so does going from one profile's public
// page to another's. Through a door of the Profile page, and to the same maker's
// linked profile, the works slide instead (cardSlide.js). The new page says when it is laid out by
// calling `chrome.current.ready()`; until then the snapshot stays on screen.
// On a phone a door opens in one short step instead (doorStep.js). `shown`: the
// browser animated the change itself, as an iPhone does for a swipe back.
export function usePageTransition(authority) {
  const account = useRef(authority);
  account.current = authority;
  const chrome = useRef(null);
  const changeRoute = useCallback((previous, next, setRoute, shown = false) => {
    const pending = chrome.current;
    // Studio replaces its generic URL with the active document during mount.
    if (pending?.route === previous && previous.editor && !previous.workId && next.workId
      && next.editor && next.address === previous.address) {
      pending.route = next;
      setRoute(next);
      return;
    }
    pending?.cancel();
    chrome.current = null;
    const from = resolveApplicationDestination(previous, account.current);
    const to = resolveApplicationDestination(next, account.current);
    const commit = () => setRoute(next);
    if (shown) {
      commit();
      return;
    }
    const publicTabChange = from.kind === 'public' && to.kind === 'public'
      && (publicSection(from) !== publicSection(to) || from.target?.moduleId !== to.target?.moduleId);
    const managerChange = from.kind === 'studio' && to.kind === 'studio'
      && Boolean(from.canvas) !== Boolean(to.canvas);
    const pageChanges = from.kind !== to.kind || publicTabChange || managerChange;
    const profileChange = from.kind === 'public' && from.address && to.address && from.address !== to.address
      && next.kind === 'profile' && !next.editor;
    const profilePages = publicSection(from) === 'Profile' && publicSection(to) === 'Profile';
    // The pages behind the doors are all read already: they show at once.
    const throughDoor = from.kind === 'public' && to.kind === 'public' && profilePages
      && from.address === to.address && from.scape !== to.scape;
    if (throughDoor && matchMedia(PHONE_WIDTH).matches) {
      stepThroughDoor(commit, to.scape);
      return;
    }
    const handoff = supportsTypedSnapshots() && (profileChange || throughDoor || from.address && from.address === to.address
      && pageChanges && ![from.kind, to.kind].includes('pending'));
    if (!handoff) {
      // Keep the mounted public page and its background while the next tab loads.
      if (from.kind === 'public' && to.kind === 'public' && from.address === to.address) startTransition(commit);
      else commit();
      return;
    }
    let ready;
    const mounted = new Promise(resolve => { ready = resolve; });
    const ticket = { ready, route: next, authority: account.current };
    // Another profile may take a while to load: the old page waits for it a
    // moment, never longer.
    if (profileChange) setTimeout(ready, PROFILE_WAIT);
    const slide = throughDoor || profileChange && profilePages && areLinkedProfiles(from.address, to.address) ? startCardSlide() : null;
    if (throughDoor && !slide) {
      commit();
      return;
    }
    const types = [slide ? 'card-slide' : profileChange ? 'profile-swap' : 'destination-handoff'];
    if (!profileChange && !managerChange && !throughDoor) {
      if (hasTabs(from) && hasTabs(to)) types.push('public-tabs');
      else if (from.worksEditorId && hasTabs(to) || hasTabs(from) && to.worksEditorId) types.push('studio-editor');
    }
    const transition = document.startViewTransition({ types, update: () => {
      if (chrome.current !== ticket) return;
      if (throughDoor) {
        flushSync(commit);
        return slide.arrived();
      }
      commit();
      return slide ? mounted.then(() => slide.arrived()) : mounted;
    } });
    // A superseding navigation legitimately skips the snapshot before it is ready.
    transition.ready.catch(() => {});
    ticket.cancel = () => { ready(); slide?.end(); transition.skipTransition(); };
    chrome.current = ticket;
    transition.finished.finally(() => {
      slide?.end();
      if (chrome.current === ticket) chrome.current = null;
    }).catch(() => {});
  }, []);
  useLayoutEffect(() => {
    const ticket = chrome.current;
    if (ticket?.authority && (ticket.authority.status !== authority.status
      || ticket.authority.profileAddress !== authority.profileAddress
      || ticket.authority.ownershipVerified !== authority.ownershipVerified)) ticket.cancel();
  }, [authority.status, authority.profileAddress, authority.ownershipVerified]);
  useEffect(() => () => {
    const ticket = chrome.current;
    chrome.current = null;
    ticket?.cancel();
  }, []);
  return { chrome, changeRoute };
}
