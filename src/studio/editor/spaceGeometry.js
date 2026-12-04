// Placement coordinates retain their existing origin and storage meaning.
// The authored area guides placement and grid painting, never camera movement.
import { SPACE_BOUNDS } from '../saving/domain/canvasArea.js';
export { SPACE_BOUNDS, CANVAS_WIDTH, CANVAS_HEIGHT } from '../saving/domain/canvasArea.js';

export function clampSpacePosition(position, size, bounds = SPACE_BOUNDS) {
  return {
    left: Math.max(bounds.left, Math.min(bounds.right - size.width, position.left)),
    top: Math.max(bounds.top, Math.min(bounds.bottom - size.height, position.top)),
  };
}

export function projectSpaceBounds(scale = 1, offset = { x: 0, y: 0 }, bounds = SPACE_BOUNDS) {
  return { left: bounds.left * scale + offset.x, top: bounds.top * scale + offset.y,
    right: bounds.right * scale + offset.x, bottom: bounds.bottom * scale + offset.y };
}

// Screen input becomes authored position only after removing the temporary
// camera. Use exact coordinates; paint rounding must not enter saved layouts.
export function unprojectSpacePosition(position, scale = 1, offset = { x: 0, y: 0 }) {
  return { left: (position.left - offset.x) / scale, top: (position.top - offset.y) / scale };
}

export function unprojectSpaceFrame({ scale, offset }, { left = 0, top = 0, width, height }) {
  return { ...unprojectSpacePosition({ left, top }, scale, offset), width: width / scale, height: height / scale };
}
