import { relativeLuminance } from '../../ui/colorContrast.js';

export const DARK_INK = '#1b1b1a';
export const LIGHT_INK = '#ecebe6';

const channels = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));

// The profile tile writes on whatever its cell shows: the cell fill over the
// page colour. Light ground gets dark ink, dark ground light ink.
export function profileTileInk(shape, page) {
  const ground = channels(page || '#171717'), opacity = shape?.color ? shape.opacity ?? 1 : 0;
  const fill = shape?.color ? channels(shape.color) : ground;
  const seen = ground.map((value, index) => value + (fill[index] - value) * opacity);
  return relativeLuminance(seen) > 0.3 ? DARK_INK : LIGHT_INK;
}
