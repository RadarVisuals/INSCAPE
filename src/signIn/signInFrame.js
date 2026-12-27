// Inscape's landing drawing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.
export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = 'No Universal Profile yet?';

const ink = share => `color-mix(in srgb, var(--interface-ink) ${share}%, transparent)`;
const GRAIN = "url('/assets/noise-samples/grain-inscape.png') 0 0 / calc(128 * var(--device-pixel, 1px))";

// The dialog's bottom edge is the baseline of the word. The black panel and the tail
// of the p run on below it to the bottom of the screen, so should LUKSO's content
// ever outgrow the frame, it grows along while the drawing keeps its size.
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
    mask: url('/assets/brand/sign-in-marble.svg') 50% 50% / cover no-repeat;
  }
  /* Inscape's grain (inscapeGrain.css) over the whole screen, logo and all, laid
     twice: here it may show a little more than in the rest of the site. */
  ${screen}::after {
    z-index: 2000;
    background: ${GRAIN}, ${GRAIN};
  }
  ${dialog} {
    --scale: 1;
    zoom: var(--scale);
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: min(416px, 100%);
    min-height: 584px;
    padding: 194px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  /* A tall screen has the room for a larger drawing. */
  @media (min-width: 700px) and (min-height: 1100px) { ${dialog} { --scale: 1.2; } }
  ${dialog}::before,
  ${dialog}::after { content: ''; position: absolute; pointer-events: none; }
  ${dialog}::before {
    z-index: -3;
    inset: 0 0 auto;
    height: 1000px;
    border-radius: 24px 24px 0 0;
    background: linear-gradient(230.7deg, #000 270px, transparent 630px) 100% 0 / 416px 100%;
  }
  ${dialog}::after {
    z-index: -2;
    top: -12px;
    left: -22px;
    width: 280px;
    height: 2400px;
    background: url('/assets/brand/sign-in-drawing.svg') no-repeat;
  }
`;

// An element in the frame that carries the pupil of the eye, which signInEye.js moves.
export const signInInside = inside => `
  ${inside}::after {
    content: '';
    position: absolute;
    z-index: -1;
    top: 50px;
    left: 41px;
    width: 54px;
    height: 54px;
    border-radius: 50%;
    background: radial-gradient(circle at 39.4px 17.1px, #e5e3de 8px, #000 8.6px);
    translate: var(--eye-x, 0) var(--eye-y, 0);
    pointer-events: none;
  }
`;

// The way out for a newcomer, under the two buttons.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; top: 466px; left: calc(50% + 12px); translate: -50% 0;
    display: inline-flex; align-items: center; min-height: 44px; margin: 0;
    color: var(--color-text-secondary); font-size: 13px; line-height: 20px; white-space: nowrap;
    text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px;
  }
  :is(${link}):hover { color: var(--interface-ink); }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  :is(${link})[hidden] { display: none; }
`;
