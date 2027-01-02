// Inscape's landing drawing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.

export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = 'No Universal Profile yet?';

// The Welcome page's ground and its font.
export const SIGN_IN_FONT = '400 16px "Inscape Sora"';
export const SIGN_IN_MARBLE = '/assets/brand/sign-in-marble.svg';

// The pictures the drawing is made of, and its font.
const LANDSCAPE = '/assets/brand/sign-in-landscape.svg';
const IRIS = '/assets/brand/sign-in-iris.svg';
const GRAIN_PICTURE = '/assets/noise-samples/grain-inscape.png';
const WORD_FONT = '600 46px "Inscape Wordmark"';
export const SIGN_IN_DRAWING = [LANDSCAPE, IRIS, GRAIN_PICTURE, WORD_FONT];

// Everything is placed from the middle of the valley the eye lies in, which is the
// zero point of both pictures. It is this far under the dialog's top edge.
export const VALLEY = 110;
export const underEye = distance => `${VALLEY + distance}px`;
// What stands on the hill ends within this distance, also the code for the phone.
const HILL = 466;

const GRAIN = `url('${GRAIN_PICTURE}') 0 0 / calc(128 * var(--device-pixel, 1px))`;
// Past the edges of the landscape its sky and hills go on at the height they have there.
const LEFT_OF_IT = 'linear-gradient(#000 1445px, #3b3b3b 0)';
const RIGHT_OF_IT = 'linear-gradient(#000 1234px, #1f1f1f 0 1792px, #3b3b3b 0)';

// The eye is at 36% of the window, or higher where the window is too low for what
// stands under it. Lower still, the page scrolls.
export const signInFrame = (screen, dialog) => `
  ${screen} { height: 100dvh; background: var(--interface-environment); }
  ${screen} > div {
    align-items: flex-start;
    box-sizing: border-box;
    min-height: 100dvh;
    padding: calc(max(${VALLEY}px, min(36dvh, 100dvh - ${HILL}px)) - ${VALLEY}px) 0 0;
    overflow: clip;
  }
  /* Inscape's grain (inscapeGrain.css) over the whole screen, drawing and all, laid
     twice: here it may show a little more than in the rest of the site. */
  ${screen}::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 2000;
    background: ${GRAIN}, ${GRAIN};
    pointer-events: none;
  }
  ${dialog} {
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: min(440px, 100%);
    min-height: ${underEye(HILL)};
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  ${dialog}::before,
  ${dialog}::after {
    content: '';
    position: absolute;
    z-index: -1;
    pointer-events: none;
  }
  ${dialog}::before {
    top: ${underEye(-1600)};
    left: calc(50% - 5000px);
    width: 10000px;
    height: 6000px;
    background:
      url('${LANDSCAPE}') 50% 0 / 4800px 3200px no-repeat,
      ${LEFT_OF_IT} 0 0 / 50% 100% no-repeat,
      ${RIGHT_OF_IT} 100% 0 / 50% 100% no-repeat;
  }
  /* The iris, which signInEye.js moves. */
  ${dialog}::after {
    top: ${underEye(-120)};
    left: calc(50% - 60px);
    width: 188px;
    height: 188px;
    background: url('${IRIS}') 0 0 / 100% no-repeat;
    translate: var(--eye-x, 0) var(--eye-y, 0);
  }
`;

// Inscape's wordmark (inscapeWordmark.css) at the top of the hill.
export const signInWord = word => `
  ${word} {
    position: absolute; top: ${underEye(156)}; left: 0; right: 0; margin: 0;
    color: var(--interface-ink); font: 600 46px/1 "Inscape Wordmark", sans-serif; letter-spacing: -0.02em;
    text-align: center; pointer-events: none;
  }
`;

// A full pill. The main one is light; the quiet one lets the hill through.
export const signInPill = pill => `
  ${pill} {
    box-sizing: border-box; height: 54px; padding: 0 24px; border: 0; border-radius: 27px; box-shadow: none;
    background: var(--pill, #ebece7); color: var(--pill-ink, #111);
    font: var(--pill-weight, 600) 17px/24px "Inscape Wordmark", sans-serif;
  }
  ${pill}:hover:not(:disabled) { background: var(--pill-hover, #fff); }
  ${pill}:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 3px; }
`;
export const QUIET_PILL = `
  --pill: rgb(0 0 0 / .28); --pill-hover: rgb(0 0 0 / .42);
  --pill-ink: var(--interface-ink); --pill-weight: 500;
`;

// The way out for a newcomer, under the two buttons.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; top: ${underEye(353)}; left: 50%; translate: -50% 0;
    display: inline-flex; align-items: center; min-height: 44px; margin: 0;
    color: var(--interface-ink); font-size: 14px; line-height: 20px; white-space: nowrap;
    text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px;
  }
  :is(${link}):hover { text-decoration-thickness: 2px; }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  :is(${link})[hidden] { display: none; }
`;
