import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionBentoSettings } from './compositionBento.js';
import { compositionBentoEdgeAt } from './compositionBentoEdge.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { createCompositionExample } from './compositionExample.js';

const profile = '0x' + '9'.repeat(40);
function fixture(columns, rows) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns, rows }, 7, scope.getGeneration());
  return { scope, edit: (action, ...args) => scope.editBento(action, args, scope.getGeneration()) };
}
const toEdge = edge => ({ edge, axis: ['left', 'right'].includes(edge) ? 'x' : 'y', before: [], after: [] });
const frames = value => Object.fromEntries(value.cells.map(cell => [cell.id, compositionModuleWindow(value, cell.id)]));
// Every cell plus its trailing gap fills the room inside the margin exactly.
function closed(value) {
  const { width, height, gap, padding } = compositionBentoSettings(value);
  const total = Object.values(frames(value)).reduce((sum, r) => sum + (r.width + gap) * (r.height + gap), 0);
  assert.equal(total, (width - padding * 2 + gap) * (height - padding * 2 + gap));
}

test('adding a column or row keeps the Grid size and shrinks the other cells in proportion, in one Undo', () => {
  const { scope, edit } = fixture(2, 2), before = structuredClone(scope.getComposition());
  const { gap, padding } = compositionBentoSettings(before);
  edit('addStrip', 'left', 'shape:new');
  const after = scope.getComposition(), added = compositionModuleWindow(after, 'shape:new');
  const room = before.canvas.area.width - 2 * padding + gap, scale = (room - added.width - gap) / room;
  for (const [id, frame] of Object.entries(frames(before))) {
    const now = compositionModuleWindow(after, id);
    assert.equal(now.height, frame.height);
    assert.ok(Math.abs(now.width + gap - (frame.width + gap) * scale) <= 1);
  }
  assert.deepEqual(after.canvas.area, before.canvas.area);
  assert.equal(added.left, after.canvas.area.left + padding);
  assert.equal(added.height, before.canvas.area.height - 2 * padding);
  closed(after);
  edit('addStrip', 'bottom', 'shape:row'); closed(scope.getComposition());
  assert.deepEqual(scope.getComposition().canvas.area, before.canvas.area);
  assert.ok(scope.undo()); assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  scope.release();
});

test('moving a full-height column to the other edge keeps the Grid size and shifts the rest', () => {
  const { scope, edit } = fixture(3, 1), before = scope.getComposition();
  const [first, second, third] = before.cells.map(cell => cell.id), old = frames(before);
  edit('moveCells', [third], toEdge('left'));
  const after = scope.getComposition(), moved = frames(after);
  assert.deepEqual(after.canvas.area, before.canvas.area);
  assert.equal(moved[third].left, old[first].left);
  assert.equal(moved[third].width, old[third].width);
  assert.ok(moved[first].left > old[first].left && moved[second].left > old[second].left);
  assert.equal(moved[first].width, old[first].width);
  closed(after);
  scope.release();
});

test('moving a smaller cell to an edge lets its neighbours fill its place and keeps the Grid size', () => {
  const { scope, edit } = fixture(2, 2), before = scope.getComposition();
  const id = before.cells[0].id, old = compositionModuleWindow(before, id);
  edit('moveCells', [id], toEdge('right'));
  const after = scope.getComposition(), moved = compositionModuleWindow(after, id);
  const { padding } = compositionBentoSettings(after);
  assert.ok(moved.width < old.width);
  assert.equal(moved.height, after.canvas.area.height - 2 * padding);
  assert.deepEqual(after.canvas.area, before.canvas.area);
  closed(after);
  scope.release();
});

test('a cell that already is the strip on that edge is not moved, and the edge is read beside the Grid', () => {
  const { scope, edit } = fixture(3, 1), value = scope.getComposition(), area = value.canvas.area;
  const before = structuredClone(value);
  assert.throws(() => edit('moveCells', [value.cells[0].id], toEdge('left')));
  assert.deepEqual(scope.getComposition(), before);
  const middle = area.top + area.height / 2;
  assert.equal(compositionBentoEdgeAt(value, { x: area.left - 10, y: middle }), 'left');
  assert.equal(compositionBentoEdgeAt(value, { x: area.left + area.width + 10, y: middle }), 'right');
  assert.equal(compositionBentoEdgeAt(value, { x: area.left + 10, y: middle }), null);
  scope.release();
});

test('widening a column does not shrink a small placed image in the neighbour below its minimum', () => {
  const { scope, edit } = fixture(2, 1), value = scope.getComposition();
  const [left, right] = value.cells.map(cell => cell.id), frame = compositionModuleWindow(value, right);
  const image = addImageModule(scope, profile, { cellId: right, artwork: createCompositionExample().imageModules[0].artwork,
    position: { left: frame.left + 20, top: frame.top + 20 }, size: { width: 34, height: 26 } });
  edit('anchorMembers', right, [image], { alignX: 'center', alignY: 'center', paddingX: 0, paddingY: 0 });
  const before = compositionModuleWindow(scope.getComposition(), left);
  edit('resizeCell', left, 'e', 300, 0);
  const after = scope.getComposition();
  assert.equal(compositionModuleWindow(after, left).width, before.width + 300);
  const placed = compositionModuleWindow(after, image);
  assert.ok(placed.width >= 32 && placed.height >= 24);
  scope.release();
});

test('a small image never stops a line: it shrinks to its minimum and the cell goes on', () => {
  const { scope, edit } = fixture(2, 1), value = scope.getComposition();
  const [left, right] = value.cells.map(cell => cell.id), frame = compositionModuleWindow(value, right);
  const image = addImageModule(scope, profile, { cellId: right, artwork: createCompositionExample().imageModules[0].artwork,
    position: { left: frame.left + 20, top: frame.top + 20 }, size: { width: 40, height: 30 } });
  const before = compositionModuleWindow(scope.getComposition(), left);
  edit('resizeCell', left, 'e', frame.width - 100, 0);
  const after = scope.getComposition(), placed = compositionModuleWindow(after, image);
  assert.equal(compositionModuleWindow(after, left).width, before.width + frame.width - 100);
  assert.equal(compositionModuleWindow(after, right).width, 100);
  assert.equal(placed.width, 32);
  scope.release();
});

test('shrinking the Grid keeps a thin cell at its size while the others shrink on', () => {
  const { scope, edit } = fixture(1, 2), value = scope.getComposition();
  const [top, bottom] = value.cells.map(cell => cell.id), frame = compositionModuleWindow(value, top);
  edit('resizeCell', top, 's', 0, 24 - frame.height);
  const thin = compositionModuleWindow(scope.getComposition(), top);
  assert.equal(thin.height, 24);
  const before = scope.getComposition(), height = before.canvas.area.height;
  edit('resizeFrame', 's', 0, -Math.round(height * .6));
  const after = scope.getComposition();
  assert.equal(compositionModuleWindow(after, top).height, 24);
  assert.ok(compositionModuleWindow(after, bottom).height < compositionModuleWindow(before, bottom).height * .5);
  closed(after);
  scope.release();
});
