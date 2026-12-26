import { librarySourceLabel } from '../../library/librarySourceLabel.js';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import { artworkRecords } from '../saving/domain/artworkLayers.js';

const TILE_NAMES = { profile: 'Your card', picture: 'Profile picture', elsewhere: 'Elsewhere' };

// The lowest number no cell has yet, so that no two new cells share a name.
export function newCellName(shapes) {
  const taken = new Set(shapes.map(shape => shape.name));
  let number = 1;
  while (taken.has(`Cell ${number}`)) number++;
  return `Cell ${number}`;
}

const isNumbered = name => /^Cell \d+$/u.test(name);

function contentName(draft, cell, names, scapes) {
  const scape = cellScape(draft, cell);
  if (scape) return scapes.find(item => item.id === scape.source.compositionId)?.name;
  if (cell.tile) return TILE_NAMES[cell.tile];
  if (cell.details) return 'Work details';
  const [first, ...rest] = cell.members.map(id => names.get(id)).filter(Boolean);
  return first && (rest.length ? `${first} +${rest.length}` : first);
}

// The title a work got when it was placed; nothing is loaded for it.
const workName = image => image.artwork && librarySourceLabel(image.artwork.asset);

// The layers under the name the maker knows them by. A work goes by its title,
// and a cell that only has a number by what it shows; a name of their own stays.
export function namedRecords(draft, scapes = []) {
  const records = artworkRecords(draft).map(item => item.key === 'imageModules' && item.name === 'Image'
    ? { ...item, name: workName(item.record) || item.name } : item);
  const names = new Map(records.map(item => [item.id, item.name]));
  const cells = new Map((draft?.cells || []).map(cell => [cell.id, cell]));
  return records.map(item => cells.has(item.id) && isNumbered(item.name)
    ? { ...item, name: contentName(draft, cells.get(item.id), names, scapes) || item.name } : item);
}
