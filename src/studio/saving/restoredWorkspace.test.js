import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDraft } from './domain/studioComposition.js';
import { appendComposition, createCompositionCollection, MAX_COMPOSITIONS } from './domain/compositionCollection.js';
import { addArticle, createEmptyWriting, createWritingArticle } from '../../writing/domain/writingCollection.js';
import { restoredWorkspace } from './studioBackup.js';
import { workLostByReplacing } from './workspaceBackupMerge.js';

const profile = `0x${'1'.repeat(40)}`;
const EMPTY = { library: null, compositions: null, textRecovery: null, writing: null };
const importKey = 'a'.repeat(32);

function scapes(ids, name = id => id) {
  const [first, ...others] = ids;
  let collection = createCompositionCollection(createStudioDraft(profile));
  Object.assign(collection.compositions[0], { id: `composition:${first}`, name: name(first) });
  for (const id of others) collection = appendComposition(collection, `composition:${id}`, name(id), createStudioDraft(profile));
  return { ...collection, activeId: `composition:${first}` };
}
const range = (from, to) => Array.from({ length: to - from }, (_, index) => `s${from + index}`);
const names = workspace => workspace.compositions.compositions.map(item => item.name);
const restore = options => restoredWorkspace({ profile, local: EMPTY, legacy: false, mode: 'replace', importKey, published: null, ...options });

test('published versions come along as copies while there is room', () => {
  const { workspace, leftOut } = restore({ incoming: { ...EMPTY, compositions: scapes(range(0, 3)) },
    published: scapes(range(0, 3), id => `${id} online`) });
  assert.equal(names(workspace).length, 6);
  assert.deepEqual(leftOut, []);
});

test('a backup that needs too many scapes keeps every draft and names what stays in the file', () => {
  for (const mode of ['replace', 'merge']) {
    const drafts = scapes(range(0, 20));
    const { workspace, leftOut } = restore({ mode, incoming: { ...EMPTY, compositions: drafts },
      published: scapes(range(5, 22), id => `${id} online`) });
    // The two that exist only online still come along.
    assert.deepEqual(names(workspace), [...range(0, 20), 's20 online', 's21 online']);
    assert.deepEqual(leftOut, range(5, 20).map(id => `${id} online`));
  }
});

test('a full Studio still gets all its drafts back', () => {
  const drafts = scapes(range(0, MAX_COMPOSITIONS));
  const { workspace, leftOut } = restore({ incoming: { ...EMPTY, compositions: drafts }, published: scapes(['only-online']) });
  assert.deepEqual(names(workspace), range(0, MAX_COMPOSITIONS));
  assert.deepEqual(leftOut, ['only-online']);
});

test('combining more drafts than fit is refused and says how many', () => {
  assert.throws(() => restore({ mode: 'merge', local: { ...EMPTY, compositions: scapes(range(0, 20)) },
    incoming: { ...EMPTY, compositions: scapes(range(20, 40)) } }), /needs 40 scapes and Studio can hold 30\. Your work has not been changed/u);
});

test('replacing names the work that only this device has', () => {
  const article = (id, title) => {
    const entry = createWritingArticle('2026-12-01T10:00:00.000Z', id);
    return { ...entry, article: { ...entry.article, title } };
  };
  const old = addArticle(createEmptyWriting(profile), article('article:one', 'Old'));
  const now = addArticle(old, article('article:two', 'Written today'));
  const backup = { ...EMPTY, compositions: scapes(['a', 'b']), writing: old };
  const device = { ...EMPTY, compositions: scapes(['a', 'b', 'c'], id => (id === 'b' ? 'b changed' : id)), writing: now };
  assert.deepEqual(workLostByReplacing(device, backup), ['b changed', 'c', 'Written today']);
  assert.deepEqual(workLostByReplacing(structuredClone(backup), backup), []);
  assert.deepEqual(workLostByReplacing(EMPTY, backup), []);
  assert.deepEqual(workLostByReplacing(device, EMPTY).length, 5);
});

test('work that cannot be read is named too', () => {
  const lost = workLostByReplacing({ ...EMPTY, writing: { version: 9 } }, EMPTY, ['compositions']);
  assert.deepEqual(lost, ['scapes that cannot be read', 'Writing that cannot be read']);
});
