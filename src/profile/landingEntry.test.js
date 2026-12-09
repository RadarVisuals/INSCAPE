import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryEntries, landingEntry } from './landingEntry.js';

test('the landing scape is the Profile page and stays out of the Gallery', () => {
  const work = { id: 'composition:a' }, landing = { id: 'composition:landing' };
  assert.equal(landingEntry({ entries: [work, landing] }), landing);
  assert.equal(landingEntry({ entries: [work] }), null);
  assert.equal(landingEntry(null), null);
  assert.deepEqual(galleryEntries([work, landing]), [work]);
});
