import test from 'node:test';
import assert from 'node:assert/strict';
import { glideStep, glideTarget } from './zoomGlide.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const run = (left, frames) => frames.reduce((rest, elapsed) => rest - glideStep(rest, elapsed), left);

test('a glide covers the same distance at any frame rate, and most of it within 150 ms', () => {
  near(run(1, [16, 16]), run(1, [32]));
  near(run(1, Array(12).fill(8)), run(1, Array(3).fill(32)));
  assert.ok(run(1, Array(9).fill(16)) < .1);
});

test('a glide only moves towards its end and lands on it', () => {
  let left = .2, frames = 0;
  while (left && frames++ < 60) {
    const next = left - glideStep(left, 16);
    assert.ok(next >= 0 && next < left);
    left = next;
  }
  assert.equal(left, 0);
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
