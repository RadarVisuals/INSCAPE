import { relativeLuminance } from '../ui/colorContrast.js';
import { DARK_INK, LIGHT_INK } from '../studio/composition/profileTileInk.js';

// The words on a card stay readable on any two colours. Light ink needs a
// ground no lighter than DARK_GROUND, dark ink one no darker than
// LIGHT_GROUND. The two colours are brought within that bound, and the
// gradient only ever mixes them in linear light, where a mix is never
// lighter or darker than both: so every point of it keeps to the bound.
export const DARK_GROUND = .1;
export const LIGHT_GROUND = .3;
// The quieter words, as a part of the ink over the ground.
export const QUIET_INK = .86;

const toLinear = value => (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
const toScreen = value => (value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055);
const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
export const mix = (from, to, part) => from.map((value, index) => value + (to[index] - value) * part);
export const toRgb = colour => colour.map(value => Math.round(255 * toScreen(value)));

const steps = (from, to) => Math.abs(Math.log((from + .05) / (to + .05)));

const inkFor = light => (light ? DARK_INK : LIGHT_INK);

// The ink the two colours need the least change for, and the colours as the
// card shows them, in linear light.
export function gradientGround(first, second) {
  const colours = [first, second].map(hex => ({ linear: channels(hex).map(value => toLinear(value / 255)), light: relativeLuminance(channels(hex)) }));
  const darker = colours.reduce((sum, { light }) => sum + (light > DARK_GROUND ? steps(light, DARK_GROUND) : 0), 0);
  const lighter = colours.reduce((sum, { light }) => sum + (light < LIGHT_GROUND ? steps(light, LIGHT_GROUND) : 0), 0);
  const onLight = darker > lighter;
  const shown = colours.map(({ linear, light }) => {
    if (!onLight) return light > DARK_GROUND ? linear.map(value => value * DARK_GROUND / light) : linear;
    return light < LIGHT_GROUND ? mix(linear, [1, 1, 1], (LIGHT_GROUND - light) / (1 - light)) : linear;
  });
  return { ink: inkFor(onLight), light: onLight, colours: shown };
}

// A colour at this lightness, in its own hue.
function toned(channels, lightness) {
  const linear = channels.map(value => toLinear(value / 255));
  const light = relativeLuminance(channels);
  if (light >= lightness) return linear.map(value => value * lightness / light);
  return mix(linear, [1, 1, 1], (lightness - light) / (1 - light));
}

// The quiet tones of two colours (RGB), so that a card nobody chose colours
// for leaves the attention to the works: dark ones, or soft light ones where
// the card's cell is light.
const DARK_TONES = [.045, .012];
const LIGHT_TONES = [.62, .8];
export function quietGround(pair, light = false) {
  const tones = light ? LIGHT_TONES : DARK_TONES;
  return { ink: inkFor(light), light, colours: pair.map((colour, index) => toned(colour, tones[index])) };
}

// The two colours a card had before, when it had one for its lines.
export function pairFromOne(hex) {
  return quietGround([channels(hex), channels(hex)]).colours
    .map(colour => `#${toRgb(colour).map(value => value.toString(16).padStart(2, '0')).join('')}`);
}

// The same gradient standing still, for where no shader can draw.
export const stillGradient = ([first, second]) => `linear-gradient(155deg, ${[0, .25, .5, .75, 1]
  .map(part => `rgb(${toRgb(mix(first, second, part)).join(' ')}) ${part * 100}%`).join(', ')})`;
