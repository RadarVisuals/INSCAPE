import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt } from './signInEye.js';

// The round edge of the white and the black ball as drawn, from the eye's corner.
const WHITE = { x: 28.7, y: 16.4, radius: 31.3 };
const BALL = { x: 34.8, y: 17.3, radius: 20.7 };

test('the ball stays within the white, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      assert.ok(Math.abs(moved.x) <= 2.8 && Math.abs(moved.y) <= 1.9, `${x},${y}`);
      const across = BALL.x + moved.x - WHITE.x;
      const down = BALL.y + moved.y - WHITE.y;
      assert.ok(Math.hypot(across, down) + BALL.radius < WHITE.radius - 1, `${x},${y}`);
    }
  }
});

test('it looks towards the point', () => {
  assert.ok(lookAt(35, 900).y > 1.8);
  assert.ok(lookAt(-900, 17).x < -2.7);
  assert.ok(lookAt(900, 17).x > 2.7);
  const nearby = lookAt(36, 18);
  assert.ok(Math.hypot(nearby.x, nearby.y) < .1);
});
