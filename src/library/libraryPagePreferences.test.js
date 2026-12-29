import assert from 'node:assert/strict';
import test from 'node:test';
import { createLibraryPagePreferences } from './libraryPagePreferences.js';

test('the Library page opens as the maker left it, without the old search', () => {
  const items = new Map();
  const storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
  const open = role => createLibraryPagePreferences({ role, profile: '0xA', storage });
  open('destination').update(value => ({ ...value, startCategoryId: 'folder:1', assetSize: 120, query: 'blue' }));
  const { startCategoryId, assetSize, sort, query } = open('destination').getSnapshot();
  assert.deepEqual({ startCategoryId, assetSize, sort, query }, { startCategoryId: 'folder:1', assetSize: 120, sort: 'curated', query: '' });
  assert.equal(open('source').getSnapshot().startCategoryId, null);
});
