import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { compositionModuleWindow, validCompositionArtwork, projectCompositionEditorDocument, reconcileCompositionCells } from './compositionEditorDocument.js';
import { compositionPages, compositionPageDocument, mergeCompositionPage, duplicateCompositionPage, addCompositionPage,
  deleteCompositionPage, moveCompositionPage, setCompositionPageSettings, setCompositionPagesBento, compositionRoom, validCompositionRoom, ROOM_DEFAULTS,
  addCompositionChapter, compositionChapters, chapterOfPage, CHAPTER_PAGE_LIMIT } from './compositionPages.js';
import { setCompositionBentoSettings, setCompositionCellDepth, setCompositionCellOpens } from './compositionBento.js';
import { reconcileArtworkLayers } from '../saving/domain/artworkLayers.js';
import { swapCompositionBentoCells } from './compositionBentoGrid.js';
import { mergeCompositionCells } from './compositionCellStructure.js';
import { moveCompositionMembers } from './compositionCellMembership.js';
import { createArticle } from '../text/domain/article.js';

const ids = { page: n => `page:test-${n}`, cell: n => `shape:00000000-0000-4000-8000-00000000000${n}` };
const starter = () => createStudioComposition('photographer');

test('a scape without pages is its own first page', () => {
  const value = starter();
  assert.equal(compositionPages(value).length, 1);
  assert.equal(compositionPages(value)[0].placements.length, value.cells.length);
  assert.equal(compositionPageDocument(value, 0), value);
});

test('duplicating a page shares its cells, and moving a cell on the copy leaves the original', () => {
  const value = duplicateCompositionPage(starter(), 0, ids.page(2));
  assert.ok(validCompositionArtwork(value));
  assert.equal(value.pages.length, 2);
  const [first, second] = value.cells;
  const before = compositionPageDocument(value, 1);
  const after = reconcileCompositionCells(before, swapCompositionBentoCells(before, first.id, second.id), { moveContents: true });
  const merged = mergeCompositionPage(value, 1, before, after);
  assert.ok(validCompositionArtwork(merged));
  // The same cells, in other places on page 2 only.
  assert.equal(merged.cells.length, value.cells.length);
  assert.deepEqual(merged.pages[0].placements, value.pages[0].placements);
  const frame = (page, id) => merged.pages[page].placements.find(item => item.cellId === id).frame;
  assert.notDeepEqual(frame(1, first.id), frame(0, first.id));
  // Each page reads back with its own frames.
  assert.deepEqual(compositionModuleWindow(compositionPageDocument(merged, 0), first.id), frame(0, first.id));
  assert.deepEqual(compositionModuleWindow(compositionPageDocument(merged, 1), first.id), frame(1, first.id));
});

test('a new page brings one empty cell; deleting it removes only that cell', () => {
  const value = addCompositionPage(starter(), 0, { pageId: ids.page(2), cellId: ids.cell(9) });
  assert.ok(validCompositionArtwork(value));
  assert.equal(value.cells.length, starter().cells.length + 1);
  const page = compositionPageDocument(value, 1);
  assert.deepEqual(page.cells.map(cell => cell.id), [ids.cell(9)]);
  const removed = deleteCompositionPage(value, 1);
  assert.ok(validCompositionArtwork(removed));
  assert.equal(removed.cells.length, starter().cells.length);
  assert.ok(!removed.shapes.some(shape => shape.id === ids.cell(9)));
  assert.throws(() => deleteCompositionPage(removed, 0), /at least one page/);
});

test('a new page\'s cell can be seen, also where the scape\'s first cell is the unpainted profile card', () => {
  const house = createStudioComposition('musician');
  assert.equal(house.shapes.find(shape => shape.id === house.cells[0].id).opacity, 0);
  const value = addCompositionPage(house, 0, { pageId: ids.page(2), cellId: ids.cell(9) });
  assert.ok(validCompositionArtwork(value));
  const { color, opacity, grain } = value.shapes.find(shape => shape.id === ids.cell(9));
  assert.deepEqual({ color, opacity, grain }, { color: '#808080', opacity: 0.25, grain: undefined });
});

test('removing a shared cell from one page keeps it on the other', () => {
  const value = duplicateCompositionPage(starter(), 0, ids.page(2));
  const target = value.cells[0];
  const before = compositionPageDocument(value, 1);
  const candidate = { ...before, cells: before.cells.filter(cell => cell.id !== target.id),
    shapes: before.shapes.filter(shape => shape.id !== target.id),
    canvas: { ...before.canvas, shapes: before.canvas.shapes.filter(shape => shape.id !== target.id) } };
  const after = reconcileCompositionCells(before, reconcileArtworkLayers(before, candidate));
  const merged = mergeCompositionPage(value, 1, before, after);
  assert.ok(validCompositionArtwork(merged));
  assert.ok(merged.cells.some(cell => cell.id === target.id));
  assert.ok(merged.pages[0].placements.some(item => item.cellId === target.id));
  assert.ok(!merged.pages[1].placements.some(item => item.cellId === target.id));
});

test('pages reorder and survive publication', () => {
  let value = addCompositionPage(starter(), 0, { pageId: ids.page(2), cellId: ids.cell(9) });
  value = moveCompositionPage(value, 1, 0);
  assert.equal(value.pages[0].id, ids.page(2));
  const published = projectCompositionEditorDocument(value);
  assert.equal(published.pages.length, 2);
  assert.ok(validCompositionArtwork(published, true));
});

test('room choices store only what differs from the defaults', () => {
  const value = starter();
  assert.deepEqual(compositionRoom(value), ROOM_DEFAULTS);
  const plain = setCompositionBentoSettings(value, { room: { ...ROOM_DEFAULTS, glass: false } });
  assert.deepEqual(plain.room, { glass: false });
  assert.equal(validCompositionArtwork(plain), true);
  assert.equal(validCompositionRoom({ glass: false }), true);
  assert.equal(validCompositionRoom({ glass: 'no' }), false);
  assert.equal(validCompositionRoom({ walls: true }), false);
});

test('a cell stands at its own depth on each page, and a page keeps its transition', () => {
  const value = duplicateCompositionPage(starter(), 0, ids.page(2));
  const target = value.cells[0];
  const before = compositionPageDocument(value, 1);
  const merged = mergeCompositionPage(value, 1, before, setCompositionCellDepth(before, target.id, 0.5));
  assert.ok(validCompositionArtwork(merged));
  const depthOn = page => compositionPageDocument(merged, page).cells.find(cell => cell.id === target.id).depth;
  assert.equal(depthOn(1), 0.5);
  assert.equal(depthOn(0), undefined);
  const set = setCompositionPageSettings(merged, 1, { name: ' Studio ' });
  assert.equal(set.pages[1].name, 'Studio');
  assert.equal(setCompositionPageSettings(set, 1, { name: null }).pages[1].name, undefined);
  assert.throws(() => setCompositionPageSettings(set, 1, { duration: 900 }), /available page setting/);
});

test('a cell that opens a page stops doing so when that page is deleted', () => {
  const value = duplicateCompositionPage(starter(), 0, ids.page(2));
  const target = value.cells[0];
  const linked = setCompositionCellOpens(value, target.id, { page: ids.page(2) });
  assert.ok(validCompositionArtwork(linked));
  assert.equal(setCompositionCellOpens(linked, target.id, 'work').cells[0].opens, 'work');
  assert.throws(() => setCompositionCellOpens(linked, target.id, { page: 'elsewhere' }), /page/);
  const removed = deleteCompositionPage(linked, 1);
  assert.equal(removed.cells.find(cell => cell.id === target.id).opens, undefined);
});

test('merging on one page a cell that another page still shows moves its contents into the merged cell', () => {
  const image = 'text:note', start = starter();
  const base = { ...start, texts: [{ id: image, article: createArticle('A note'), visibility: 'PUBLIC' }],
    canvas: { ...start.canvas, texts: [{ id: image, open: true, frame: { left: 40, top: 40, width: 200, height: 100 } }] },
    artworkLayers: [...start.artworkLayers, image] };
  const plan = base.cells.flatMap(cell => ['above', 'below', 'left', 'right'].map(direction => {
    try {
      const after = mergeCompositionCells(base, cell.id, direction);
      return { keep: cell.id, direction, gone: base.cells.find(other => !after.cells.some(item => item.id === other.id)).id };
    } catch { return null; }
  })).find(Boolean);
  const filled = reconcileCompositionCells(base, moveCompositionMembers(base, [image], plan.gone));
  const value = duplicateCompositionPage(filled, 0, ids.page(2));
  const before = compositionPageDocument(value, 1);
  const after = reconcileCompositionCells(before, mergeCompositionCells(before, plan.keep, plan.direction));
  const merged = mergeCompositionPage(value, 1, before, after);
  assert.ok(validCompositionArtwork(merged));
  assert.deepEqual(merged.cells.filter(cell => cell.members.includes(image)).map(cell => cell.id), [plan.keep]);
  // The cell that went is still on page 1, now empty.
  assert.ok(compositionPageDocument(merged, 0).cells.some(cell => cell.id === plan.gone));
});

test('changing the gap refits every page, not only the one in view', () => {
  const value = duplicateCompositionPage(starter(), 0, ids.page(2));
  const gapped = setCompositionPagesBento(value, view => setCompositionBentoSettings(view, { gap: 40 }));
  assert.ok(validCompositionArtwork(gapped));
  for (const index of [0, 1]) assert.notDeepEqual(gapped.pages[index].placements, value.pages[index].placements);
});

test('pages read in chapters: a named page starts one, and each chapter holds at most twelve pages', () => {
  let value = addCompositionPage(starter(), 0, { pageId: ids.page(2), cellId: ids.cell(8) });
  value = addCompositionChapter(value, 0, 'Wolkenstad', { pageId: ids.page(3), cellId: ids.cell(9) });
  assert.ok(validCompositionArtwork(value));
  assert.deepEqual(compositionChapters(value.pages).map(({ start, end, name }) => [start, end, name]), [[0, 1, ''], [2, 2, 'Wolkenstad']]);
  assert.equal(chapterOfPage(compositionChapters(value.pages), 1), 0);
  // A chapter after the first one starts after its last page.
  const third = addCompositionChapter(value, 0, '', { pageId: ids.page(4), cellId: ids.cell(7) });
  assert.deepEqual(third.pages.map(page => page.chapter), [undefined, undefined, 'Chapter 2', 'Wolkenstad']);
  // Removing the page that starts a chapter keeps the chapter: the next page starts it.
  const longer = duplicateCompositionPage(value, 2, ids.page(5));
  assert.equal(deleteCompositionPage(longer, 2).pages[2].chapter, 'Wolkenstad');
  // A full chapter takes no more pages, but a new chapter can always start.
  let full = value;
  for (let n = 1; n < CHAPTER_PAGE_LIMIT; n += 1) full = duplicateCompositionPage(full, 2, `page:full-${n}`);
  assert.ok(validCompositionArtwork(full));
  assert.throws(() => duplicateCompositionPage(full, 5, 'page:one-too-many'), /at most 12 pages/);
  assert.throws(() => setCompositionPageSettings(full, 2, { chapter: null }), /at most 12 pages/);
  assert.ok(validCompositionArtwork(addCompositionChapter(full, 5, 'Next', { pageId: 'page:next', cellId: ids.cell(6) })));
  assert.equal(validCompositionArtwork({ ...full, pages: full.pages.map(page => ({ ...page, chapter: undefined })).map(({ chapter: _c, ...page }) => page) }), false);
});

test('a chapter without a name is numbered by where it stands, not by how many there are', () => {
  const unnamed = (value, index, n) => addCompositionChapter(value, index, ' ', { pageId: ids.page(n), cellId: ids.cell(n) });
  const names = value => value.pages.map(page => page.chapter);
  const works = addCompositionChapter(starter(), 0, 'Works', { pageId: ids.page(2), cellId: ids.cell(2) });
  // Added from the landing it stands second, before Works.
  const second = unnamed(works, 0, 3);
  assert.deepEqual(names(second), [undefined, 'Chapter 2', 'Works']);
  // Added from the last chapter it stands fourth.
  assert.deepEqual(names(unnamed(second, 2, 4)), [undefined, 'Chapter 2', 'Works', 'Chapter 4']);
});

test('a new chapter is opened by a chapter tile whose page is gone, not by a tile that opens something', () => {
  const start = starter(), [stale, busy] = start.cells.map(cell => cell.id);
  const tiles = new Map([[stale, 'Chapter tile 1'], [busy, 'Chapter tile 2']]);
  let value = { ...start, shapes: start.shapes.map(shape => tiles.has(shape.id) ? { ...shape, name: tiles.get(shape.id) } : shape) };
  value = setCompositionCellOpens(value, stale, { page: 'page:gone' });
  value = setCompositionCellOpens(value, busy, 'work');
  value = addCompositionChapter(value, 0, 'Works', { pageId: ids.page(2), cellId: ids.cell(9) });
  assert.ok(validCompositionArtwork(value));
  const opened = id => value.pages[0].placements.find(item => item.cellId === id).opens;
  assert.deepEqual(opened(stale), { page: ids.page(2) });
  assert.equal(opened(busy), 'work');
});

// Landing (page 1), then chapter Works on pages 2-4; a cell on the landing opens Works.
function chaptered() {
  let value = addCompositionChapter(starter(), 0, 'Works', { pageId: ids.page(2), cellId: ids.cell(2) });
  value = duplicateCompositionPage(value, 1, ids.page(3));
  value = duplicateCompositionPage(value, 2, ids.page(4));
  const landing = value.pages[0];
  value.pages[0] = { ...landing, placements: landing.placements.map((item, i) => i ? item : { ...item, opens: { page: ids.page(2) } }) };
  return value;
}
const shape = value => compositionChapters(value.pages).map(chapter => [chapter.start, chapter.end]);
const opens = value => value.pages[0].placements[0].opens?.page;

test('a chapter keeps its name and its tile where pages move within it', () => {
  const down = moveCompositionPage(chaptered(), 1, 3);
  assert.deepEqual(shape(down), [[0, 0], [1, 3]], 'the first page moved down stays in its chapter');
  assert.equal(down.pages[1].chapter, 'Works');
  assert.equal(opens(down), down.pages[1].id, 'the tile opens the chapter, now from its new first page');
  const up = moveCompositionPage(chaptered(), 3, 1);
  assert.deepEqual(shape(up), [[0, 0], [1, 3]], 'a page dropped on the first page starts the chapter');
  assert.equal(up.pages[1].id, ids.page(4));
  assert.equal(up.pages[1].chapter, 'Works');
  assert.equal(opens(up), ids.page(4));
});

test('deleting a chapter\'s first page keeps its tile on the chapter', () => {
  const value = deleteCompositionPage(chaptered(), 1);
  assert.equal(value.pages[1].chapter, 'Works');
  assert.equal(opens(value), ids.page(3));
});
