import test from 'node:test';
import assert from 'node:assert/strict';
import { indexLayout } from './cardIndex.js';

test('icons keep one size however large the card or however few there are', () => {
  assert.equal(indexLayout(330, 950, 2).icon, 72);
  assert.equal(indexLayout(330, 950, 16).icon, 72);
  assert.equal(indexLayout(1200, 950, 2).icon, 72);
});

test('icons get smaller to fit, and smallest on a low card', () => {
  assert.deepEqual(indexLayout(330, 200, 12), { icon: 56, columns: 4, across: (330 - 4 * 56) / 3, down: 14 });
  assert.equal(indexLayout(330, 40, 4).icon, 40);
  assert.equal(indexLayout(40, 40, 16).icon, 24);
});

test('icons that do not all fit stay large enough to press, and the index scrolls', () => {
  assert.equal(indexLayout(330, 120, 16).icon, 48);
});

test('the icons spread over the width of the card', () => {
  const { icon, columns, across } = indexLayout(300, 950, 16);
  assert.equal(columns * icon + (columns - 1) * across, 300);
});

test('a card that is not measured yet has no index', () => assert.equal(indexLayout(0, 0, 3), null));
