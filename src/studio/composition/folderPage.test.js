import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraft } from '../saving/domain/studioComposition.js';
import { assertValidStudioDraft } from '../saving/domain/studioDraft.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { createTextPresentation } from '../../publication/domain/canvasLayout.js';
import { createArticle } from '../text/domain/article.js';
import { addCompositionBentoStrip } from './compositionBentoEdge.js';
import { splitCompositionBentoCell } from './compositionBentoGrid.js';
import { setCompositionCellTile } from './compositionBento.js';
import { createCompositionExample } from './compositionExample.js';
import { compositionModuleWindow, reconcileCompositionCells, withCompositionModuleWindow } from './compositionEditorDocument.js';
import { withoutMenu } from './folderPage.js';
import { folderWorks, newFolder } from './folderWorks.js';

const { artwork } = createCompositionExample().imageModules[0];
const folder = count => newFolder(createStudioDraft('0x' + '6'.repeat(40)),
  Array.from({ length: count }, (_, index) => ({ ...artwork, id: `artwork:${index}` })));
const sizes = value => folderWorks(value).map(({ id }) => {
  const { width, height } = compositionModuleWindow(value, id);
  return [width, height];
});
const step = (before, after) => reconcileCompositionCells(before, after, { resizeContents: true, moveContents: true });

test('a folder without a menu cell is left alone', () => {
  const value = folder(3);
  assert.equal(withoutMenu(value), value);
});

test('a menu at the edge goes with its whole column, open space included, and every work keeps its size', () => {
  const start = folder(3), column = step(start, addCompositionBentoStrip(start, 'left', 'shape:menu'));
  const split = step(column, splitCompositionBentoCell(column, 'shape:menu', 'y', 'shape:open'));
  const shapes = split.shapes.map(shape => shape.id === 'shape:open' ? { ...shape, opacity: 0 } : shape);
  for (const old of [column, { ...split, shapes }].map(value => setCompositionCellTile(value, 'shape:menu', 'profile'))) {
    const value = withoutMenu(old);
    assertValidStudioDraft(value);
    assert.equal(value.cells.length, 3);
    assert.deepEqual(sizes(value), sizes(old));
    assert.ok(canvasArea(value.canvas).width < canvasArea(old.canvas).width);
    const left = Math.min(...value.cells.map(cell => compositionModuleWindow(value, cell.id).left));
    assert.ok(Math.abs(left - canvasArea(value.canvas).left - value.bento.padding) <= 1, 'the margin stays');
  }
});

test('a menu between the works gives its place to the cell beside it', () => {
  const start = folder(3), [first] = start.cells;
  const split = step(start, splitCompositionBentoCell(start, first.id, 'y', 'shape:menu'));
  const value = withoutMenu(setCompositionCellTile(split, 'shape:menu', 'profile'));
  assertValidStudioDraft(value);
  assert.deepEqual(compositionModuleWindow(value, first.id), compositionModuleWindow(start, first.id));
  assert.deepEqual(value.canvas.area, start.canvas.area);
});

test('a work larger than its cell, which cuts it off, does not keep the column there', () => {
  const start = folder(1), column = step(start, addCompositionBentoStrip(start, 'left', 'shape:menu'));
  const [{ id }] = folderWorks(column), frame = compositionModuleWindow(column, id);
  const wide = withCompositionModuleWindow(column, id, { ...frame, left: frame.left - 60, width: frame.width + 60 });
  const value = withoutMenu(setCompositionCellTile(wide, 'shape:menu', 'profile'));
  assertValidStudioDraft(value);
  assert.ok(canvasArea(value.canvas).width < canvasArea(column.canvas).width);
  assert.deepEqual(sizes(value), sizes(wide));
});

test('a text alone in the cell that grows shows more of its words, in the same spot', () => {
  const start = folder(3), [first] = start.cells;
  const split = step(start, splitCompositionBentoCell(start, first.id, 'y', 'shape:menu'));
  const old = setCompositionCellTile(split, 'shape:menu', 'profile'), id = 'text:words';
  const cell = compositionModuleWindow(old, first.id), { members } = old.cells.find(item => item.id === first.id);
  const frame = { left: cell.left + 20, top: cell.top + 20, width: cell.width - 40, height: cell.height - 40 };
  const only = { ...old, texts: [{ id, article: createArticle(), visibility: 'PRIVATE' }],
    imageModules: old.imageModules.filter(item => !members.includes(item.id)),
    artworkLayers: [...old.artworkLayers.filter(item => !members.includes(item)), id],
    cells: old.cells.map(item => item.id === first.id ? { ...item, members: [id] } : item),
    canvas: { ...old.canvas, texts: [{ ...createTextPresentation(id, 0), frame }],
      images: old.canvas.images?.filter(item => !members.includes(item.id)) } };
  const value = withoutMenu(only, { check: false }), grown = compositionModuleWindow(value, first.id);
  assert.ok(grown.height > cell.height);
  assert.deepEqual(compositionModuleWindow(value, id),
    { ...frame, top: grown.top + 20, height: frame.height + grown.height - cell.height });
});
