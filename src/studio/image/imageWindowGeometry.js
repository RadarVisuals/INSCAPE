import { IMAGE_SIZE_LIMITS } from './imageModule.js';
export { spacePaintGeometry as imagePaintGeometry } from '../../canvas/spacePaintGeometry.js';
import { proportionalCornerResize } from '../../canvas/spaceViewScale.js';
import { SPACE_BOUNDS, clampSpacePosition } from '../editor/spaceGeometry.js';

// Exact projection: interaction never reads rounded paint geometry back into
// the saved Space position. Shared world edges stay shared at every zoom.
export function imageWindowGeometry(position, size, camera, offset) {
  return {
    left: position.left * camera.scale + camera.x + offset.x,
    top: position.top * camera.scale + camera.y + offset.y,
    width: size.width * camera.scale,
    height: size.height * camera.scale,
  };
}

export function imageWindowPosition(rectangle, camera, offset) {
  return { left: (rectangle.left - camera.x - offset.x) / camera.scale,
    top: (rectangle.top - camera.y - offset.y) / camera.scale };
}

// Resize authored dimensions around the opposite edge. Delta and snap values
// are exact Space coordinates; only the camera projects them onto the screen.
export function resizeImageGeometry(position, size, edge, delta, snap, bounds = SPACE_BOUNDS, limits = IMAGE_SIZE_LIMITS, proportional = false) {
  if (proportional && edge.length === 2) return resizeImageCorner(position, size, edge, delta, snap, bounds, limits);
  const next = { position: { ...position }, size: { width: size.width, height: size.height } };
  // A free corner owns two independent edges. A horizontal drag must not change
  // height, and a vertical drag must not change width, even with snapping on.
  for (const [axis, key, start, end, before, after] of [
    ['x', 'width', 'left', 'right', 'w', 'e'], ['y', 'height', 'top', 'bottom', 'n', 's'],
  ]) {
    const reverse = edge.includes(before);
    if (!reverse && !edge.includes(after)) continue;
    if (!delta[axis]) continue;
    const anchor = position[start] + (reverse ? size[key] : 0);
    const moving = position[start] + (reverse ? 0 : size[key]) + delta[axis];
    const snapped = snap?.(axis, reverse ? start : end, moving) ?? moving;
    const requested = reverse ? anchor - snapped : snapped - anchor;
    const available = reverse ? anchor - bounds[start] : bounds[end] - anchor;
    const minimum = axis === 'x' ? limits.minimumWidth : limits.minimumHeight;
    const maximum = axis === 'x' ? limits.maximumWidth : limits.maximumHeight;
    next.size[key] = Math.max(minimum, Math.min(maximum, Math.floor(available + 1e-7), Math.round(requested)));
    next.position[start] = reverse ? anchor - next.size[key] : anchor;
  }
  if (edge.includes('w')) next.position.left = position.left + size.width - next.size.width;
  if (edge.includes('n')) next.position.top = position.top + size.height - next.size.height;
  next.position = clampSpacePosition(next.position, next.size, bounds);
  return next;
}

// A corner keeps the picture's proportions. Its two edges share one factor: the
// nearest edge that snaps decides it, and the other follows.
function resizeImageCorner(position, size, edge, delta, snap, bounds, limits) {
  const west = edge.includes('w'), north = edge.includes('n');
  const anchor = { x: position.left + (west ? size.width : 0), y: position.top + (north ? size.height : 0) };
  const vector = { x: west ? -size.width : size.width, y: north ? -size.height : size.height };
  const wanted = proportionalCornerResize(vector, delta).factor;
  const snaps = [['x', west ? 'left' : 'right'], ['y', north ? 'top' : 'bottom']].flatMap(([axis, side]) => {
    const value = snap?.(axis, side, anchor[axis] + vector[axis] * wanted);
    return value === null || value === undefined ? [] : [(value - anchor[axis]) / vector[axis]];
  }).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
  const largest = Math.min(limits.maximumWidth / size.width, limits.maximumHeight / size.height,
    (west ? anchor.x - bounds.left : bounds.right - anchor.x) / size.width,
    (north ? anchor.y - bounds.top : bounds.bottom - anchor.y) / size.height);
  const smallest = Math.min(largest, Math.max(limits.minimumWidth / size.width, limits.minimumHeight / size.height));
  const factor = Math.max(smallest, Math.min(largest, snaps[0] ?? wanted));
  const width = Math.round(size.width * factor), height = Math.round(size.height * factor);
  return { position: { left: west ? anchor.x - width : anchor.x, top: north ? anchor.y - height : anchor.y }, size: { width, height } };
}
