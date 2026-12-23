import assert from 'node:assert/strict';
import test from 'node:test';
import { createPageWheel } from './pageWheel.js';

const step = (timeStamp, deltaY, more) => ({ deltaX: 0, deltaY, deltaMode: 0, timeStamp, ...more });

test('a stroke on a trackpad, with all it sends afterwards, is one page', () => {
  const wheel = createPageWheel();
  const stroke = Array.from({ length: 90 }, (_, index) => step(index * 16, Math.max(1, 160 - index * 2)));
  assert.equal(stroke.map(wheel).reduce((sum, value) => sum + value, 0), 1);
  assert.equal(wheel(step(90 * 16 + 200, 30)), 1);
});

test('a mouse wheel that keeps turning goes on page by page', () => {
  const wheel = createPageWheel();
  const turns = Array.from({ length: 20 }, (_, index) => wheel(step(index * 80, 120)));
  assert.deepEqual(turns.map((turn, index) => turn ? index : -1).filter(index => index >= 0), [0, 9, 18]);
});

test('sideways and back count too', () => {
  const wheel = createPageWheel();
  assert.equal(wheel(step(0, 0, { deltaX: -40 })), -1);
});
