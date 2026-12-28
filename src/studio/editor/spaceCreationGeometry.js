import { clampSpacePosition, unprojectSpacePosition, SPACE_BOUNDS } from './spaceGeometry.js';

const SMALLEST = 8, LARGEST = 3984;
// What was drawn past the edge of the canvas falls off; the rest stays where it was
// drawn. A drawing wholly beside the canvas keeps its size and moves onto it.
function drawnAlong(from, to, low, high) {
  const start = Math.min(from, to), end = Math.max(from, to);
  const inside = Math.min(end, high) - Math.max(start, low);
  const size = inside >= SMALLEST ? inside : Math.min(end - start, high - low);
  return { start: inside >= SMALLEST ? Math.max(start, low) : start, size: Math.max(SMALLEST, Math.min(LARGEST, size)) };
}

// Gesture endpoints share one camera snapshot; temporary view geometry never
// becomes authored position or size without removing that projection first.
export function spaceCreationPlacement(start, end, camera, rectangle = false, bounds = SPACE_BOUNDS) {
  const first = unprojectSpacePosition({ left: start.x, top: start.y }, camera.scale, camera.offset);
  const last = unprojectSpacePosition({ left: end.x, top: end.y }, camera.scale, camera.offset);
  const dragged = Math.hypot(end.x - start.x, end.y - start.y) >= 5;
  if (!dragged && !rectangle) return { position: first };
  if (!dragged) {
    const size = { width: Math.min(288, bounds.right - bounds.left), height: Math.min(288, bounds.bottom - bounds.top) };
    return { position: clampSpacePosition(first, size, bounds), size };
  }
  const across = drawnAlong(first.left, last.left, bounds.left, bounds.right);
  const down = drawnAlong(first.top, last.top, bounds.top, bounds.bottom);
  const size = { width: across.size, height: down.size };
  const position = { left: across.start, top: down.start };
  return { position: clampSpacePosition(position, size, bounds), size };
}

export function sameCreationCamera(first, next) {
  return first.scale === next.scale && first.offset.x === next.offset.x && first.offset.y === next.offset.y;
}
