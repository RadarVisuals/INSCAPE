import assert from 'node:assert/strict';
import test from 'node:test';
import { readHiddenWorks, saveHiddenWorks } from './hiddenLibraryWorks.js';

function memoryStorage() {
  const items = new Map();
  return { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}

test('hidden works are kept per profile and read back', () => {
  const storage = memoryStorage();
  saveHiddenWorks(storage, '0xa', new Set(['work:1', 'group:0xc']));
  assert.deepEqual([...readHiddenWorks(storage, '0xa')], ['work:1', 'group:0xc']);
  assert.deepEqual([...readHiddenWorks(storage, '0xb')], []);
});

test('a damaged saved list reads as nothing hidden', () => {
  const storage = memoryStorage();
  storage.setItem('inscape:library-hidden:0xa', '{oops');
  assert.deepEqual([...readHiddenWorks(storage, '0xa')], []);
});
