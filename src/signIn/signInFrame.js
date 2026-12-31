// Inscape's landing drawing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.
import { asMask } from './together.js';

export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = 'No Universal Profile yet?';

// The pictures the drawing is made of, and its font.
export const SIGN_IN_MARBLE = '/assets/brand/sign-in-marble.svg';
const STEM = '/assets/brand/sign-in-eye-stem.svg';
const LETTERS = '/assets/brand/sign-in-letters.svg';
const GRAIN_PICTURE = '/assets/noise-samples/grain-inscape.png';
export const SIGN_IN_FONT = '400 16px "Inscape Sora"';
export const SIGN_IN_DRAWING = [asMask(SIGN_IN_MARBLE), asMask(STEM), asMask(LETTERS), GRAIN_PICTURE, SIGN_IN_FONT];

const ink = share => `color-mix(in srgb, var(--interface-ink) ${share}%, transparent)`;
const flat = colour => `linear-gradient(${colour}, ${colour})`;
export const FRAME_LINE = ink(35);
const GRAIN = `url('${GRAIN_PICTURE}') 0 0 / calc(128 * var(--device-pixel, 1px))`;

// The dialog's bottom edge is the baseline of the word. The stem and the p are
// long drawings cut off where they end, so should LUKSO's content ever outgrow the
// frame, it grows along while the shapes keep their size. The stem stops 34px above the
// baseline; the dot and the foot of the i are in the drawing of the word.
export const signInFrame = (screen, dialog) => `
  ${screen} { height: 100dvh; background: var(--interface-environment); }
  ${screen} > div { min-height: 100dvh; padding-bottom: 24px; overflow: clip; }
  ${screen}::before,
  ${screen}::after {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  ${screen}::before {
    z-index: -1;
    background: ${ink(2)};
    mask: url('${SIGN_IN_MARBLE}') 50% 50% / cover no-repeat;
  }
  /* Inscape's grain (inscapeGrain.css) over the whole screen, logo and all, laid
     twice: here it may show a little more than in the rest of the site. */
  ${screen}::after {
    z-index: 2000;
    background: ${GRAIN}, ${GRAIN};
  }
  ${dialog} {
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: min(440px, 100%);
    min-height: 582px;
    padding: 132px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background:
      ${flat(FRAME_LINE)} 100% 0 / calc(100% - 150px) 2px no-repeat,
      ${flat(FRAME_LINE)} 100% 2px / 2px calc(100% - 14px) no-repeat,
      ${flat(FRAME_LINE)} 100% calc(100% - 10px) / calc(100% - 150px) 2px no-repeat !important;
  }
  ${dialog}::before,
  ${dialog}::after {
    content: '';
    position: absolute;
    left: 0;
    background: var(--interface-ink);
    pointer-events: none;
  }
  ${dialog}::before {
    top: 0;
    bottom: 34px;
    width: 132px;
    mask: url('${STEM}') 0 0 / 132px 2400px no-repeat;
  }
  ${dialog}::after {
    top: calc(100% - 34px);
    width: 144px;
    height: 2400px;
    mask: url('${LETTERS}') 0 0 / 144px 2400px no-repeat;
  }
`;

// An element in the frame whose two halves lie under the drawing: the marble goes
// soft up to the frame's line, fading out where that line is open, and the pupil
// of the eye, which signInEye.js moves.
export const signInInside = inside => `
  ${inside}::before,
  ${inside}::after { content: ''; position: absolute; z-index: -1; pointer-events: none; }
  ${inside}::before {
    inset: 3px 3px 13px 0;
    -webkit-backdrop-filter: blur(4px);
    backdrop-filter: blur(4px);
    mask: linear-gradient(to right, transparent 130px, #000 170px), linear-gradient(transparent, #000 32px calc(100% - 32px), transparent);
  }
  ${inside}::after {
    top: 3.13px;
    left: 44.6px;
    width: 25.54px;
    height: 25.54px;
    border-radius: 50%;
    background: ${ink(60)};
    translate: var(--eye-x, 0) var(--eye-y, 0);
  }
`;

// The way out for a newcomer, under the two buttons.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; top: 380px; left: 50%; translate: -50% 0;
    display: inline-flex; align-items: center; min-height: 44px; margin: 0;
    color: var(--color-text-secondary); font-size: 13px; line-height: 20px; white-space: nowrap;
    text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px;
  }
  :is(${link}):hover { color: var(--interface-ink); }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  :is(${link})[hidden] { display: none; }
`;
