import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FOCUS_OPENING_MS, focusOpeningProgress } from '../../artwork/focus/focusArtworkMotion.js';
import { interpolateSpaceCamera } from '../../canvas/spaceNavigation.js';
import { createSpaceCameraSurfaceMotion } from './spaceCameraSurfaceMotion.js';
import { spacePanCoast } from '../../canvas/spaceInertia.js';
import { SPACE_ZOOM, zoomSpaceCamera } from '../../canvas/spaceViewScale.js';
import { createPanGlide, createZoomGlide } from '../../canvas/zoomGlide.js';

// One projection lifetime serves destination travel, pointer pan and release
// inertia. Destinations and Back history remain with the navigation controller.
export default function useSpaceCameraMotion(camera, hostRef, entries) {
  const { getCamera, getCameraPlanes, updateCamera: applyCamera, prepareCamera, projectCamera, previewCamera } = camera;
  const active = useRef(null);
  const [moving, setMoving] = useState(false);
  const preference = useMemo(() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), []);
  // A turning wheel, which every other movement takes over from at once.
  const wheel = useRef(null);
  const stop = useCallback((synchronous = false) => {
    wheel.current?.zoom.stop(); wheel.current?.pan.stop();
    const motion = active.current;
    if (!motion) return;
    active.current = null;
    cancelAnimationFrame(motion.frame);
    const settle = () => { applyCamera(getCamera()); setMoving(false); };
    if (synchronous) flushSync(settle); else settle();
    return motion.kind;
  }, [getCamera, applyCamera]);
  const finish = useCallback(motion => {
    if (active.current !== motion) return;
    if (motion.isCurrent && !motion.isCurrent()) { stop(); return; }
    active.current = null;
    cancelAnimationFrame(motion.frame);
    setMoving(false);
    applyCamera(motion.end);
    motion.onComplete?.();
  }, [applyCamera, stop]);
  const prepare = useCallback(motion => {
    active.current = motion;
    const raster = { scale: Math.max(motion.start.scale, motion.end?.scale || motion.start.scale), offset: motion.start.offset };
    // Prepare native media resolution once. Pointer samples and animation frames
    // then paint live DOM transforms without rendering module editors each time.
    projectCamera(null);
    flushSync(() => { setMoving(true); prepareCamera(raster); });
    motion.surface = createSpaceCameraSurfaceMotion(hostRef.current, entries, raster, motion, getCameraPlanes());
    projectCamera(motion.surface);
    previewCamera(motion.start, 0);
  }, [prepareCamera, projectCamera, previewCamera, hostRef, entries, getCameraPlanes]);
  const run = useCallback(motion => {
    if (motion.surface) active.current = motion;
    else prepare(motion);
    const tick = time => {
      if (active.current !== motion) return;
      if (motion.isCurrent && !motion.isCurrent()) { stop(); return; }
      if (!motion.surface.isCurrent()) {
        // Late modules join the same camera journey and clock. A valid saved
        // destination must not stop halfway merely because artwork loaded.
        // Group morphs retain their geometry-specific cancellation boundary.
        if (motion.origins || motion.destinations) { stop(); return; }
        prepare(motion);
        if (active.current !== motion) return;
      }
      if (preference?.matches) { if (motion.kind === 'coast') stop(); else finish(motion); return; }
      // A frame timestamp can precede the expensive preparation that just ran.
      // Start at the actual ready time, so the next paint does not skip the
      // beginning of the easing curve to catch up with that stale timestamp.
      motion.started ??= performance.now();
      const elapsed = Math.max(0, Math.min(motion.duration, time - motion.started));
      if (elapsed === motion.duration) { finish(motion); return; }
      const progress = focusOpeningProgress(elapsed / motion.duration);
      previewCamera(motion.at ? motion.at(elapsed) : interpolateSpaceCamera(motion.start, motion.end, progress), progress);
      motion.frame = requestAnimationFrame(tick);
    };
    motion.frame = requestAnimationFrame(tick);
  }, [prepare, preference, stop, finish, previewCamera]);
  const start = useCallback((end, { onComplete, isCurrent, origins, destinations } = {}) => {
    stop(true);
    const motion = { kind: 'travel', start: getCamera(), end, onComplete, isCurrent, origins, destinations,
      duration: FOCUS_OPENING_MS, frame: null, started: null };
    if (preference?.matches) { active.current = motion; finish(motion); return; }
    run(motion);
  }, [getCamera, preference, stop, finish, run]);
  const beginPan = useCallback(() => {
    const previous = active.current;
    if (previous?.kind === 'coast' && previous.surface.isCurrent()) {
      cancelAnimationFrame(previous.frame);
      active.current = { kind: 'pan', start: getCamera(), surface: previous.surface, frame: null };
      return;
    }
    stop(true);
    prepare({ kind: 'pan', start: getCamera(), frame: null });
  }, [getCamera, prepare, stop]);
  const panTo = useCallback(offset => {
    const next = { ...getCamera(), offset }, motion = active.current;
    if (motion?.kind === 'pan') {
      // A lazy module can register while the pointer gesture is still active.
      // Rebase once at the live camera, then keep painting subsequent samples.
      // The gesture owner retains the original Escape/cancellation offset.
      if (!motion.surface.isCurrent()) prepare({ kind: 'pan', start: getCamera(), frame: null });
      previewCamera(next);
    }
    else { stop(); applyCamera(next); }
  }, [getCamera, prepare, previewCamera, stop, applyCamera]);
  const releasePan = useCallback(velocity => {
    const previous = active.current;
    const start = getCamera(), coast = !preference?.matches && spacePanCoast(start, velocity);
    // Release changes the motion clock, not its prepared surfaces. Avoid a full
    // geometry commit between the last pointer sample and the first coast frame.
    if (coast && previous?.kind === 'pan') run({ ...coast, kind: 'coast', start, surface: previous.surface, frame: null, started: null });
    else { stop(); if (coast) run({ ...coast, kind: 'coast', start, frame: null, started: null }); }
  }, [getCamera, preference, stop, run]);
  useLayoutEffect(() => {
    const move = (next, last) => {
      if (active.current?.kind !== 'wheel') { applyCamera(next); return; }
      previewCamera(next);
      if (last && !wheel.current.zoom.moving() && !wheel.current.pan.moving()) stop();
    };
    const zoom = createZoomGlide((factor, anchor, last) => {
      const { scale, offset } = getCamera();
      move(zoomSpaceCamera(scale, offset, scale * factor, anchor), last);
    });
    const pan = createPanGlide(({ x, y }, last) => {
      const { scale, offset } = getCamera();
      move({ scale, offset: { x: offset.x + x, y: offset.y + y } }, last);
    });
    wheel.current = { zoom, pan };
    return () => { zoom.stop(); pan.stop(); };
  }, [getCamera, applyCamera, previewCamera, stop]);
  // The surfaces are prepared once for a turning wheel. Zooming in prepares them
  // a few steps ahead, so they stay sharp without a new commit at every step.
  const beginWheel = useCallback((ease, scale) => {
    const motion = active.current;
    if (!ease || preference?.matches) { if (motion) stop(); return; }
    if (motion && motion.kind !== 'wheel') stop(true);
    else if (motion?.surface.isCurrent() && (!scale || motion.end?.scale >= scale)) return;
    const end = scale ? { scale: Math.min(SPACE_ZOOM.max, Math.max(getCamera().scale, scale * 1.5)) } : motion?.end;
    prepare({ kind: 'wheel', start: getCamera(), end, frame: null });
  }, [getCamera, preference, prepare, stop]);
  const zoomBy = useCallback((factor, anchor, ease) => {
    const { scale } = getCamera();
    beginWheel(ease, Math.min(SPACE_ZOOM.max, scale * Math.max(1, factor)));
    wheel.current.zoom.push(factor, anchor, { min: SPACE_ZOOM.min / scale, max: SPACE_ZOOM.max / scale }, ease);
    if (!wheel.current.zoom.moving() && !wheel.current.pan.moving()) stop();
  }, [getCamera, beginWheel, stop]);
  const stopWheel = useCallback(() => { if (active.current?.kind === 'wheel') stop(); }, [stop]);
  const panBy = useCallback((distance, ease) => { beginWheel(ease); wheel.current.pan.push(distance, ease); }, [beginWheel]);
  useLayoutEffect(() => {
    const change = () => {
      const motion = active.current;
      if (preference.matches && motion) { if (motion.kind === 'travel') finish(motion); else stop(); }
    };
    preference?.addEventListener('change', change);
    return () => {
      preference?.removeEventListener('change', change);
      if (active.current) cancelAnimationFrame(active.current.frame);
      active.current = null;
    };
  }, [preference, finish, stop]);
  return { start, stop, stopWheel, moving, beginPan, panTo, releasePan, zoomBy, panBy };
}
