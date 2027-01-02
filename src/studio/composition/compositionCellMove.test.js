import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionBentoSettings } from './compositionBento.js';
import { createCompositionCellGesture } from './compositionCellGesture.js';
import { compositionCellColumn, compositionDropPlaces, moveCompositionCells, swapCompositionCells } from './compositionCellMove.js';

const profile = '0x' + '7'.repeat(40);
// A big cell with a column of labels on its right, like the contents of a site.
function page(labels = 7) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 1 }, 7, scope.getGeneration());
  const edit = (action, ...args) => scope.editBento(action, args, scope.getGeneration());
  const [big, first] = scope.getComposition().cells.map(cell => cell.id);
  edit('resizeCell', big, 'e', 300, 0);
  const ids = [first];
  const halve = id => { const added = `shape:label-${ids.length}`; edit('splitCell', id, 'y', added); ids.push(added); };
  const height = id => compositionModuleWindow(scope.getComposition(), id).height;
  while (ids.length < labels) halve(ids.toSorted((a, b) => height(b) - height(a))[0]);
  const list = () => ids.toSorted((a, b) => compositionModuleWindow(scope.getComposition(), a).top - compositionModuleWindow(scope.getComposition(), b).top);
  return { scope, edit, big, list: list() };
}
const frame = compositionModuleWindow;
const column = (value, ids) => ids.toSorted((a, b) => frame(value, a).top - frame(value, b).top);
const size = (value, ids) => ids.map(id => [frame(value, id).width, frame(value, id).height]);
function closed(value) {
  const { width, height, gap, padding } = compositionBentoSettings(value), frames = value.cells.map(cell => frame(value, cell.id));
  for (const [index, a] of frames.entries()) for (const b of frames.slice(index + 1)) {
    assert.ok(a.left + a.width + gap <= b.left || b.left + b.width + gap <= a.left
      || a.top + a.height + gap <= b.top || b.top + b.height + gap <= a.top, 'cells never overlap');
  }
  assert.equal(frames.reduce((sum, r) => sum + (r.width + gap) * (r.height + gap), 0),
    (width - padding * 2 + gap) * (height - padding * 2 + gap), 'the Grid stays closed');
}
// Drag from the middle of a cell to a point, as the pointer does.
function drag(scope, ids, point, held = ids[0]) {
  const value = scope.getComposition(), from = frame(value, held);
  const grab = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
  const proposal = createCompositionCellGesture(value, held, null, 1, undefined, grab, ids)({ x: point.x - grab.x, y: point.y - grab.y });
  if (proposal) scope.editBento(proposal.action, proposal.args, scope.getGeneration());
  return proposal;
}

test('a whole list goes to the other side in one drag, with its order and sizes, in one Undo', () => {
  const { scope, big, list } = page(), before = structuredClone(scope.getComposition()), { area } = before.canvas;
  assert.deepEqual(compositionCellColumn(before, list[3]), list);
  assert.equal(compositionCellColumn(before, big), null);
  drag(scope, list, { x: area.left - 20, y: area.top + 200 }, list[3]);
  const after = scope.getComposition();
  closed(after);
  assert.deepEqual(column(after, list), list);
  assert.deepEqual(size(after, [...list, big]), size(before, [...list, big]));
  assert.ok(frame(after, list[0]).left < frame(after, big).left);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  // Just inside the left side of the big cell means the same.
  const r = frame(before, big);
  drag(scope, list, { x: r.left + 20, y: r.top + 300 });
  assert.deepEqual(size(scope.getComposition(), [...list, big]), size(before, [...list, big]));
  scope.release();
});

test('one by one a list builds up under the first cell, every cell an equal share', () => {
  const { scope, big, list } = page(4), { area } = scope.getComposition().canvas;
  drag(scope, [list[0]], { x: area.left - 20, y: area.top + 200 });
  for (const [index, id] of list.entries()) {
    if (!index) continue;
    const r = frame(scope.getComposition(), list[index - 1]);
    assert.equal(drag(scope, [id], { x: r.left + r.width / 2, y: r.top + r.height - 5 })?.action, 'moveCells');
    closed(scope.getComposition());
  }
  const after = scope.getComposition(), heights = list.map(id => frame(after, id).height);
  assert.deepEqual(column(after, list), list);
  assert.ok(Math.max(...heights) - Math.min(...heights) <= 2, heights.join());
  assert.ok(list.every(id => frame(after, id).left === frame(after, list[0]).left && frame(after, id).left < frame(after, big).left));
  scope.release();
});

test('a cell moves up and down its own column without changing any size', () => {
  const { scope, list } = page(), before = structuredClone(scope.getComposition());
  const r = frame(before, list[1]), { gap } = compositionBentoSettings(before);
  drag(scope, [list[5]], { x: r.left + r.width / 2, y: r.top + r.height + gap / 2 });
  const after = scope.getComposition();
  assert.deepEqual(column(after, list), [list[0], list[1], list[5], list[2], list[3], list[4], list[6]]);
  assert.deepEqual(size(after, list), size(before, list));
  closed(after);
  assert.equal(drag(scope, [list[5]], { x: r.left + r.width / 2, y: r.top + r.height + gap / 2 }), null, 'its own place is no move');
  scope.release();
});

test('cells picked here and there come together in their order, and a middle still swaps', () => {
  const { scope, big, list } = page(), before = structuredClone(scope.getComposition()), { area } = before.canvas;
  const some = [list[0], list[2], list[6]];
  drag(scope, some, { x: area.left - 20, y: area.top + 200 });
  let after = scope.getComposition();
  closed(after);
  assert.deepEqual(column(after, some), some);
  assert.ok(some.every(id => frame(after, id).left < frame(after, big).left));
  scope.undo();
  const r = frame(before, big);
  assert.equal(drag(scope, list, { x: r.left + r.width / 2, y: r.top + r.height / 2 }).action, 'swapCells');
  after = scope.getComposition();
  closed(after);
  assert.deepEqual(frame(after, big), { ...frame(before, big), left: frame(before, list[0]).left, width: frame(before, list[0]).width });
  assert.deepEqual(column(after, list), list);
  scope.release();
});

test('wherever cells are dropped, over and over, the Grid stays closed', () => {
  let seed = 11;
  const random = below => { seed = (seed * 48271) % 2147483647; return seed % below; };
  const { scope } = page(5);
  let value = scope.getComposition(), moves = 0, refused = 0;
  for (let step = 0; step < 1500; step++) {
    const ids = value.cells.map(cell => cell.id).filter(() => random(4) === 0);
    const { area } = value.canvas;
    const point = { x: area.left - 30 + random(area.width + 60), y: area.top - 30 + random(area.height + 60) };
    if (!ids.length || ids.length === value.cells.length) continue;
    for (const place of compositionDropPlaces(value, ids, point, 8)) {
      let next;
      try { next = place.swap ? swapCompositionCells(value, ids, place.swap) : moveCompositionCells(value, ids, place); }
      catch (error) { assert.match(error.message, /room|place|straight|Choose|size|least|between|minimum/i); refused++; continue; }
      if (next) { closed(next); value = next; moves++; }
      break;
    }
  }
  assert.ok(moves > 300, `${moves} moves, ${refused} refused`);
  scope.release();
});
