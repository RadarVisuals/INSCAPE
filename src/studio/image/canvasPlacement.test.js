import test from 'node:test';
import assert from 'node:assert/strict';
import { clickedWorkPlacement, startTextFrame } from './canvasPlacement.js';

const area = { left: 0, top: 0, width: 1920, height: 1080 };
const bounds = { left: 8, top: 8, right: 1912, bottom: 1072 };
const view = {
  host: { width: 1440, height: 900 },
  viewport: { left: 300, top: 48, width: 840, height: 852 },
  scale: .5,
  offset: { x: 240, y: 200 },
  area,
  bounds,
};
const square = { width: 1000, height: 1000 };
const frame = ({ position, size }) => ({ ...position, ...size });

test('a clicked work lands in the middle of the canvas, and the next ones beside it', () => {
  const first = frame(clickedWorkPlacement(square, view));
  assert.deepEqual(first, { left: 780, top: 360, width: 360, height: 360 });
  const second = frame(clickedWorkPlacement(square, { ...view, taken: [first] }));
  assert.deepEqual([second.left, second.top], [1164, 360]);
  const third = frame(clickedWorkPlacement(square, { ...view, taken: [first, second] }));
  assert.deepEqual([third.left, third.top], [396, 360]);
});

test('without room beside the others a work lies a step further, never exactly on the last', () => {
  const whole = { left: 0, top: 0, width: 1920, height: 1080 };
  const first = frame(clickedWorkPlacement(square, { ...view, taken: [whole] }));
  assert.deepEqual([first.left, first.top], [780, 360]);
  const second = frame(clickedWorkPlacement(square, { ...view, taken: [whole, first] }));
  assert.deepEqual([second.left, second.top], [812, 392]);
});

test('a maker who looks at another part gets the work there, inside the canvas', () => {
  const zoomed = clickedWorkPlacement(square, { ...view, scale: 2, offset: { x: 0, y: 0 } });
  assert.deepEqual(zoomed.position, { left: 180, top: 57 });
  const away = clickedWorkPlacement(square, { ...view, offset: { x: 5000, y: 5000 } });
  assert.deepEqual(away.position, { left: 8, top: 8 });
});

test('the first text lies in the middle, also on a small canvas', () => {
  assert.deepEqual(startTextFrame(area), { left: 600, top: 380, width: 720, height: 320 });
  assert.deepEqual(startTextFrame({ left: 0, top: 0, width: 400, height: 200 }), { left: 8, top: 8, width: 384, height: 184 });
});
