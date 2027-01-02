import assert from 'node:assert/strict';
import test from 'node:test';
import { lookAt, onPoints } from './signInEye.js';

// The round edge of the white and the black ball as drawn, in an eye of 60 by 48 within its picture.
const EYE = { width: 61.43, height: 49.29 };
const WHITE = { x: 28.7, y: 16.4, radius: 31.3 };
const BALL = { x: 34.8, y: 17.3, radius: 20.7 };

test('the ball stays within the white, wherever it looks', () => {
  for (let x = -2000; x <= 2000; x += 40) {
    for (let y = -1200; y <= 1200; y += 40) {
      const moved = lookAt(x, y);
      const across = BALL.x + moved.x * EYE.width - WHITE.x;
      const down = BALL.y + moved.y * EYE.height - WHITE.y;
      assert.ok(Math.hypot(across, down) + BALL.radius < WHITE.radius - 1, `${x},${y}`);
    }
  }
});

test('it looks towards the point', () => {
  assert.ok(lookAt(0, 900).y > .037);
  assert.ok(lookAt(-900, 0).x < -.044);
  assert.ok(lookAt(900, 0).x > .044);
  const nearby = lookAt(1, 1);
  assert.ok(Math.hypot(nearby.x, nearby.y) < .001);
});

test('it comes to rest on whole points of the screen', () => {
  const eye = { width: 172, height: 138 };
  for (const density of [1, 1.25, 1.5, 3]) {
    const rest = onPoints(lookAt(310, -170), eye, density);
    for (const points of [rest.x * eye.width * density, rest.y * eye.height * density]) {
      assert.ok(Math.abs(points - Math.round(points)) < 1e-9);
    }
  }
});
