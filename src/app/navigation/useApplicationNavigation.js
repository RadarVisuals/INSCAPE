import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeProfileAddress } from '../../library/config.js';
import { applicationRouteUrl, disconnectRoute, readApplicationRoute, resolveApplicationDestination, studioOrigin } from './applicationNavigation.js';
import { usePageTransition } from './pageTransition.js';

export default function useApplicationNavigation(authority) {
  const [route, setRoute] = useState(() => readApplicationRoute(window.location));
  const current = useRef(route);
  const departureGuard = useRef(null);
  const disconnecting = useRef(false);
  const transition = usePageTransition(authority);
  const { changeRoute } = transition;
  const destination = resolveApplicationDestination(route, authority);

  const historyIndex = useRef(window.history.state?.inscapeIndex ?? 0);
  const restoringIndex = useRef(null);
  const navigate = useCallback((next, { replace = false, profileParent = null, worksParent = null, editorParent = null } = {}) => {
    const previous = current.current;
    const origin = next.editor ? studioOrigin(previous, next.address, window.history.state?.inscapeStudioOrigin) : null;
    current.current = next;
    if (!replace) historyIndex.current++;
    window.history[replace ? 'replaceState' : 'pushState'](
      { inscapeIndex: historyIndex.current, inscapeProfileParent: profileParent, inscapeWorksParent: worksParent, inscapeStudioOrigin: origin, inscapeEditorParent: editorParent, ...(next.curation && { inscapeCurationParent: true }) }, '',
      applicationRouteUrl(window.location, next));
    changeRoute(previous, next, setRoute);
  }, [changeRoute]);
  useEffect(() => {
    let request = 0;
    const sync = async () => {
      const ticket = ++request;
      const previous = current.current, next = readApplicationRoute(window.location);
      const index = window.history.state?.inscapeIndex ?? 0;
      if (restoringIndex.current === index) { restoringIndex.current = null; return; }
      // Only something open over this page came or went (windowHistory.js).
      if (index === historyIndex.current) return;
      if (previous.workId && previous.workId !== next.workId && departureGuard.current) {
        const allowed = await departureGuard.current();
        if (ticket !== request || current.current !== previous) return;
        if (!allowed) {
          restoringIndex.current = historyIndex.current;
          window.history.go(historyIndex.current - index);
          return;
        }
      }
      historyIndex.current = index;
      current.current = next;
      changeRoute(previous, next, setRoute);
    };
    window.addEventListener('popstate', sync);
    return () => { request++; window.removeEventListener('popstate', sync); };
  }, [changeRoute]);

  const visitProfile = useCallback((address, { returnToConnectedProfile = false } = {}) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) return;
    navigate(returnToConnectedProfile && normalized === authority.profileAddress?.toLowerCase()
      ? { kind: 'home' } : { kind: 'profile', address: normalized });
  }, [authority.profileAddress, navigate]);
  const openStudio = useCallback((address, { create = false, reviewPublication = false } = {}) => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized, editor: 'studio', ...(create && { newComposition: true }), ...(reviewPublication && { reviewPublication: true }) },
      { worksParent: (current.current.kind === 'home' || current.current.address === normalized) && !current.current.editor && !current.current.target && !current.current.writing && !current.current.curation ? normalized : null });
  }, [navigate]);
  // The replacement review is a one-time action of the current owner, never a public URL.
  const consumePublicationReview = useCallback(() => {
    if (!current.current.reviewPublication) return;
    const { reviewPublication, ...next } = current.current;
    current.current = next;
    setRoute(next);
  }, []);
  const consumeNewComposition = useCallback(() => {
    if (!current.current.newComposition) return;
    const next = { kind: 'profile', address: current.current.address, canvas: true };
    navigate(next, { replace: true, worksParent: window.history.state?.inscapeWorksParent });
  }, [navigate]);
  const manageCompositions = useCallback((address, { reviewPublication = false } = {}) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) return;
    navigate({ kind: 'profile', address: normalized, canvas: true, ...(reviewPublication && { reviewPublication: true }) });
  }, [navigate]);
  const openCuration = useCallback(address => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized, curation: true });
  }, [navigate]);
  const openStudioWriting = useCallback((address, articleId) => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized, studioWriting: true, ...(articleId && { articleId }) });
  }, [navigate]);
  const closeCuration = useCallback(() => {
    if (window.history.state?.inscapeCurationParent) window.history.back();
    else navigate({ kind: 'profile', address: current.current.address }, { replace: true });
  }, [navigate]);
  const openWriting = useCallback((address, articleId) => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized, writing: true, ...(articleId && { articleId }) });
  }, [navigate]);
  const openCanvas = useCallback((address, target) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) return;
    navigate({ kind: 'profile', address: normalized, gallery: true, ...(target ? { target } : {}) });
  }, [navigate]);
  const openWork = useCallback((address, target) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized || !target?.moduleId) return;
    navigate({ kind: 'profile', address: normalized, target },
      { profileParent: normalized });
  }, [navigate]);
  // Going from one scape to another in the editor takes the place of the first in
  // the browser's history, unless it is a `step`: then back leads to the first.
  const editWork = useCallback((address, workId, { replace = false, step = false, reviewPublication = false } = {}) => {
    const next = { kind: 'profile', address: normalizeProfileAddress(address), editor: 'canvas', workId, ...(reviewPublication && { reviewPublication: true }) };
    if (!workId || resolveApplicationDestination(next, authority).worksEditorId !== workId) return;
    const previous = current.current;
    const switching = Boolean(previous.workId) && previous.address === next.address;
    if (switching && previous.workId === workId) return;
    if (switching && window.history.state?.inscapeEditorParent === workId) { window.history.back(); return; }
    if (switching && step) { navigate(next, { editorParent: previous.workId }); return; }
    const fromWorks = (previous.gallery || previous.canvas || previous.editor === 'studio') && !previous.target && previous.address === next.address;
    const hasWorksParent = (!replace && fromWorks) || (switching && window.history.state?.inscapeWorksParent === next.address);
    navigate(next, { replace: replace || switching, worksParent: hasWorksParent ? next.address : null });
  }, [authority, navigate]);
  const returnToWorks = useCallback(address => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized || (current.current.gallery && !current.current.target && current.current.address === normalized)) return;
    // The way back to Studio is a step like any other, so the browser's back opens the editor again.
    if (current.current.editor && (window.history.state?.inscapeStudioOrigin ?? 'Studio') === 'Studio') navigate({ kind: 'profile', address: normalized, editor: 'studio' });
    else if (current.current.editor && window.history.state?.inscapeWorksParent === normalized) window.history.back();
    else if (current.current.editor && window.history.state?.inscapeStudioOrigin === 'Scapes') navigate({ kind: 'profile', address: normalized, canvas: true }, { replace: true });
    else if (current.current.editor && window.history.state?.inscapeStudioOrigin === 'Profile') navigate({ kind: 'profile', address: normalized }, { replace: true });
    else navigate({ kind: 'profile', address: normalized, gallery: true }, { replace: Boolean(current.current.editor) });
  }, [navigate]);
  const closeWork = useCallback((address) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) return;
    if (window.history.state?.inscapeProfileParent === normalized) window.history.back();
    else navigate({ kind: 'profile', address: normalized }, { replace: true });
  }, [navigate]);
  const openOverview = useCallback((address) => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized });
  }, [navigate]);
  // Through a door of the Profile page, or with null back to that page.
  const openDoor = useCallback((address, scape) => {
    const normalized = normalizeProfileAddress(address);
    if (normalized) navigate({ kind: 'profile', address: normalized, ...(scape && { scape }) });
  }, [navigate]);
  const beginDisconnect = useCallback(() => {
    if (disconnecting.current) return null;
    const origin = current.current;
    const next = disconnectRoute(origin, resolveApplicationDestination(origin, authority), authority.signedInAddress || authority.profileAddress);
    disconnecting.current = true;
    // Finish only the navigation that initiated this request. A late wallet
    // completion must not replace a profile the user visited in the meantime.
    return (success) => {
      disconnecting.current = false;
      if (success && current.current === origin && next !== origin) navigate(next, { replace: true });
    };
  }, [authority, navigate]);
  const studioReturnLabel = window.history.state?.inscapeStudioOrigin || 'Studio';
  return { departureGuard, transition, route, destination, openCuration, openStudioWriting, closeCuration, studioReturnLabel, visitProfile, openCanvas, openStudio, openWriting, consumePublicationReview, consumeNewComposition, manageCompositions, editWork, returnToWorks, openWork, closeWork, openOverview, openDoor, beginDisconnect };
}
