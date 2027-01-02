import { canvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, compositionBentoTiles, compositionBentoDividers,
  applyCompositionBentoFrames, edgeMap } from './compositionBento.js';
import { compositionBentoEdgeAt } from './compositionBentoEdge.js';
import { fillCompositionHole, MIN_COMPOSITION_CELL_SIZE } from './compositionEditorDocument.js';

// Cells taken out of the Grid and put down somewhere else in it, one or several
// at once. All sums run on tiles: a cell with the gap after it, so that tiles
// touch and a closed Grid is a rectangle without holes.
const AXES = {
  x: { start: 'left', size: 'width', cross: 'top', crossSize: 'height', minimum: MIN_COMPOSITION_CELL_SIZE.width },
  y: { start: 'top', size: 'height', cross: 'left', crossSize: 'width', minimum: MIN_COMPOSITION_CELL_SIZE.height },
};
const SIDES = { left: ['x', 'after'], right: ['x', 'before'], top: ['y', 'after'], bottom: ['y', 'before'] };
const near = (a, b) => Math.abs(a - b) <= .5;
// Binary fractions add up without an error, so edges that touch stay equal.
const exact = value => Math.round(value * 1024) / 1024;

// The tile with both its edges on one axis moved by the same rule.
function mapTile(tile, axis, map) {
  const { start, size } = AXES[axis], from = exact(map(tile[start]));
  return { ...tile, [start]: from, [size]: exact(map(tile[start] + tile[size])) - from };
}
function boundsOf(tiles) {
  const left = Math.min(...tiles.map(tile => tile.left)), top = Math.min(...tiles.map(tile => tile.top));
  return { left, top, width: Math.max(...tiles.map(tile => tile.left + tile.width)) - left,
    height: Math.max(...tiles.map(tile => tile.top + tile.height)) - top };
}
// The rectangle these tiles fill together, or null when they leave holes.
function boxOf(tiles) {
  const box = boundsOf(tiles), area = tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0);
  return Math.abs(area - box.width * box.height) <= Math.max(box.width, box.height) / 2 ? box : null;
}
function fitInto(tiles, box, target) {
  return ['x', 'y'].reduce((list, axis) => {
    const { start, size } = AXES[axis], factor = target[size] / box[size];
    return list.map(tile => mapTile(tile, axis, value => target[start] + (value - box[start]) * factor));
  }, tiles);
}

// How far the Grid runs on, straight and as wide as `from` to `to`, before and
// after a position. Everything in that stretch can share its room again.
function stretch(tiles, axis, from, to, before, after = before) {
  const { start, size, cross, crossSize } = AXES[axis];
  const band = tiles.filter(tile => tile[cross] < to - .5 && tile[cross] + tile[crossSize] > from + .5);
  const inside = tile => tile[cross] >= from - .5 && tile[cross] + tile[crossSize] <= to + .5;
  const reach = (edges, members) => {
    for (const edge of edges) {
      const found = members(edge);
      const box = found.length && found.every(inside) && boxOf(found);
      if (box && near(box[cross], from) && near(box[crossSize], to - from) && near(box[size], Math.abs(edge.length))) return { edge: edge.at, found };
    }
    return null;
  };
  const ahead = reach(band.map(tile => tile[start] + tile[size]).filter(at => at > after + .5)
    .sort((a, b) => b - a).map(at => ({ at, length: at - after })),
  ({ at }) => band.filter(tile => tile[start] >= after - .5 && tile[start] + tile[size] <= at + .5));
  const behind = reach(band.map(tile => tile[start]).filter(at => at < before - .5)
    .sort((a, b) => a - b).map(at => ({ at, length: before - at })),
  ({ at }) => band.filter(tile => tile[start] >= at - .5 && tile[start] + tile[size] <= before + .5));
  return { axis, from, to, start: behind?.edge ?? before, end: ahead?.edge ?? after,
    members: [...behind?.found ?? [], ...ahead?.found ?? []] };
}
const sameStretch = (a, b) => a && b && a.axis === b.axis && ['from', 'to', 'start', 'end'].every(key => near(a[key], b[key]));

// Take a rectangle out. The cells in line with it share its room; `place` says
// which line comes first, so that moving up or down a column stays in it.
function lift(tiles, ids, place) {
  const taken = tiles.filter(tile => ids.includes(tile.id)), others = tiles.filter(tile => !ids.includes(tile.id));
  const box = boxOf(taken);
  const along = axis => {
    const { start, size, cross, crossSize } = AXES[axis];
    return stretch(others, axis, box[cross], box[cross] + box[crossSize], box[start], box[start] + box[size]);
  };
  const first = along(place.axis), second = along(place.axis === 'x' ? 'y' : 'x');
  const stays = first.members.some(tile => [...place.before, ...place.after].includes(tile.id));
  const line = stays || first.members.length >= second.members.length ? first : second;
  if (!line.members.length) {
    const grown = fillCompositionHole(others, box, 0);
    if (!grown) throw new Error('The cells around this one cannot fill its place.');
    return { taken, tiles: others.map(tile => grown.find(item => item.id === tile.id) || tile) };
  }
  const { start, size } = AXES[line.axis], room = line.end - line.start, factor = room / (room - box[size]);
  const close = value => line.start + (value - line.start - (value > box[start] + .5 ? box[size] : 0)) * factor;
  const members = new Set(line.members.map(tile => tile.id));
  return { taken, line, factor, tiles: others.map(tile => members.has(tile.id) ? mapTile(tile, line.axis, close) : tile) };
}

// Cells picked here and there come together in a column or row, in the order they lay.
function stack(tiles, axis) {
  const { start, size, cross, crossSize } = AXES[axis], width = Math.max(...tiles.map(tile => tile[crossSize]));
  let at = 0;
  return tiles.map(tile => {
    const placed = { ...tile, [start]: at, [cross]: 0, [crossSize]: width };
    at += tile[size];
    return placed;
  });
}
function stackAxis(tiles, otherwise) {
  const level = axis => tiles.every(tile => near(tile[AXES[axis].cross], tiles[0][AXES[axis].cross])
    && near(tile[AXES[axis].crossSize], tiles[0][AXES[axis].crossSize]));
  return level('y') ? 'y' : level('x') ? 'x' : otherwise;
}
// How many layers lie behind each other on an axis, counted by the cuts that go all the way through.
function layers(tiles, axis) {
  const { start, size } = AXES[axis], box = boundsOf(tiles);
  return new Set(tiles.map(tile => tile[start])).size < 2 ? [box[size]]
    : [...new Set(tiles.map(tile => tile[start]))].sort((a, b) => a - b)
      .filter(at => tiles.every(tile => tile[start] >= at - .5 || tile[start] + tile[size] <= at + .5))
      .map((at, index, cuts) => (cuts[index + 1] ?? box[start] + box[size]) - at);
}

function takeOut(tiles, ids, place) {
  const taken = tiles.filter(tile => ids.includes(tile.id)).sort((a, b) => a.top - b.top || a.left - b.left);
  if (!taken.length || taken.length !== ids.length || taken.length === tiles.length) throw new Error('Choose cells to move.');
  const whole = boxOf(taken);
  let rest = tiles, out = [];
  for (const group of whole ? [ids] : taken.map(tile => [tile.id])) {
    const step = lift(rest, group, place);
    rest = step.tiles;
    // What came out of the same stretch grows along with it, so it can go back in at its own size.
    const grow = item => {
      if (!sameStretch(item.line, step.line)) return item;
      return { ...item, tile: mapTile(item.tile, step.line.axis, value => value * step.factor) };
    };
    out = [...out, ...step.taken.map(tile => ({ tile, line: step.line }))].map(grow);
  }
  return { rest, taken, out, whole };
}

// A place is a line in the Grid, named by the cells on both sides of it, or a whole edge of the Grid.
function lineAt(tiles, place) {
  const { start, size, cross, crossSize } = AXES[place.axis];
  const room = boundsOf(tiles);
  if (place.edge) return { at: room[start] + (place.edge === 'right' || place.edge === 'bottom' ? room[size] : 0),
    from: room[cross], to: room[cross] + room[crossSize] };
  const find = ids => tiles.filter(tile => ids.includes(tile.id)), before = find(place.before), after = find(place.after);
  if (!before.length && !after.length) return null;
  const sides = boundsOf([...before, ...after]);
  return { at: before.length ? Math.max(...before.map(tile => tile[start] + tile[size])) : Math.min(...after.map(tile => tile[start])),
    from: sides[cross], to: sides[cross] + sides[crossSize] };
}

// Returns null when the cells already lie there.
export function moveCompositionCells(value, ids, place) {
  const { gap, padding } = compositionBentoSettings(value), tiles = compositionBentoTiles(value, gap);
  const { rest, taken, out, whole } = takeOut(tiles, ids, place);
  const line = lineAt(rest, place);
  if (!line) return null;
  const { axis } = place, { start, size, cross, crossSize, minimum } = AXES[axis];
  const room = stretch(rest, axis, line.from, line.to, line.at);
  if (!room.members.length) throw new Error('There is no straight line here to put the cells on.');
  const returns = out.every(item => sameStretch(item.line, room));
  const sized = returns ? out.map(item => item.tile) : taken;
  const moved = whole ? sized : stack(sized, returns ? axis : stackAxis(taken, axis)), box = boundsOf(moved);
  const depth = returns || place.edge ? box[size] : fittingDepth(box[size], layers(moved, axis).length, layers(room.members, axis));
  const target = { [start]: line.at, [size]: depth, [cross]: line.from, [crossSize]: line.to - line.from };
  const members = new Set(room.members.map(tile => tile.id));
  const opened = rest.map(tile => members.has(tile.id) && tile[start] >= line.at - .5 ? { ...tile, [start]: tile[start] + depth } : tile);
  const shared = [...opened.filter(tile => members.has(tile.id)), ...fitInto(moved, box, target)];
  const length = room.end - room.start;
  const settle = edgeMap(shared, { [start]: room.start, [size]: length + depth }, { [start]: room.start, [size]: length },
    start, size, minimum + gap, 0, 0);
  const settled = [...opened.filter(tile => !members.has(tile.id)), ...shared.map(tile => mapTile(tile, axis, settle))]
    .map(tile => mapTile(mapTile(tile, 'x', Math.round), 'y', Math.round));
  if (settled.every(tile => unmoved(tile, tiles.find(item => item.id === tile.id)))) return null;
  return applyCompositionBentoFrames({ ...value, bento: { gap, padding } }, settled, gap);
}
const unmoved = (a, b) => ['left', 'top', 'width', 'height'].every(key => Math.abs(a[key] - b[key]) <= 1);

// Between other cells a newcomer keeps its size, but never gets less than the
// smallest cell there and never more than its equal share.
function fittingDepth(own, count, there) {
  const share = there.reduce((sum, size) => sum + size, 0) / there.length;
  return exact(Math.max(Math.min(...there) * count, Math.min(own, share * count)));
}

// Cells and the one they are dropped on trade places; their contents travel with them.
export function swapCompositionCells(value, ids, other) {
  const { gap } = compositionBentoSettings(value), tiles = compositionBentoTiles(value, gap);
  const moving = tiles.filter(tile => ids.includes(tile.id)), target = tiles.find(tile => tile.id === other);
  const box = moving.length && moving.length === ids.length && boxOf(moving);
  if (!box || !target || ids.includes(other)) throw new Error('Choose two available cells.');
  const placed = fitInto(moving, box, target).map(tile => mapTile(mapTile(tile, 'x', Math.round), 'y', Math.round));
  return applyCompositionBentoFrames(value, [...placed, { id: other, ...box }], gap);
}

// The cells stacked in one column with this one, or null when it stands alone.
export function compositionCellColumn(value, id) {
  const tiles = compositionBentoTiles(value, compositionBentoSettings(value).gap), cell = tiles.find(tile => tile.id === id);
  if (!cell) return null;
  const others = tiles.filter(tile => tile !== cell);
  const { members } = stretch(others, 'y', cell.left, cell.left + cell.width, cell.top, cell.top + cell.height);
  const column = [cell, ...members].sort((a, b) => a.top - b.top);
  return column.length > 1 && column.every(tile => near(tile.width, cell.width)) ? column.map(tile => tile.id) : null;
}

// Where dragged cells would land, best guess first: beside the Grid on that
// whole edge, on a line between cells, near a side of a cell next to it, and
// on its middle in its place. `reach` is how near a line counts as on it.
export function compositionDropPlaces(value, ids, point, reach) {
  const edge = compositionBentoEdgeAt(value, point);
  if (edge) return [{ edge, axis: SIDES[edge][0], before: [], after: [] }];
  const { gap } = compositionBentoSettings(value), tiles = compositionBentoTiles(value, gap);
  const places = [], within = Math.max(reach, gap / 2), at = { left: point.x, top: point.y };
  const lines = compositionBentoDividers(value).map(line => ({ ...line, distance: Math.abs(point[line.axis] - line.position + gap / 2) }))
    .filter(line => line.distance <= within && at[AXES[line.axis].cross] >= line.from && at[AXES[line.axis].cross] <= line.to - gap)
    .sort((a, b) => a.distance - b.distance);
  places.push(...lines.map(({ axis, before, after }) => ({ axis, before, after })));
  const away = tile => Math.hypot(Math.max(tile.left - point.x, 0, point.x - tile.left - tile.width + gap),
    Math.max(tile.top - point.y, 0, point.y - tile.top - tile.height + gap));
  const cell = tiles.toSorted((a, b) => away(a) - away(b))[0];
  if (!cell || ids.includes(cell.id)) return places;
  const width = cell.width - gap, height = cell.height - gap;
  const sides = Object.entries({ left: point.x - cell.left, right: cell.left + width - point.x,
    top: point.y - cell.top, bottom: cell.top + height - point.y }).sort((a, b) => a[1] - b[1]);
  const beside = sides.map(([side]) => ({ axis: SIDES[side][0], before: [], after: [], [SIDES[side][1]]: [cell.id] }));
  const swap = { swap: cell.id };
  places.push(...sides[0][1] < .3 * Math.min(width, height) ? [beside[0], swap] : [swap, beside[0]]);
  return places;
}

// The line to draw for a place, in the middle of the gap, or the cell it trades with.
export function compositionDropMark(value, place) {
  const { gap, padding } = compositionBentoSettings(value), tiles = compositionBentoTiles(value, gap);
  if (place.swap) {
    const { left, top, width, height } = tiles.find(tile => tile.id === place.swap);
    return { cell: { left, top, width: width - gap, height: height - gap } };
  }
  const line = lineAt(tiles, place);
  const area = canvasArea(value.canvas), { start, size } = AXES[place.axis];
  const at = place.edge ? area[start] + (place.edge === 'left' || place.edge === 'top' ? padding / 2 : area[size] - padding / 2) : line.at - gap / 2;
  return { axis: place.axis, at, from: line.from, to: line.to - gap };
}
