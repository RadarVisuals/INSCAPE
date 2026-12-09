import assert from 'node:assert/strict';
import test from 'node:test';
import { landingEntry } from './landingEntry.js';

const entry = (id, cells) => ({ id, draft: { cells } });

test('the first published scape with the profile card is the landing', () => {
  const plain = entry('composition:a', [{ id: 'shape:1' }]);
  const first = entry('composition:b', [{ id: 'shape:2', profileCard: true }]);
  const second = entry('composition:c', [{ id: 'shape:3', profileCard: true }]);
  assert.equal(landingEntry({ entries: [plain, first, second] }), first);
  assert.equal(landingEntry({ entries: [plain, entry('composition:d', undefined)] }), null);
  assert.equal(landingEntry(null), null);
});
