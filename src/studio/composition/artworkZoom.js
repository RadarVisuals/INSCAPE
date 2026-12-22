import { zoomSpaceCamera } from '../../canvas/spaceViewScale.js';

// How far a visitor has stepped into a still work. `scale` 1 is the whole work
// on its stage; `x` and `y` move its middle, in parts of the stage, so a
// resized window keeps showing the same part.
export const WHOLE_WORK = Object.freeze({ scale: 1, x: 0, y: 0 });
const CLOSEST = 4, CLOSER = 2.5;

// Every work can be inspected closely, and a large file down to its own pixels.
export const closestScale = (stage, naturalWidth = 0) => Math.max(CLOSEST, naturalWidth / stage.width);

// The work covers the screen wherever it is larger, and is centred where it is not.
function kept(view, stage, screen) {
  const axis = (value, size, room) => {
    const spare = Math.max(0, (size * view.scale - room) / 2) / size;
    return Math.min(spare, Math.max(-spare, value));
  };
  return { scale: view.scale, x: axis(view.x, stage.width, screen.width), y: axis(view.y, stage.height, screen.height) };
}

export function panWork(view, stage, screen, move) {
  return kept({ ...view, x: view.x + move.x / stage.width, y: view.y + move.y / stage.height }, stage, screen);
}

// Zooms around a point of the screen, its middle if none is given.
export function zoomWork(view, stage, screen, factor, closest, point = { x: screen.width / 2, y: screen.height / 2 }) {
  const { scale, offset } = zoomSpaceCamera(view.scale, { x: view.x * stage.width, y: view.y * stage.height }, view.scale * factor,
    { x: point.x - screen.width / 2, y: point.y - screen.height / 2 }, { min: 1, max: closest });
  return kept({ scale, x: offset.x / stage.width, y: offset.y / stage.height }, stage, screen);
}

// Between the whole work and a closer look at one point.
export const toggleWork = (view, stage, screen, closest, point) => view.scale > 1.01
  ? WHOLE_WORK : zoomWork(view, stage, screen, CLOSER, closest, point);

// Where the work stands on the screen.
export function workPlace(view, stage, screen) {
  const { scale, x, y } = kept(view, stage, screen), width = stage.width * scale, height = stage.height * scale;
  return { left: (screen.width - width) / 2 + x * stage.width, top: (screen.height - height) / 2 + y * stage.height, width, height };
}
