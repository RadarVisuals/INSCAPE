import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import useSpacePan from '../canvas/useSpacePan.js';
import { zoomSpaceCamera } from '../canvas/spaceViewScale.js';
import { interpolateSpaceCamera, restoreSpaceCamera, cameraPointCamera } from '../canvas/spaceNavigation.js';
import { spacePanCoast } from '../canvas/spaceInertia.js';

const galleryHome = Symbol('gallery home');
// Only an upright phone fills the frame with the work; everywhere else the
// whole work is shown, uncropped.
const UPRIGHT_PHONE = '(max-width: 700px) and (orientation: portrait)';
// How long the camera must rest before the scape is drawn sharp at its new size.
const SETTLE_DELAY = 120;
const MAX_SCALE = 4;

// While the camera moves, only the drawn scape is moved and scaled by the GPU
// (one CSS transform). Redrawing every artwork on each frame made zooming
// stutter, above all on phones. React draws the scape again when the camera
// rests, and on the way in each time the camera outgrows the drawing: enlarging
// a drawing shows its pixels, shrinking one stays sharp.
// The drawn canvas moves, not its frame: the frame clips, and scaling the
// frame would shrink only the part that was in view.
function motionTransform(rendered, live, canvas, base) {
  const ratio = live.scale / rendered.scale;
  const x = live.offset.x - rendered.offset.x * ratio, y = live.offset.y - rendered.offset.y * ratio;
  if (Math.abs(ratio - 1) < 1e-9 && Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6) return base;
  const { e = 0, f = 0 } = base && base !== 'none' ? new DOMMatrix(base) : {};
  const left = canvas.offsetLeft + e, top = canvas.offsetTop + f;
  return `matrix(${ratio},0,0,${ratio},${ratio * left + x - canvas.offsetLeft},${ratio * top + y - canvas.offsetTop})`;
}

// A scape rests on whole screen pixels. A camera that aims there from the start
// lands without a last jump.
function onScreenPixels({ scale, offset }, area, host) {
  const density = globalThis.devicePixelRatio || 1, box = host.getBoundingClientRect();
  const axis = (value, start, origin) => {
    const at = origin + value + start * scale;
    return value + Math.round(at * density) / density - at;
  };
  return { scale, offset: { x: axis(offset.x, area.left, box.left), y: axis(offset.y, area.top, box.top) } };
}

// On the way out the final drawing takes over just before the end, while the
// camera still moves and the switch does not show.
const LANDING = 1.02;

// Drawn ahead of a camera that zooms in, so it redraws once per doubling.
const ZOOM_HEADROOM = 2;
function drawingAhead(camera, size, target) {
  if (target && target.scale >= camera.scale && target.scale <= camera.scale * ZOOM_HEADROOM) return target;
  const middle = { x: size.width / 2, y: size.height / 2 };
  return zoomSpaceCamera(camera.scale, camera.offset, camera.scale * ZOOM_HEADROOM, middle, { min: 0, max: camera.scale < MAX_SCALE ? MAX_SCALE : Infinity });
}

// The farther the thumb moves from where it landed, the faster the camera
// glides, up to a top speed at JOYSTICK_REACH. Small moves stay gentle.
const REVEAL_MARGIN = 24;

const JOYSTICK_DEAD_ZONE = 6, JOYSTICK_SPEED = 760, JOYSTICK_REACH = 64, JOYSTICK_RAMP = 120;

// The joystick never leaves the work: an axis larger than the frame stops at
// the work's edges, and an axis that fits stays centred.
function clampOffset(offset, scale, area, size) {
  const axis = (value, start, length, room) => {
    const low = room - (start + length) * scale, high = -start * scale;
    return low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));
  };
  return { x: axis(offset.x, area.left, area.width, size.width), y: axis(offset.y, area.top, area.height, size.height) };
}

// A glide stops where an edge of the work meets the same edge of the frame:
// a large work never shows emptiness beyond it, a small one never leaves the
// frame. A glide that starts outside those limits only moves back towards them.
function keepTowardsWork(current, wanted, scale, area, size) {
  const axis = (from, to, start, length, room) => {
    const a = room - (start + length) * scale, b = -start * scale;
    const low = Math.min(a, b), high = Math.max(a, b);
    return Math.min(Math.max(high, from), Math.max(Math.min(low, from), to));
  };
  return { x: axis(current.x, wanted.x, area.left, area.width, size.width), y: axis(current.y, wanted.y, area.top, area.height, size.height) };
}

// In the published Gallery the work grows and shrinks with the screen, so a
// smaller window shows the same view of it, only smaller.
function scaleWithScreen(camera, previous, next) {
  if (!previous) return camera;
  const ratio = Math.min(next.width / previous.width, next.height / previous.height), scale = camera.scale * ratio;
  const centre = { x: (previous.width / 2 - camera.offset.x) / camera.scale, y: (previous.height / 2 - camera.offset.y) / camera.scale };
  return { scale, offset: { x: next.width / 2 - centre.x * scale, y: next.height / 2 - centre.y * scale } };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// A presentation has no editor store. Camera memory belongs to the surrounding
// collection session, keyed by composition, and never enters authored content.
export default function useCanvasViewport({ hostRef, area, destinations, memory, disabled, smoothZoom, coverOnOpen, joystick, onCamera }) {
  // The camera as last come to rest, and the one the scape is drawn at.
  const [{ camera, drawing }, setDrawn] = useState({ camera: null, drawing: null });
  const [cameraPointId, setCameraPointId] = useState(memory.current?.cameraPointId ?? null);
  const live = useRef(null), settled = useRef(null), rendered = useRef(null), size = useRef(null), motion = useRef(null), settleTimer = useRef(0);
  const measuring = useRef(false), cancelPanRef = useRef(() => {});
  const fitTarget = useRef(memory.current ? memory.current.fitTarget : coverOnOpen ? galleryHome : 'all');
  const zoomTarget = useRef(null);
  const latest = useRef(null); latest.current = { area, destinations, disabled, joystick, onCamera };

  const align = useCallback(camera => onScreenPixels(camera, latest.current.area, hostRef.current), [hostRef]);
  const layer = useCallback(() => hostRef.current?.querySelector(':scope > .composition-overview-preview > .composition-overview-canvas'), [hostRef]);
  const resting = useRef(null);
  const remember = useCallback(next => {
    memory.current = { camera: next, size: size.current, fitTarget: fitTarget.current,
      cameraPointId: fitTarget.current === 'all' || fitTarget.current === galleryHome ? null : fitTarget.current };
  }, [memory]);
  // Draw the scape at this camera. The transform must be gone before React
  // measures the new drawing, so this renders synchronously.
  const draw = useCallback((next, atRest) => {
    const node = layer();
    if (node && resting.current !== null) node.style.transform = resting.current;
    resting.current = null;
    rendered.current = next;
    const update = () => setDrawn(drawn => ({ camera: atRest ? next : drawn.camera, drawing: next }));
    // Inside a layout effect React already renders before paint, and refuses flushSync.
    if (measuring.current) update();
    else flushSync(update);
  }, [layer]);
  const settle = useCallback(() => {
    clearTimeout(settleTimer.current); settleTimer.current = 0;
    if (!live.current || live.current === settled.current) return;
    const landed = rendered.current === live.current, node = layer();
    live.current = settled.current = align(live.current);
    draw(live.current, true);
    if (!landed || !node) return;
    // Drawn while still moving, the browser keeps the size it had then, slightly
    // soft. Without its own layer for a moment it draws the scape anew.
    node.style.willChange = 'auto';
    requestAnimationFrame(() => requestAnimationFrame(() => { node.style.willChange = ''; }));
  }, [layer, draw, align]);
  // Show a camera immediately by moving what is already drawn. A camera on its
  // way somewhere names its target, so the last drawing on the way is the final one.
  const show = useCallback((next, { rest = false, target } = {}) => {
    if (!next) return;
    live.current = next; remember(next);
    latest.current.onCamera?.(next);
    if (!rendered.current) { settle(); return; }
    const drawn = rendered.current;
    if (!rest && drawn !== target) {
      if (next.scale > drawn.scale * 1.001) draw(drawingAhead(next, size.current, target), false);
      else if (target && target.scale < drawn.scale && next.scale <= target.scale * LANDING) draw(target, false);
    }
    const node = layer();
    if (node) {
      if (resting.current === null) resting.current = node.style.transform;
      node.style.transform = motionTransform(rendered.current, next, node, resting.current);
    }
    clearTimeout(settleTimer.current);
    if (rest) settle();
    else settleTimer.current = setTimeout(settle, SETTLE_DELAY);
  }, [layer, remember, settle, draw]);
  const commit = useCallback(next => show(next, { rest: true }), [show]);

  const stop = useCallback(() => { if (motion.current !== null) cancelAnimationFrame(motion.current); motion.current = null; zoomTarget.current = null; }, []);
  const fit = useCallback(region => cameraPointCamera(region, size.current && { ...size.current, left: 0, top: 0 }, .001, 24), []);
  const minimumScale = useCallback(() => Math.min(.05, fit(latest.current.area).scale / 4), [fit]);
  const travel = useCallback((to, duration = 360) => {
    stop();
    if (!to) return;
    const next = align(to);
    if (!live.current || matchMedia('(prefers-reduced-motion: reduce)').matches) { commit(next); return; }
    const start = live.current, started = performance.now();
    const tick = time => {
      const progress = Math.min(1, (time - started) / duration);
      const done = progress >= 1;
      // A long move, such as a tour, eases in and out; a short one only out.
      const eased = duration > 600 ? (progress < .5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2) : 1 - (1 - progress) ** 3;
      show(done ? next : interpolateSpaceCamera(start, next, eased), { rest: done, target: next });
      motion.current = done ? null : requestAnimationFrame(tick);
    };
    motion.current = requestAnimationFrame(tick);
  }, [commit, show, stop, align]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    const measure = () => {
      const next = { width: host.clientWidth, height: host.clientHeight };
      if (!next.width || !next.height || next.width === size.current?.width && next.height === size.current?.height) return;
      stop();
      const previous = size.current || memory.current?.size; size.current = next;
      if (fitTarget.current === galleryHome) {
        // On an upright phone a wide scene becomes a panorama to look through.
        // Elsewhere the work hangs with room around it, like on a wall.
        const area = latest.current.area, fill = matchMedia(UPRIGHT_PHONE).matches;
        const room = fill ? 0 : Math.max(40, Math.min(next.width, next.height) * .09);
        const across = (next.width - 2 * room) / area.width, upright = (next.height - 2 * room) / area.height;
        const scale = fill ? Math.max(next.width / area.width, next.height / area.height) : Math.min(across, upright);
        const home = cameraPointCamera(area, { ...next, left: 0, top: 0 }, scale, 0, scale);
        // A panorama is read from its beginning: it opens at the left edge.
        // A square or upright work opens on its middle, where its subject is.
        const panorama = fill && area.width > area.height;
        commit(panorama ? { ...home, offset: { ...home.offset, x: -area.left * scale } } : home);
        return;
      }
      const region = fitTarget.current === 'all' ? latest.current.area : latest.current.destinations.find(item => item.id === fitTarget.current)?.view;
      const saved = live.current || memory.current?.camera;
      commit(region ? fit(region) : saved ? (latest.current.joystick ? scaleWithScreen : restoreSpaceCamera)(saved, previous, next) : fit(latest.current.area));
    };
    measuring.current = true;
    try { measure(); } finally { measuring.current = false; }
    const observer = new ResizeObserver(measure); observer.observe(host);
    return () => { observer.disconnect(); stop(); clearTimeout(settleTimer.current); };
  }, [hostRef, memory, fit, commit, stop]);
  // A camera the visitor chose leaves the whole canvas or a camera point.
  const release = useCallback(() => {
    if (fitTarget.current === null) return;
    fitTarget.current = null; setCameraPointId(null);
  }, []);
  const free = useCallback(next => { release(); show(next); }, [release, show]);
  const getOffset = useCallback(() => live.current?.offset || { x: 0, y: 0 }, []);
  const updateOffset = useCallback(offset => { if (live.current) free({ ...live.current, offset }); }, [free]);
  // Two fingers on a touch screen zoom around their middle and move together.
  // One finger keeps the ordinary drag from useSpacePan. This listener must be
  // added before useSpacePan's, which stops the press it claims.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;
    const touches = new Map();
    let pinch = null;
    const local = event => {
      const rect = host.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const start = () => {
      const [a, b] = [...touches.values()];
      if (!live.current || distance(a, b) < 1) return;
      cancelPanRef.current(); stop(); release();
      pinch = { camera: live.current, distance: distance(a, b), middle: middle(a, b) };
    };
    // One thumb steers like a joystick: where it lands is the centre, and the
    // camera glides in the direction the thumb points.
    let steer = null;
    const stopSteering = () => {
      if (!steer) return;
      cancelAnimationFrame(steer.frame); steer.ring?.remove();
      const moved = steer.moved; steer = null;
      if (moved) settle();
    };
    const glide = time => {
      if (!steer) return;
      const { origin, point } = steer, dx = point.x - origin.x, dy = point.y - origin.y, length = Math.hypot(dx, dy);
      const step = Math.min(.05, (time - (steer.time ?? time)) / 1000); steer.time = time;
      if (length > JOYSTICK_DEAD_ZONE && live.current && size.current) {
        steer.since ??= time;
        const push = Math.min(1, (length - JOYSTICK_DEAD_ZONE) / (JOYSTICK_REACH - JOYSTICK_DEAD_ZONE)) ** 1.5;
        const speed = JOYSTICK_SPEED * push * Math.min(1, (time - steer.since) / JOYSTICK_RAMP), camera = live.current;
        const offset = clampOffset({ x: camera.offset.x - dx / length * speed * step, y: camera.offset.y - dy / length * speed * step },
          camera.scale, latest.current.area, size.current);
        if (offset.x !== camera.offset.x || offset.y !== camera.offset.y) { steer.moved = true; free({ ...camera, offset }); }
      } else steer.since = null;
      steer.frame = requestAnimationFrame(glide);
    };
    const down = event => {
      if (event.pointerType !== 'touch' || !host.contains(event.target) || host.closest('[inert]')) return;
      touches.set(event.pointerId, local(event));
      if (touches.size === 2) { event.preventDefault(); stopSteering(); start(); return; }
      if (latest.current.joystick && touches.size === 1) steer = { id: event.pointerId, origin: local(event), point: local(event), active: false };
    };
    const move = event => {
      if (!touches.has(event.pointerId)) return;
      touches.set(event.pointerId, local(event));
      if (steer?.id === event.pointerId) {
        event.preventDefault();
        steer.point = local(event);
        if (!steer.active && distance(steer.origin, steer.point) > JOYSTICK_DEAD_ZONE) {
          steer.active = true; stop();
          steer.ring = Object.assign(document.createElement('span'), { className: 'canvas-joystick' });
          Object.assign(steer.ring.style, { left: `${steer.origin.x}px`, top: `${steer.origin.y}px` });
          host.append(steer.ring);
          steer.frame = requestAnimationFrame(glide);
        }
        if (steer.ring) {
          const dx = steer.point.x - steer.origin.x, dy = steer.point.y - steer.origin.y, reach = Math.min(1, 22 / Math.max(1, Math.hypot(dx, dy)));
          steer.ring.style.setProperty('--thumb-x', `${dx * reach}px`); steer.ring.style.setProperty('--thumb-y', `${dy * reach}px`);
        }
        return;
      }
      if (!pinch || touches.size < 2) return;
      event.preventDefault();
      const [a, b] = [...touches.values()], centre = middle(a, b);
      const zoomed = zoomSpaceCamera(pinch.camera.scale, pinch.camera.offset, pinch.camera.scale * distance(a, b) / pinch.distance,
        pinch.middle, { min: minimumScale(), max: MAX_SCALE });
      show({ ...zoomed, offset: { x: zoomed.offset.x + centre.x - pinch.middle.x, y: zoomed.offset.y + centre.y - pinch.middle.y } });
    };
    const up = event => {
      if (!touches.delete(event.pointerId)) return;
      if (steer?.id === event.pointerId) stopSteering();
      if (pinch && touches.size < 2) { pinch = null; settle(); }
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      stopSteering();
    };
  }, [hostRef, disabled, stop, release, show, free, settle, minimumScale]);
  // A drag let go while moving glides on and slows down. The glide never
  // carries the work further away than its edges.
  const coast = useCallback(velocity => {
    const start = live.current, glide = start && spacePanCoast(start, velocity);
    if (!glide || matchMedia('(prefers-reduced-motion: reduce)').matches) { settle(); return; }
    stop();
    const limit = (from, to) => keepTowardsWork(from, to, start.scale, latest.current.area, size.current);
    const end = limit(start.offset, glide.end.offset), landing = align({ ...start, offset: end }).offset;
    const began = performance.now();
    let previous = start;
    const tick = time => {
      const elapsed = time - began, wanted = glide.at(elapsed).offset, part = Math.min(1, elapsed / glide.duration);
      const kept = limit(start.offset, wanted);
      const offset = { x: kept.x + (landing.x - end.x) * part, y: kept.y + (landing.y - end.y) * part };
      const stalled = offset.x === previous.offset.x && offset.y === previous.offset.y;
      previous = { ...start, offset };
      const done = elapsed >= glide.duration || stalled;
      show(previous, { rest: done });
      motion.current = done ? null : requestAnimationFrame(tick);
    };
    motion.current = requestAnimationFrame(tick);
  }, [settle, show, stop, align]);
  // Reuse the Space's Space/Hand gesture, Escape cancellation and capture
  // cleanup. The artwork surface itself has no editing hit targets.
  const { active: panActive, cancel: cancelPan, releaseAbandonedGesture } = useSpacePan(hostRef, disabled,
    { getOffset, update: updateOffset, onBegin: stop, onEnd: coast, hand: true, touch: !joystick });
  cancelPanRef.current = cancelPan;
  const zoom = useCallback((factor, anchor, stepped = true) => {
    if (latest.current.disabled || !live.current || !size.current) return;
    releaseAbandonedGesture();
    if (panActive.current) return;
    const current = live.current;
    const direction = Math.sign(factor - 1);
    const pending = motion.current !== null && zoomTarget.current;
    const base = stepped && pending?.direction === direction ? pending.scale : current.scale;
    const next = zoomSpaceCamera(current.scale, current.offset, base * factor,
      anchor || { x: size.current.width / 2, y: size.current.height / 2 }, { min: minimumScale(), max: MAX_SCALE });
    if (smoothZoom && stepped) {
      release();
      travel(next, 150);
      if (motion.current !== null) zoomTarget.current = { scale: next.scale, direction };
    } else {
      stop(); free(next);
    }
  }, [free, stop, travel, release, minimumScale, smoothZoom, panActive, releaseAbandonedGesture]);
  const choose = useCallback((id, duration) => {
    if (latest.current.disabled) return;
    const region = id ? latest.current.destinations.find(item => item.id === id)?.view : latest.current.area;
    if (!region) return;
    cancelPan(); fitTarget.current = id || 'all'; setCameraPointId(id); travel(fit(region), duration);
  }, [fit, travel, cancelPan]);
  // Brings the whole work on screen before something is laid over it: slides
  // it in when it fits at this size. A work larger than the screen, such as a
  // wall, stays where it is. Returns whether the camera has to move.
  const reveal = useCallback((area = latest.current.area) => {
    const camera = live.current, room = size.current;
    if (latest.current.disabled || !camera || !room) return false;
    const margin = REVEAL_MARGIN, width = area.width * camera.scale, height = area.height * camera.scale;
    if (width > room.width - margin * 2 || height > room.height - margin * 2) return false;
    const axis = (offset, start, length, space) => {
      const near = start * camera.scale + offset;
      return near < margin ? offset + margin - near : near + length > space - margin ? offset - (near + length - space + margin) : offset;
    };
    const offset = { x: axis(camera.offset.x, area.left, width, room.width), y: axis(camera.offset.y, area.top, height, room.height) };
    if (offset.x === camera.offset.x && offset.y === camera.offset.y) return false;
    release(); travel({ ...camera, offset });
    return true;
  }, [release, travel]);
  useEffect(() => {
    const host = hostRef.current;
    if (disabled) { stop(); return; }
    const wheel = event => {
      if (!live.current || host.closest('[inert]')) return;
      event.preventDefault(); releaseAbandonedGesture();
      if (panActive.current) return;
      if (event.ctrlKey || event.metaKey) {
        if (!event.deltaY) return;
        const rect = host.getBoundingClientRect();
        // Pixel-mode pinches usually arrive as small continuous deltas.
        const stepped = event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40;
        zoom(Math.exp(-event.deltaY * .002), { x: event.clientX - rect.left, y: event.clientY - rect.top }, stepped);
      } else {
        stop(); const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
        // Shift turns a mouse wheel sideways; some systems already do so themselves.
        const sideways = event.shiftKey && !event.deltaX;
        const dx = sideways ? event.deltaY : event.deltaX, dy = sideways ? 0 : event.deltaY;
        const { offset } = live.current;
        free({ ...live.current, offset: { x: offset.x - dx * unit, y: offset.y - dy * unit } });
      }
    };
    host.addEventListener('wheel', wheel, { passive: false });
    return () => host.removeEventListener('wheel', wheel);
  }, [hostRef, disabled, zoom, stop, free, panActive, releaseAbandonedGesture]);
  const onKeyDown = event => {
    if (event.target !== hostRef.current || disabled || !live.current || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Home') { event.preventDefault(); choose(null); }
    else if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); zoom(event.key === '-' ? .8 : 1.25); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); stop(); const { offset } = live.current, amount = event.shiftKey ? 120 : 40;
      free({ ...live.current, offset: { x: offset.x + (event.key === 'ArrowLeft' ? amount : event.key === 'ArrowRight' ? -amount : 0),
        y: offset.y + (event.key === 'ArrowUp' ? amount : event.key === 'ArrowDown' ? -amount : 0) } });
    }
  };
  return { camera, drawing, cameraPointId, fitted: fitTarget.current === 'all', choose, zoom, reveal, onKeyDown };
}
