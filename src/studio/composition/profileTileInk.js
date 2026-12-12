import { relativeLuminance } from '../../ui/colorContrast.js';

export const DARK_INK = '#1b1b1a';
export const LIGHT_INK = '#ecebe6';

const channels = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));

// The colour a cell shows: its fill over the page colour.
export function cellGround(shape, page) {
  const ground = channels(page || '#171717');
  const opacity = shape?.color ? shape.opacity ?? 1 : 0;
  const fill = shape?.color ? channels(shape.color) : ground;
  return ground.map((value, index) => Math.round(value + (fill[index] - value) * opacity));
}

// The profile tile and captions write on whatever their cell shows.
// Light ground gets dark ink, dark ground light ink.
export function profileTileInk(shape, page) {
  return relativeLuminance(cellGround(shape, page)) > 0.3 ? DARK_INK : LIGHT_INK;
}
