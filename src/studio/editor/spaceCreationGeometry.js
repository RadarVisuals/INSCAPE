import { clampSpacePosition, unprojectSpacePosition, SPACE_BOUNDS } from './spaceGeometry.js';

// Gesture endpoints share one camera snapshot; temporary view geometry never
// becomes authored position or size without removing that projection first.
export function spaceCreationPlacement(start, end, camera, rectangle = false, bounds = SPACE_BOUNDS) {
  const first = unprojectSpacePosition({ left: start.x, top: start.y }, camera.scale, camera.offset);
  const last = unprojectSpacePosition({ left: end.x, top: end.y }, camera.scale, camera.offset);
  const dragged = Math.hypot(end.x - start.x, end.y - start.y) >= 5;
  if (!rectangle) return dragged ? null : { position: first };
  const size = dragged ? {
    width: Math.max(8, Math.min(3984, bounds.right - bounds.left, Math.abs(last.left - first.left))),
    height: Math.max(8, Math.min(3984, bounds.bottom - bounds.top, Math.abs(last.top - first.top))),
  } : { width: Math.min(288, bounds.right - bounds.left), height: Math.min(288, bounds.bottom - bounds.top) };
  const position = dragged ? { left: Math.min(first.left, last.left), top: Math.min(first.top, last.top) } : first;
  return { position: clampSpacePosition(position, size, bounds), size };
}

export function sameCreationCamera(first, next) {
  return first.scale === next.scale && first.offset.x === next.offset.x && first.offset.y === next.offset.y;
}
