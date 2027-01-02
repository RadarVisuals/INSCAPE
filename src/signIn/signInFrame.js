// Inscape's sign-in, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.

export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const SIGN_IN_TITLE = 'Sign in';
export const NO_PROFILE_YET = 'No Universal Profile yet?';

// The Welcome page's ground and its font.
export const SIGN_IN_FONT = '400 16px "Inscape Sora"';
export const SIGN_IN_MARBLE = '/assets/brand/sign-in-marble.svg';

// What the drawing is made of, and its font.
// The eye is a picture four times as large as it is shown, since graphics cards draw the
// edges of small curves coarsely.
const EYE = '/assets/brand/sign-in-eye.webp';
const IRIS = '/assets/brand/sign-in-iris.webp';
export const SIGN_IN_DRAWING = [EYE, IRIS, '500 132px "Inscape Word"'];

export const ON_PHONE = '@media (max-width: 819px)';

// A panel that hangs on the wall: its shadow, and the light along its edge. The
// modal's wait until the same panels under them are gone (startveil.css).
const HANGING = `transition: box-shadow 0s var(--sign-in-fade, 0s);
    box-shadow: var(--sign-in-shadow,
      inset 0 1px rgb(255 255 255 / .16), inset 1px 0 rgb(255 255 255 / .05), inset 0 -1px rgb(0 0 0 / .3),
      0 1px 1px rgb(0 0 0 / .5), var(--drop));`;

// Two panels side by side on the wall (signInWall.js): a black cover with the eye and
// the word, and paper with the ways to sign in. On a phone the cover hangs above. The cover keeps to
// the left and the paper to the right, and both share their lines: the eye and the
// title begin at one height, the last line is as high as the word's small letters,
// and the word and the link stand on one baseline.
//
// In Google Sans the small letters are .516em high and the capitals .734em. In a line
// of 1em the baseline lies .16em above the bottom, and a capital .106em under the top.
export const signInFrame = (screen, dialog) => `
  ${screen} { height: 100dvh; background: none; }
  ${screen} > div:not(.sign-in-wall) {
    display: flex; align-items: center; justify-content: center;
    box-sizing: border-box; min-height: 100dvh; padding: 32px;
  }
  ${dialog} {
    --interface-ink: #0a0a0a;
    --color-focus: var(--interface-ink);
    --width: min(854px, 100vw - 64px);
    --height: clamp(432px, 100dvh - 64px, 512px);
    --panel: calc((var(--width) - 22px) / 2);
    --edge: 29px;
    --top: 32px;
    --eye: round(var(--panel) * .323, 1px);
    /* The pictures have this much room around the eye, so that no edge is cut off.
       They stand on whole pixels, where their edges are sharpest. */
    --eye-room: calc(var(--eye) / 84);
    --eye-width: round(var(--eye) + 2 * var(--eye-room), 1px);
    --eye-left: round(var(--edge) - var(--eye-room), 1px);
    --eye-above: round(var(--eye-top) - var(--eye-room), 1px);
    --eye-top: var(--top);
    --word: calc(var(--panel) * .254);
    --word-foot: 51px;
    --link-foot: 51px;
    --last-line: calc(51px + .516 * var(--word));
    --title: 51px;
    --note: 99px;
    --note-text: 14px;
    --small-text: 13px;
    --row: 54px;
    --row-text: 18px;
    --drop: 0 5px 8px rgb(0 0 0 / .35), 0 27px 48px rgb(0 0 0 / .55);
    --cover: 0 calc(50% + 11px) 0 0;
    --paper: 0 0 0 calc(50% + 11px);
    --cover-from-paper: 0 calc(100% + 22px) 0 calc(-100% - 22px);
    position: relative;
    isolation: isolate;
    flex: none;
    box-sizing: border-box;
    width: var(--width);
    height: var(--height);
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  ${ON_PHONE} {
    ${screen} > div:not(.sign-in-wall) { padding: 16px; }
    ${dialog} {
      --width: calc(100vw - 32px);
      --height: max(100dvh - 32px, 544px);
      --cover-height: calc((var(--height) - 16px) * var(--cover-share, .46));
      --edge: 24px;
      --top: 32px;
      --eye: min(120px, .32 * var(--cover-height));
      --eye-top: calc(23.5px + env(safe-area-inset-top));
      --word: min((100vw - 80px) / 3.3, .38 * var(--cover-height));
      --word-foot: calc(20px + .219 * var(--word));
      --link-foot: 32px;
      --last-line: 72px;
      --title: 44px;
      --note: 92px;
      --note-text: 16px;
      --small-text: 14px;
      --row: 60px;
      --row-text: 20px;
      --drop: 0 6px 10px rgb(0 0 0 / .35), 0 34px 60px rgb(0 0 0 / .55);
      --cover: 0 0 calc(100% - var(--cover-height)) 0;
      --paper: calc(var(--cover-height) + 16px) 0 0 0;
      --cover-from-paper: calc(-16px - var(--cover-height)) 0 calc(100% + 16px) 0;
    }
  }
  @media (max-width: 819px) and (max-height: 700px) { ${dialog} { --cover-share: var(--low-cover-share, .4); } }
  ${dialog}::before {
    content: 'inscape';
    position: absolute; inset: var(--cover);
    display: flex; align-items: flex-end;
    box-sizing: border-box;
    padding: 0 0 calc(var(--word-foot) - .16 * var(--word)) calc(var(--edge) - .0405 * var(--word));
    background: #000 url('${EYE}') var(--eye-left) var(--eye-above) / var(--eye-width) no-repeat;
    ${HANGING}
    color: #ebece7;
    font: 500 var(--word)/1 "Inscape Word", sans-serif;
    letter-spacing: 0;
    white-space: nowrap;
  }
  /* The iris, which signInEye.js moves by a share of the eye. */
  ${dialog}::after {
    content: '';
    position: absolute; top: var(--eye-above); left: var(--eye-left);
    width: var(--eye-width); aspect-ratio: 172 / 138;
    background: url('${IRIS}') 0 0 / 100% no-repeat;
    translate: var(--eye-x, 0) var(--eye-y, 0);
    pointer-events: none;
  }
`;

export const signInPaper = paper => `
  ${paper} {
    position: absolute; inset: var(--paper); box-sizing: border-box; width: auto; padding: 0;
    background: #e6e6e3; ${HANGING}
    color: var(--interface-ink); font-family: "Inscape Wordmark", sans-serif; text-align: right;
  }
  /* The wall's grain (signInGrain.js) over all of the cover, fainter and mostly its light points.
     The cover has no part left to carry it, so the paper reaches over. */
  ${paper}::before {
    content: ''; position: absolute; z-index: 1; inset: var(--cover-from-paper); pointer-events: none;
    background: var(--sign-in-grain, none) 0 0 / var(--sign-in-grain-size);
    filter: brightness(.8) contrast(2.5); mix-blend-mode: screen; opacity: .022;
  }
`;

// Large type has room beside its last letter, which would show at the edge.
export const signInTitle = (title, size = 'var(--title)') => `
  ${title} {
    position: absolute; top: calc(var(--top) - .106em); right: calc(var(--edge) - .019em); margin: 0;
    color: var(--interface-ink); font: 400 ${size}/1 "Inscape Wordmark", sans-serif; letter-spacing: -.04em; white-space: nowrap;
  }
`;

export const signInNote = note => `
  ${note} {
    position: absolute; top: var(--note); left: var(--edge); right: var(--edge); margin: 0;
    color: var(--interface-ink); font-size: var(--note-text); line-height: 1.5; text-wrap: balance;
  }
`;

// The ways in are lines of text between rules, each as wide as the paper.
export const signInRows = rows => `
  ${rows} {
    position: absolute; left: var(--edge); right: var(--edge); bottom: calc(var(--last-line) - 1px);
    display: flex; flex-direction: column; gap: 0; width: auto; margin: 0;
    border-bottom: 1px solid rgb(0 0 0 / .22);
  }
`;
export const signInRow = row => `
  ${row} {
    display: flex; align-items: center; justify-content: flex-end;
    box-sizing: border-box; width: 100%; height: var(--row); padding: 0;
    border: 0; border-top: 1px solid rgb(0 0 0 / .22); border-radius: 0; box-shadow: none;
    background: none; color: rgb(0 0 0 / .8); cursor: pointer;
    font: 400 var(--row-text)/28px "Inscape Wordmark", sans-serif; letter-spacing: -.015em; white-space: nowrap;
    transition: padding 160ms ease-out, color 160ms, border-color 160ms;
  }
  ${row}:hover:not(:disabled) {
    padding-right: 6px; border-color: var(--interface-ink); background: none; color: var(--interface-ink); box-shadow: none;
  }
  ${row}:active:not(:disabled) { transform: none; }
  ${row}:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) {
    ${row} { transition: none; }
    ${row}:hover:not(:disabled) { padding-right: 0; }
  }
`;

// The way out for a newcomer, on the word's baseline.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; right: calc(var(--edge) - .034em); bottom: calc(var(--link-foot) - 22px + .34em); margin: 0;
    color: #5d5d5b; font-size: var(--small-text); line-height: 44px; white-space: nowrap;
    text-decoration: none; text-underline-offset: 3px;
  }
  :is(${link}):hover { color: var(--interface-ink); text-decoration: underline; }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: -6px; }
  :is(${link})[hidden] { display: none; }
`;
