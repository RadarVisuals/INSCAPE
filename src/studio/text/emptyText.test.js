import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { addTextModule, saveTextModule } from './textSession.js';
import { newText, removeEmptyText } from './emptyText.js';

const PROFILE = `0x${'1'.repeat(40)}`;

function withNewText() {
  const entries = new Map();
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
  const store = createStudioDraftStore({ profileAddress: PROFILE, storage });
  store.createComposition('Scape');
  const id = addTextModule(store, PROFILE);
  return { store, created: newText(store, id) };
}

const texts = store => store.getDraft().texts || [];
const edit = (store, change) => {
  const [record] = texts(store);
  saveTextModule(store, PROFILE, record, { ...record, article: { ...record.article, ...change } });
};
const words = { content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] } };
const nothing = { content: { type: 'doc', content: [{ type: 'paragraph' }] } };
const leave = ({ store, created }) => removeEmptyText(store, PROFILE, created);

test('a new text left empty goes, and takes no undo step with it', () => {
  const scape = withNewText();
  assert.equal(leave(scape), true);
  assert.deepEqual(texts(scape.store), []);
  assert.equal(scape.store.getHistory().undo, null);
});

test('a text that was written and emptied again goes too, and undo brings it back', () => {
  const scape = withNewText();
  edit(scape.store, words);
  edit(scape.store, nothing);
  assert.equal(leave(scape), true);
  assert.deepEqual(texts(scape.store), []);
  scape.store.undo();
  assert.equal(texts(scape.store).length, 1);
});

test('words, a colour of its own and words that Redo can bring back all stay', () => {
  const written = withNewText();
  edit(written.store, words);
  assert.equal(leave(written), false);

  const coloured = withNewText();
  edit(coloured.store, { appearance: { ...texts(coloured.store)[0].article.appearance, background: '#ff0000' } });
  assert.equal(leave(coloured), false);

  const undone = withNewText();
  edit(undone.store, words);
  undone.store.undo();
  assert.equal(leave(undone), false);
  for (const { store } of [written, coloured, undone]) assert.equal(texts(store).length, 1);
});

test('taking an empty text away leaves the place of a text added after it alone', () => {
  const scape = withNewText();
  const frame = { left: 900, top: 500, width: 320, height: 200 };
  const added = addTextModule(scape.store, PROFILE, { frame });
  const place = () => scape.store.getDraft().canvas.texts.find(text => text.id === added);
  const before = place();
  assert.equal(leave(scape), true);
  assert.deepEqual(place(), before);
});
