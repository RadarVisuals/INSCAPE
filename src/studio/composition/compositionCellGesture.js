import { SPACE_GRID_STEP } from '../editor/spaceGrid.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionBentoDividers, compositionBentoSettings } from './compositionBento.js';
import { compositionCellDivider, resizeCompositionCell } from './compositionCellSizing.js';
import { compositionDropMark, compositionDropPlaces, moveCompositionCells, swapCompositionCells } from './compositionCellMove.js';

const LINE_REACH = 8; // Screen pixels beside a line that still count as on it.

// Gesture-local state only. The initial document owns Undo; release commits
// the last proposal once.
// An edge moves the line the cell shares with its neighbours, snapped to the
// line beside it or to the grid; the body, with `ids` all the cells
// picked along with it, goes to the place it is dropped on.
export function createCompositionCellGesture(origin, id, edge, scale, gridStep = SPACE_GRID_STEP, grab = null, ids = [id]) {
  const frame = compositionModuleWindow(origin, id), { padding } = compositionBentoSettings(origin);
  if (!frame || !origin.cells.some(c => c.id === id) || !Number.isFinite(scale) || scale <= 0
    || edge && !['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(edge)) throw new Error('Choose a cell gesture.');
  const sides = edge ? [...edge].filter(side => compositionCellDivider(origin, id, side)) : [];
  const start = { x: origin.canvas.area.left + padding, y: origin.canvas.area.top + padding };
  let started = false;
  return (delta, bypass = false) => {
    if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y)) throw new Error('Choose a valid pointer position.');
    started ||= Math.hypot(delta.x, delta.y) >= 6;
    if (!started) return null;
    if (!edge) {
      // The pointer, not the cell's centre, decides where the cell lands.
      const from = grab || { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 };
      const point = { x: from.x + delta.x / scale, y: from.y + delta.y / scale };
      return dropProposal(origin, ids, compositionDropPlaces(origin, ids, point, LINE_REACH / scale));
    }
    if (!sides.length) return null;
    const move = { x: 0, y: 0 };
    for (const side of sides) {
      const axis = side === 'e' || side === 'w' ? 'x' : 'y', d = compositionCellDivider(origin, id, side);
      const wanted = d.position + delta[axis] / scale;
      const snapped = bypass ? wanted : lineBeside(origin, d, wanted, gridStep) ?? Math.round((wanted - start[axis]) / gridStep) * gridStep + start[axis];
      move[axis] = Math.round(Math.max(d.min, Math.min(d.max, snapped))) - d.position;
    }
    const args = [id, sides.join(''), move.x, move.y];
    return { action: 'resizeCell', args, next: resizeCompositionCell(origin, ...args), guides: [] };
  };
}

// Halving a cell puts its line between two grid steps. A line next to it can
// still be brought level with it, so neighbouring rows stay straight.
function lineBeside(value, moving, wanted, reach) {
  return compositionBentoDividers(value)
    .filter(line => line.axis === moving.axis && line.id !== moving.id && Math.abs(line.position - wanted) <= reach / 2)
    .sort((a, b) => Math.abs(a.position - wanted) - Math.abs(b.position - wanted))[0]?.position;
}

// The first place these cells fit in. A move the Grid cannot make shows no proposal,
// and neither does the place where they already lie.
function dropProposal(origin, ids, places) {
  for (const place of places) {
    const [action, target, move] = place.swap ? ['swapCells', place.swap, swapCompositionCells] : ['moveCells', place, moveCompositionCells];
    let next;
    try { next = move(origin, ids, target); } catch { continue; }
    return next && { action, args: [ids, target], next, guides: [], drop: compositionDropMark(origin, place) };
  }
  return null;
}
