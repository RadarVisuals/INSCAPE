// Inscape's logo on the landing, drawn twice in exactly the same place: by the landing
// itself, at once, and by LUKSO's sign-in modal once that has loaded and lies over
// it with the buttons.

export const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';
export const NO_PROFILE_YET = 'No Universal Profile yet?';

// The Welcome page's ground and its font.
export const SIGN_IN_FONT = '400 16px "Inscape Sora"';
export const SIGN_IN_MARBLE = '/assets/brand/sign-in-marble.svg';

// The pictures the logo is made of, and its font.
const EYE = '/assets/brand/sign-in-eye.svg';
const IRIS = '/assets/brand/sign-in-iris.svg';
export const SIGN_IN_DRAWING = [EYE, IRIS, '600 32px "Inscape Wordmark"'];

// The logo: the eye, 60 by 48, and 14px beside it the word. Everything under it is
// placed from its top edge, which lies this far under the dialog's.
export const LOGO = { top: 24, width: 186 };
export const underLogo = distance => `${LOGO.top + distance}px`;
const LOGO_LEFT = `calc(50% - ${LOGO.width / 2}px)`;
// The middle of all there is, from the logo to the link, is at 48% of the window. On
// a low one the link comes closer.
const room = group => `max(0px, 48dvh - ${group / 2 + LOGO.top}px) 0 0`;

export const signInFrame = (screen, dialog) => `
  ${screen} { height: 100dvh; background: var(--interface-environment); }
  ${screen} > div {
    align-items: flex-start;
    box-sizing: border-box;
    min-height: 100dvh;
    padding: ${room(270)};
  }
  ${dialog} {
    --link: ${underLogo(238)};
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: min(440px, 100%);
    min-height: ${underLogo(388)};
    border-radius: 0 !important;
    box-shadow: none;
    background: none !important;
  }
  @media (max-height: 700px) {
    ${screen} > div { padding: ${room(238)}; }
    ${dialog} { --link: ${underLogo(206)}; }
  }
  ${dialog}::before,
  ${dialog}::after {
    position: absolute;
    top: ${underLogo(0)};
    left: ${LOGO_LEFT};
    box-sizing: border-box;
    height: 48px;
    pointer-events: none;
  }
  /* Inscape's wordmark (inscapeWordmark.css), a little up to stand level with the eye. */
  ${dialog}::before {
    content: 'inscape' / '';
    width: ${LOGO.width}px;
    padding-left: 74px;
    background: url('${EYE}') 0 0 / 60px 48px no-repeat;
    color: var(--interface-ink);
    font: 600 32px/42px "Inscape Wordmark", sans-serif;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }
  /* The iris, which signInEye.js moves. */
  ${dialog}::after {
    content: '';
    width: 60px;
    background: url('${IRIS}') 0 0 / 100% no-repeat;
    translate: var(--eye-x, 0) var(--eye-y, 0);
  }
`;

// The one button is a pill as wide as the logo, or wider where its words need it.
export const signInButton = button => `
  ${button} {
    box-sizing: border-box; width: auto; min-width: var(--button-width, ${LOGO.width}px);
    height: 44px; padding: 0 var(--button-padding, 26px); border: 0; border-radius: 22px; box-shadow: none;
    background: var(--button, #ebece7); color: var(--button-ink, #000);
    font: var(--button-font, 500 15px/20px) "Inscape Wordmark", sans-serif; white-space: nowrap;
  }
  ${button}:hover:not(:disabled) { background: var(--button-hover, #fff); color: var(--button-ink-hover, #000); }
  ${button}:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: var(--button-ring, 3px); }
`;
// The other way in is only text, though as high as the button for a finger.
export const TEXT_BUTTON = `
  --button: transparent; --button-hover: transparent; --button-ink: #b9bab5; --button-ink-hover: #ebece7;
  --button-width: 0; --button-padding: 16px; --button-font: 400 14px/20px; --button-ring: -4px;
`;

// The way out for a newcomer, well below.
export const signInLink = link => `
  :is(${link}) {
    position: absolute; top: var(--link); left: 50%; translate: -50% 0;
    display: inline-flex; align-items: center; min-height: 44px; margin: 0;
    color: #858681; font-size: 13px; line-height: 20px; white-space: nowrap; text-decoration: none;
  }
  :is(${link}):hover { color: #b9bab5; }
  :is(${link}):focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
  :is(${link})[hidden] { display: none; }
`;
