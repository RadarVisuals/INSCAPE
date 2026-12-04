// Authored work area, independent from the camera and module geometry.
export const CANVAS_WIDTH = 2000;
export const CANVAS_HEIGHT = 4000;
export const DEFAULT_CANVAS_AREA = Object.freeze({ left: 0, top: 0, width: CANVAS_WIDTH, height: CANVAS_HEIGHT });
// Sizes offered when a new scape starts. Landscape is the default.
export const CANVAS_START_SIZES = Object.freeze({
  landscape: Object.freeze({ width: 1920, height: 1080 }),
  portrait: Object.freeze({ width: 1080, height: 1920 }),
  square: Object.freeze({ width: 1600, height: 1600 }),
});
export const MIN_CANVAS_SIZE = 1;
export const MAX_CANVAS_SIZE = 16384;
// Finite editing space, independent of the visible canvas. Crossing a canvas
// edge crops the presentation; it must not push authored objects back inside.
export const SPACE_EDITING_BOUNDS = Object.freeze({
  left: -MAX_CANVAS_SIZE, top: -MAX_CANVAS_SIZE,
  right: MAX_CANVAS_SIZE, bottom: MAX_CANVAS_SIZE,
});
export function validCanvasArea(area) {
  if (!area || typeof area !== 'object' || Array.isArray(area)
    || Object.keys(area).some(key => !['left', 'top', 'width', 'height'].includes(key))) return false;
  if (!['width', 'height'].every(key => Number.isInteger(area[key]) && area[key] >= MIN_CANVAS_SIZE && area[key] <= MAX_CANVAS_SIZE)) return false;
  return [['left', 'width'], ['top', 'height']].every(([axis, size]) => {
    const start = Object.hasOwn(area, axis) ? area[axis] : 0;
    return Number.isInteger(start) && start >= -MAX_CANVAS_SIZE && start + area[size] <= MAX_CANVAS_SIZE;
  });
}
// Origin is optional and defaults to zero; content stays in world coordinates.
export const canvasArea = presentation => presentation?.area
  ? { left: 0, top: 0, ...presentation.area } : DEFAULT_CANVAS_AREA;
export const canvasAreaBounds = (area = DEFAULT_CANVAS_AREA) => {
  const { left, top, width, height } = canvasArea({ area });
  const insetX = Math.min(8, width / 2), insetY = Math.min(8, height / 2);
  return { left: left + insetX, top: top + insetY, right: left + width - insetX, bottom: top + height - insetY };
};
export const SPACE_BOUNDS = Object.freeze(canvasAreaBounds());
export function resizeCanvasArea(area, edge, delta) {
  const original = canvasArea({ area });
  const axis = (start, size, movement, leading, trailing) => {
    const end = start + size, clamp = (value, low, high) => Math.max(low, Math.min(high, Math.round(value)));
    if (leading) {
      const next = clamp(start + movement, Math.max(-MAX_CANVAS_SIZE, end - MAX_CANVAS_SIZE), end - MIN_CANVAS_SIZE);
      return [next, end - next];
    }
    if (trailing) return [start, clamp(end + movement, start + MIN_CANVAS_SIZE, Math.min(MAX_CANVAS_SIZE, start + MAX_CANVAS_SIZE)) - start];
    return [start, size];
  };
  const [left, width] = axis(original.left, original.width, delta.x, edge.includes('w'), edge.includes('e'));
  const [top, height] = axis(original.top, original.height, delta.y, edge.includes('n'), edge.includes('s'));
  return { left, top, width, height };
}
// Enclose the exact object frames, rounded outward only to whole work pixels.
export function fitCanvasArea(frames) {
  const valid = frames.filter(frame => frame && ['left', 'top', 'width', 'height'].every(key => Number.isFinite(frame[key]))
    && frame.width > 0 && frame.height > 0);
  if (!valid.length) return null;
  const left = Math.floor(Math.min(...valid.map(frame => frame.left))), top = Math.floor(Math.min(...valid.map(frame => frame.top)));
  const width = Math.ceil(Math.max(...valid.map(frame => frame.left + frame.width))) - left;
  const height = Math.ceil(Math.max(...valid.map(frame => frame.top + frame.height))) - top;
  const area = { left, top, width, height };
  if (!validCanvasArea(area)) throw new Error('This content extends beyond the maximum canvas bounds.');
  return area;
}
