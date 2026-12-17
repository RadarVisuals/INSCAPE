import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from '../composition/compositionLayoutGenerator.js';
import { compositionModuleWindow, validCompositionArtwork } from '../composition/compositionEditorDocument.js';
import { createCompositionExample } from '../composition/compositionExample.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { replaceCellWork, swapCellContents, coverFrame } from './houseEdits.js';
import { placeWork } from './houseActions.js';

const profile = '0x' + '6'.repeat(40);
const OTHER = 'https://example.com/other.webp';
// A page of the Work explorer template: the work, its story and three details.
function emptyExplorer() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 2 }, 7, scope.getGeneration());
  scope.applyStarter('explorer', scope.getGeneration());
  return scope;
}
// The same page with a work in its explored cell, which fills the details too.
function explorer() {
  const scope = emptyExplorer(), artwork = createCompositionExample().imageModules[0].artwork;
  const cell = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), cell);
  const size = Math.max(frame.width, frame.height);
  const id = addImageModule(scope, profile, { cellId: cell, artwork, position: { left: frame.left, top: frame.top }, size: { width: size, height: size } });
  return { scope, id };
}
function other() {
  const { artwork } = createCompositionExample().imageModules[0];
  return { ...artwork, asset: { ...artwork.asset, name: 'Other', media: { ...artwork.asset.media, url: OTHER } } };
}
const mediaOf = image => image.artwork.asset.media.url;
const crops = value => value.cells.slice(2).map(cell => value.imageModules.find(image => image.id === cell.members[0]).artwork.crop);

test('a new work in an explored cell takes the old one\'s place, and its details follow', () => {
  const { scope, id } = explorer();
  const value = scope.getComposition(), cells = value.cells;
  assert.equal(value.imageModules.length, 4, 'the work and its three details');
  const next = replaceCellWork(value, cells[0].id, other());
  assert.ok(next.imageModules.every(image => mediaOf(image) === OTHER));
  assert.deepEqual(crops(next), crops(value), 'each detail still looks at its own part');
  assert.ok(validCompositionArtwork(next));
  const plain = replaceCellWork(value, cells[2].id, other());
  assert.deepEqual(plain.imageModules.filter(image => mediaOf(image) === OTHER).map(image => image.id), cells[2].members, 'a detail changes alone');
  assert.equal(replaceCellWork(value, cells[1].id, other()), null, 'an empty cell has nothing to replace');
  assert.equal(mediaOf(value.imageModules.find(image => image.id === id)), mediaOf(createCompositionExample().imageModules[0]));
});

test('a work placed on the explored cell of the Profile page fills its details, and the next work takes all their places', () => {
  const scope = emptyExplorer(), explored = scope.getCells()[0].id;
  placeWork(scope, 0, explored, createCompositionExample().imageModules[0].artwork);
  const first = scope.getComposition();
  assert.equal(first.imageModules.length, 4, 'the work and its three details');
  assert.equal(new Set(crops(first).map(crop => JSON.stringify(crop))).size, 3, 'three different crops');
  // The maker empties a detail; the next work fills it again.
  const [emptied] = first.cells[3].members;
  assert.ok(scope.commitCompletedOperation({ ...scope.getDraft(), imageModules: first.imageModules.filter(image => image.id !== emptied),
    canvas: { ...first.canvas, imageModules: first.canvas.imageModules.filter(item => item.id !== emptied) } },
  { expectedGeneration: scope.getGeneration() }));
  assert.deepEqual(scope.getCells()[3].members, []);
  placeWork(scope, 0, explored, other());
  const second = scope.getComposition();
  assert.equal(second.imageModules.length, 4);
  assert.ok(second.imageModules.every(image => mediaOf(image) === OTHER));
  assert.deepEqual(crops(second), crops(first));
  assert.ok(validCompositionArtwork(second));
  scope.release();
});

test('two cells trade what they hold and keep what they are', () => {
  const { scope, id } = explorer();
  const value = scope.getComposition(), [explored, story] = value.cells;
  const next = swapCellContents(value, explored.id, story.id);
  const [a, b] = next.cells;
  assert.deepEqual(a.members, []);
  assert.deepEqual(b.members, [id]);
  assert.equal(a.opens, 'explore', 'the slot keeps what it opens');
  const cell = compositionModuleWindow(next, b.id), work = compositionModuleWindow(next, id);
  assert.ok(work.left >= cell.left - 0.5 && work.top >= cell.top - 0.5 && work.left + work.width <= cell.left + cell.width + 0.5);
  assert.ok(validCompositionArtwork(next));
});

test('a work covers its cell', () => {
  assert.deepEqual(coverFrame({ left: 0, top: 0, width: 200, height: 100 }, 50, 50), { left: 0, top: -50, width: 200, height: 200 });
});
