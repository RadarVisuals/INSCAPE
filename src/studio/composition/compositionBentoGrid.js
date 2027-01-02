import { canvasArea, fitCanvasArea, resizeCanvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, compositionCellFrames, applyCompositionBentoFrames, scaleCompositionBento } from './compositionBento.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';

// Dragging an edge of the whole Grid resizes it; the cells scale along.
export function resizeCompositionBentoFrame(value, edge, dx, dy) {
  if (!['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(edge) || !Number.isFinite(dx) || !Number.isFinite(dy))
    throw new Error('Choose a Grid frame edge.');
  const { padding, gap } = compositionBentoSettings(value);
  return scaleCompositionBento(value, resizeCanvasArea(canvasArea(value.canvas), edge, { x: dx, y: dy }), padding, gap);
}
// The works a scape shows, where they lie on the canvas.
export const scapeWorkFrames = value => [...value.imageModules, ...value.texts, ...value.shapes]
  .map(item => compositionModuleWindow(value, item.id)).filter(Boolean);
// The canvas that exactly encloses those works; null when there is nothing to fit.
export function fittedCanvasArea(value) {
  if (value.cells.length) return null;
  const area = canvasArea(value.canvas), fitted = fitCanvasArea(scapeWorkFrames(value));
  return fitted && Object.keys(fitted).some(key => fitted[key] !== area[key]) ? fitted : null;
}
export function fitCompositionCanvas(value) {
  const area = fittedCanvasArea(value);
  return area ? { ...value, canvas: { ...value.canvas, area } } : value;
}
// Two cells trade places; their contents travel with them.
export function swapCompositionBentoCells(value, id, other) {
  const a = compositionModuleWindow(value, id), b = compositionModuleWindow(value, other);
  if (id === other || ![id, other].every(cell => value.cells.some(item => item.id === cell)) || !a || !b)
    throw new Error('Choose two available cells.');
  return applyCompositionBentoFrames(value, [{ id, ...b }, { id: other, ...a }]);
}
// The cells of one column or one row, side by side, in the order they lie. Only such
// a strip can share its room out again without moving a cell outside it.
export function compositionCellStrip(value, ids) {
  const frames = compositionCellFrames(value).filter(frame => ids.includes(frame.id));
  if (frames.length < 2 || frames.length !== ids.length) return null;
  const { gap } = compositionBentoSettings(value), near = (a, b) => Math.abs(a - b) < 1;
  for (const [position, size, across, thickness] of [['top', 'height', 'left', 'width'], ['left', 'width', 'top', 'height']]) {
    const strip = frames.toSorted((a, b) => a[position] - b[position]), [first] = strip;
    if (strip.every((frame, index) => near(frame[across], first[across]) && near(frame[thickness], first[thickness])
      && (!index || near(frame[position], strip[index - 1][position] + strip[index - 1][size] + gap))))
      return { position, size, gap, frames: strip };
  }
  return null;
}
// Every cell of the strip as high, or as wide, as the others. What does not
// divide evenly goes to the first cells, one pixel each.
export function equalizeCompositionCells(value, ids) {
  const strip = compositionCellStrip(value, ids);
  if (!strip) throw new Error('Choose cells next to each other in one column or one row.');
  const { position, size, gap, frames } = strip, count = frames.length, [first] = frames, last = frames.at(-1);
  const room = Math.round(last[position] + last[size] - first[position] - gap * (count - 1));
  let at = first[position];
  return applyCompositionBentoFrames(value, frames.map((frame, index) => {
    const next = { ...frame, [position]: at, [size]: Math.floor(room / count) + (index < room % count ? 1 : 0) };
    at += next[size] + gap;
    return next;
  }));
}
// The cell under a point, so a dragged cell knows where it would land.
export const compositionCellAt = (value, point) => compositionCellFrames(value).find(r => point.x >= r.left
  && point.x <= r.left + r.width && point.y >= r.top && point.y <= r.top + r.height)?.id || null;

// A new cell is always half of an existing one, so the grid stays closed.
export function splitCompositionBentoCell(value, id, axis, newId) {
  const frame = compositionModuleWindow(value, id);
  if (!frame || !value.cells.some(cell => cell.id === id) || !['x', 'y'].includes(axis)) throw new Error('Choose a cell to split.');
  const { gap } = compositionBentoSettings(value), [position, size] = axis === 'x' ? ['left', 'width'] : ['top', 'height'];
  const first = Math.floor((frame[size] - gap) / 2), second = frame[size] - gap - first;
  const kept = { ...frame, [size]: first }, added = { ...frame, [position]: frame[position] + first + gap, [size]: second };
  const halved = applyCompositionBentoFrames(value, [{ id, ...kept }]);
  return drawCompositionBentoCell(halved, newId, added, axis === 'x' ? 'right' : 'bottom', id);
}
