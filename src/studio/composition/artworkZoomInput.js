import { pressTravelled } from './artworkEntryStage.js';

const KEY_STEP = 1.25, KEY_PAN = 80, DOUBLE_TAP_MS = 320, DOUBLE_TAP_SLOP = 24;
const ARROWS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Mouse, touch, wheel and keys on an entered still work, which fills `layer`.
// `eased` marks a step that should glide. Only a still press beside the work
// closes it: never a drag or a pinch, wherever that ends.
export function listenToArtworkZoom(layer, { pan, zoom, toggle, whole, close }, events = window) {
  const pointers = new Map();
  let press = null, tap = null;
  const at = event => ({ x: event.clientX, y: event.clientY });
  const down = event => {
    if (event.button !== 0 || event.target.closest?.('button')) return;
    if (!pointers.size) press = { start: at(event), beside: event.target === layer, moved: false };
    else press.moved = true;
    pointers.set(event.pointerId, at(event));
    layer.setPointerCapture(event.pointerId);
  };
  const move = event => {
    const from = pointers.get(event.pointerId);
    if (!from) return;
    const to = at(event), fingers = [...pointers.keys()].slice(0, 2);
    if (fingers.length === 1) {
      press.moved ||= pressTravelled(press.start, to);
      if (!press.moved) return;
      pan({ x: to.x - from.x, y: to.y - from.y });
    } else if (fingers.includes(event.pointerId)) {
      const other = pointers.get(fingers.find(id => id !== event.pointerId)), was = middle(from, other), now = middle(to, other);
      pan({ x: now.x - was.x, y: now.y - was.y });
      if (distance(from, other) > 1) zoom(distance(to, other) / distance(from, other), now);
    }
    pointers.set(event.pointerId, to);
  };
  const up = event => {
    if (!pointers.delete(event.pointerId) || pointers.size) return;
    if (press.moved || event.type === 'pointercancel') { tap = null; return; }
    if (press.beside) { close(); return; }
    const point = at(event);
    if (tap && event.timeStamp - tap.time < DOUBLE_TAP_MS && distance(tap.point, point) < DOUBLE_TAP_SLOP) {
      tap = null;
      toggle(point);
    } else tap = { time: event.timeStamp, point };
  };
  const wheel = event => {
    // A pinch on a trackpad arrives as a wheel with Ctrl, in small steps.
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
    const notch = Math.abs(delta) >= 40;
    if (delta) zoom(Math.exp(-delta / (event.ctrlKey && !notch ? 100 : 400)), at(event), notch);
  };
  const key = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ARROWS[event.key];
    if (arrow) pan({ x: arrow[0] * KEY_PAN, y: arrow[1] * KEY_PAN }, true);
    else if (event.key === '+' || event.key === '=') zoom(KEY_STEP, undefined, true);
    else if (event.key === '-') zoom(1 / KEY_STEP, undefined, true);
    else if (event.key === '0' || event.key === 'Home') whole();
    else return;
    event.preventDefault();
  };
  const listeners = [[layer, 'pointerdown', down], [layer, 'pointermove', move], [layer, 'pointerup', up],
    [layer, 'pointercancel', up], [layer, 'wheel', wheel], [events, 'keydown', key]];
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener, type === 'wheel' ? { passive: true } : undefined);
  return () => { for (const [target, type, listener] of listeners) target.removeEventListener(type, listener); };
}
