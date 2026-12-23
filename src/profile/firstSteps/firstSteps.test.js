import assert from 'node:assert/strict';
import test from 'node:test';
import { currentFirstStep, profilePageTiles } from './firstSteps.js';

const tile = (id, members = []) => ({ id, members });
const page = (id, cells) => ({
  id,
  content: { cells, canvas: { shapes: cells.map(cell => ({ id: cell.id, opacity: 1 })) } },
});
const rows = (...compositions) => ({ compositions: JSON.stringify({ compositions }) });

test('without a Profile page there are no tiles to count', () => {
  assert.equal(profilePageTiles({ compositions: null }), null);
  assert.equal(profilePageTiles({ compositions: '{' }), null);
  assert.equal(profilePageTiles(rows(page('composition:main', [tile('a')]))), null);
});

test('only the tiles of the Profile page count', () => {
  const other = page('composition:main', [tile('x', ['image:x'])]);
  const landing = page('composition:landing', [tile('a', ['image:a']), tile('b')]);
  assert.deepEqual(profilePageTiles(rows(other, landing)), { total: 2, filled: 1, empty: 1 });
});

test('filling comes first, until every tile is filled', () => {
  assert.equal(currentFirstStep({ tiles: null }), 'fill');
  assert.equal(currentFirstStep({ tiles: { total: 2, filled: 1, empty: 1 } }), 'fill');
  assert.equal(currentFirstStep({ tiles: { total: 2, filled: 2, empty: 0 } }), 'look');
});

test('publishing comes after looking, also with tiles still empty', () => {
  assert.equal(currentFirstStep({ tiles: { total: 1, filled: 1, empty: 0 }, looked: true }), 'publish');
  assert.equal(currentFirstStep({ tiles: { total: 2, filled: 1, empty: 1 }, looked: true }), 'publish');
});

test('an empty page is never ready to publish', () => {
  assert.equal(currentFirstStep({ tiles: { total: 2, filled: 0, empty: 2 }, looked: true }), 'fill');
  assert.equal(currentFirstStep({ tiles: null, looked: true }), 'fill');
});
