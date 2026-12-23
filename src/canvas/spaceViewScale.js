import { spacePaintStyle } from './spacePaintGeometry.js';
export const SPACE_VIEW_SCALES = [.25, .33, .5, .67, .75, .8, .9, 1];

export const SPACE_ZOOM = { min: .25, max: 2 };

export function zoomSpaceCamera(scale, offset, nextScale, anchor, limits = SPACE_ZOOM) {
  const next = Math.max(limits.min, Math.min(limits.max, nextScale));
  const ratio = next / scale;
  return { scale: next, offset: { x: anchor.x - (anchor.x - offset.x) * ratio,
    y: anchor.y - (anchor.y - offset.y) * ratio } };
}

export function stepSpaceViewScale(scale, direction) {
  return direction > 0
    ? SPACE_VIEW_SCALES.find(value => value > scale + .001) ?? 1
    : SPACE_VIEW_SCALES.findLast(value => value < scale - .001) ?? .25;
}

// Scale the window and its distance from the Space origin. Saved geometry
// and logical content width stay unchanged; only the painted frame is rounded.
export function spaceViewStyle(scale, left, top, width, height, x = 0, y = 0, offset = { x: 0, y: 0 }, cssPixelSurface = false, subpixelEdges = false) {
  return { ...spacePaintStyle({ left, top, width, height }, { scale, x, y }, offset, undefined, cssPixelSurface, subpixelEdges),
    '--space-content-width': `${width}px` };
}

export const identitySpaceTransform = Object.freeze({ scale: 1, x: 0, y: 0 });
// A corner follows the stronger relative movement, so a horizontal or vertical
// drag can scale the whole frame without having to track its diagonal.
export function proportionalCornerResize(vector, delta) {
  const x = delta.x / vector.x, y = delta.y / vector.y;
  const axis = Math.abs(x) >= Math.abs(y) ? 'x' : 'y';
  return { axis, factor: 1 + (axis === 'x' ? x : y) };
}
export function clampSpaceMove(rect, delta, viewport) {
  const axis = (start, size, change, min, max) => Math.max(min - start, Math.min(Math.max(min, max - size) - start, change));
  return { x: axis(rect.left, rect.width, delta.x, viewport.left, viewport.right),
    y: axis(rect.top, rect.height, delta.y, viewport.top, viewport.bottom) };
}
export function scaleSpaceTransform(transform, factor, anchor) {
  return { scale: transform.scale * factor,
    x: anchor.x + (transform.x - anchor.x) * factor,
    y: anchor.y + (transform.y - anchor.y) * factor };
}
export function scaleSpaceRectangle(rectangle, factor, anchor) {
  return { left: anchor.x + (rectangle.left - anchor.x) * factor,
    top: anchor.y + (rectangle.top - anchor.y) * factor,
    width: rectangle.width * factor, height: rectangle.height * factor };
}
export function spaceSelectionBounds(rectangles) {
  if (!rectangles.length) return null;
  const left = Math.min(...rectangles.map(rect => rect.left)), top = Math.min(...rectangles.map(rect => rect.top));
  return { left, top, width: Math.max(...rectangles.map(rect => rect.left + rect.width)) - left,
    height: Math.max(...rectangles.map(rect => rect.top + rect.height)) - top };
}
