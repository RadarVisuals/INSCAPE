// Builds LUKSO's sign-in modal into Inscape's landing: the same black screen with
// the logo in the same place, and the buttons under it.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
import {
  TEXT_BUTTON, signInButton, signInFrame, signInLink, underLogo,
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
  lukso-modal > div.p-6 { box-sizing: border-box; width: 100%; padding: ${underLogo(92)} 0 0; }
`;

// Back and Close stand in the top corners of the window, their crosses and arrows
// 24px from its edges, or 16px on a phone. The room to press them is larger.
const corner = (side, edge) => `max(${edge - 10}px, env(safe-area-inset-${side}))`;
const corners = edge => `top: ${corner('top', edge)}; left: ${corner('left', edge)}; right: ${corner('right', edge)};`;
const HEADER = `
  modal-header { position: fixed; ${corners(24)} z-index: 1; pointer-events: none; }
  @media (max-width: 639px) { modal-header { ${corners(16)} } }
  modal-header > button {
    display: grid; place-items: center; width: 44px; height: 44px; border-radius: 8px;
    --lukso-icon-color: #858681;
    cursor: pointer; pointer-events: auto;
  }
  modal-header > button[slot='right'] { display: var(--sign-in-close, grid); }
  modal-header > button:is(:hover, :focus-visible) { --lukso-icon-color: #ebece7; }
  modal-header lukso-icon.cursor-pointer:hover { opacity: 1; }
  modal-header > button:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: -2px; }
`;

// The logo and the buttons say enough without LUKSO's purple cube and icons; the
// title is still read out.
const START = `
  modal-header + div > div:has(up-modal-button) { align-items: center; gap: 10px; }
  up-modal-button { width: auto; }
  modal-header + div > img, up-modal-button > :is(img, lukso-icon) { display: none; }
  up-modal-button:not(:first-of-type) { ${TEXT_BUTTON} }
  modal-header + div > h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sign-in-note {
    position: absolute; top: calc(var(--link) + 44px); left: 24px; right: 24px; margin: 0;
    color: var(--interface-ink); font-size: 14px; line-height: 20px; text-align: center; text-wrap: balance;
  }
`;

// The code is as large as the window has room for under the logo.
const QR_CODE = `
  modal-header + div { padding-top: 48px; }
  modal-header + div > h2 {
    position: absolute; top: ${underLogo(66)}; left: 52px; right: 52px; margin: 0;
    font-size: 18px;
  }
  modal-header + div > .mb-4:not(h2) {
    position: absolute; top: ${underLogo(93)}; margin: 0;
    left: max(40px, 50% - 136px); right: max(40px, 50% - 136px);
    font-size: 14px; line-height: 18px; text-wrap: balance;
  }
  modal-header + div > .overflow-hidden { border-radius: 8px; }
  lukso-qr-code { zoom: .7; }
  @media (min-height: 610px) { lukso-qr-code { zoom: .85; } }
  @media (min-height: 701px) { lukso-qr-code { zoom: 1; } }
`;

const BUTTON = signInButton('.btn');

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
