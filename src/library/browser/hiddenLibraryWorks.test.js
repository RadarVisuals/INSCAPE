import assert from 'node:assert/strict';
import test from 'node:test';
import { createHiddenWorks, readHiddenWorks } from './hiddenLibraryWorks.js';

function memoryStorage() {
  const items = new Map();
  return { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}

test('hidden works are kept per profile, and every list hears of them', () => {
  const storage = memoryStorage(), works = createHiddenWorks(storage);
  let heard = 0;
  works.subscribe(() => { heard += 1; });
  works.set('0xa', ['work:1', 'group:0xc'], true);
  works.set('0xa', ['work:1'], false);
  assert.equal(heard, 2);
  assert.deepEqual([...works.get('0xa')], ['group:0xc']);
  assert.deepEqual([...readHiddenWorks(storage, '0xa')], ['group:0xc']);
  assert.deepEqual([...works.get('0xb')], []);
});

test('a damaged saved list reads as nothing hidden', () => {
  const storage = memoryStorage();
  storage.setItem('inscape:library-hidden:0xa', '{oops');
  assert.deepEqual([...readHiddenWorks(storage, '0xa')], []);
});
