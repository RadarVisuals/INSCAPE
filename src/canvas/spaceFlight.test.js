import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceFlight } from './spaceFlight.js';

const size = { width: 1000, height: 600 };
const camera = (x, y, scale) => ({ scale, offset: { x: 500 - x * scale, y: 300 - y * scale } });
const parts = Array.from({ length: 101 }, (_, index) => index / 100);

test('a flight starts and ends exactly at its cameras and never turns back on a plain zoom', () => {
  for (const [start, end] of [[camera(500, 300, 1), camera(500, 300, 12)], [camera(80, 40, 12), camera(500, 300, 1)]]) {
    const flight = spaceFlight(start, end, size);
    assert.equal(flight.at(0), start); assert.equal(flight.at(1), end);
    const near = flight.at(.999999);
    assert.ok(Math.abs(near.scale / end.scale - 1) < 1e-3);
    assert.ok(Math.hypot(near.offset.x - end.offset.x, near.offset.y - end.offset.y) < .5);
  }
  const scales = parts.map(part => spaceFlight(camera(500, 300, 1), camera(500, 300, 12), size).at(part).scale);
  const factors = scales.slice(1).map((scale, index) => scale / scales[index]);
  assert.ok(Math.max(...factors) - Math.min(...factors) < 1e-6, 'every step zooms by the same factor');
});

test('a larger difference in zoom takes longer, and two far details are left before they are reached', () => {
  const small = spaceFlight(camera(500, 300, 1), camera(500, 300, 1.5), size).duration;
  const large = spaceFlight(camera(500, 300, 1), camera(500, 300, 12), size).duration;
  assert.ok(large > small * 3);
  const across = spaceFlight(camera(100, 100, 12), camera(900, 500, 12), size);
  assert.ok(across.at(.5).scale < 6);
  assert.ok(parts.every(part => Object.values(across.at(part).offset).every(Number.isFinite)));
});
