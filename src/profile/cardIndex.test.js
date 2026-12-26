import test from 'node:test';
import assert from 'node:assert/strict';
import { indexLayout } from './cardIndex.js';

test('icons keep one size however large the card or however few there are', () => {
  assert.equal(indexLayout(330, 950, 2).icon, 72);
  assert.equal(indexLayout(330, 950, 16).icon, 72);
  assert.equal(indexLayout(1200, 950, 2).icon, 72);
});

test('icons get smaller to fit, and lose their names only on a low card', () => {
  assert.deepEqual(indexLayout(330, 250, 9), { icon: 52, columns: 5, named: true, across: 17.5, down: 14 });
  assert.equal(indexLayout(330, 60, 4).named, false);
  assert.equal(indexLayout(60, 60, 16).icon, 24);
});

test('on a phone many icons keep their names, and the index scrolls', () => {
  const { icon, columns, named } = indexLayout(330, 266, 16);
  assert.deepEqual({ icon, columns, named }, { icon: 48, columns: 5, named: true });
});

test('the icons spread over the width of the card', () => {
  const { icon, columns, across } = indexLayout(300, 950, 16);
  assert.equal(columns * icon + (columns - 1) * across, 300);
});

test('a card that is not measured yet has no index', () => assert.equal(indexLayout(0, 0, 3), null));
