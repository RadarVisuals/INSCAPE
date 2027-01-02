import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import useSpacePan from '../canvas/useSpacePan.js';
import { wheelInput } from '../canvas/wheelInput.js';
import { zoomSpaceCamera } from '../canvas/spaceViewScale.js';
import { spaceFlight } from '../canvas/spaceFlight.js';
import { spacePanCoast } from '../canvas/spaceInertia.js';
import { createPanGlide, createZoomGlide } from '../canvas/zoomGlide.js';
import { homeCamera, keptAroundHome, scaleWithScreen, stepAside, coveredByInformation, closestScale } from './viewerCamera.js';
import { regionCamera } from './cameraNotes.js';

const galleryHome = Symbol('gallery home');
// Only an upright phone fills the frame with a scape; everywhere else the
// whole work is shown, uncropped.
const UPRIGHT_PHONE = '(max-width: 700px) and (orientation: portrait)';
// How long the camera must rest before the scape is drawn sharp at its new size.
const SETTLE_DELAY = 120;
const LONGEST_FRAME = 34;
const CLOSER = 2.5;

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
  const { a = 1, e = 0, f = 0 } = base && base !== 'none' ? new DOMMatrix(base) : {};
  const left = canvas.offsetLeft + e, top = canvas.offsetTop + f;
  return `matrix(${ratio * a},0,0,${ratio * a},${ratio * left + x - canvas.offsetLeft},${ratio * top + y - canvas.offsetTop})`;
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

// A browser draws a layer anew by itself once it is shown at less than a quarter
// of its size: halfway a pixel, so touching works part, and work by work, so
// some are missing for a moment. The scape is drawn again before that.
const SMALLEST = .3;

// Drawn ahead of a camera that zooms in, so it redraws once per doubling.
const ZOOM_HEADROOM = 2;
function drawingAhead(camera, size, target, closest) {
  if (target && target.scale >= camera.scale && target.scale <= camera.scale * ZOOM_HEADROOM) return target;
  return zoomSpaceCamera(camera.scale, camera.offset, camera.scale * ZOOM_HEADROOM, middleOf(size), { min: 0, max: camera.scale < closest ? closest : Infinity });
}

// The farther the thumb moves from where it landed, the faster the camera
// glides, up to a top speed at JOYSTICK_REACH. Small moves stay gentle.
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

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = ({ width, height }) => ({ x: width / 2, y: height / 2 });
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// A presentation has no editor store. Camera memory belongs to the surrounding
// collection session, keyed by composition, and never enters authored content.
// `whole`: a single work instead of a scape. It opens whole on a phone too, and
// never leaves the screen, however far it is dragged.
export default function useCanvasViewport({ hostRef, area, items, destinations, memory, whole = false, onCamera }) {
  // The camera as last come to rest, and the one the scape is drawn at.
  const [{ camera, drawing }, setDrawn] = useState({ camera: null, drawing: null });
  const [cameraPointId, setCameraPointId] = useState(memory.current?.cameraPointId ?? null);
  const live = useRef(null), settled = useRef(null), rendered = useRef(null), size = useRef(null), motion = useRef(null), settleTimer = useRef(0);
  const glide = useRef(null), slide = useRef(null), measuring = useRef(false), cancelPanRef = useRef(() => {});
  const fitTarget = useRef(memory.current ? memory.current.fitTarget : galleryHome);
  // How far the work stepped aside for its information, and the camera the
  // visitor last chose, which every new window size starts from.
  const aside = useRef(memory.current?.aside || { x: 0, y: 0 }), chosen = useRef(null);
  const latest = useRef(null); latest.current = { area, items, destinations, whole, onCamera };

  const closest = useCallback(() => closestScale(latest.current.area, size.current), []);
  const align = useCallback(camera => onScreenPixels(camera, latest.current.area, hostRef.current), [hostRef]);
  const layer = useCallback(() => hostRef.current?.querySelector(':scope > .composition-overview-preview > .composition-overview-canvas'), [hostRef]);
  const resting = useRef(null);
  const remember = useCallback(next => {
    memory.current = { camera: next, size: size.current, aside: aside.current, fitTarget: fitTarget.current,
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
    // A viewer that closes under a pressed mouse ends that drag when it is gone.
    if (!hostRef.current || !live.current || live.current === settled.current) return;
    const landed = rendered.current === live.current, node = layer();
    live.current = settled.current = align(live.current);
    draw(live.current, true);
    if (!landed || !node) return;
    // Drawn while still moving, the browser keeps the size it had then, slightly
    // soft. Without its own layer for a moment it draws the scape anew.
    node.style.willChange = 'auto';
    requestAnimationFrame(() => requestAnimationFrame(() => { node.style.willChange = ''; }));
  }, [hostRef, layer, draw, align]);
  // Show a camera immediately by moving what is already drawn. A camera on its
  // way somewhere names its target, so the last drawing on the way is the final one.
  const fills = useCallback(() => !latest.current.whole && matchMedia(UPRIGHT_PHONE).matches, []);
  const show = useCallback((wanted, { rest = false, target } = {}) => {
    if (!wanted) return;
    chosen.current = null;
    const next = latest.current.whole && !target
      ? keptAroundHome(wanted, latest.current.area, size.current, aside.current, rest ? wanted : live.current || wanted) : wanted;
    live.current = next; remember(next);
    latest.current.onCamera?.(next);
    if (!rendered.current) { settle(); return; }
    const drawn = rendered.current;
    if (!rest && drawn !== target) {
      if (next.scale > drawn.scale * 1.001) draw(drawingAhead(next, size.current, target, closest()), false);
      else if (target && target.scale < drawn.scale && next.scale <= target.scale * LANDING) draw(target, false);
      else if (next.scale < drawn.scale * SMALLEST) draw(next, false);
    }
    const node = layer();
    if (node) {
      if (resting.current === null) resting.current = node.style.transform;
      node.style.transform = motionTransform(rendered.current, next, node, resting.current);
    }
    clearTimeout(settleTimer.current);
    if (rest) settle();
    else settleTimer.current = setTimeout(settle, SETTLE_DELAY);
  }, [layer, remember, settle, draw, closest]);
  const commit = useCallback(next => show(next, { rest: true }), [show]);

  const stop = useCallback(() => { if (motion.current !== null) cancelAnimationFrame(motion.current); motion.current = null; glide.current?.stop(); slide.current?.stop(); }, []);
  const fit = useCallback(region => regionCamera(region, size.current, latest.current.area), []);
  // Shows a region beside the information instead of beneath it.
  const besideInformation = useCallback((camera, region) => {
    aside.current = stepAside(camera, region, size.current, coveredByInformation(hostRef.current));
    return { ...camera, offset: { x: camera.offset.x + aside.current.x, y: camera.offset.y + aside.current.y } };
  }, [hostRef]);
  const minimumScale = useCallback(() => Math.min(.05, fit(latest.current.area).scale / 4), [fit]);
  // Answers with the time it takes: the distance decides, and `atLeast` can only
  // make it calmer.
  const travel = useCallback((to, atLeast = 0) => {
    stop();
    if (!to) return 0;
    const next = align(to);
    if (!live.current || matchMedia('(prefers-reduced-motion: reduce)').matches) { commit(next); return 0; }
    const flight = spaceFlight(live.current, next, size.current), duration = Math.max(atLeast, flight.duration);
    let elapsed = 0, previous;
    const tick = time => {
      // While a large work is being redrawn the camera waits, instead of jumping on.
      elapsed += Math.min(LONGEST_FRAME, time - (previous ?? time)); previous = time;
      const progress = Math.min(1, elapsed / duration);
      const done = progress >= 1;
      // A long move eases in and out; a short one only out.
      const eased = duration > 600 ? (1 - Math.cos(Math.PI * progress)) / 2 : 1 - (1 - progress) ** 3;
      show(done ? next : flight.at(eased), { rest: done, target: next });
      motion.current = done ? null : requestAnimationFrame(tick);
    };
    motion.current = requestAnimationFrame(tick);
    return duration;
  }, [commit, show, stop, align]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    const measure = () => {
      const next = { width: host.clientWidth, height: host.clientHeight };
      if (!next.width || !next.height || next.width === size.current?.width && next.height === size.current?.height) return;
      stop();
      const previous = size.current || memory.current?.size; size.current = next;
      if (fitTarget.current === galleryHome) {
        commit(besideInformation(homeCamera(latest.current.area, next, fills(), latest.current.items), latest.current.area));
        return;
      }
      const region = fitTarget.current === 'all' ? latest.current.area : latest.current.destinations.find(item => item.id === fitTarget.current)?.view;
      const saved = live.current || memory.current?.camera;
      const first = chosen.current || saved && previous && { camera: saved, size: previous };
      commit(region ? besideInformation(fit(region), region) : first ? scaleWithScreen(first.camera, latest.current.area, first.size, next) : fit(latest.current.area));
      chosen.current = first;
    };
    measuring.current = true;
    try { measure(); } finally { measuring.current = false; }
    const observer = new ResizeObserver(measure); observer.observe(host);
    return () => { observer.disconnect(); stop(); clearTimeout(settleTimer.current); };
  }, [hostRef, memory, fit, fills, commit, stop, besideInformation]);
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
    if (!host) return undefined;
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
      if (touches.size === 1) steer = { id: event.pointerId, origin: local(event), point: local(event), active: false };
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
        pinch.middle, { min: minimumScale(), max: closest() });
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
  }, [hostRef, stop, release, show, free, settle, minimumScale, closest]);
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
  // It keeps the press to itself, so whoever must know of it sets `onGrab`.
  const onGrab = useRef(null);
  const grab = () => {
    stop();
    onGrab.current?.();
  };
  const { active: panActive, cancel: cancelPan, releaseAbandonedGesture } = useSpacePan(hostRef, false,
    { getOffset, update: updateOffset, onBegin: grab, onEnd: coast, hand: true, touch: false, surface: '.composition-overview-canvas' });
  cancelPanRef.current = cancelPan;
  const ready = useCallback(() => {
    if (!live.current || !size.current) return false;
    releaseAbandonedGesture();
    return !panActive.current;
  }, [panActive, releaseAbandonedGesture]);
  const zoomAt = useCallback((factor, anchor) => {
    const { scale, offset } = live.current;
    free(zoomSpaceCamera(scale, offset, scale * factor, anchor, { min: Math.min(scale, minimumScale()), max: Math.max(scale, closest()) }));
  }, [free, minimumScale, closest]);
  useEffect(() => {
    glide.current = createZoomGlide(zoomAt);
    slide.current = createPanGlide(({ x }) => free({ ...live.current, offset: { ...live.current.offset, x: live.current.offset.x + x } }));
    return () => { glide.current.stop(); slide.current.stop(); };
  }, [zoomAt, free]);
  // A step of a wheel, button or key, which the picture follows smoothly.
  const zoom = useCallback((factor, anchor = size.current && middleOf(size.current), ease) => {
    if (!ready()) return;
    if (motion.current !== null) stop();
    const { scale } = live.current;
    glide.current.push(factor, anchor, { min: minimumScale() / scale, max: closest() / scale }, ease);
  }, [ready, stop, minimumScale, closest]);
  const choose = useCallback((id, duration) => {
    const region = id ? latest.current.destinations.find(item => item.id === id)?.view : latest.current.area;
    if (!region) return 0;
    cancelPan();
    // The whole work is where it opened, but never the cut-off view of a phone.
    fitTarget.current = id || (fills() ? 'all' : galleryHome); setCameraPointId(id);
    return travel(besideInformation(fitTarget.current === galleryHome ? homeCamera(region, size.current) : fit(region), region), duration);
  }, [fit, fills, travel, cancelPan, besideInformation]);
  // The information came or went: only a work that still hangs where it opened
  // steps aside or back. One the visitor moved stays exactly where it is.
  const informationMoved = useCallback(() => {
    if (!live.current || fitTarget.current !== galleryHome) return;
    const { area } = latest.current, before = aside.current;
    const next = besideInformation(homeCamera(area, size.current, fills(), latest.current.items), area);
    if (before.x === aside.current.x && before.y === aside.current.y) return;
    measuring.current = true;
    try { travel(next, 260); } finally { measuring.current = false; }
  }, [besideInformation, fills, travel]);
  // Between the whole work and a closer look at one point.
  const toggle = useCallback(point => {
    if (!ready()) return;
    const { scale, offset } = live.current, home = homeCamera(latest.current.area, size.current).scale;
    if (scale > home * 1.01) { choose(null); return; }
    release();
    travel(zoomSpaceCamera(scale, offset, Math.min(closest(), home * CLOSER), point, { min: 0, max: Infinity }), 220);
  }, [ready, choose, release, travel, closest]);
  useEffect(() => {
    const host = hostRef.current;
    const wheel = event => {
      if (!live.current || host.closest('[inert]')) return;
      event.preventDefault();
      if (!ready()) return;
      const { sideways, factor, ease } = wheelInput(event);
      if (sideways) {
        if (motion.current !== null) stop();
        slide.current.push({ x: -sideways, y: 0 }, ease);
      } else if (factor !== 1) {
        const rect = host.getBoundingClientRect();
        zoom(factor, { x: event.clientX - rect.left, y: event.clientY - rect.top }, ease);
      }
    };
    host.addEventListener('wheel', wheel, { passive: false });
    return () => host.removeEventListener('wheel', wheel);
  }, [hostRef, zoom, stop, ready]);
  const onKeyDown = event => {
    if (event.target !== hostRef.current || !live.current || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Home' || event.key === '0') { event.preventDefault(); choose(null); }
    else if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); zoom(event.key === '-' ? .8 : 1.25); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); stop(); const { offset } = live.current, amount = event.shiftKey ? 120 : 40;
      free({ ...live.current, offset: { x: offset.x + (event.key === 'ArrowLeft' ? amount : event.key === 'ArrowRight' ? -amount : 0),
        y: offset.y + (event.key === 'ArrowUp' ? amount : event.key === 'ArrowDown' ? -amount : 0) } });
    }
  };
  return { camera, drawing, cameraPointId, fitted: fitTarget.current === 'all' || fitTarget.current === galleryHome && !fills(), choose, zoom, toggle, onKeyDown, informationMoved, onGrab };
}
