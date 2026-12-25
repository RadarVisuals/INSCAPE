import { isEmptySpace } from './compositionEditorDocument.js';

const isFilled = cell =>
  Boolean(cell.members?.length || cell.details || cell.content || cell.href);

// The tiles the maker can fill: how many hold something, and how many visitors
// would see as a plain block. The profile tile fills itself, and space the
// maker left open on purpose is not a tile.
export function countTiles(content) {
  const shapes = content?.canvas?.shapes || [];
  const tiles = (content?.cells || []).filter(cell => !cell.tile && !isEmptySpace({ shapes }, cell));
  const filled = tiles.filter(isFilled).length;
  return { total: tiles.length, filled, empty: tiles.length - filled };
}
