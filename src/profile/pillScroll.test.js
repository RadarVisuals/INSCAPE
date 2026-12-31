import assert from 'node:assert/strict';
import test from 'node:test';
import { pillAfterScroll } from './pillScroll.js';

// A page of 2000 on a screen of 700, so it ends at 1300.
const scrollTo = (...places) => places.reduce(
  (pill, top) => pillAfterScroll(pill, { top, height: 2000, room: 700 }),
  { hidden: false, turned: 0 },
).hidden;

test('scrolling down hides the pill and scrolling up brings it back', () => {
  assert.equal(scrollTo(0, 100), true);
  assert.equal(scrollTo(0, 100, 400, 380), false);
});

test('a small movement changes nothing, however slowly it adds up', () => {
  assert.equal(scrollTo(0, 8), false);
  assert.equal(scrollTo(0, 100, 92), true);
  assert.equal(scrollTo(0, 5, 10, 15), true);
});

test('both ends show the pill, also while an iPhone bounces beyond them', () => {
  assert.equal(scrollTo(0, 100, 0), false);
  assert.equal(scrollTo(0, 100, 0, -60, -20, 0), false);
  assert.equal(scrollTo(0, 100, 1300), false);
  assert.equal(scrollTo(0, 100, 1300, 1360, 1320, 1300), false);
});

test('a room that cannot scroll keeps the pill', () => {
  const pill = pillAfterScroll({ hidden: true, turned: 40 }, { top: 0, height: 700, room: 700 });
  assert.equal(pill.hidden, false);
});
