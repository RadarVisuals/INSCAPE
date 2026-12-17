import test from 'node:test';
import assert from 'node:assert/strict';
import { clampCamera, zoomCamera, compositionDetails, RESTING } from './compositionExplore.js';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow, projectCompositionEditorDocument } from './compositionEditorDocument.js';
import { createCompositionExample } from './compositionExample.js';
import { addImageModule } from '../image/imageModuleSession.js';

const artwork = { asset: { media: { url: 'ipfs://work', width: 2000, height: 1000 } }, transform: null, crop: null };
const work = (window, url = 'ipfs://work') => ({ artwork: { ...artwork, asset: { media: { ...artwork.asset.media, url } } }, window, alignment: undefined });

test('a camera keeps the cell covered and zooms about the point under the pointer', () => {
  const size = { width: 400, height: 200 };
  assert.deepEqual(clampCamera({ scale: 0.5, x: 30, y: 30 }, size), RESTING);
  const zoomed = zoomCamera(RESTING, 2, { x: 100, y: 50 }, size);
  assert.deepEqual(zoomed, { scale: 2, x: -100, y: -50 });
  assert.deepEqual(clampCamera({ scale: 2, x: -900, y: 10 }, size), { scale: 2, x: -400, y: 0 });
});

test('a cell showing a crop of the explored work turns the explorer to that crop', () => {
  // The explorer shows the whole work 800 x 400; the detail shows its top-right quarter.
  const explorer = { id: 'shape:big', opens: 'explore', frame: { left: 0, top: 0, width: 800, height: 400 } };
  const detail = { id: 'shape:detail', frame: { left: 1000, top: 0, width: 200, height: 100 } };
  const other = { id: 'shape:other', frame: { left: 1000, top: 200, width: 200, height: 100 } };
  const linked = { id: 'shape:linked', opens: { page: 'page:x' }, frame: { left: 1000, top: 400, width: 200, height: 100 } };
  const works = new Map([
    ['shape:big', work({ left: 0, top: 0, width: 800, height: 400 })],
    // The detail's window is the whole work at 400 x 200, cropped by its cell to the top-right quarter.
    ['shape:detail', work({ left: 800, top: 0, width: 400, height: 200 })],
    ['shape:other', work({ left: 1000, top: 200, width: 200, height: 100 }, 'ipfs://other')],
    ['shape:linked', work({ left: 1000, top: 400, width: 200, height: 100 })],
  ]);
  const details = compositionDetails([explorer, detail, other, linked], works);
  assert.deepEqual([...details.keys()], ['shape:detail']);
  assert.deepEqual(details.get('shape:detail'), { explorer: 'shape:big', camera: { scale: 2, x: -800, y: 0 } });
});

const profile = '0x' + '5'.repeat(40);
const WORK = 'https://example.com/work.webp';
function page() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 2 }, 7, scope.getGeneration());
  return scope;
}
// A page of the Work explorer template: the work, its story and three details.
function explorerPage() {
  const scope = page();
  scope.applyStarter('explorer', scope.getGeneration());
  return scope;
}
// A work from the Library dropped on a cell, as the editor places it.
function drop(scope, name, url = WORK) {
  const value = scope.getComposition(), cellId = named(value, name).id, frame = compositionModuleWindow(value, cellId);
  const { artwork } = createCompositionExample().imageModules[0];
  return addImageModule(scope, profile, { cellId, position: { left: frame.left, top: frame.top },
    size: { width: Math.round(frame.width), height: Math.round(frame.height) },
    artwork: { ...artwork, crop: null, asset: { ...artwork.asset, media: { ...artwork.asset.media, url } } } });
}
const named = (value, name) => value.cells.find(cell => value.shapes.find(shape => shape.id === cell.id).name === name);
const DETAILS = ['Detail 1', 'Detail 2', 'Detail 3'];
// The one work each of these cells holds.
function works(value, names = DETAILS) {
  return names.map(name => {
    const { members } = named(value, name);
    assert.equal(members.length, 1, `${name} holds one work`);
    return value.imageModules.find(image => image.id === members[0]);
  });
}
// What a visitor's page makes of it: the cells that turn the explored work.
function turns(value) {
  const frame = id => compositionModuleWindow(value, id);
  const shown = value.cells.filter(cell => cell.members.length).map(cell => {
    const image = value.imageModules.find(item => item.id === cell.members[0]);
    return [cell.id, { artwork: image.artwork, window: frame(image.id), alignment: undefined }];
  });
  return compositionDetails(value.cells.map(cell => ({ ...cell, frame: frame(cell.id) })), new Map(shown));
}

test('a work dropped on the explored cell fills the empty details with it, each closer on another part', () => {
  const scope = explorerPage();
  const placed = drop(scope, 'The work');
  const value = scope.getComposition(), explored = named(value, 'The work'), details = works(value);
  assert.deepEqual(explored.members, [placed]);
  assert.deepEqual(named(value, 'About the work').members, [], 'the story waits for words');
  for (const [index, image] of details.entries()) {
    assert.equal(image.artwork.asset.media.url, WORK);
    assert.deepEqual(compositionModuleWindow(value, image.id), compositionModuleWindow(value, named(value, DETAILS[index]).id), 'a detail fills its cell');
  }
  assert.equal(new Set(details.map(image => JSON.stringify(image.artwork.crop))).size, 3, 'three different crops');
  // For a visitor, each detail turns the explored work to its own part.
  const cameras = [...turns(value)].map(([id, turn]) => {
    assert.equal(turn.explorer, explored.id);
    assert.ok(DETAILS.some(name => named(value, name).id === id));
    assert.ok(turn.camera.scale > 1);
    return JSON.stringify(turn.camera);
  });
  assert.equal(new Set(cameras).size, 3);
  assert.ok(projectCompositionEditorDocument(value), 'the page can be published');
  assert.equal(scope.undo(), true);
  assert.ok(scope.getCells().every(cell => !cell.members.length), 'one Undo takes the work and its details away');
  scope.release();
});

test('details the maker filled are left alone', () => {
  const scope = explorerPage();
  const own = drop(scope, 'Detail 2', 'https://example.com/own.webp');
  const before = scope.getComposition().imageModules.find(image => image.id === own);
  drop(scope, 'The work');
  const value = scope.getComposition(), [first, second, third] = works(value);
  assert.deepEqual(second, before, 'the maker\'s own detail is as it was');
  assert.deepEqual([first, third].map(image => image.artwork.asset.media.url), [WORK, WORK]);
  assert.notDeepEqual(first.artwork.crop, third.artwork.crop);
  // An emptied detail stays empty until another work lands in the explored cell.
  scope.undo();
  assert.deepEqual(named(scope.getComposition(), 'Detail 1').members, []);
  scope.release();
});

test('details fill on the page the work lands on, not on a page that shows the same cells', () => {
  const scope = explorerPage();
  scope.editPages('duplicate', [0], scope.getGeneration());
  drop(scope, 'The work');
  assert.ok(works(scope.getComposition()).every(image => image.artwork.asset.media.url === WORK));
  scope.showPage(0);
  assert.ok(scope.getCells().every(cell => !cell.members.length), 'the other page still waits for its work');
  scope.release();
});

test('the Work explorer template shows a work already on the page in its details too', () => {
  const scope = page(), first = scope.getComposition();
  const placed = drop(scope, first.shapes.find(shape => shape.id === first.cells[0].id).name);
  scope.applyStarter('explorer', scope.getGeneration());
  const value = scope.getComposition();
  assert.deepEqual(named(value, 'The work').members, [placed]);
  assert.ok(works(value).every(image => image.artwork.asset.media.url === WORK));
  assert.ok(projectCompositionEditorDocument(value));
  scope.release();
});
