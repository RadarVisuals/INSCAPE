import test from 'node:test';
import assert from 'node:assert/strict';
import { fitNativeMediaRectangle, alignContainedMediaRectangle, visibleFramePart } from './mediaRectangle.js';

test('native media stays whole and centred inside its frame', () => {
  const footprint = { left: 160, top: 180, width: 640, height: 360 };
  assert.deepEqual(fitNativeMediaRectangle(footprint, { width: 400, height: 200 }), {
    left: 160, top: 200, width: 640, height: 320,
  });
  assert.deepEqual(fitNativeMediaRectangle(footprint, { width: 100, height: 200 }), {
    left: 390, top: 180, width: 180, height: 360,
  });
  assert.throws(() => fitNativeMediaRectangle(footprint, { width: 0, height: 200 }), /positive placement and media/);
});

test('whole-image fitting follows all cell alignments without cropping or changing size', () => {
  const frame = { left: 20, top: 30, width: 400, height: 300 };
  for (const [alignX, x] of [['left', 0], ['center', .5], ['right', 1]])
    for (const [alignY, y] of [['top', 0], ['center', .5], ['bottom', 1]]) {
      const portrait = fitNativeMediaRectangle(frame, { width: 100, height: 200 }, { alignX, alignY });
      assert.deepEqual(portrait, { left: 20 + 250 * x, top: 30, width: 150, height: 300 });
      const banner = fitNativeMediaRectangle(frame, { width: 800, height: 200 }, { alignX, alignY });
      assert.deepEqual(banner, { left: 20, top: 30 + 200 * y, width: 400, height: 100 });
    }
});

test('crop letterboxing shares Fit alignment while overflowing axes retain their crop position', () => {
  const frame = { left: 20, top: 30, width: 400, height: 300 };
  const cropped = { left: -80, top: 105, width: 600, height: 150 }, before = { ...cropped };
  assert.deepEqual(alignContainedMediaRectangle(frame, cropped, { alignX: 'right', alignY: 'bottom' }),
    { left: -80, top: 180, width: 600, height: 150 });
  assert.deepEqual(cropped, before);
  const dragged = { ...cropped, top: 60 };
  assert.deepEqual(alignContainedMediaRectangle(frame, dragged, { alignX: 'right', alignY: 'bottom' }), dragged);
});

test('a frame that hangs over the canvas only counts where it is visible', () => {
  const canvas = { left: 0, top: 0, width: 1941, height: 1092 };
  assert.deepEqual(visibleFramePart({ left: 0, top: -314, width: 1941, height: 1730 }, canvas), { left: 0, top: 314, width: 1941, height: 1092 });
  assert.deepEqual(visibleFramePart({ left: 100, top: 50, width: 300, height: 200 }, canvas), { left: 0, top: 0, width: 300, height: 200 });
  assert.deepEqual(visibleFramePart({ left: 3000, top: 0, width: 300, height: 200 }, canvas), { left: 0, top: 0, width: 300, height: 200 });
});
