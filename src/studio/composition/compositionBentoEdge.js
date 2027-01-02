import { canvasArea, validCanvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, compositionCellFrames, scaleCompositionBento } from './compositionBento.js';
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
