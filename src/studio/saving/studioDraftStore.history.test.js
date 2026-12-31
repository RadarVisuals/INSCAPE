import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore, studioDraftKey } from './studioDraftStore.js';
import { addShape } from '../shape/shapeSession.js';
import { addTextModule, saveTextModuleResult } from '../text/textSession.js';
import { setCompositionCellScape } from '../composition/scapeTiles.js';

const profileA = '0x1111111111111111111111111111111111111111';
const profileB = '0x2222222222222222222222222222222222222222';
const keyA = studioDraftKey(profileA);
function setup() {
  const records = new Map();
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  };
  const store = createStudioDraftStore({ profileAddress: profileA, storage });
  const editSubtitle = (index, subtitle) => {
    const draft = store.getDraft();
    if (draft.shapes?.length) draft.shapes[index].name = subtitle;
    else draft.identityPresentation.alias = subtitle;
    assert.equal(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }), true);
  };
  return { records, storage, store, editSubtitle };
}

test('returning to externally reordered Shapes discards history instead of editing the wrong Shape', () => {
  const { storage, store, editSubtitle } = setup();
  addShape(store, profileA); addShape(store, profileA);
  editSubtitle(1, 'Edited');
  store.reload();
  editSubtitle(0, 'Edited');
  const editedShapeId = store.getDraft().shapes[0].id;
  store.setProfileAddress(profileB);

  const otherTab = createStudioDraftStore({ profileAddress: profileA, storage });
  const reordered = otherTab.getDraft();
  [reordered.shapes[0], reordered.shapes[1]] = [reordered.shapes[1], reordered.shapes[0]];
  assert.equal(otherTab.commitCompletedOperation(reordered, { expectedGeneration: otherTab.getGeneration() }), true);
  const saved = storage.getItem(keyA);
  store.setProfileAddress(profileA);
  assert.notEqual(store.getDraft().shapes[0].id, editedShapeId);
  assert.deepEqual(store.getHistory(), { undo: null, redo: null });
  assert.equal(store.undo(), false);
  assert.deepEqual(store.getDraft(), reordered);
  assert.equal(storage.getItem(keyA), saved);
});

test('unchanged profiles retain independent undo and redo across switches', () => {
  const { store, editSubtitle } = setup();
  const beforeA = store.getDraft();
  editSubtitle(0, 'A edits');
  const afterA = store.getDraft();
  assert.equal(store.undo(), true);
  store.setProfileAddress(profileB);
  const beforeB = store.getDraft();
  editSubtitle(0, 'B edits');
  const afterB = store.getDraft();
  store.setProfileAddress(profileA);
  assert.equal(store.redo(), true);
  assert.deepEqual(store.getDraft(), afterA);
  assert.equal(store.undo(), true);
  assert.deepEqual(store.getDraft(), beforeA);
  store.setProfileAddress(profileB);
  assert.deepEqual(store.getDraft(), afterB);
  assert.equal(store.undo(), true);
  assert.deepEqual(store.getDraft(), beforeB);
});

for (const change of ['missing', 'corrupt', 'unavailable']) test(`a ${change} returning profile clears only its obsolete history without writing`, () => {
  const { records, storage, store, editSubtitle } = setup();
  const beforeAlias = store.getDraft().identityPresentation.alias;
  editSubtitle(0, 'A edits');
  store.setProfileAddress(profileB);
  editSubtitle(0, 'B edits');
  const savedB = store.getDraft();
  const getItem = storage.getItem;
  if (change === 'missing') records.delete(keyA);
  if (change === 'corrupt') records.set(keyA, '{unreadable');
  if (change === 'unavailable') storage.getItem = key => {
    if (key === keyA) throw new Error('read unavailable');
    return getItem(key);
  };
  const rawA = records.get(keyA);
  store.setProfileAddress(profileA);
  assert.deepEqual(store.getHistory(), { undo: null, redo: null });
  assert.equal(store.undo(), false);
  assert.equal(records.get(keyA), rawA, 'switching and rejected undo never overwrite saved bytes');
  storage.getItem = getItem;
  store.setProfileAddress(profileB);
  assert.deepEqual(store.getDraft(), savedB);
  assert.equal(store.undo(), true, 'another profile retains its own history');
  assert.equal(store.getDraft().identityPresentation.alias, beforeAlias);
});

test('an own text and tags replace those of the Universal Profile, and empty brings those back', () => {
  const { store } = setup();
  addShape(store, profileA);
  store.updateProfileWords({ about: ' Turning  feeling\ninto form. ', tags: ['artist', ' music ', 'artist', ''] });
  assert.deepEqual(store.getDraft().identityPresentation.bio, { mode: 'inscape', customText: 'Turning feeling into form.' });
  assert.deepEqual(store.getDraft().identityPresentation.tags, { includeOfficial: false, additional: ['artist', 'music'] });
  store.updateProfileWords({ about: '', tags: [] });
  assert.equal(store.getDraft().identityPresentation.bio.mode, 'official');
  assert.equal(store.getDraft().identityPresentation.tags.includeOfficial, true);
  assert.throws(() => store.updateProfileWords({ about: 'x'.repeat(481), tags: [] }), /480/);
});

test('typing in a row is one undo step, and a pause or another change starts a new one', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const { store } = setup();
  const first = addTextModule(store, profileA), second = addTextModule(store, profileA);
  const read = id => store.getSnapshot().texts.find(item => item.id === id);
  const title = id => read(id).article.title;
  const type = (id, words, pause = 100) => {
    for (let end = 1; end <= words.length; end++) {
      const text = read(id);
      const next = { ...text, article: { ...text.article, title: words.slice(0, end) } };
      assert.ok(saveTextModuleResult(store, profileA, text, next).saved);
      t.mock.timers.tick(pause);
    }
  };
  const start = title(first);

  type(first, 'Hello');
  t.mock.timers.tick(1000);
  type(first, 'Hello there');
  type(second, 'Other');
  store.undo();
  assert.equal(title(second), start, 'another text is its own step');
  store.undo();
  assert.equal(title(first), 'Hello', 'a pause starts a new step');
  store.undo();
  assert.equal(title(first), start);
  store.redo();
  assert.equal(title(first), 'Hello');
  type(first, 'Hello again');
  store.undo();
  assert.equal(title(first), 'Hello', 'typing after Undo or Redo is a new step');

  type(first, 'A long line without any pause at all', 500);
  store.undo();
  assert.notEqual(title(first), 'Hello', 'a long stretch never goes in one step');
});

test('Undo never brings back a tile that shows a scape deleted since', () => {
  const { store } = setup();
  const shown = store.createComposition('Shown');
  store.createComposition('Page', { start: 'grid' });
  const change = next => assert.equal(store.commitCompletedOperation(next, { expectedGeneration: store.getGeneration() }), true);
  change(setCompositionCellScape(store.getDraft(), store.getDraft().cells[0].id, { profileAddress: profileA, compositionId: shown }));
  const { links: _links, ...draft } = store.getDraft();
  change({ ...draft, cells: draft.cells.map(({ content: _content, ...cell }) => cell) });
  store.deleteCompositions([shown]);
  assert.equal(store.undo(), false);
  assert.equal(store.getHistory().undo, null);
  assert.ok(store.getDraft().cells.every(cell => !cell.content));
});
