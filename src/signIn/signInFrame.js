// Inscape's landing drawing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.
export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = "Don't have a Universal Profile yet?";

const ink = share => `color-mix(in srgb, var(--interface-ink) ${share}%, transparent)`;
const GRAIN = "url('/assets/noise-samples/grain-inscape.png') 0 0 / calc(128 * var(--device-pixel, 1px))";

// A piece of the line that goes on from the p, fading towards the bottom of the drawing.
const tail = (from, to) => `linear-gradient(var(--interface-ink) ${773 - from}px, rgb(57 57 56 / .24) ${910 - from}px, transparent ${1083 - from}px) 78px ${from}px / 3px ${to - from}px no-repeat`;

// The dialog's bottom edge is the baseline of the word. The dark panel runs from the
// top of the screen to the bottom, behind the dialog: it
// fades away behind the word, and below that its left edge follows the line under the p.
export const signInFrame = (screen, dialog) => `
  ${screen} { height: 100dvh; background: var(--interface-environment); }
  ${screen} > div { min-height: 100dvh; align-items: flex-start; padding-bottom: 24px; overflow: clip; }
  ${screen}::before,
  ${screen}::after {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  ${screen}::before {
    z-index: -1;
    background: ${ink(3)};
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
    z-index: auto !important;
    box-sizing: border-box;
    width: min(364px, 100%);
    min-height: 584px;
    margin-top: round(clamp(0px, 80.4dvh - 608px, 156px), 1px);
    padding: 60px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  /* A tall screen has the room for a larger drawing. */
  @media (min-width: 700px) and (min-height: 1100px) { ${dialog} { --scale: 1.2; } }
  ${dialog}::before,
  ${dialog}::after { position: absolute; z-index: -1; top: -182px; pointer-events: none; }
  /* The panel, and left of the line under the p the ground darkening towards the
     bottom. These greys lie so close together that a plain gradient shows bands, so
     both pictures are dithered; below them their last grey runs on. */
  ${dialog}::before {
    content: '';
    left: -3000px;
    right: 0;
    box-sizing: border-box;
    height: 2400px;
    padding-right: calc(100% - 78px);
    background:
      linear-gradient(rgb(255 255 255 / .28) 296px, rgb(110 110 110 / 0) 1083px) 100% 0 / 1px 100% no-repeat,
      url('/assets/brand/sign-in-panel.png') 3000px 0 / 364px 1160px no-repeat,
      linear-gradient(rgb(0 0 0 / .71) 0 0) 3078px 1160px / 100% 100% no-repeat,
      url('/assets/brand/sign-in-shade.png') 54px 773px / 512px 310px repeat-x,
      linear-gradient(rgb(0 0 0 / .31) 0 0) 0 1083px / 100% 100% no-repeat;
    background-clip: border-box, border-box, border-box, content-box, content-box;
    image-rendering: pixelated;
  }
  /* The word is live text (inscapeWordmark.css), without the dot of its i. The lines
     are as wide as its stems: down to the i, with a square dot, and on from the p. */
  ${dialog}::after {
    content: '\u0131nscape';
    content: '\u0131nscape' / '';
    left: -1px;
    box-sizing: border-box;
    width: 130px;
    height: 1083px;
    padding-top: 738px;
    background:
      linear-gradient(rgb(110 110 110 / 0), rgb(255 255 255 / .88)) 0 0 / 3px 734px no-repeat,
      linear-gradient(var(--interface-ink) 0 0) 0 740px / 3px 3px no-repeat,
      ${tail(766, 782)}, ${tail(788, 791)}, ${tail(795, 1083)};
    color: var(--interface-ink);
    font: 430 34px/34px 'Inscape Wordmark', sans-serif;
    letter-spacing: -.28px;
    text-align: left;
    text-indent: -2px;
    white-space: nowrap;
  }
`;

// The way out for a newcomer, under the two buttons.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; top: 448px; left: 50%; translate: -50% 0;
    display: inline-flex; align-items: center; min-height: 44px; margin: 0;
    color: var(--interface-ink); font: 400 15px/20px var(--sign-in-font); white-space: nowrap; text-decoration: none;
  }
  :is(${link}):hover { text-decoration: underline; text-underline-offset: 3px; }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  :is(${link})[hidden] { display: none; }
`;
