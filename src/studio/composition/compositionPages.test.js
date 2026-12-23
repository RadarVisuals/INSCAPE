import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { createBlankCompositionDraft } from '../saving/domain/studioDraft.js';
import { validCompositionArtwork, compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionPageDocument, compositionPageGroups, compositionPages, addCompositionPage, addCompositionGroup, duplicateCompositionPage,
  deleteCompositionPage, moveCompositionPage, moveCompositionGroup, renameCompositionGroup } from './compositionPages.js';
import { GROUP_LIMIT, PAGE_LIMIT } from './compositionPageRecords.js';
import { mergeBackup } from '../saving/workspaceBackupMerge.js';
import { LANDING_ID, appendComposition, assertValidCompositionCollection, createEmptyCompositionCollection } from '../saving/domain/compositionCollection.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const IMAGE = 'image:work';
function scape() {
  const { version, ...content } = createStudioComposition('grid', { width: 1200, height: 800 });
  const cell = content.cells[0], frame = compositionModuleWindow(content, cell.id);
  return { ...content,
    imageModules: [{ id: IMAGE, name: 'Work', width: 200, height: 200, artwork: null, visibility: 'PUBLIC' }],
    canvas: { ...content.canvas, imageModules: [{ id: IMAGE, open: true, position: { left: frame.left, top: frame.top } }] },
    artworkLayers: [...content.artworkLayers, IMAGE],
    cells: content.cells.map(item => item === cell ? { ...item, members: [IMAGE], slides: [[IMAGE]], swipeLink: 'swipe:one' } : item) };
}
function memory() {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
}
function editor(storage = memory()) {
  const store = createStudioDraftStore({ profileAddress: PROFILE, storage });
  if (!store.getSnapshot().cells?.length) {
    const draft = { ...createBlankCompositionDraft(PROFILE), ...scape() };
    assert.ok(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }));
  }
  return { store, storage, scope: createCompositionEditorScope(store) };
}
const cellIds = value => value.cells.map(cell => cell.id);

test('a new page holds one empty cell that fills the frame, and the first page stays as it was', () => {
  const before = scape(), next = addCompositionPage(before, 0);
  assert.ok(validCompositionArtwork(next));
  assert.equal(next.pages.length, 2);
  const [first, second] = [0, 1].map(index => compositionPageDocument(next, index));
  assert.deepEqual(cellIds(first), cellIds(before));
  assert.deepEqual(first.imageModules, before.imageModules);
  assert.equal(second.cells.length, 1);
  assert.deepEqual(second.imageModules, []);
  const { padding } = before.bento;
  assert.deepEqual(compositionModuleWindow(second, second.cells[0].id),
    { left: padding, top: padding, width: 1200 - 2 * padding, height: 800 - 2 * padding });
});

test('a duplicated page is independent: its cells, works and linked slides have their own ids', () => {
  const next = duplicateCompositionPage(scape(), 0);
  assert.ok(validCompositionArtwork(next));
  const [first, copy] = [0, 1].map(index => compositionPageDocument(next, index));
  assert.equal(copy.cells.length, first.cells.length);
  assert.ok(cellIds(copy).every(id => !cellIds(first).includes(id)));
  const cell = copy.cells.find(item => item.members.length);
  assert.deepEqual(cell.members, [copy.imageModules[0].id]);
  assert.deepEqual(cell.slides, [cell.members]);
  assert.notEqual(cell.members[0], IMAGE);
  assert.notEqual(cell.swipeLink, 'swipe:one');
});

test('pages move, and deleting one takes its cells and works along', () => {
  const three = addCompositionPage(duplicateCompositionPage(scape(), 0), 1);
  const ids = three.pages.map(page => page.id);
  assert.deepEqual(moveCompositionPage(three, 2, 0, 0).pages.map(page => page.id), [ids[2], ids[0], ids[1]]);
  const two = deleteCompositionPage(three, 0);
  assert.ok(validCompositionArtwork(two));
  assert.ok(!two.imageModules.some(image => image.id === IMAGE));
  const one = deleteCompositionPage(two, 1);
  assert.equal(one.pages, undefined);
  assert.ok(validCompositionArtwork(one));
  assert.throws(() => deleteCompositionPage(one, 0), /at least one page/);
});

// Per group its name and its pages, by id.
const grouped = value => compositionPageGroups(value).map(group => [group.name, ...group.pages.map(index => value.pages[index].id)]);

test('pages move between groups, and a group keeps its name when its first page leaves', () => {
  let value = renameCompositionGroup(addCompositionGroup(addCompositionPage(scape(), 0)), 0, '  Early   work ');
  value = renameCompositionGroup(value, 1, 'Now');
  const [bento, work, other] = value.pages.map(page => page.id);
  assert.deepEqual(grouped(value), [['Early work', bento, work], ['Now', other]]);
  const moved = moveCompositionPage(value, 0, 1, 1);
  assert.ok(validCompositionArtwork(moved));
  assert.deepEqual(grouped(moved), [['Early work', work], ['Now', other, bento]]);
  assert.deepEqual(compositionPageDocument(moved, 2).cells, compositionPageDocument(value, 0).cells);
  assert.deepEqual(grouped(moveCompositionGroup(value, 1, 0)), [['Now', other], ['Early work', bento, work]]);
  assert.deepEqual(grouped(deleteCompositionPage(value, 0)), [['Early work', work], ['Now', other]]);
  assert.deepEqual(grouped(moveCompositionPage(value, 2, 0, 0)), [['Early work', other, bento, work]]);
});

test('a scape stops at its page limit and its group limit', () => {
  let value = scape();
  for (let count = 1; count < GROUP_LIMIT; count += 1) value = addCompositionGroup(value);
  assert.ok(validCompositionArtwork(value));
  assert.throws(() => addCompositionGroup(value), /at most/);
  for (let count = GROUP_LIMIT; count < PAGE_LIMIT; count += 1) value = addCompositionPage(value, 0);
  assert.ok(validCompositionArtwork(value));
  assert.throws(() => addCompositionPage(value, 0), /at most/);
});

test('pages without a first group, or with a name that is no name, are refused', () => {
  const value = addCompositionPage(scape(), 0), [first, second] = value.pages;
  const { group: _group, ...loose } = first;
  for (const pages of [[loose, second], [{ ...first, group: 7 }, second], [{ ...first, group: ' x' }, second], [first, { ...second, group: 'x'.repeat(49) }]]) {
    assert.equal(validCompositionArtwork({ ...value, pages }), false);
  }
});

test('a layer on no page, on two pages or on an unknown page is refused', () => {
  const value = addCompositionPage(scape(), 0), [first, second] = value.pages;
  const [missing, ...rest] = first.layers;
  for (const pages of [[{ ...first, layers: rest }, second], [first, { ...second, layers: [...second.layers, missing] }],
    [first, { ...second, layers: [...second.layers, 'shape:gone'] }], [first, { ...second, id: first.id }]]) {
    assert.equal(validCompositionArtwork({ ...value, pages }), false);
  }
});

test('the editor edits one page and leaves the others alone', () => {
  const { scope } = editor();
  const first = structuredClone(scope.getComposition());
  scope.editPages('add', [0], scope.getGeneration());
  assert.equal(scope.getPage(), 1);
  const [cell] = scope.getCells();
  scope.editBento('splitCell', [cell.id, 'x', 'shape:half'], scope.getGeneration());
  assert.deepEqual(cellIds(scope.getComposition()), [cell.id, 'shape:half']);
  scope.showPage(0);
  assert.deepEqual(scope.getComposition(), { ...first });
  assert.equal(scope.getScape().cells.length, first.cells.length + 2);
});

test('deleting a cell only grows its neighbours on the same page', () => {
  const { scope } = editor();
  const first = structuredClone(scope.getComposition());
  scope.editPages('duplicate', [0], scope.getGeneration());
  const gone = scope.getCells().at(-1).id, draft = scope.getDraft();
  draft.shapes = draft.shapes.filter(shape => shape.id !== gone);
  draft.canvas.shapes = draft.canvas.shapes.filter(shape => shape.id !== gone);
  assert.ok(scope.commitCompletedOperation(draft, { expectedGeneration: scope.getGeneration() }));
  assert.equal(scope.getCells().length, first.cells.length - 1);
  scope.showPage(0);
  assert.deepEqual(scope.getComposition().canvas, first.canvas);
});

test('a new size or margin refits every page', () => {
  const { scope } = editor();
  scope.editPages('duplicate', [0], scope.getGeneration());
  scope.editBento('settings', [{ width: 1000, padding: 40 }], scope.getGeneration());
  const frames = index => {
    scope.showPage(index);
    const value = scope.getComposition();
    return value.cells.map(cell => compositionModuleWindow(value, cell.id));
  };
  assert.deepEqual(frames(0), frames(1));
  assert.equal(Math.min(...frames(0).map(frame => frame.left)), 40);
});

test('Undo returns to the page it changes, and a deleted page comes back whole', () => {
  const { scope } = editor();
  scope.editPages('add', [0], scope.getGeneration());
  const [cell] = scope.getCells();
  scope.editBento('splitCell', [cell.id, 'y', 'shape:half'], scope.getGeneration());
  scope.showPage(0);
  assert.ok(scope.undo());
  assert.equal(scope.getPage(), 1);
  assert.deepEqual(cellIds(scope.getComposition()), [cell.id]);
  scope.editPages('remove', [0], scope.getGeneration());
  assert.equal(compositionPages(scope.getScape()).length, 1);
  assert.ok(scope.undo());
  assert.equal(scope.getScape().pages.length, 2);
  scope.showPage(0);
  assert.equal(scope.getComposition().imageModules[0].id, IMAGE);
});

test('the page being edited stays in view while other pages change', () => {
  const { scope } = editor();
  scope.editPages('add', [0], scope.getGeneration());
  const { id } = scope.getScape().pages[1];
  const shown = () => scope.getScape().pages[scope.getPage()].id;
  scope.editPages('addGroup', [], scope.getGeneration());
  assert.equal(scope.getPage(), 2);
  scope.showPage(1);
  scope.editPages('move', [1, 1, 0], scope.getGeneration());
  assert.equal(shown(), id);
  scope.editPages('remove', [0], scope.getGeneration());
  assert.equal(shown(), id);
});

test('pages are still there after reopening Studio', () => {
  const { scope, storage } = editor();
  scope.editPages('duplicate', [0], scope.getGeneration());
  scope.editPages('addGroup', [], scope.getGeneration());
  scope.editPages('renameGroup', [1, 'Later'], scope.getGeneration());
  const saved = structuredClone(scope.getScape());
  assert.equal(compositionPageGroups(saved)[1].name, 'Later');
  assert.deepEqual(editor(storage).scope.getScape(), saved);
});

test('a template on one page leaves the size, margin and gap that all pages share', () => {
  const { scope } = editor();
  scope.editPages('add', [0], scope.getGeneration());
  const { bento, canvas: { area } } = scope.getScape(), first = compositionPageDocument(scope.getScape(), 0);
  scope.applyStarter('contents', scope.getGeneration());
  assert.equal(scope.getPage(), 1);
  assert.equal(scope.getCells().length, 5);
  assert.deepEqual(scope.getScape().bento, bento);
  assert.deepEqual(scope.getScape().canvas.area, area);
  assert.deepEqual(compositionPageDocument(scope.getScape(), 0), first);
  assert.ok(validCompositionArtwork(scope.getScape()));
});

test('combining a backup brings each page of another Profile page in as its own scape, once', () => {
  const landing = (content, name = 'Landing') => ({ ...appendComposition(
    createEmptyCompositionCollection(createBlankCompositionDraft(PROFILE)), LANDING_ID, name,
    { ...createBlankCompositionDraft(PROFILE), ...content }) });
  const paged = addCompositionGroup(duplicateCompositionPage(scape(), 0));
  const backup = { library: null, compositions: landing(paged), textRecovery: null };
  const combine = compositions => mergeBackup({ library: null, compositions, textRecovery: null }, backup, 'imported', 'key').workspace.compositions;
  const once = assertValidCompositionCollection(combine(landing(scape(), 'Mine')));
  assert.deepEqual(once.compositions.map(item => item.name), ['Mine', 'Landing (imported)', 'Landing, page 2', 'Landing, page 3']);
  assert.ok(once.compositions.every(item => !item.content.pages));
  once.compositions.slice(1).forEach((item, index) =>
    assert.deepEqual(cellIds(item.content), cellIds(compositionPageDocument(paged, index))));
  assert.deepEqual(combine(once), once);
  assert.deepEqual(combine(landing(paged)).compositions.map(item => item.content.pages.length), [3], 'the same page keeps its pages');
});
