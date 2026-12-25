import test from 'node:test';
import assert from 'node:assert/strict';
import { paintOf } from './pageColours.js';

const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const luminance = colour => {
  const [r, g, b] = colour.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + .05) / (dark + .05);
};

test('text stays readable on a page in any hue, dark and light', () => {
  let lowest = Infinity;
  for (const mode of ['dark', 'light']) for (let hue = 0; hue < 360; hue += 1) {
    const { palette, style } = paintOf(hue, mode);
    assert.equal(palette, 'own');
    const of = name => channels(style[name]);
    const ink = of('--palette-ink'), canvas = of('--palette-canvas'), accent = of('--palette-accent');
    // The quietest text on the page: see --spread-muted in visitorProfile.css.
    const muted = ink.map((value, at) => value * .76 + canvas[at] * .24);
    for (const ground of ['--field-low', '--field-high', '--palette-canvas', '--palette-glass']) {
      lowest = Math.min(lowest, contrast(muted, of(ground)));
    }
    lowest = Math.min(lowest, contrast(accent, canvas), contrast(accent, of('--palette-glass')));
  }
  assert.ok(lowest >= 4.5, `lowest contrast ${lowest.toFixed(2)}`);
});
