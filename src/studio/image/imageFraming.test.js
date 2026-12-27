import test from 'node:test';
import assert from 'node:assert/strict';
import { isImageFill, panImageCrop, restingImageCrop, zoomImageCrop } from './imageFraming.js';
import { IMAGE_FILL_CROP } from './imageModule.js';
import { projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
import { alignContainedMediaRectangle, fitNativeMediaRectangle } from '../../artwork/mediaRectangle.js';
import { projectStudioTransform } from '../saving/studioTransform.js';

const size = { width: 400, height: 200 }, media = { width: 900, height: 1600 };
const plain = { quarterTurns: 0, mirrorX: false, mirrorY: false };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);
// Where the image is painted, as ImageArtwork does it.
function painted({ transform, media, size, alignment }, crop) {
  const mask = { left: 0, top: 0, ...size }, { dimensions, crop: turned } = projectStudioTransform(transform, media, crop);
  return turned ? alignContainedMediaRectangle(mask, projectCroppedMediaRectangle(mask, dimensions, turned), alignment)
    : fitNativeMediaRectangle(mask, dimensions, alignment);
}
const transforms = [0, 1, 2, 3].flatMap(quarterTurns => [false, true].flatMap(mirrorX => [false, true].map(mirrorY => ({ quarterTurns, mirrorX, mirrorY }))));

test('an image follows the pointer, however it is turned or mirrored', () => {
  for (const transform of transforms) {
    const image = { transform, media, size }, crop = { x: .5, y: .5, zoom: 3 };
    const before = painted(image, crop), after = painted(image, panImageCrop(image, crop, { x: .1, y: -.2 }));
    near(after.left - before.left, 40);
    near(after.top - before.top, -40);
  }
});

test('zooming keeps the point under the pointer, also from Fit in an aligned cell', () => {
  const point = { x: .3, y: .6 };
  const holds = (image, crop, factor) => {
    const before = painted(image, crop), after = painted(image, zoomImageCrop(image, crop, factor, point));
    near(after.width, before.width * factor);
    near((point.x * size.width - after.left) / after.width, (point.x * size.width - before.left) / before.width);
    near((point.y * size.height - after.top) / after.height, (point.y * size.height - before.top) / before.height);
  };
  for (const transform of transforms) {
    holds({ transform, media, size }, { x: .5, y: .5, zoom: 2 }, 1.5);
    if (transform.quarterTurns % 2 === 0)
      holds({ transform, media: { width: 800, height: 500 }, size, alignment: { alignX: 'left', alignY: 'top' } }, null, 2);
  }
});

test('Fit and Fill stay what they are when there is nothing to move', () => {
  const image = { transform: plain, media: { width: 800, height: 400 }, size };
  assert.equal(panImageCrop(image, null, { x: .3, y: .3 }), null);
  const fill = { ...IMAGE_FILL_CROP };
  assert.equal(panImageCrop(image, fill, { x: .3, y: .3 }), fill);
  assert.equal(isImageFill(fill), true);
  assert.equal(isImageFill({ ...fill, zoom: 1.5 }), false);
  assert.equal(isImageFill({ ...fill, x: .4 }), false);
  assert.equal(isImageFill(null), false);
});

test('an image smaller than its frame moves anywhere inside it, however it is turned', () => {
  for (const transform of transforms) {
    const image = { transform, media, size }, crop = { x: .5, y: .5, zoom: .2 };
    const before = painted(image, crop), moved = panImageCrop(image, crop, { x: .1, y: -.1 }), after = painted(image, moved);
    near(after.left - before.left, 40);
    near(after.top - before.top, -20);
    const corner = painted(image, panImageCrop(image, moved, { x: -9, y: 9 }));
    near(corner.left, 0);
    near(corner.top + corner.height, size.height);
    // Zooming keeps it at that side.
    near(painted(image, zoomImageCrop(image, panImageCrop(image, moved, { x: -9, y: 9 }), .8, { x: .9, y: .1 })).left, 0);
    assert.deepEqual(restingImageCrop(image, moved), { x: .5, y: .5, zoom: .2 });
  }
});

test('a shown whole image can go to the side, also in a cell that aligns it', () => {
  const image = { transform: plain, media, size, alignment: { alignX: 'left', alignY: 'center' } };
  assert.equal(painted(image, null).left, 0);
  const middle = panImageCrop(image, null, { x: .36, y: 0 }), after = painted(image, middle);
  assert.ok(Math.abs(after.left + after.width / 2 - size.width / 2) < 3);
  assert.equal(painted(image, panImageCrop(image, middle, { x: -.36, y: 0 })).left, 0);
  near(painted(image, panImageCrop(image, null, { x: 9, y: 0 })).left + after.width, size.width);
});

test('zoom stops at its limits', () => {
  const image = { transform: plain, media, size };
  assert.equal(zoomImageCrop(image, null, 1e6).zoom, 4);
  assert.equal(zoomImageCrop(image, { ...IMAGE_FILL_CROP }, 1e-6).zoom, .1);
});
