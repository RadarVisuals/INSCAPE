import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from '../composition/compositionLayoutGenerator.js';
import { compositionModuleWindow, validCompositionArtwork } from '../composition/compositionEditorDocument.js';
import { createCompositionExample } from '../composition/compositionExample.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { replaceCellWork, swapCellContents, coverFrame } from './houseEdits.js';

const profile = '0x' + '6'.repeat(40);
function explorer() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 2 }, 7, scope.getGeneration());
  scope.applyStarter('explorer', scope.getGeneration());
  const artwork = createCompositionExample().imageModules[0].artwork;
  const put = (index, zoom) => {
    const cell = scope.getCells()[index].id, frame = compositionModuleWindow(scope.getComposition(), cell);
    const size = Math.max(frame.width, frame.height) * zoom;
    const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cell, candidate, opts) };
    return addImageModule(target, profile, { artwork, position: { left: frame.left, top: frame.top }, size: { width: size, height: size } });
  };
  return { scope, ids: [put(0, 1), put(2, 3)] };
}
function other() {
  const { artwork } = createCompositionExample().imageModules[0];
  return { ...artwork, asset: { ...artwork.asset, name: 'Other', media: { ...artwork.asset.media, url: 'https://example.com/other.webp' } } };
}

test('a new work in an explored cell takes the old one\'s place, and its details follow', () => {
  const { scope, ids } = explorer();
  const value = scope.getComposition(), cells = value.cells;
  const next = replaceCellWork(value, cells[0].id, other());
  for (const id of ids) assert.equal(next.imageModules.find(image => image.id === id).artwork.asset.media.url, 'https://example.com/other.webp');
  assert.ok(validCompositionArtwork(next));
  const plain = replaceCellWork(value, cells[2].id, other());
  assert.notEqual(plain.imageModules.find(image => image.id === ids[0]).artwork.asset.media.url, 'https://example.com/other.webp', 'a detail changes alone');
  assert.equal(replaceCellWork(value, cells[1].id, other()), null, 'an empty cell has nothing to replace');
});

test('two cells trade what they hold and keep what they are', () => {
  const { scope, ids } = explorer();
  const value = scope.getComposition(), [explored, story] = value.cells;
  const next = swapCellContents(value, explored.id, story.id);
  const [a, b] = next.cells;
  assert.deepEqual(a.members, []);
  assert.deepEqual(b.members, [ids[0]]);
  assert.equal(a.opens, 'explore', 'the slot keeps what it opens');
  const cell = compositionModuleWindow(next, b.id), work = compositionModuleWindow(next, ids[0]);
  assert.ok(work.left >= cell.left - 0.5 && work.top >= cell.top - 0.5 && work.left + work.width <= cell.left + cell.width + 0.5);
  assert.ok(validCompositionArtwork(next));
});

test('a work covers its cell', () => {
  assert.deepEqual(coverFrame({ left: 0, top: 0, width: 200, height: 100 }, 50, 50), { left: 0, top: -50, width: 200, height: 200 });
});
