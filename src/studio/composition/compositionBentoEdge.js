import { canvasArea, validCanvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, compositionCellFrames, applyCompositionBentoFrames, scaleCompositionBento } from './compositionBento.js';
import { fillCompositionHole } from './compositionEditorDocument.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';

// A strip on the outer edge of the Grid: a full-height column on the left or
// right, a full-width row on the top or bottom. The Grid keeps its
// size: the cells already there move up and shrink in proportion.
export const BENTO_EDGES = ['left', 'right', 'top', 'bottom'];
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

// The cell on that edge whose look a new strip borrows.
function edgeNeighbour(value, edge) {
  const { position, length, leading } = axes[edge];
  const frames = compositionCellFrames(value);
  const ends = frames.map(frame => leading ? frame[position] : frame[position] + frame[length]);
  const outer = leading ? Math.min(...ends) : Math.max(...ends);
  return frames.find((frame, index) => near(ends[index], outer))?.id;
}

// A new empty strip, a quarter as deep as the cells beside it together.
export function addCompositionBentoStrip(value, edge, id) {
  const { length } = checkEdge(edge);
  if (!value.cells.length) throw new Error('Draw the first cell before adding a column or row.');
  const { gap, padding } = compositionBentoSettings(value), area = canvasArea(value.canvas);
  const size = Math.max(1, Math.round(cellRoom(area, padding)[length] / 4));
  const { area: grown, frame } = growForStrip(area, padding, gap, edge, size);
  const room = { ...value, bento: { gap, padding }, canvas: { ...value.canvas, area: grown } };
  const drawn = drawCompositionBentoCell(room, id, frame, edge, edgeNeighbour(value, edge));
  return scaleCompositionBento(drawn, area, padding, gap);
}

// Take a cell out of its place and put it on an edge of the Grid as a whole
// strip. A cell that already is a full strip keeps its size and the others
// shift. Any other cell's neighbours grow into its old place, and then all
// cells shrink in proportion, so the Grid keeps its size.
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
  const arranged = applyCompositionBentoFrames(next, moved);
  return finalArea === area ? arranged : scaleCompositionBento(arranged, area, padding, gap);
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
