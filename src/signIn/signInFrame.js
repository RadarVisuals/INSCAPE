// Inscape's landing drawing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.
export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = "Don't have a Universal Profile yet?";

const ink = share => `color-mix(in srgb, var(--interface-ink) ${share}%, transparent)`;
const GRAIN = "url('/assets/noise-samples/grain-inscape.png') 0 0 / calc(128 * var(--device-pixel, 1px))";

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
    isolation: isolate;
    box-sizing: border-box;
    width: min(364px, 100%);
    min-height: 584px;
    margin-top: clamp(0px, 80.4dvh - 608px, 156px);
    padding: 60px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  /* A tall screen has the room for a larger drawing. */
  @media (min-width: 700px) and (min-height: 1100px) { ${dialog} { --scale: 1.2; } }
  ${dialog}::before,
  ${dialog}::after { content: ''; position: absolute; z-index: -1; top: -182px; pointer-events: none; }
  ${dialog}::before {
    left: 0;
    width: 100%;
    height: 2400px;
    background:
      linear-gradient(rgb(255 255 255 / .28) 296px, rgb(110 110 110 / 0) 1083px) 100% 0 / 1px 100% no-repeat,
      url('/assets/brand/sign-in-panel.svg') 0 0 / 364px 2400px no-repeat;
  }
  /* The word and its lines, and the ground to their left darkening towards the bottom. */
  ${dialog}::after {
    left: -3001px;
    width: 3120px;
    height: 2400px;
    background:
      url('/assets/brand/sign-in-drawing.svg') 100% 0 / 120px 1083px no-repeat,
      linear-gradient(rgb(0 0 0 / .03), rgb(0 0 0 / .04) 67px, rgb(0 0 0 / .16) 198px, rgb(0 0 0 / .31) 310px) 0 773px / 3079px 100% no-repeat;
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
