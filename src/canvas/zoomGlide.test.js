import test from 'node:test';
import assert from 'node:assert/strict';
import { glideStep, glideTarget } from './zoomGlide.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const run = (left, frames, speed = 0) => frames.reduce(([rest, now], elapsed) => glideStep(rest, now, elapsed), [left, speed]);

test('a glide covers the same distance at any frame rate, and most of it within 300 ms', () => {
  near(run(1, [16, 16])[0], run(1, [32])[0]);
  near(run(1, Array(12).fill(8))[0], run(1, Array(3).fill(32))[0]);
  assert.ok(run(1, Array(18).fill(16))[0] < .1);
});

test('a glide starts gently, only moves towards its end and never passes it', () => {
  const frames = Array.from({ length: 60 }, (_, index) => run(1, Array(index + 1).fill(16)));
  assert.ok(1 - frames[0][0] < frames[2][0] - frames[4][0]);
  frames.forEach(([rest, speed], index) => assert.ok(rest > 0 && speed > 0 && rest < (frames[index - 1]?.[0] ?? 1)));
});

test('a wheel that keeps turning keeps the picture moving', () => {
  let left = 0, speed = 0;
  const speeds = [];
  for (let notch = 0; notch < 8; notch++) {
    left += 1;
    for (let frame = 0; frame < 20; frame++) { [left, speed] = glideStep(left, speed, 10); if (notch > 3) speeds.push(speed); }
  }
  assert.ok(Math.min(...speeds) > Math.max(...speeds) / 3);
});

test('steps add up, and turning around starts from where the picture is', () => {
  near(glideTarget(Math.log(1.2), 1.2), Math.log(1.44));
  near(glideTarget(Math.log(1.5), 1 / 1.2), -Math.log(1.2));
});

test('a glide never aims past the smallest or largest scale', () => {
  near(glideTarget(0, 3, { min: .5, max: 2 }), Math.log(2));
  near(glideTarget(0, .1, { min: .5, max: 2 }), Math.log(.5));
  assert.equal(glideTarget(0, 1.2, { min: .5, max: 1 }), 0);
  // A picture already beyond the range may come back, but not go further.
  assert.equal(Math.abs(glideTarget(0, 1.2, { min: .1, max: .8 })), 0);
});
