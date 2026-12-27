import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt } from './signInEye.js';

// The inside of the white, and the pupil as drawn.
const WHITE = { x: 34.3, y: 26.1, radius: 46.5 };
const PUPIL = { x: 57.4, y: 15.9, radius: 12.8 };

test('the pupil stays in the eye and in the drawing, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      const at = { x: PUPIL.x + moved.x, y: PUPIL.y + moved.y };
      assert.ok(Math.hypot(at.x - WHITE.x, at.y - WHITE.y) + PUPIL.radius < WHITE.radius - 7, `${x},${y}`);
      assert.ok(at.x > PUPIL.radius && at.y > PUPIL.radius, `${x},${y}`);
    }
  }
});

test('it looks towards the point', () => {
  assert.ok(lookAt(34, 900).y > 30);
  assert.ok(lookAt(-900, 26).x < -35);
  const nearby = lookAt(35, 27);
  assert.ok(Math.abs(nearby.x + 23) < 1 && Math.abs(nearby.y - 10) < 1);
});
