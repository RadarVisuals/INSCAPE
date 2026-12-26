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

// What goes when these layers are deleted, for the question the maker answers.
// A cell takes everything in it along, so the question says that too.
export function deletionName(ids, cells, names) {
  const chosen = cells.filter(cell => ids.includes(cell.id));
  const inside = [...new Set(chosen.flatMap(cell => cell.members))];
  const [name, its] = ids.length > 1 ? [`${ids.length} ${chosen.length === ids.length ? 'cells' : 'layers'}`, 'their']
    : [chosen.length ? `cell “${names.get(ids[0])}”` : names.get(ids[0]) || 'this layer', 'its'];
  if (ids.length === 1 && chosen[0]?.scapeWork) return `folder “${names.get(ids[0])}” from the page (its works stay in your Library)`;
  if (ids.length === 1 && chosen[0]?.content) return `tile “${names.get(ids[0])}” (its scape stays)`;
  if (!inside.length) return name;
  return `${name} and ${inside.every(id => id.startsWith('image:')) ? `${its} ${inside.length === 1 ? 'work' : `${inside.length} works`}` : 'everything inside'}`;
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
