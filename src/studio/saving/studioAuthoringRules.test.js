import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createStudioCropPanGesture,
  updateStudioCropPanGesture,
} from './studioCrop.js';
import { projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
import {
  projectStudioImageRenderRectangle,
  projectStudioTransform,
  renderedStudioCssTransform,
  unprojectStudioCrop,
} from './studioTransform.js';
const ASSET = '42:0x2222222222222222222222222222222222222222:0x01';
const placement = (id, layer = 0, overrides = {}) => ({
  id, stableAssetId: ASSET, column: 2, row: 2, columnSpan: 4, rowSpan: 4,
  layer, navigationOrder: layer, crop: null,
  visibility: 'PUBLIC', locked: false,
  transform: { quarterTurns: 0, mirrorX: false, mirrorY: false },
  ...overrides,
});

test('Image projects and reverses crop focus through artwork transforms', () => {
  assert.deepEqual(projectStudioTransform(
    { quarterTurns: 1, mirrorX: true, mirrorY: false },
    { width: 600, height: 400 },
    { x: 0.2, y: 0.7, zoom: 1.5 },
  ), {
    crop: { x: 0.7, y: 0.2, zoom: 1.5 },
    css: 'scale(-1, 1) rotate(90deg)',
    dimensions: { width: 400, height: 600 },
    swapped: true,
  });
  assert.deepEqual(projectStudioImageRenderRectangle(
    { left: 1, top: 2, width: 8, height: 5 },
    { swapped: true },
  ), { left: 2.5, top: 0.5, width: 5, height: 8 });
  assert.deepEqual(projectStudioImageRenderRectangle(
    { left: 1, top: 2, width: 8, height: 5 },
    { swapped: false },
  ), { left: 1, top: 2, width: 8, height: 5 });
  assert.equal(renderedStudioCssTransform({ css: 'scale(1, 1) rotate(0deg)' }), undefined);
  assert.equal(renderedStudioCssTransform({ css: 'scale(-1, 1) rotate(90deg)' }), 'scale(-1, 1) rotate(90deg)');
  const remappingCases = [
    [{ quarterTurns: 0, mirrorX: false, mirrorY: false }, { x: 0.2, y: 0.7 }],
    [{ quarterTurns: 1, mirrorX: false, mirrorY: false }, { x: 1 - 0.7, y: 0.2 }],
    [{ quarterTurns: 2, mirrorX: false, mirrorY: false }, { x: 1 - 0.2, y: 1 - 0.7 }],
    [{ quarterTurns: 3, mirrorX: false, mirrorY: false }, { x: 0.7, y: 0.8 }],
    [{ quarterTurns: 0, mirrorX: true, mirrorY: false }, { x: 0.8, y: 0.7 }],
    [{ quarterTurns: 0, mirrorX: false, mirrorY: true }, { x: 0.2, y: 1 - 0.7 }],
  ];
  for (const [transform, focus] of remappingCases) {
    const projection = projectStudioTransform(
      transform,
      { width: 600, height: 400 },
      { x: 0.2, y: 0.7, zoom: 1.5 },
    );
    assert.deepEqual({ x: projection.crop.x, y: projection.crop.y }, focus);
    const roundTrip = unprojectStudioCrop(transform, projection.crop);
    assert.ok(Math.abs(roundTrip.x - 0.2) < 1e-12);
    assert.ok(Math.abs(roundTrip.y - 0.7) < 1e-12);
    assert.equal(roundTrip.zoom, 1.5);
  }
});

test('a thumbnail pan starts after its dead zone and stays on the picture', () => {
  const start = createStudioCropPanGesture({
    mask: { left: 0, top: 0, width: 320, height: 320 }, media: { width: 900, height: 1600 }, previewCrop: { x: .5, y: .5, zoom: 1 },
  }, { x: 100, y: 100 });
  assert.equal(updateStudioCropPanGesture(start, { x: 106, y: 107 }).activated, false);
  const moved = updateStudioCropPanGesture(start, { x: 100, y: 180 });
  assert.equal(moved.activated, true);
  assert.equal(moved.previewCrop.y, 0.359375);
  const bounded = updateStudioCropPanGesture(start, { x: -10000, y: 10000 });
  assert.ok(bounded.previewCrop.x <= 1 && bounded.previewCrop.y >= 0);
});
