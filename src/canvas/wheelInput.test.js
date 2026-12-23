import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelInput } from './wheelInput.js';
import { EASE_MS } from './zoomGlide.js';

test('a wheel zooms with or without Ctrl, and a line-based wheel as fast as a pixel-based one', () => {
  const notch = wheelInput({ deltaY: 100, deltaMode: 0 });
  assert.ok(notch.ease === EASE_MS && notch.factor > .8 && notch.factor < .85);
  assert.deepEqual(wheelInput({ deltaY: 100, deltaMode: 0, ctrlKey: true }), notch);
  assert.ok(Math.abs(wheelInput({ deltaY: 3, deltaMode: 1 }).factor - notch.factor) < .01);
  assert.ok(wheelInput({ deltaY: -100, deltaMode: 0 }).factor > 1);
});

test('small trackpad amounts follow at once, and a hard flick is limited', () => {
  const small = wheelInput({ deltaY: -4, deltaX: 3, deltaMode: 0 });
  assert.ok(small.ease < EASE_MS / 2 && small.factor > 1 && small.factor < 1.01);
  assert.equal(wheelInput({ deltaY: -4, deltaMode: 0, ctrlKey: true }).ease, 0);
  assert.equal(wheelInput({ deltaY: 5000, deltaMode: 0 }).factor, wheelInput({ deltaY: 240, deltaMode: 0 }).factor);
});

test('Shift or a clear sideways swipe moves sideways and does not zoom', () => {
  assert.deepEqual(wheelInput({ deltaY: 100, deltaMode: 0, shiftKey: true }), { sideways: 100, factor: 1, ease: EASE_MS });
  const swipe = wheelInput({ deltaX: 30, deltaY: 4, deltaMode: 0 });
  assert.ok(swipe.sideways === 30 && swipe.factor === 1);
});
