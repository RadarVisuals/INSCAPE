// Builds LUKSO's sign-in modal into Inscape's landing drawing: the landscape over
// the whole screen, the eye in its valley, and the word and the buttons on the hill.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
import {
  QUIET_PILL, signInFrame, signInLink, signInPill, signInWord, underEye,
} from '../signIn/signInFrame.js';

// The modal shows itself in one go, once all of it is there (signInModalArrival.js).
const MODAL = `
  ${signInFrame("[data-testid='modal']", "[style*='--lukso-modal-resolved-bg']")}
  [data-testid='modal'] { animation: none; }
  /* LUKSO dims and blurs the page behind, which would show before the modal does. */
  :host {
    background: none !important; backdrop-filter: none !important;
    opacity: var(--sign-in-shown, 1); transition: opacity 200ms ease-out;
  }
`;

const CONTENT = `
  lukso-modal > div.p-6 { box-sizing: border-box; width: 100%; padding: ${underEye(225)} 0 0; }
`;

// Back and Close stand at the two ends of the hill's first line, so neither step
// moves the other's button.
const HEADER = `
  modal-header {
    position: absolute; top: ${underEye(157)}; z-index: 1;
    left: max(8px, 50% - 180px); right: max(8px, 50% - 180px);
  }
  modal-header > button {
    display: grid; place-items: center; width: 44px; height: 44px;
    --lukso-icon-color: var(--interface-ink);
    cursor: pointer;
  }
  modal-header > button[slot='right'] { display: var(--sign-in-close, grid); }
  modal-header > button:hover { background: color-mix(in srgb, var(--interface-ink) 12%, transparent); }
  modal-header lukso-icon.cursor-pointer:hover { opacity: 1; }
  modal-header > button:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: -2px; }
`;

// The word and the buttons say enough without LUKSO's purple cube; the title is
// still read out.
const START = `
  ${signInWord('modal-header + div::before')}
  modal-header + div::before { content: 'inscape' / ''; }
  modal-header + div { width: min(300px, 100% - 48px); margin: 0 auto; }
  modal-header + div > div:has(up-modal-button) { gap: 10px; }
  modal-header + div > img { display: none; }
  up-modal-button > :is(img, lukso-icon) { display: none; }
  up-modal-button:not(:first-of-type) { ${QUIET_PILL} }
  modal-header + div > h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sign-in-note {
    position: absolute; top: ${underEye(397)}; left: 24px; right: 24px; margin: 0;
    color: var(--interface-ink); font-size: 14px; line-height: 20px; text-align: center; text-wrap: balance;
  }
`;

// The title takes the place of the word, and the code is as large as the hill
// under the eye has room for.
const QR_CODE = `
  modal-header + div > h2 {
    position: absolute; top: ${underEye(158)}; left: 52px; right: 52px; margin: 0;
    font-size: 18px;
  }
  modal-header + div > .mb-4:not(h2) {
    position: absolute; top: ${underEye(185)}; margin: 0;
    left: max(40px, 50% - 136px); right: max(40px, 50% - 136px);
    font-size: 14px; line-height: 18px; text-wrap: balance;
  }
  modal-header + div > .overflow-hidden { margin-top: 3px; border-radius: 0; }
  lukso-qr-code { zoom: .7; }
  @media (min-height: 810px) { lukso-qr-code { zoom: .85; } }
  @media (min-height: 890px) { lukso-qr-code { zoom: 1; } }
`;

const BUTTON = signInPill('.btn');

const SHEETS = {
  'lukso-modal': MODAL,
  'connect-modal': CONTENT,
  'connection-view': HEADER + START + signInLink('modal-header ~ .sign-in-link, modal-header + div > a'),
  'qr-code-view': HEADER + QR_CODE,
  'up-modal-button': BUTTON,
};

export function styleSignInModal(registry = globalThis.customElements) {
  if (typeof CSSStyleSheet === 'undefined') return;
  for (const [name, css] of Object.entries(SHEETS)) {
    const styles = registry.get(name)?.elementStyles;
    if (!Array.isArray(styles)) continue;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    styles.push(sheet);
  }
}
