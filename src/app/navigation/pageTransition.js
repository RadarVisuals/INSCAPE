import { createContext, startTransition, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { publicSection, resolveApplicationDestination } from './applicationNavigation.js';

export const PageTransition = createContext(null);
const PROFILE_WAIT = 2500;

const isStudio = page => page.kind === 'studio' && !page.canvas && !page.newComposition;

function supportsTypedSnapshots() {
  return Boolean(document.startViewTransition && globalThis.ViewTransition?.prototype
    && 'types' in ViewTransition.prototype);
}

// Moving between two pages of the same profile dissolves the old page into the
// new one with a browser snapshot; so does going from one profile's public
// page to another's, such as a linked persona. The new page says when it is laid out by
// calling `chrome.current.ready()`; until then the snapshot stays on screen.
export function usePageTransition(authority) {
  const account = useRef(authority);
  account.current = authority;
  const chrome = useRef(null);
  const changeRoute = useCallback((previous, next, setRoute) => {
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
    const publicTabChange = from.kind === 'public' && to.kind === 'public'
      && (publicSection(from) !== publicSection(to) || from.target?.moduleId !== to.target?.moduleId);
    const managerChange = from.kind === 'studio' && to.kind === 'studio'
      && Boolean(from.canvas) !== Boolean(to.canvas);
    const pageChanges = from.kind !== to.kind || publicTabChange || managerChange;
    const profileChange = from.kind === 'public' && from.address && to.address && from.address !== to.address
      && next.kind === 'profile' && !next.editor;
    const handoff = supportsTypedSnapshots() && (profileChange || from.address && from.address === to.address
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
    const resumeStudio = from.kind === 'public' && !from.target && isStudio(to) && !to.worksEditorId
      && !next.reviewPublication;
    const returnToProfile = isStudio(from) && to.kind === 'public'
      && publicSection(to) === 'Profile' && !to.target;
    const types = [profileChange ? 'profile-swap' : resumeStudio || returnToProfile ? 'studio-page' : 'destination-handoff'];
    if (publicTabChange && !from.target && !to.target) types.push('public-tabs');
    const transition = document.startViewTransition({ types, update: () => {
      if (chrome.current !== ticket) return;
      commit();
      return mounted;
    } });
    // A superseding navigation legitimately skips the snapshot before it is ready.
    transition.ready.catch(() => {});
    ticket.cancel = () => { ready(); transition.skipTransition(); };
    chrome.current = ticket;
    transition.finished.finally(() => {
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
