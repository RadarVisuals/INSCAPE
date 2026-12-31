import { folderIds } from '../../profile/doors.js';
import { cellScape, placedScapes, reachedScapes } from '../../publication/domain/compositionLinks.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { validDoorView } from './doorFraming.js';
import { validScapeColor, validScapeView } from './scapeFraming.js';
import { cellIsFree, projectCompositionEditorDocument } from './compositionEditorDocument.js';

const CELL_HOLDS_SCAPE = 'This cell shows a scape. Choose another cell, or take the scape off first.';

const CARD_FILLS_CELL = 'Your card fills this cell. Choose another cell for this; on the card itself you type its own texts.';
const PROFILE_FILLS_CELL = 'Your profile fills this cell. Choose another cell, or let this one show a work first.';

// A scape fills its whole cell; a work or text dropped there would hide it.
// So does a part of the profile, which would hide the work from the maker.
export function assertCellTakesWorks(value, id) {
  const cell = value.cells.find(item => item.id === id);
  if (cell && cellScape(value, cell)) throw new Error(CELL_HOLDS_SCAPE);
  if (cell?.tile) throw new Error(cell.tile === 'profile' ? CARD_FILLS_CELL : PROFILE_FILLS_CELL);
}

// Shows a whole scape in a cell. It replaces another scape there, never works.
export function setCompositionCellScape(value, id, source) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell) throw new Error('Select an available cell.');
  const current = cellScape(value, cell);
  if (current?.source.compositionId === source.compositionId) return value;
  if (!current && !cellIsFree(cell))
    throw new Error('This cell already shows something. Choose an empty cell, or empty this one first.');
  const link = { id: `link:${crypto.randomUUID()}`, kind: 'source', source, destination: null };
  const { scapeView: _view, scapeColor: _color, scapeWork: _work, ...rest } = cell;
  const cells = value.cells.map(item => item === cell ? { ...rest, content: link.id } : item);
  const used = (value.links || []).filter(item => cells.some(other => other.content === item.id));
  return { ...value, links: [...used, link], cells };
}

// The part of its scape this tile shows; null fits everything on it. On a folder
// it is a part of the work on the tile, and null covers the tile.
export function setCompositionCellScapeView(value, id, view) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell || !cellScape(value, cell)) throw new Error('Place a scape in this cell first.');
  if (view && !(cell.scapeWork ? validDoorView : validScapeView)(view)) throw new Error('This part of the scape cannot be shown.');
  const { scapeView: _previous, ...rest } = cell;
  return { ...value, cells: value.cells.map(item => item === cell ? { ...rest, ...(view && { scapeView: view }) } : item) };
}

// The tile's own colour behind the works of its scape; null shows the scape's own.
export function setCompositionCellScapeColor(value, id, color) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell || !cellScape(value, cell)) throw new Error('Place a scape in this cell first.');
  if (color && !validScapeColor(color)) throw new Error('Choose a valid color.');
  const { scapeColor: _previous, ...rest } = cell;
  return { ...value, cells: value.cells.map(item => item === cell ? { ...rest, ...(color && { scapeColor: color }) } : item) };
}

// The one work a tile shows, which makes it a door to its scape (doors.js); null shows the scape.
// The part that showed belonged to the previous picture.
export function setCompositionCellScapeWork(value, id, work) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell || !cellScape(value, cell)) throw new Error('Place a scape in this cell first.');
  if (cell.scapeWork === work) return value;
  const { scapeWork: _previous, scapeView: _view, ...rest } = cell;
  return { ...value, cells: value.cells.map(item => item === cell ? { ...rest, ...(work && { scapeWork: work }) } : item) };
}

// The scapes a maker can place on the one being edited, those that are only
// published included, each with the reason
// it cannot go there, if any: a scape never shows itself, directly or through
// another. The Profile page is a page, not a scape to place.
export function placeableScapes(store) {
  const current = store.getCompositionId();
  const draft = id => store.readComposition(id)?.draft;
  return otherScapes(store).map(item => {
    const loops = reachedScapes([item.id], draft).includes(current);
    return { ...item, reason: loops ? `“${item.name}” already shows this scape, so it cannot go on it.` : null };
  });
}
// Without the folders of the Profile page, which have their place there.
export function otherScapes(store) {
  const folders = folderIds(store.readComposition(LANDING_ID)?.draft);
  return store.listScapes().filter(item => item.id !== LANDING_ID && item.id !== store.getCompositionId() && !folders.includes(item.id));
}

// A scape as visitors get it: without the works kept private.
export const asVisitorsSeeIt = scape => ({ ...scape, draft: projectCompositionEditorDocument(scape.draft) });

// Every scape shown on this one, directly or through another, to paint them.
export function placedScapeEntries(composition, readComposition) {
  const ids = reachedScapes(placedScapes(composition), id => readComposition(id)?.draft);
  return ids.map(readComposition).filter(Boolean);
}
