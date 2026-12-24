import test from 'node:test';
import assert from 'node:assert/strict';
import { cardSlots } from './cardSlots.js';

const rows = slots => Object.values(Object.groupBy(slots, slot => Math.round(slot.top))).map(row => row.length);

test('the pictures follow the shape of the card', () => {
  assert.deepEqual(rows(cardSlots(800, 100, 6, 10)), [6]);
  assert.deepEqual(rows(cardSlots(420, 280, 6, 10)), [3, 3]);
  assert.deepEqual(rows(cardSlots(100, 800, 6, 10)), [1, 1, 1, 1, 1, 1]);
});

test('the last row reaches the edge as well', () => {
  const slots = cardSlots(300, 300, 5, 10);
  const last = slots.at(-1);
  assert.equal(Math.round(last.left + last.width), 300);
  assert.equal(Math.round(last.top + last.height), 300);
});
