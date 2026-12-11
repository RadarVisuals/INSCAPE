import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { addTextModule, duplicateTextModule, saveTextModuleResult } from './textSession.js';

const profile = `0x${'4'.repeat(40)}`;
function fixture() {
  const values = new Map(); let fail = false;
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); values.set(key, value); } };
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  const id = addTextModule(store, profile, { position: { left: 100, top: 120 } });
  const source = store.getSnapshot().texts[0];
  assert.equal(saveTextModuleResult(store, profile, source, { ...source, article: { ...source.article,
    title: 'A complete article', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Retain this text.', marks: [{ type: 'bold' }] }] }] } } }).saved, true);
  return { store, storage, id, fail: value => { fail = value; } };
}

test('Text duplication retains the article in one undoable saved operation', () => {
  const { store, storage, id } = fixture();
  const source = store.getSnapshot().texts[0];
  const before = store.getDraft(), copyId = duplicateTextModule(store, profile, source, before.canvas);
  const after = store.getDraft(), copy = after.texts.find(item => item.id === copyId);
  assert.notEqual(copyId, id); assert.deepEqual(copy, { ...source, id: copyId });
  assert.deepEqual(after.texts[0], source);
  const window = after.canvas.texts.find(item => item.id === copyId), original = before.canvas.texts[0];
  assert.equal(window.frame.left, original.frame.left + 24);
  assert.equal(store.undo(), true); assert.deepEqual(store.getDraft(), before);
  assert.equal(store.redo(), true); assert.deepEqual(store.getDraft(), after);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), after);
});

test('Text duplication rejects stale sources, wrong profiles, capacity and failed storage without partial copies', () => {
  const { store, fail } = fixture(), source = store.getSnapshot().texts[0], before = store.getDraft();
  assert.throws(() => duplicateTextModule(store, 'wrong-profile', source), /no longer active/u);
  assert.throws(() => duplicateTextModule(store, profile, { ...source, visibility: 'PUBLIC' }), /Text changed/u);
  fail(true); assert.throws(() => duplicateTextModule(store, profile, source), /could not be saved/u); fail(false);
  assert.deepEqual(store.getDraft(), before);
  for (let index = 1; index < 16; index++) duplicateTextModule(store, profile, source);
  const full = store.getDraft();
  assert.throws(() => duplicateTextModule(store, profile, source), /At most 16/u);
  assert.deepEqual(store.getDraft(), full);
});
