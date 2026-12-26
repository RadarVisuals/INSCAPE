import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PageTransition } from '../../app/navigation/pageTransition.js';
import { useSpaceCamera } from './SpaceCamera.jsx';
import useSpacePan, { isSpaceHandSurface } from '../../canvas/useSpacePan.js';
import { zoomSpaceCamera } from '../../canvas/spaceViewScale.js';
import { wheelEase } from '../../canvas/wheelInput.js';
import useSpaceCameraMotion from './useSpaceCameraMotion.js';
import { restoreSpaceCamera, cameraPointCamera, spaceNavigationViewport } from '../../canvas/spaceNavigation.js';

// Native readers keep wheel input at both ends of an overflowing axis. Clipped
// artwork and paged readers leave it to the Space. Measure live, after edits.
function hasNativeWheelScroll(target, host, dx, dy) {
  for (let node = target; node && node !== host; node = node.parentElement) {
    if (node.nodeType !== 1) continue;
    const style = getComputedStyle(node);
    if (dy && /^(auto|scroll)$/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1
      || dx && /^(auto|scroll)$/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1) return true;
  }
  return false;
}

// Reserve the visible Editor toolbar or the public navigation rail.
function controlsTop(host, controls) {
  const top = Math.min(controls?.getBoundingClientRect().top ?? Infinity,
    host?.querySelector('[data-space-toolbar]')?.getBoundingClientRect().top ?? Infinity);
  return Number.isFinite(top) ? top : undefined;
}

// Navigation never receives a draft store or module transforms. Editing owns
// its gestures and exposes only cancellation and input-ownership callbacks.
export default function useSpaceNavigation({ hostRef, controlsRef, disabled, creationToolbarVisible, onControlsTopChange,
  homeBounds = null, frameOnEntry = false,
  interactionTool = 'select', setInteractionTool,
  isEditing, cancelEditing, releaseAbandonedGesture, captureContext, restoreContext, returnTargets, resetPresentation, entries }) {
  const camera = useSpaceCamera();
  const chrome = useContext(PageTransition)?.chrome;
  const { offset, locked, entryFramed, setEntryFramed, getCamera, updateCamera } = camera;
  const navigatorGesture = useRef(null);
  const interaction = useRef(null);
  interaction.current = { isEditing, cancelEditing, releaseAbandonedGesture, captureContext, restoreContext, returnTargets, resetPresentation, homeBounds };
  const shouldFrameOnEntry = frameOnEntry && Boolean(homeBounds);
  const [history, setHistory] = useState([]);
  const hand = interactionTool === 'hand';
  const historyRef = useRef(history);
  const remember = useCallback(next => { historyRef.current = next; setHistory(next); }, []);
  const measuredViewport = useRef(null);
  const measuredWindow = useRef(null);
  // The camera that showed the whole canvas, until the maker moves it.
  const homeShown = useRef(null);
  const captureCheck = useRef(null);
  const hasCapturedPointer = useCallback(() => captureCheck.current?.() || false, []);
  const { start: travel, stop: stopTravel, moving, beginPan, panTo: previewPan, releasePan, zoomBy, panBy, stopWheel } = useSpaceCameraMotion(camera, hostRef, entries);
  const getOffset = useCallback(() => getCamera().offset, [getCamera]);
  const panTo = useCallback(next => { stopTravel(); updateCamera({ ...getCamera(), offset: next }); }, [stopTravel, updateCamera, getCamera]);
  const beforePan = useCallback(() => { interaction.current.cancelEditing(); beginPan(); }, [beginPan]);
  const afterPan = useCallback(velocity => releasePan(hand ? velocity : null), [releasePan, hand]);
  const { active: panActive, cancel: cancelPan, releaseAbandonedGesture: releaseAbandonedPan } = useSpacePan(hostRef, disabled || locked, { getOffset, update: previewPan, onBegin: beforePan, onEnd: afterPan, hand });
  const toggleHand = useCallback(() => { stopTravel(true); cancelPan(); interaction.current.cancelEditing(); setInteractionTool?.(hand ? 'select' : 'hand'); }, [stopTravel, cancelPan, hand, setInteractionTool]);
  const cancelInteraction = useCallback(() => {
    stopTravel(); cancelPan(true); interaction.current.cancelEditing();
  }, [stopTravel, cancelPan]);
  useLayoutEffect(() => { cancelInteraction(); }, [interactionTool, cancelInteraction]);
  useEffect(() => {
    const reset = () => { cancelPan(true); setInteractionTool?.('select'); };
    const hidden = () => { if (document.hidden) reset(); };
    globalThis.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', hidden);
    return () => { globalThis.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', hidden); };
  }, [cancelPan, setInteractionTool]);
  useLayoutEffect(() => { if (disabled) setInteractionTool?.('select'); }, [disabled, setInteractionTool]);
  const isPanning = useCallback(() => Boolean(panActive.current || navigatorGesture.current), [panActive]);
  const readViewport = useCallback(() => {
    const host = hostRef.current;
    if (!host) return null;
    const style = getComputedStyle(host);
    const size = name => parseFloat(style.getPropertyValue(name)) || 0;
    const left = size('--space-left-dock-width'), right = size('--space-right-dock-width');
    // Return context uses the Space viewport, independent of selection-driven
    // toolbar wrapping. Only destination fitting reserves the camera controls.
    return { left, width: host.clientWidth - left - right, height: host.clientHeight - size('--workflow-dock-height'), top: size('--workspace-navigation-top') };
  }, [hostRef]);
  const navigationViewport = useCallback(() => {
    const viewport = readViewport(), host = hostRef.current;
    if (!viewport || !host) return null;
    const top = controlsTop(host, controlsRef.current);
    return spaceNavigationViewport(viewport, Number.isFinite(top) ? top - host.getBoundingClientRect().top : undefined);
  }, [readViewport, hostRef, controlsRef]);
  const homeCamera = useCallback(() => cameraPointCamera(
    interaction.current.homeBounds, navigationViewport(), .25, 32, 1
  ), [navigationViewport]);
  const showHome = useCallback(home => {
    updateCamera(home);
    homeShown.current = getCamera();
  }, [updateCamera, getCamera]);
  const showsHome = useCallback(() => {
    const home = homeShown.current, now = getCamera();
    return Boolean(home) && home.scale === now.scale && home.offset.x === now.offset.x && home.offset.y === now.offset.y;
  }, [getCamera]);
  // A canvas that is still shown whole stays whole when the free room changes.
  const refitHome = useCallback(() => {
    const home = !locked && showsHome() && homeCamera();
    if (home) showHome(home);
  }, [locked, showsHome, homeCamera, showHome]);
  const beginNavigator = useCallback(() => {
    if (disabled || locked || interaction.current.isEditing() || isPanning()) return false;
    navigatorGesture.current = getCamera(); beginPan(); return true;
  }, [disabled, locked, isPanning, getCamera, beginPan]);
  const moveNavigator = useCallback(point => {
    if (!navigatorGesture.current) return;
    const viewport = navigationViewport(), current = getCamera();
    if (!viewport) return;
    previewPan({ x: viewport.left + viewport.width / 2 - point.x * current.scale,
      y: viewport.top + viewport.height / 2 - point.y * current.scale });
  }, [navigationViewport, getCamera, previewPan]);
  const endNavigator = useCallback(cancelled => {
    const start = navigatorGesture.current;
    if (!start) return;
    navigatorGesture.current = null;
    if (cancelled) previewPan(start.offset);
    releasePan(null);
  }, [previewPan, releasePan]);
  useEffect(() => () => endNavigator(true), [endNavigator]);
  useEffect(() => { if (disabled || locked) { stopWheel(); endNavigator(true); } }, [disabled, locked, stopWheel, endNavigator]);
  const captureView = useCallback(() => {
    const host = hostRef.current, viewport = readViewport();
    if (!host || !viewport || moving || locked || interaction.current.isEditing() || isPanning()) return null;
    const top = controlsTop(hostRef.current, controlsRef.current);
    const available = spaceNavigationViewport(viewport, Number.isFinite(top) ? top - host.getBoundingClientRect().top : undefined);
    const camera = getCamera();
    return { left: (available.left - camera.offset.x) / camera.scale,
      top: (available.top - camera.offset.y) / camera.scale,
      width: available.width / camera.scale, height: available.height / camera.scale };
  }, [hostRef, controlsRef, readViewport, getCamera, moving, locked, isPanning]);
  const goBack = useCallback(() => {
    if (disabled || locked || interaction.current.isEditing() || isPanning()) return false;
    const previous = historyRef.current.at(-1);
    if (!previous) return false;
    const end = restoreSpaceCamera(previous.camera, previous.viewport, readViewport());
    hostRef.current?.focus({ preventScroll: true });
    travel(end, { destinations: interaction.current.returnTargets?.(previous.context), onComplete: () => {
      // An interrupted Back must remain available until its return completes.
      if (historyRef.current.at(-1) === previous) remember(historyRef.current.slice(0, -1));
      interaction.current.restoreContext?.(previous.context);
    } });
    return true;
  }, [disabled, locked, isPanning, remember, readViewport, travel, hostRef]);
  const focusDestination = useCallback(destination => {
    if (disabled || locked || interaction.current.isEditing() || isPanning()) return false;
    // Destination identity lives with its existing return context, never in a
    // separate toggle flag. Explicit Focus clicks remain idempotent.
    if (destination.toggle && destination.key && historyRef.current.at(-1)?.destinationKey === destination.key) return goBack();
    const host = hostRef.current, viewport = readViewport();
    if (!host || !viewport) return false;
    const context = interaction.current.captureContext?.();
    const unavailable = () => { if (destination.prepare) interaction.current.restoreContext?.(context); return false; };
    destination.prepare?.();
    const bounds = destination.getBounds();
    if (!bounds) return unavailable();
    const hostRect = host.getBoundingClientRect();
    // Focus has a predictable centre. Floating instruments do not choose a
    // different destination; the actual bottom rail includes toolbar clearance.
    const chromeTop = controlsTop(hostRef.current, controlsRef.current);
    const available = spaceNavigationViewport(viewport,
      Number.isFinite(chromeTop) ? chromeTop - hostRect.top : undefined);
    const camera = getCamera();
    const end = destination.cameraForBounds
      ? destination.cameraForBounds(bounds, available, camera)
      : cameraPointCamera(bounds, available, .25, destination.padding ?? 32);
    if (!end) return unavailable();
    if (!destination.remember && Math.abs(end.scale - camera.scale) < 1e-7 && Math.abs(end.offset.x - camera.offset.x) < 1e-7
      && Math.abs(end.offset.y - camera.offset.y) < 1e-7) {
      stopTravel(); destination.onArrive?.(); host.focus({ preventScroll: true }); return true;
    }
    const originalBounds = JSON.stringify(bounds);
    const isCurrent = () => JSON.stringify(destination.getBounds()) === originalBounds;
    if (!destination.replaceHistory || !historyRef.current.length) remember([...historyRef.current, { camera, viewport, context, destinationKey: destination.key }].slice(-50));
    travel(end, { isCurrent, onComplete: destination.onArrive, origins: destination.origins });
    host.focus({ preventScroll: true });
    return true;
  }, [disabled, locked, isPanning, hostRef, controlsRef, readViewport, getCamera, remember, travel, stopTravel, goBack]);
  useLayoutEffect(() => {
    if (disabled || locked) stopTravel();
    if (disabled) remember([]);
  }, [disabled, locked, stopTravel, remember]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // Only unregistered shortcuts consume inherited pan. Module windows own
    // their full camera geometry; changing properties on the host restyles every
    // artwork/editor descendant even when those properties are never used there.
    const selector = '[data-space-pan]:not([data-space-view-id])';
    const paint = node => {
      const { offset } = getCamera();
      node.style.setProperty('--space-pan-x', `${offset.x}px`);
      node.style.setProperty('--space-pan-y', `${offset.y}px`);
    };
    host.querySelectorAll(selector).forEach(paint);
    // A minimized or lazy shortcut may mount after this camera commit.
    const observer = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(selector)) paint(node);
        node.querySelectorAll(selector).forEach(paint);
      }
    });
    observer.observe(host, { childList: true, subtree: true });
    const current = getCamera();
    host.dataset.spaceCameraScale = String(current.scale);
    host.dataset.spaceCameraX = String(current.offset.x);
    host.dataset.spaceCameraY = String(current.offset.y);
    host.toggleAttribute('data-space-panned', offset.x !== 0 || offset.y !== 0);
    return () => observer.disconnect();
  }, [hostRef, offset, getCamera]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    host?.toggleAttribute('data-space-hand', interactionTool === 'hand' && !disabled && !locked);
    return () => host?.removeAttribute('data-space-hand');
  }, [hostRef, interactionTool, disabled, locked]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    host?.toggleAttribute('data-space-travelling', moving);
    return () => host?.removeAttribute('data-space-travelling');
  }, [hostRef, moving]);
  useEffect(() => {
    const host = hostRef.current;
    return () => {
      host?.querySelectorAll('[data-space-pan]:not([data-space-view-id])').forEach(node => {
        node.style.removeProperty('--space-pan-x'); node.style.removeProperty('--space-pan-y');
      });
      host?.removeAttribute('data-space-panned');
      for (const name of ['data-space-camera-scale', 'data-space-camera-x', 'data-space-camera-y']) host?.removeAttribute(name);
    };
  }, [hostRef]);
  useEffect(() => {
    const host = hostRef.current, controls = controlsRef.current;
    if (!host || disabled) { onControlsTopChange?.(null); return; }
    const toolbar = host.querySelector('[data-space-toolbar]');
    const measure = () => {
      const viewport = readViewport();
      // The same live chrome measurement also bounds companion tools. Their
      // screen space must account for wrapping controls and the current dock.
      onControlsTopChange?.(controlsTop(host, controls) ?? null);
      const previous = measuredViewport.current;
      if (!viewport || viewport.width <= 0 || viewport.height <= 0) return;
      // The owner Editor frames each document once when its session opens.
      // Other hosts may supply Home bounds without opting into entry framing.
      // Edits and resizes keep the user's camera and saved module coordinates;
      // only a canvas still shown whole stays whole when the window changes size.
      if (!shouldFrameOnEntry) setEntryFramed(false);
      else if (!entryFramed && !locked) {
        const home = homeCamera();
        if (home) { showHome(home); setEntryFramed(true); }
      }
      const windowSize = `${host.clientWidth}x${host.clientHeight}`;
      const resized = measuredWindow.current && measuredWindow.current !== windowSize;
      measuredWindow.current = windowSize;
      if (resized) refitHome();
      const controlsHeight = controls?.offsetHeight || 32;
      if (previous?.width === viewport.width && previous?.height === viewport.height && previous?.controlsHeight === controlsHeight) return;
      measuredViewport.current = { ...viewport, controlsHeight };
      // Changing the free viewport invalidates travel, but never recentres the
      // camera or moves authored windows to fit a screen or composition frame.
      if (!locked) stopTravel();
    };
    // Dock registration can synchronously commit again during mount. Read the final chrome
    // after that commit when a route snapshot defers ResizeObserver. Artwork flights
    // still take their destination from the editor's first layout notification.
    let active = true;
    if (chrome?.current?.route) queueMicrotask(() => { if (active) measure(); });
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    if (controls) observer.observe(controls);
    if (toolbar) observer.observe(toolbar);
    return () => { active = false; observer.disconnect(); };
  }, [chrome, hostRef, controlsRef, creationToolbarVisible, disabled, locked, readViewport, stopTravel, onControlsTopChange, shouldFrameOnEntry, entryFramed, setEntryFramed, homeCamera, showHome, refitHome]);

  const zoom = useCallback((point, factor) => {
    if (disabled || locked || interaction.current.isEditing() || isPanning()) return;
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect) return;
    stopTravel();
    const anchor = { x: point.x - rect.left, y: point.y - rect.top };
    const camera = getCamera();
    updateCamera(zoomSpaceCamera(camera.scale, camera.offset, camera.scale * factor, anchor));
  }, [disabled, locked, hostRef, getCamera, updateCamera, isPanning, stopTravel]);
  const resetView = useCallback(() => {
    if (disabled || locked) return;
    stopTravel(); remember([]); interaction.current.resetPresentation?.(); cancelPan(); panTo({ x: 0, y: 0 });
    hostRef.current?.focus({ preventScroll: true });
  }, [disabled, locked, cancelPan, panTo, hostRef, stopTravel, remember]);

  const navigatorZoom = useCallback(percent => {
    const viewport = navigationViewport(), rect = hostRef.current?.getBoundingClientRect();
    if (!viewport || !rect) return;
    zoom({ x: rect.left + viewport.left + viewport.width / 2, y: rect.top + viewport.top + viewport.height / 2 }, percent / 100 / getCamera().scale);
  }, [navigationViewport, hostRef, zoom, getCamera]);
  const resetZoom = useCallback(() => {
    navigatorZoom(100);
    hostRef.current?.focus({ preventScroll: true });
  }, [navigatorZoom, hostRef]);
  const navigatorHome = useCallback(() => {
    if (disabled || locked || interaction.current.isEditing() || isPanning()) return;
    resetView(); showHome(homeCamera() || { scale: 1, offset: { x: 0, y: 0 } });
  }, [disabled, locked, isPanning, resetView, showHome, homeCamera]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;
    // A missed release from browser/native UI must not latch wheel input off.
    // Remember possible capture owners, then consult live pointer capture;
    // neither an old pointerdown nor WheelEvent.buttons proves a live drag.
    const pressedPointers = new Map();
    const press = event => {
      pressedPointers.delete(event.pointerId);
      if (host.contains(event.target)) {
        pressedPointers.set(event.pointerId, event.target);
        if (!isPanning()) stopTravel(true);
      }
    };
    const release = event => pressedPointers.delete(event.pointerId);
    const capture = event => { if (host.contains(event.target)) pressedPointers.set(event.pointerId, event.target); };
    const checkCapture = () => {
      for (const [id, target] of pressedPointers) {
        let captured = host.hasPointerCapture(id);
        // pointerdown runs before a module chooses its capture target. Check
        // that target's ancestors too, even before gotpointercapture arrives.
        for (let node = target; !captured && node && host.contains(node); node = node.parentElement) captured = node.hasPointerCapture(id);
        if (!captured) pressedPointers.delete(id);
      }
      return pressedPointers.size > 0;
    };
    captureCheck.current = checkCapture;
    const move = event => { if (!event.buttons) release(event); };
    const clear = () => { pressedPointers.clear(); endNavigator(true); stopTravel(); };
    const hidden = () => { if (document.hidden) clear(); };
    const wheel = event => {
      if (event.target.closest?.('.workspace-navigation, .editor-menu-shell')) return;
      if (!event.ctrlKey && !event.metaKey && event.target.closest?.("[data-space-navigator]")) return;
      releaseAbandonedPan();
      const released = interaction.current.releaseAbandonedGesture();
      if (released !== null) pressedPointers.delete(released);
      const pointerHeld = hasCapturedPointer();
      if (locked) {
        if (event.ctrlKey || !hasNativeWheelScroll(event.target, host, event.deltaX, event.deltaY)) {
          event.preventDefault(); event.stopPropagation();
        }
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.target.closest?.('[data-immersive]')) {
        const unitX = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientWidth : 1;
        const unitY = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
        const dx = (event.shiftKey ? Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY : event.deltaX) * unitX;
        const dy = event.shiftKey ? 0 : event.deltaY * unitY;
        if (!dx && !dy || hasNativeWheelScroll(event.target, host, dx, dy)) return;
        event.preventDefault(); event.stopPropagation();
        if (!interaction.current.isEditing() && !isPanning() && !pointerHeld) panBy({ x: -dx, y: -dy }, wheelEase(dy || dx, event));
        return;
      }
      if (!event.ctrlKey || !event.deltaY || event.target.closest?.('[data-immersive]')) return;
      event.preventDefault(); event.stopPropagation();
      if (interaction.current.isEditing() || isPanning() || pointerHeld) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1);
      const rect = host.getBoundingClientRect();
      zoomBy(Math.exp(-Math.max(-120, Math.min(120, delta)) * .003), { x: event.clientX - rect.left, y: event.clientY - rect.top }, wheelEase(delta, event));
    };
    const key = event => {
      if (event.target.closest?.("[data-space-navigator]") && !((event.ctrlKey || event.metaKey) && event.key === "0")) return;
      // Focus selection owns this key, including repeated keydown events. Its
      // command replaces active travel; holding F must not interrupt arrival.
      if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey
        && !event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
      // Stop before a module's keyboard editing or inspection handler runs.
      if (!event.target.closest?.('.space-view-controls') && !['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(event.key)) {
        const stopped = stopTravel(true);
        if (event.key === 'Escape' && stopped === 'coast') { event.preventDefault(); event.stopPropagation(); return; }
      }
      // Hand owns pointer and keyboard movement. Readers, inputs and controls
      // keep native keys; module and placement geometry stay put.
      if (hand && !locked && isSpaceHandSurface(event.target, host)
        && (event.key.startsWith('Arrow') || ['Delete', 'Backspace'].includes(event.key) || event.shiftKey && event.key === 'Enter')) {
        event.preventDefault(); event.stopPropagation(); return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.key !== '0') return;
      if (locked) { event.preventDefault(); event.stopPropagation(); return; }
      if (event.altKey || event.target.closest?.('[data-immersive], input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault(); event.stopPropagation();
      interaction.current.cancelEditing(); resetZoom();
    };
    globalThis.addEventListener('pointerdown', press, true);
    globalThis.addEventListener('gotpointercapture', capture, true);
    globalThis.addEventListener('pointermove', move, true);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'click']) globalThis.addEventListener(name, release, true);
    globalThis.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', hidden);
    host.addEventListener('wheel', wheel, { passive: false, capture: true });
    host.addEventListener('keydown', key, true);
    return () => {
      if (captureCheck.current === checkCapture) captureCheck.current = null;
      clear();
      globalThis.removeEventListener('pointerdown', press, true);
      globalThis.removeEventListener('gotpointercapture', capture, true);
      globalThis.removeEventListener('pointermove', move, true);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'click']) globalThis.removeEventListener(name, release, true);
      globalThis.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', hidden);
      host.removeEventListener('wheel', wheel, true);
      host.removeEventListener('keydown', key, true);
    };
  }, [hostRef, disabled, locked, hand, getCamera, isPanning, hasCapturedPointer, releaseAbandonedPan, panBy, zoomBy, resetZoom, stopTravel, endNavigator]);

  return { cancelInteraction, navigationViewport, beginNavigator, moveNavigator, endNavigator, navigatorZoom, navigatorHome, refitHome, offset, locked, getCamera, isPanning, hasCapturedPointer, resetView, resetZoom, moving, hand, toggleHand,
    captureView, focusDestination, goBack, canGoBack: history.length > 0, stopTravel };
}
