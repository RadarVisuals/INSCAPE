import { drawnCellArgs, drawOuterCell, drawBesideCell } from './fixtures/cellDrawing.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow, validCompositionArtwork, projectCompositionEditorDocument, restoreCompositionEditorDocument } from './compositionEditorDocument.js';
import { editorCellPreviewTransforms } from './editorCellGeometry.js';
import { compositionCellSizeControl } from './compositionCellSizing.js';
import { compositionBentoSettings } from './compositionBento.js';
import { addTextModule } from '../text/textSession.js';

const profile = '0x' + '8'.repeat(40);
function fixture() {
  const data = new Map(); let failing = false;
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => { if (failing) throw Error('Storage full'); data.set(k, v); }, removeItem: k => data.delete(k) };
  const root = createStudioDraftStore({ profileAddress: profile, storage }), scope = createCompositionEditorScope(root);
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, width: 1793, height: 1164, gap: 16, padding: 16, columns: 1, rows: 1 }, 1, scope.getGeneration());
  const entries = [
    ['shape:header', { left: 16, top: 16, width: 1761, height: 134 }],
    ['shape:intro', { left: 16, top: 166, width: 479, height: 282 }],
    ['shape:portrait', { left: 16, top: 464, width: 479, height: 477 }],
    ['shape:bio', { left: 16, top: 957, width: 479, height: 191 }],
    ['shape:right', { left: 511, top: 166, width: 1266, height: 982 }],
  ];
  const draft = root.getDraft(), value = draft, shape = value.shapes[0], cell = value.cells[0], placement = value.canvas.shapes[0];
  value.shapes = entries.map(([id]) => ({ ...shape, id, name: id.slice(6) }));
  value.cells = entries.map(([id]) => ({ ...structuredClone(cell), id, members: [] }));
  value.canvas.shapes = entries.map(([id, window]) => ({ ...placement, id, frame: window }));
  value.artworkLayers = entries.map(([id]) => id);
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  const edit = (action, ...args) => scope.editBento(action, args, scope.getGeneration()), text = {};
  for (const name of ['intro', 'bio']) {
    const id = 'shape:' + name, r = compositionModuleWindow(scope.getComposition(), id);
    const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(id, candidate, options) };
    text[name] = addTextModule(target, profile, { frame: { left: r.left + 24, top: r.top + 32, width: r.width - 48, height: 160 } }, { visibility: 'PUBLIC' });
  }
  return { root, scope, storage, edit, text, fail: value => { failing = value; } };
}
const frame = compositionModuleWindow;
function bounded(value) {
  assert.ok(validCompositionArtwork(value));
  const { width, height, gap, padding } = compositionBentoSettings(value), area = value.canvas.area;
  const frames = value.cells.map(cell => frame(value, cell.id));
  for (const [i, a] of frames.entries()) {
    assert.ok(a.left >= area.left + padding && a.top >= area.top + padding);
    assert.ok(a.left + a.width <= area.left + width - padding + .001 && a.top + a.height <= area.top + height - padding + .001);
    for (const b of frames.slice(i + 1)) assert.ok(a.left + a.width + gap <= b.left + .001 || b.left + b.width + gap <= a.left + .001
      || a.top + a.height + gap <= b.top + .001 || b.top + b.height + gap <= a.top + .001);
  }

}
function retainedText(before, after, text) {
  for (const [name, id] of Object.entries(text)) {
    const a = frame(before, id), b = frame(after, id);
    assert.equal(b.top - frame(after, 'shape:' + name).top, a.top - frame(before, 'shape:' + name).top, name + ' retains local text inset');
    assert.equal(b.height, a.height, name + ' retains text box height');
  }
}
function historyAndReload(f, before, after) {
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(), before);
  assert.ok(f.scope.redo()); assert.deepEqual(f.scope.getComposition(), after);
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage: f.storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
  assert.deepEqual(restoreCompositionEditorDocument(projectCompositionEditorDocument(after)).canvas.texts, after.canvas.texts);
}


test('adding below the right region leaves header, left rows, and all existing text positions intact', () => {
  const f = fixture(), before = f.scope.getComposition();
  drawBesideCell(f.scope, 'shape:right', 'bottom', 'shape:new');
  const after = f.scope.getComposition();
  for (const id of ['shape:header', 'shape:intro', 'shape:portrait', 'shape:right', ...Object.values(f.text)]) assert.deepEqual(frame(after, id), frame(before, id));
  assert.deepEqual(frame(after, 'shape:bio'), frame(before, 'shape:bio'));
  assert.deepEqual(frame(after, 'shape:new'), { left: 511, top: 1164, width: 1266, height: 240 });
  assert.equal(after.canvas.area.height, 1420); bounded(after); f.scope.release();
});




test('repeated local additions preserve all existing sizes in increasingly complex layouts without mutating preview input', () => {
  const f = fixture(); let value = f.scope.getComposition();
  for (let i = 0; i < 11; i++) {
    const original = structuredClone(value), id = value.cells[(i * 3) % value.cells.length].id;
    const side = ['bottom', 'right', 'top', 'left'][i % 4], addedId = 'shape:added-' + i;
    const next = drawCompositionBentoCell(value, ...drawnCellArgs(value, side, addedId, id));
    assert.deepEqual(value, original); drawBesideCell(f.scope, id, side, addedId); value = f.scope.getComposition();
    for (const cell of value.cells) assert.deepEqual(frame(value, cell.id), frame(next, cell.id));
    for (const cell of original.cells) {
      assert.equal(frame(value, cell.id).width, frame(original, cell.id).width);
      assert.equal(frame(value, cell.id).height, frame(original, cell.id).height);
    }
    bounded(value);
  }
  assert.equal(value.cells.length, 16);
  assert.throws(() => drawBesideCell(f.scope, value.cells[0].id, 'bottom'), /room/);
  assert.deepEqual(f.scope.getComposition(), value);
  f.scope.release();
});

