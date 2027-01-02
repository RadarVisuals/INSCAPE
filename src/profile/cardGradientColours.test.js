import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, relativeLuminance } from '../ui/colorContrast.js';
import { gradientGround, mix, QUIET_INK, quietGround, toRgb } from './cardGradientColours.js';

const LEVELS = ['00', '55', 'aa', 'ff'];
const COLOURS = LEVELS.flatMap(r => LEVELS.flatMap(g => LEVELS.map(b => `#${r}${g}${b}`)));
const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

function leastContrast(grounds) {
  let least = Infinity;
  for (const first of COLOURS) {
    for (const second of COLOURS) for (const { ink, colours } of grounds(first, second)) {
      for (const part of [0, .25, .5, .75, 1]) {
        const ground = toRgb(mix(...colours, part));
        const quiet = mix(ground, channels(ink), QUIET_INK);
        least = Math.min(least, contrast(relativeLuminance(quiet), relativeLuminance(ground)));
      }
    }
  }
  return least;
}

test('the words read everywhere on a gradient of any two colours', () => {
  assert.ok(leastContrast((...pair) => [gradientGround(...pair)]) >= 4.5);
});

test('the words read on the quiet tones of any picture, on a dark and on a light cell', () => {
  assert.ok(leastContrast((...pair) => [false, true].map(light => quietGround(pair.map(channels), light))) >= 4.5);
});

test('colours that read already stay as they were chosen', () => {
  const { colours } = gradientGround('#1a0b3d', '#0b2f3a');
  assert.deepEqual(colours.map(toRgb), ['#1a0b3d', '#0b2f3a'].map(channels));
});
