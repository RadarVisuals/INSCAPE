import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionBentoSettings } from './compositionBento.js';
import { compositionCellResizableSides } from './compositionCellSizing.js';
import { fitCompositionCanvas } from './compositionBentoGrid.js';
import { addTextModule } from '../text/textSession.js';

const profile = '0x' + '9'.repeat(40);
function fixture(columns = 2, rows = 2) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns, rows }, 7, scope.getGeneration());
  return { scope, storage, edit: (action, ...args) => scope.editBento(action, args, scope.getGeneration()) };
}
// Every cell plus its trailing gap fills the room inside the margin exactly.
function closed(value) {
  const { width, height, gap, padding } = compositionBentoSettings(value);
  const frames = value.cells.map(cell => compositionModuleWindow(value, cell.id));
  assert.equal(frames.reduce((sum, r) => sum + (r.width + gap) * (r.height + gap), 0),
    (width - padding * 2 + gap) * (height - padding * 2 + gap));
}

test('splitting halves a cell, keeps the grid closed and the canvas size, in one Undo', () => {
  const { scope, edit } = fixture(), before = structuredClone(scope.getComposition()), id = before.cells[0].id;
  const original = compositionModuleWindow(before, id);
  edit('splitCell', id, 'x', 'shape:half');
  const after = scope.getComposition(), left = compositionModuleWindow(after, id), right = compositionModuleWindow(after, 'shape:half');
  closed(after); assert.deepEqual(after.canvas.area, before.canvas.area);
  assert.equal(left.width + 24 + right.width, original.width);
  assert.equal(right.left, left.left + left.width + 24); assert.equal(right.height, original.height);
  edit('splitCell', 'shape:half', 'y', 'shape:quarter'); closed(scope.getComposition());
  assert.ok(scope.undo()); assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  scope.release();
});

test('resizing the whole Grid scales every cell and its contents instead of adding empty space', () => {
  const { scope, edit } = fixture(), before = structuredClone(scope.getComposition()), id = before.cells[0].id;
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(id, candidate, options) };
  const text = addTextModule(target, profile, { frame: compositionModuleWindow(before, id), cellId: id });
  edit('resizeFrame', 'e', 480, 0);
  const after = scope.getComposition(); closed(after);
  assert.equal(after.canvas.area.width, before.canvas.area.width + 480);
  const cell = compositionModuleWindow(after, id), words = compositionModuleWindow(after, text);
  assert.ok(cell.width > compositionModuleWindow(before, id).width, 'cells take the new room');
  assert.ok(words.left >= cell.left && words.left + words.width <= cell.left + cell.width, 'contents stay inside');
  scope.release();
});

test('only shared sides can be dragged; an outer side explains itself', () => {
  const { scope, edit } = fixture(1, 2), [top, bottom] = scope.getCells().map(cell => cell.id);
  assert.deepEqual(compositionCellResizableSides(scope.getComposition(), top), ['s']);
  assert.deepEqual(compositionCellResizableSides(scope.getComposition(), bottom), ['n']);
  assert.throws(() => edit('resizeCell', top, 'e', 40, 0), /outer edge/);
  scope.release();
});

test('fitting the canvas encloses the works exactly and leaves a grid with cells alone', () => {
  const { scope } = fixture(), grid = scope.getComposition();
  assert.equal(fitCompositionCanvas(grid), grid);
  const free = { ...grid, cells: [] }, fitted = fitCompositionCanvas(free);
  const frames = free.shapes.map(shape => compositionModuleWindow(fitted, shape.id)), { left, top, width, height } = fitted.canvas.area;
  assert.equal(left, Math.min(...frames.map(r => r.left)));
  assert.equal(top, Math.min(...frames.map(r => r.top)));
  assert.equal(left + width, Math.max(...frames.map(r => r.left + r.width)));
  assert.equal(top + height, Math.max(...frames.map(r => r.top + r.height)));
  assert.equal(fitCompositionCanvas(fitted), fitted);
});

test('cells in one column become equally high without moving a cell outside that column', () => {
  const { scope, edit } = fixture(2, 1), [left, top] = scope.getCells().map(cell => cell.id);
  const frame = id => compositionModuleWindow(scope.getComposition(), id), column = frame(top);
  edit('splitCell', top, 'y', 'shape:middle'); edit('splitCell', 'shape:middle', 'y', 'shape:bottom');
  const before = structuredClone(scope.getComposition()), beside = frame(left), ids = ['shape:bottom', top, 'shape:middle'];
  edit('equalCells', ids);
  const heights = ids.map(id => frame(id).height);
  assert.ok(Math.max(...heights) - Math.min(...heights) <= 1, heights.join());
  assert.equal(frame(top).top, column.top);
  assert.equal(frame('shape:bottom').top + frame('shape:bottom').height, column.top + column.height);
  assert.deepEqual(frame(left), beside);
  closed(scope.getComposition());
  assert.throws(() => edit('equalCells', [top, 'shape:bottom']), /next to each other/);
  assert.throws(() => edit('equalCells', [left, top]), /next to each other/);
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
  scope.release();
});
