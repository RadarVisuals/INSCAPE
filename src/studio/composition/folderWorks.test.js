import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraft } from '../saving/domain/studioComposition.js';
import { assertValidStudioDraft } from '../saving/domain/studioDraft.js';
import { createCompositionExample } from './compositionExample.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { applyCompositionBentoFrames } from './compositionBento.js';
import { reconcileCompositionCells } from './compositionEditorDocument.js';
import { addFolderWorks, folderRectangles, folderWorks, MAX_FOLDER_WORKS, moveFolderWork, newFolder, removeFolderWork } from './folderWorks.js';

const profile = '0x' + '6'.repeat(40);
const { artwork } = createCompositionExample().imageModules[0];
const works = names => names.map(name => ({ ...artwork, id: `artwork:${name}`, asset: { ...artwork.asset, name, media: { ...artwork.asset.media, url: `${artwork.asset.media.url}?${name}` } } }));
const names = Array.from({ length: MAX_FOLDER_WORKS }, (_, index) => `w${index}`);
const folder = count => newFolder(createStudioDraft(profile), works(names.slice(0, count)));
const inOrder = value => folderWorks(value).map(work => work.artwork.asset.name);
const frameOf = (value, cell) => compositionModuleWindow(value, cell.id);
const holding = (value, name) => value.cells.find(cell => cell.members.includes(folderWorks(value).find(work => work.artwork.asset.name === name).id));

function assertClosed(value) {
  assertValidStudioDraft(value);
  for (const work of value.imageModules) {
    const cell = value.cells.find(item => item.members.includes(work.id));
    assert.deepEqual(compositionModuleWindow(value, work.id), frameOf(value, cell), 'a work fills its cell');
  }
}

test('every number of works gives a page without overlap, up to its edges', () => {
  for (let count = 0; count <= MAX_FOLDER_WORKS; count++) {
    const all = folderRectangles(count);
    assert.equal(all.length, Math.max(1, count) + 1);
    all.forEach((a, index) => all.slice(index + 1).forEach(b => assert.ok(a.left + a.width + 16 <= b.left || b.left + b.width + 16 <= a.left
      || a.top + a.height + 16 <= b.top || b.top + b.height + 16 <= a.top, `${count}`)));
    assert.equal(Math.max(...all.map(item => item.left + item.width)), 1904);
    assert.equal(Math.max(...all.map(item => item.top + item.height)), 1064);
  }
});

test('a new folder holds the card and its works in the order they were picked', () => {
  for (const count of [1, 3, 4, 10, 15]) {
    const value = folder(count);
    assertClosed(value);
    assert.deepEqual(inOrder(value), names.slice(0, count));
    assert.equal(value.cells[0].tile, 'profile');
  }
  assert.throws(() => addFolderWorks(folder(15), works(['one more'])), /15 works at most/);
});

test('adding and taking out arranges the page again while its layout is untouched', () => {
  const grown = addFolderWorks(folder(3), works(['a', 'b']));
  assertClosed(grown);
  assert.deepEqual(inOrder(grown), ['w0', 'w1', 'w2', 'a', 'b']);
  assert.equal(frameOf(grown, grown.cells[1]).height, 1048);
  const less = removeFolderWork(removeFolderWork(grown, folderWorks(grown)[1].id), folderWorks(grown)[0].id);
  assertClosed(less);
  assert.deepEqual(inOrder(less), ['w2', 'a', 'b']);
  assert.equal(less.cells.length, 4);
});

test('the last work leaves an empty place, and the next one takes it', () => {
  const one = folder(1), empty = removeFolderWork(one, folderWorks(one)[0].id);
  assert.equal(empty.cells.length, 2);
  assert.deepEqual(inOrder(addFolderWorks(empty, works(['again', 'more']))), ['again', 'more']);
});

test('a layout the maker changed stays: only the cells involved change', () => {
  const start = folder(3), [, first, second, third] = start.cells;
  const widen = (cell, change) => ({ id: cell.id, ...frameOf(start, cell), ...change(frameOf(start, cell)) });
  const own = reconcileCompositionCells(start, applyCompositionBentoFrames(start, [
    widen(first, ({ width }) => ({ width: width + 100 })),
    widen(second, ({ left, width }) => ({ left: left + 100, width: width - 100 })),
  ]), { resizeContents: true, moveContents: true });
  const more = addFolderWorks(own, works(['new']));
  assertClosed(more);
  assert.deepEqual(frameOf(more, third), frameOf(own, third));
  assert.ok(frameOf(more, first).width < frameOf(own, first).width || frameOf(more, first).height < frameOf(own, first).height);
  const less = removeFolderWork(own, second.members[0]);
  assertClosed(less);
  assert.deepEqual(frameOf(less, start.cells[0]), frameOf(own, start.cells[0]));
  assert.equal(less.cells.length, 3);
});

test('another order moves the works through the places, with their captions', () => {
  const start = folder(5), captioned = { ...start, cells: start.cells.map(cell => cell === holding(start, 'w0') ? { ...cell, captions: ['Ghent'] } : cell) };
  const moved = moveFolderWork(captioned, folderWorks(captioned)[0].id, 2);
  assertClosed(moved);
  assert.deepEqual(inOrder(moved), ['w1', 'w2', 'w0', 'w3', 'w4']);
  assert.deepEqual(holding(moved, 'w0').captions, ['Ghent']);
  assert.equal(holding(moved, 'w1').captions, undefined);
  assert.deepEqual(moved.cells.map(cell => frameOf(moved, cell)), start.cells.map(cell => frameOf(start, cell)));
});

test('a row of strips takes, gives and orders works within its cell', () => {
  const start = folder(1), row = { ...start, cells: start.cells.map(cell => cell.members.length ? { ...cell, strips: true } : cell) };
  const more = addFolderWorks(row, works(['a', 'b']));
  assertClosed(more);
  assert.equal(more.cells.length, 2);
  const moved = moveFolderWork(more, folderWorks(more)[2].id, 0);
  assert.deepEqual(inOrder(moved), ['b', 'w0', 'a']);
  assert.deepEqual(inOrder(removeFolderWork(moved, folderWorks(moved)[1].id)), ['b', 'a']);
});
