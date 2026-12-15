import test from 'node:test';
import assert from 'node:assert/strict';
import { picturePalette } from './founderPalette.js';

const picture = colours => new Uint8ClampedArray(colours.flatMap(colour => [...colour, 255]));

test('a picture gives its most vivid hue first, and a second hue apart from it', () => {
  const { accent, second } = picturePalette(picture([
    ...Array(60).fill([200, 30, 40]), ...Array(30).fill([30, 60, 210]), ...Array(10).fill([40, 40, 40]),
  ]));
  assert.ok(accent[0] > accent[2], 'red first');
  assert.ok(second[2] > second[0], 'blue second');
});

test('a picture without colour gives silver', () => {
  const { accent } = picturePalette(picture(Array(50).fill([120, 120, 120])));
  assert.deepEqual(accent, [222, 228, 238]);
});
