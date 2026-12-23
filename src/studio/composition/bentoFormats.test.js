import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { createBlankCompositionDraft } from '../saving/domain/studioDraft.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { BENTO_FORMATS, bentoFormatOf, bentoFormatsFor, fitBentoFormat } from './bentoFormats.js';
import { COMPOSITION_STARTERS } from './compositionStarters.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';

const size = value => [value.canvas.area.width, value.canvas.area.height];
const grid = (width, height) => createStudioComposition('grid', { width, height });
function editor(content) {
  const items = new Map(), profileAddress = '0x' + '3'.repeat(40);
  const store = createStudioDraftStore({ profileAddress, storage: { getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) } });
  const { version, ...rest } = content;
  assert.ok(store.commitCompletedOperation({ ...createBlankCompositionDraft(profileAddress), ...rest },
    { expectedGeneration: store.getGeneration() }));
  return createCompositionEditorScope(store);
}

test('a grid with another shape grows to the nearest format, and no cell gets smaller', () => {
  for (const [width, height, label, fitted] of [[1600, 1000, 'Landscape', [1778, 1000]], [2400, 1000, 'Landscape', [2400, 1350]],
    [1000, 1100, 'Square', [1100, 1100]], [900, 1440, 'Portrait', [900, 1600]]]) {
    const before = grid(width, height), after = fitBentoFormat(before, 'composition:one');
    assert.deepEqual(size(after), fitted);
    assert.equal(bentoFormatOf(after.canvas.area).label, label);
    for (const { id } of before.cells) {
      const old = compositionModuleWindow(before, id), now = compositionModuleWindow(after, id);
      assert.ok(now.width >= old.width && now.height >= old.height);
    }
    assert.equal(fitBentoFormat(after, 'composition:one'), after);
  }
});

test('the Profile page is always landscape; a scape without cells keeps any size', () => {
  assert.deepEqual(bentoFormatsFor(LANDING_ID).map(format => format.label), ['Landscape']);
  assert.deepEqual(size(fitBentoFormat(grid(1600, 1600), LANDING_ID)), [2844, 1600]);
  const free = createStudioComposition('empty', { width: 5000, height: 900 });
  assert.equal(fitBentoFormat(free, 'composition:one'), free);
});

test('every template has a fixed format', () => {
  for (const starter of COMPOSITION_STARTERS) assert.ok(bentoFormatOf(starter), starter.label);
  assert.equal(BENTO_FORMATS.length, 3);
});

test('fitting reaches every page in one Undo', () => {
  const scope = editor(grid(1600, 1000));
  scope.editPages('duplicate', [0], scope.getGeneration());
  scope.editBento('fitFormat', [], scope.getGeneration());
  for (const page of [0, 1]) {
    scope.showPage(page);
    const value = scope.getComposition(), { padding } = value.bento;
    const right = Math.max(...value.cells.map(cell => {
      const frame = compositionModuleWindow(value, cell.id);
      return frame.left + frame.width;
    }));
    assert.deepEqual(size(value), [1778, 1000]);
    assert.equal(right, 1778 - padding);
  }
  assert.ok(scope.undo());
  assert.deepEqual(size(scope.getComposition()), [1600, 1000]);
});

test('the first cell on a free canvas gives it a fixed format', () => {
  const scope = editor(createStudioComposition('empty', { width: 2400, height: 1000 }));
  scope.editBento('drawCell', ['shape:first', { left: 100, top: 100, width: 600, height: 400 }, 'right'], scope.getGeneration());
  assert.deepEqual(size(scope.getComposition()), [2400, 1350]);
});
