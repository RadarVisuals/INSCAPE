import test from 'node:test';
import assert from 'node:assert/strict';
import { clipToLines } from './useTextExcerpt.js';

const line = (start, end) => ({ start, end, leading: end - start });

test('a word stays in sight when its box is a pixel or two lower than its line, or its cell cuts it', () => {
  const whole = { size: 48, start: 0, fade: 0 };
  assert.deepEqual(clipToLines([line(-1.5, 49.5)], { beginning: 0, available: 48 }), whole, 'rounding at this zoom');
  assert.deepEqual(clipToLines([line(0, 48)], { beginning: 0, available: 48 }), whole);
  assert.deepEqual(clipToLines([line(0, 48)], { beginning: 0, available: 30 }), { size: 30, start: 0, fade: 0 }, 'a cell lower than the line');
  assert.deepEqual(clipToLines([line(0, 48)], { beginning: 9, available: 39 }), { size: 39, start: 9, fade: 0 });
});

test('a longer text still ends after its last whole line', () => {
  const clip = clipToLines([line(0, 20), line(20, 40), line(40, 60)], { beginning: 0, available: 50 });
  assert.equal(clip.size, 40);
  assert.ok(clip.fade > 0);
});
