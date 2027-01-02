import assert from 'node:assert/strict';
import test from 'node:test';
import { edge } from './signInCells.js';

const place = (at, side, half) => { const { share, rest } = edge(at, side); return share * half + rest; };

test('a cell stands where it is drawn while the panels have their full size', () => {
  for (const at of [-472, -240, -218, -26, -4, 218, 240]) {
    for (const side of [-1, 1]) assert.ok(Math.abs(place(at, side, 218) - at) < 1e-9);
  }
});

test('gaps stay 22 high when the panels shrink', () => {
  for (const [ends, begins] of [[-240, -218], [-26, -4], [-92, -70], [218, 240]]) {
    assert.ok(Math.abs(place(begins, -1, 180) - place(ends, 1, 180) - 22) < 1e-9, `${ends}`);
  }
});
