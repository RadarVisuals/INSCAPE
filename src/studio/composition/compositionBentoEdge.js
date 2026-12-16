import { canvasArea, validCanvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, compositionCellFrames, applyCompositionBentoFrames, scaleCompositionBento } from './compositionBento.js';
import { fillCompositionHole } from './compositionEditorDocument.js';

// A strip on the outer edge of the Grid: a full-height column on the left or
// right, a full-width row on the top or bottom.
const axes = {
  left: { position: 'left', length: 'width', cross: 'top', crossLength: 'height', leading: true },
  right: { position: 'left', length: 'width', cross: 'top', crossLength: 'height', leading: false },
  top: { position: 'top', length: 'height', cross: 'left', crossLength: 'width', leading: true },
  bottom: { position: 'top', length: 'height', cross: 'left', crossLength: 'width', leading: false },
};
const near = (a, b) => Math.abs(a - b) <= 1;

// The space inside the Grid's margin that the cells share.
function cellRoom(area, padding) {
  return { left: area.left + padding, top: area.top + padding,
    width: area.width - 2 * padding, height: area.height - 2 * padding };
}

function checkEdge(edge) {
  if (!axes[edge]) throw new Error('Choose a Grid edge.');
  return axes[edge];
}

// Make room for a strip of `size` on one edge; the existing cells stay put.
function growForStrip(area, padding, gap, edge, size) {
  const { position, length, cross, crossLength, leading } = checkEdge(edge);
  const room = cellRoom(area, padding), extra = size + gap;
  const grown = leading
    ? { ...area, [position]: area[position] - extra, [length]: area[length] + extra }
    : { ...area, [length]: area[length] + extra };
  if (!validCanvasArea(grown)) throw new Error('The Grid cannot grow any further on this side.');
  const frame = {
    [position]: leading ? room[position] - extra : room[position] + room[length] + gap,
    [length]: size,
    [cross]: room[cross],
    [crossLength]: room[crossLength],
  };
  return { area: grown, frame };
}

// Take a cell out of its place and put it on an edge of the Grid as a whole
// strip. It keeps its width (column) or height (row) while it moves; any
// other cell's neighbours grow into its old place. The page keeps its size, so
// the cells then scale back into it.
// Returns null when the cell already is that strip.
export function moveCompositionBentoCellToEdge(value, id, edge) {
  const { position, length, cross, crossLength, leading } = checkEdge(edge);
  const frames = compositionCellFrames(value), cell = frames.find(frame => frame.id === id);
  if (!cell) throw new Error('Choose a cell to move.');
  const { gap, padding } = compositionBentoSettings(value), area = canvasArea(value.canvas);
  const room = cellRoom(area, padding);
  const fullStrip = near(cell[cross], room[cross]) && near(cell[crossLength], room[crossLength]);
  const onEdge = leading
    ? near(cell[position], room[position])
    : near(cell[position] + cell[length], room[position] + room[length]);
  if (fullStrip && onEdge) return null;
  let others = frames.filter(frame => frame.id !== id), remaining = area;
  if (fullStrip) {
    // The cells beyond the strip close up and the Grid shrinks by the strip.
    const shift = cell[length] + gap;
    others = others.map(frame => frame[position] > cell[position]
      ? { ...frame, [position]: frame[position] - shift } : frame);
    remaining = { ...area, [length]: area[length] - shift };
  } else {
    const grown = fillCompositionHole(others, cell, gap);
    if (!grown) throw new Error('The cells around this one cannot fill its place.');
    others = others.map(frame => grown.find(item => item.id === frame.id) || frame);
  }
  const placed = growForStrip(remaining, padding, gap, edge, cell[length]);
  let finalArea = placed.area, moved = [...others, { id, ...placed.frame }];
  if (finalArea.width === area.width && finalArea.height === area.height) {
    // Same size: keep the Grid where it was on the page.
    const dx = area.left - finalArea.left, dy = area.top - finalArea.top;
    moved = moved.map(frame => ({ ...frame, left: frame.left + dx, top: frame.top + dy }));
    finalArea = area;
  }
  const next = { ...value, bento: { gap, padding }, canvas: { ...value.canvas, area: finalArea } };
  const placedCells = applyCompositionBentoFrames(next, moved);
  return finalArea === area ? placedCells : scaleCompositionBento(placedCells, area, padding, gap);
}

// The edge just outside the Grid that a point is over, if any.
export function compositionBentoEdgeAt(value, point) {
  const area = canvasArea(value.canvas);
  const beyond = {
    left: area.left - point.x,
    right: point.x - (area.left + area.width),
    top: area.top - point.y,
    bottom: point.y - (area.top + area.height),
  };
  const [edge, distance] = Object.entries(beyond).reduce((best, entry) => entry[1] > best[1] ? entry : best);
  return distance > 0 ? edge : null;
}
