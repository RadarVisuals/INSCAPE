import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionBentoDividers, resizeCompositionBento } from './compositionBento.js';

// A closed grid resizes a cell only by moving a line it shares with its
// neighbours: one side grows exactly as much as the other shrinks.
const SIDES = { w: ['x', 'after'], e: ['x', 'before'], n: ['y', 'after'], s: ['y', 'before'] };
export function compositionCellDivider(value, id, side) {
  const [axis, role] = SIDES[side] || [];
  return axis ? compositionBentoDividers(value).find(d => d.axis === axis && d[role].includes(id)) || null : null;
}
// The cell's movable sides, in the order a corner handle resolves them.
export const compositionCellResizableSides = (value, id) => ['n', 'e', 's', 'w']
  .filter(side => compositionCellDivider(value, id, side));

const sideFor = (value, id, axis) => {
  const [trailing, leading] = axis === 'x' ? ['e', 'w'] : ['s', 'n'];
  return compositionCellDivider(value, id, trailing) ? trailing : compositionCellDivider(value, id, leading) ? leading : null;
};
export function compositionCellSizeControl(value, id, axis) {
  const frame = compositionModuleWindow(value, id), size = axis === 'x' ? 'width' : 'height';
  const side = frame && value.cells.some(cell => cell.id === id) && sideFor(value, id, axis);
  if (!side) return null;
  const d = compositionCellDivider(value, id, side), trailing = side === 'e' || side === 's';
  const grow = position => trailing ? frame[size] + position - d.position : frame[size] - position + d.position;
  return { value: frame[size], side, min: Math.min(grow(d.min), grow(d.max)), max: Math.max(grow(d.min), grow(d.max)) };
}
export function setCompositionCellSize(value, id, dimensions) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  let next = value;
  for (const [size, axis] of [['width', 'x'], ['height', 'y']]) {
    if (dimensions[size] === undefined) continue;
    const control = compositionCellSizeControl(next, id, axis), requested = dimensions[size];
    if (!control) throw new Error(`This cell has no neighbour to share its ${size} with.`);
    if (!Number.isFinite(requested) || requested < control.min || requested > control.max)
      throw new Error('Cell ' + size + ' must be between ' + control.min + ' and ' + control.max + ' px.');
    const d = compositionCellDivider(next, id, control.side), change = Math.round(requested) - control.value;
    if (change) next = resizeCompositionBento(next, d.id, d.position + (['e', 's'].includes(control.side) ? change : -change));
  }
  return next;
}
// Each side of the handle moves its shared line; outer sides do not move.
export function resizeCompositionCell(value, id, edge, dx, dy) {
  if (!['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(edge) || !Number.isFinite(dx) || !Number.isFinite(dy))
    throw new Error('Choose a cell resize handle.');
  let next = value;
  for (const side of edge) {
    const d = compositionCellDivider(next, id, side);
    if (!d) throw new Error('This side of the cell is the outer edge. Resize the whole Grid instead.');
    const delta = side === 'e' || side === 'w' ? dx : dy;
    if (Math.round(delta)) next = moveLineAsFarAsFits(next, d, d.position + delta);
  }
  return next;
}
// Contents can need more room than the cells' own limits know about. Then the
// line stops where everything still fits, instead of the whole drag failing.
function moveLineAsFarAsFits(value, divider, target) {
  try { return resizeCompositionBento(value, divider.id, target); } catch (failure) {
    let fits = divider.position, fails = Math.round(target);
    while (Math.abs(fails - fits) > 1) {
      const middle = Math.round((fits + fails) / 2);
      try { resizeCompositionBento(value, divider.id, middle); fits = middle; } catch { fails = middle; }
    }
    if (fits === divider.position) throw failure;
    return resizeCompositionBento(value, divider.id, fits);
  }
}
