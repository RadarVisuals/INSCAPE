import { wheelInput } from '../../canvas/wheelInput.js';
import { createZoomGlide } from '../../canvas/zoomGlide.js';

const NUDGE = 20; // Screen pixels per arrow key.
export const FRAME_ZOOM_STEP = 1.25;
// The picture moves the way the arrow points, as it does under the pointer.
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// Input for choosing which part of a work shows in its frame. Everything that
// ends it keeps the result: Escape, Enter, a press or focus elsewhere, a
// shortcut such as Undo, and leaving the page. Moves and points are parts of
// the frame's size, so they hold at any zoom of the canvas.
export function listenToFrame(host, latest, events = window, createGlide = createZoomGlide) {
  const glide = createGlide((factor, point) => {
    const { value, zoom, onChange } = latest();
    onChange(zoom(value, factor, point));
  });
  // Before the editor's own wheel and keys.
  const wheel = event => {
    if (event.target !== host) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const box = host.getBoundingClientRect(), { factor, ease } = wheelInput(event);
    if (factor !== 1) glide.push(factor, { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }, undefined, ease);
  };
  const key = event => {
    const { value, pan, zoom, onChange, onFinish } = latest();
    if (event.ctrlKey || event.metaKey) { onFinish(); return; }
    if (event.key !== 'Escape' && (event.target !== host || event.key === 'Tab')) return;
    event.stopImmediatePropagation();
    const arrow = ARROWS[event.key], factor = { '+': FRAME_ZOOM_STEP, '=': FRAME_ZOOM_STEP, '-': 1 / FRAME_ZOOM_STEP }[event.key];
    if (event.key === 'Escape' || event.key === 'Enter') onFinish();
    else if (arrow) {
      const box = host.getBoundingClientRect();
      onChange(pan(value, { x: arrow[0] * NUDGE / box.width, y: arrow[1] * NUDGE / box.height }));
    } else if (factor) onChange(zoom(value, factor));
    else return;
    event.preventDefault();
  };
  const away = event => {
    // A drag takes over from where the picture is.
    if (event.type === 'pointerdown') glide.stop();
    if (!event.target?.closest?.('[data-frame-mode]')) latest().onFinish();
    // Focus on a work selects it; a cell stays selected while its image is framed.
    else if (event.type === 'focusin') event.stopPropagation();
  };
  const leave = () => latest().onFinish();
  const listeners = [['wheel', wheel, { passive: false, capture: true }], ['keydown', key, true],
    ['pointerdown', away, true], ['focusin', away, true], ['pagehide', leave, true]];
  for (const [type, listener, options] of listeners) events.addEventListener(type, listener, options);
  return () => {
    glide.stop();
    for (const [type, listener] of listeners) events.removeEventListener(type, listener, true);
  };
}
