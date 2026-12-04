// One spacing for the visible Space guides and its placement interactions.
export const SPACE_GRID_STEP = 24;
export const marqueeContains = (area, item) => item.left >= area.left && item.top >= area.top
  && item.left + item.width <= area.left + area.width && item.top + item.height <= area.top + area.height;
export const snapSpaceCoordinate = (value, enabled) => enabled
  ? Math.round(value / SPACE_GRID_STEP) * SPACE_GRID_STEP : value;

export function snapSpacePosition(position, enabled) {
  return { left: snapSpaceCoordinate(position.left, enabled), top: snapSpaceCoordinate(position.top, enabled) };
}
