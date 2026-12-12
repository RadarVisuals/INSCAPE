import test from 'node:test';
import assert from 'node:assert/strict';
import { transparentInset } from './brandImageTrim.js';

const picture = (width, height, visible) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (visible(x, y)) data[(y * width + x) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
};

test('a wordmark with empty room around it is trimmed to its visible pixels', () => {
  const inset = transparentInset(picture(10, 10, (x, y) => x >= 2 && x <= 7 && y >= 1 && y <= 8));
  assert.equal(inset, '10.00% 20.00% 10.00% 20.00%');
});

test('a picture that fills its frame or shows nothing is left alone', () => {
  assert.equal(transparentInset(picture(4, 4, () => true)), null);
  assert.equal(transparentInset(picture(4, 4, () => false)), null);
});
