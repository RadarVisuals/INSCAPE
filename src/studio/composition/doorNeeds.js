import { canHaveDoor, doorWorks } from '../../profile/doors.js';
import { setCompositionCellTile } from './compositionBento.js';
import { addCompositionBentoStrip } from './compositionBentoEdge.js';
import { cellIsFree, compositionModuleWindow, isEmptySpace } from './compositionEditorDocument.js';
import { asVisitorsSeeIt } from './scapeTiles.js';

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
