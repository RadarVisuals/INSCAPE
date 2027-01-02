import test from 'node:test';
import assert from 'node:assert/strict';
import { grainPixels } from './signInGrain.js';

test('the grain is opaque grey around the middle, and no point follows its neighbours', () => {
  const side = 512;
  const pixels = grainPixels(side);
  const grey = Array.from({ length: side * side }, (_, i) => pixels[i * 4]);
  assert.ok(grey.every((value, i) => pixels[i * 4 + 1] === value && pixels[i * 4 + 2] === value && pixels[i * 4 + 3] === 255));
  const mean = grey.reduce((sum, value) => sum + value, 0) / grey.length;
  assert.ok(Math.abs(mean - 127) < 2);
  const likeness = step => {
    let together = 0, alone = 0;
    for (let i = 0; i < grey.length - step; i += 1) {
      together += (grey[i] - mean) * (grey[i + step] - mean);
      alone += (grey[i] - mean) ** 2;
    }
    return Math.abs(together / alone);
  };
  for (const step of [1, 2, 256, side, side + 1]) assert.ok(likeness(step) < .02, `likeness at ${step}`);
});
