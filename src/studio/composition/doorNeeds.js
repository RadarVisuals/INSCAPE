import { canHaveDoor, doorWorks, folderIds } from '../../profile/doors.js';
import { setCompositionCellTile } from './compositionBento.js';
import { addCompositionBentoStrip } from './compositionBentoEdge.js';
import { cellIsFree, compositionModuleWindow, isEmptySpace } from './compositionEditorDocument.js';
import { asVisitorsSeeIt } from './scapeTiles.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';

// What a new folder calls the cell of its card.
export const MENU_CELL = 'Profile card';

// Smaller than this, the pictures of the index on the card are too small to press.
const CARD_ROOM = { width: 240, height: 160 };

// The largest empty cell the profile card fits in. A cell the maker left open
// on purpose stays open, and one that visitors see empty can hold private work.
function cellForCard(draft, visitorsSee) {
  const shown = new Set(visitorsSee.cells.map(cell => cell.id));
  const free = draft.cells.filter(cell => shown.has(cell.id) && cellIsFree(cell) && !isEmptySpace(draft, cell))
    .map(cell => ({ id: cell.id, ...compositionModuleWindow(draft, cell.id) }))
    .filter(cell => cell.width >= CARD_ROOM.width && cell.height >= CARD_ROOM.height);
  return free.reduce((best, cell) => !best || cell.width * cell.height > best.width * best.height ? cell : best, null)?.id || null;
}

// What a scape needs before a door can lead to it. `reason`: why it cannot.
// `card`: whether the profile card is on it ('there'), takes an empty cell
// ('cell'), or needs a new column ('column'), which the maker is asked first.
// `loses`: what a column cannot move along, to say in that question.
export function doorNeeds(scape) {
  const { draft } = asVisitorsSeeIt(scape);
  if (!doorWorks(draft).length) return { reason: `“${scape.name}” has no works yet.` };
  if (canHaveDoor(draft)) return { card: 'there' };
  if (!draft.cells.length) return { reason: `“${scape.name}” has no grid, so there is no place for your profile card.` };
  const cellId = cellForCard(scape.draft, draft);
  if (cellId) return { card: 'cell', cellId };
  return { card: 'column', loses: { points: scape.draft.cameraPoints?.points.length || 0, texts: scape.draft.texts.length } };
}

// The scape with the profile card on it. No work is ever replaced: without an
// empty cell the card gets a column of its own, and the works move up for it.
export function withProfileCard(draft, { card, cellId }) {
  if (card === 'cell') return setCompositionCellTile(draft, cellId, 'profile');
  const column = `shape:${crypto.randomUUID()}`;
  return setCompositionCellTile(addCompositionBentoStrip(draft, 'left', column), column, 'profile');
}

export const MENU_STAYS = 'The menu stays in the folder: it is the way back for your visitors. You can move it and change its size.';
// The card in a folder is its menu, and the only way back on the page itself.
const isFolder = (store, id) => folderIds(store.readComposition(LANDING_ID)?.draft).includes(id);
// A cell that is being deleted loses its shape first; a private one is never published.
const hasMenu = ({ cells, shapes }) => cells.some(cell => cell.tile === 'profile'
  && shapes.some(shape => shape.id === cell.id && shape.visibility === 'PUBLIC'));
export function assertMenuStays(store, id, before, after) {
  if (hasMenu(before) && !hasMenu(after) && isFolder(store, id))
    throw new Error(MENU_STAYS);
}

// Gives a folder that lost its menu one again: in the cell it had, or in the
// place a scape gives it when it becomes a folder.
function restoreMenu(store, id) {
  const scape = store.readComposition(id);
  if (!scape || canHaveDoor(scape.draft)) return;
  const own = scape.draft.cells.find(cell => cellIsFree(cell) && scape.draft.shapes.some(shape => shape.id === cell.id && shape.name === MENU_CELL));
  const cellId = own?.id || cellForCard(scape.draft, asVisitorsSeeIt(scape).draft);
  store.updateSpaceContent(id, draft => withProfileCard(draft, { card: cellId ? 'cell' : 'column', cellId }), 'Put the menu back');
}

// On opening the Profile page every folder on it has its menu, or its tile is no
// door; on opening a folder that one. One without room for it stays as it is:
// its tile says what is missing.
export function restoreMenus(store, opened) {
  const folders = folderIds(store.readComposition(LANDING_ID)?.draft);
  for (const id of opened === LANDING_ID ? folders : folders.filter(folder => folder === opened)) {
    try { restoreMenu(store, id); } catch { /* No room. */ }
  }
}
