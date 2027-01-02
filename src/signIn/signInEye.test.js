import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt } from './signInEye.js';

// The round edge of the white and the black ball as drawn, from the hollow's middle.
const WHITE = { x: 4.7, y: -22.4, radius: 98.8 };
const BALL = { x: 24.1, y: -19.5, radius: 65.3 };

test('the ball stays within the white, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      assert.ok(Math.abs(moved.x) <= 9 && Math.abs(moved.y) <= 6, `${x},${y}`);
      const across = BALL.x + moved.x - WHITE.x;
      const down = BALL.y + moved.y - WHITE.y;
      assert.ok(Math.hypot(across, down) + BALL.radius < WHITE.radius - 3, `${x},${y}`);
    }
  }
});

test('it looks towards the point', () => {
  assert.ok(lookAt(26, 900).y > 5.9);
  assert.ok(lookAt(-900, -19).x < -8.9);
  assert.ok(lookAt(900, -19).x > 8.9);
  const nearby = lookAt(27, -18);
  assert.ok(Math.hypot(nearby.x, nearby.y) < .1);
});
