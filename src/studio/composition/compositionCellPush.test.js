import { drawnCellArgs } from './fixtures/cellDrawing.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow, reconcileCompositionCells, projectCompositionEditorDocument, validCompositionArtwork } from './compositionEditorDocument.js';
import { compositionCellFrames, compositionBentoSettings, setCompositionBentoSettings } from './compositionBento.js';
import { resizeCompositionCell, setCompositionCellSize } from './compositionCellSizing.js';
import { pushCompositionCellFrames } from './compositionCellPush.js';
import { addTextModule } from '../text/textSession.js';
import { removeCompositionModule } from '../saving/removeCompositionModule.js';

const profile = '0x' + '7'.repeat(40);
function fixture() {
  const data = new Map(); let fail = false;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('Full'); data.set(key, value); }, removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage }), scope = createCompositionEditorScope(root);
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, width: 1440, height: 900, columns: 3, rows: 1 }, 42, scope.getGeneration());
  const value = root.getDraft(), cells = value.cells;
  cells.forEach((cell, i) => { value.canvas.shapes.find(s => s.id === cell.id).frame = { left: 24 + i * 344, top: 24, width: 320, height: 280 }; });
  assert.ok(root.commitCompletedOperation(value, { expectedGeneration: root.getGeneration() }));
  return { root, scope, storage, ids: cells.map(c => c.id), fail: value => { fail = value; }, edit: (action, ...args) => scope.editBento(action, args, scope.getGeneration()) };
}
function valid(value) {
  assert.ok(validCompositionArtwork(value));
  const { gap, padding } = compositionBentoSettings(value), area = value.canvas.area, frames = compositionCellFrames(value);
  for (const [i, a] of frames.entries()) {
    assert.ok(a.left >= area.left + padding - .001 && a.top >= area.top + padding - .001);
    assert.ok(a.left + a.width <= area.left + area.width - padding + .001 && a.top + a.height <= area.top + area.height - padding + .001);
    for (const b of frames.slice(i + 1)) assert.ok(a.left + a.width + gap <= b.left + .001 || b.left + b.width + gap <= a.left + .001
      || a.top + a.height + gap <= b.top + .001 || b.top + b.height + gap <= a.top + .001);
  }
}
function history(f, before, after) {
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(), before);
  assert.ok(f.scope.redo()); assert.deepEqual(f.scope.getComposition(), after);
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage: f.storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
  assert.ok(validCompositionArtwork(projectCompositionEditorDocument(after), true));
}





test('uneven branches and interlocking rectangles push deterministically without needing a closed subdivision', () => {
  const frames = [{ id: 'a', left: 0, top: 0, width: 100, height: 220 },
    { id: 'b', left: 120, top: 0, width: 100, height: 100 }, { id: 'c', left: 120, top: 120, width: 180, height: 100 },
    { id: 'd', left: 320, top: 0, width: 100, height: 220 }, { id: 'free', left: 0, top: 500, width: 40, height: 40 }];
  const original = structuredClone(frames);
  const after = pushCompositionCellFrames(frames, 'a', { ...frames[0], width: 250 }, 'right', 20);
  assert.deepEqual(frames, original);
  assert.deepEqual(after.find(r => r.id === 'free'), frames[4]);
  assert.equal(after.find(r => r.id === 'd').left, 470);
  for (const r of after.slice(1)) { const old = frames.find(o => o.id === r.id); assert.equal(r.width, old.width); assert.equal(r.height, old.height); }
  assert.deepEqual(pushCompositionCellFrames(frames, 'a', { ...frames[0], width: 250 }, 'right', 20), after);
});


