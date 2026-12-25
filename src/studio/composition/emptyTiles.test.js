import assert from 'node:assert/strict';
import test from 'node:test';
import { countTiles } from './emptyTiles.js';

const shape = (id, opacity = 1) => ({ id, opacity });

test('a page without tiles has nothing to fill', () => {
  assert.deepEqual(countTiles(undefined), { total: 0, filled: 0, empty: 0 });
  assert.deepEqual(countTiles({ canvas: {} }), { total: 0, filled: 0, empty: 0 });
});

test('a work, a scape and a link fill a tile; the profile tile needs nothing', () => {
  const cells = [
    { id: 'a', members: ['image:1'] },
    { id: 'b', members: [], tile: 'profile' },
    { id: 'c', members: [], content: 'link:1' },
    { id: 'd', members: [], href: 'https://example.com' },
    { id: 'e', members: [] },
  ];
  const content = { cells, canvas: { shapes: cells.map(cell => shape(cell.id)) } };
  assert.deepEqual(countTiles(content), { total: 4, filled: 3, empty: 1 });
});

test('space left open on purpose is not an empty tile', () => {
  const content = { cells: [{ id: 'a', members: [] }], canvas: { shapes: [shape('a', 0)] } };
  assert.deepEqual(countTiles(content), { total: 0, filled: 0, empty: 0 });
});
