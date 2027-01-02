import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt } from './signInEye.js';

// The round edge of the white and the black ball as drawn, from the valley's middle.
const WHITE = { x: 6.1, y: -29.1, radius: 128.4 };
const BALL = { x: 31.3, y: -25.4, radius: 84.9 };

test('the ball stays within the white, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      assert.ok(Math.abs(moved.x) <= 11 && Math.abs(moved.y) <= 7, `${x},${y}`);
      const across = BALL.x + moved.x - WHITE.x;
      const down = BALL.y + moved.y - WHITE.y;
      assert.ok(Math.hypot(across, down) + BALL.radius < WHITE.radius - 3, `${x},${y}`);
    }
  }
});

test('it looks towards the point', () => {
  assert.ok(lookAt(34, 900).y > 6.9);
  assert.ok(lookAt(-900, -25).x < -10.9);
  assert.ok(lookAt(900, -25).x > 10.9);
  const nearby = lookAt(35, -24);
  assert.ok(Math.hypot(nearby.x, nearby.y) < .1);
});
