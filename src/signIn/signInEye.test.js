import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt } from './signInEye.js';

test('the pupil stays in the white of the eye, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      assert.ok(moved.x >= -13 && moved.x <= 7 && moved.y >= -1 && moved.y <= 6, `${x},${y}`);
    }
  }
});

test('it looks towards the point, and less far when that is near', () => {
  assert.ok(lookAt(68, 900).y > 5);
  assert.ok(lookAt(-900, 77).x < -12);
  assert.deepEqual(lookAt(68, 77), { x: 0, y: 0 });
  assert.ok(lookAt(88, 77).x < 2);
});
