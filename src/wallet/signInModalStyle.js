// Builds LUKSO's sign-in modal into Inscape's landing drawing: marble over the
// whole screen, a dark panel from top to bottom, the word at the foot of its left
// line and the line under the p running on to the bottom.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
import { signInFrame, signInLink } from '../signIn/signInFrame.js';

// The drawing already stands there, so the modal does not fade in. LUKSO's backdrop
// goes under the dialog, which has no layer of its own.
const MODAL = `
  ${signInFrame("[data-testid='modal']", "[style*='--lukso-modal-resolved-bg']")}
  [data-testid='modal'] { animation: none; }
  [data-testid='modal'] .absolute.inset-0 { z-index: 0 !important; }
`;

const CONTENT = `
  lukso-modal > div.p-6 { box-sizing: border-box; width: 100%; --side: 54px; padding-inline: var(--side); }
  @media (max-width: 359px) { lukso-modal > div.p-6 { --side: 24px; } }
`;

// Close keeps to the panel's bottom right corner, with Back beside it, so
// neither step moves the other's button.
const HEADER = `
  modal-header { position: absolute; right: 16px; bottom: 26px; z-index: 1; }
  modal-header > button {
    display: grid; place-items: center; width: 44px; height: 44px;
    --lukso-icon-color: var(--color-text-secondary);
    cursor: pointer;
  }
  modal-header > button[slot='right'] { display: var(--sign-in-close, grid); }
  modal-header > button:hover { --lukso-icon-color: var(--interface-ink); }
  modal-header lukso-icon.cursor-pointer:hover { opacity: 1; }
  modal-header > button:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: -2px; }
`;

// The flat logo stands in for the cube and stays still. It and the buttons say
// enough; the title is still read out.
const START = `
  modal-header + div { padding-top: 168px; }
  modal-header + div > img { content: url('/assets/brand/sign-in-up.svg'); width: 45px !important; height: 42px; margin-bottom: 40px !important; animation: none !important; }
  modal-header + div > h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sign-in-note {
    position: absolute; top: 492px; left: 24px; right: 24px; margin: 0;
    color: var(--color-text-secondary); font-size: 14px; line-height: 20px; text-align: center;
  }
`;

// The frame never changes size, so the code is just small enough for the room
// above the word. It lies above the grain, which makes it harder to scan.
const QR_CODE = `
  modal-header + div { margin-inline: calc(24px - var(--side)); }
  modal-header + div > h2 { margin-bottom: 4px; }
  modal-header + div > .mb-4:not(h2) { font-size: 15px; line-height: 20px; }
  lukso-qr-code { position: relative; z-index: 2001; zoom: .85; }
  @media (max-width: 639px) { lukso-qr-code { zoom: .8; } }
  @media (max-width: 359px) { lukso-qr-code { zoom: .7; } }
`;

// Soft areas without a line or an icon; they light up under the pointer.
const BUTTON = `
  .btn, .btn:hover:not(:disabled) {
    height: 44px;
    min-height: 44px;
    border: 0;
    border-radius: 8px;
    background: color-mix(in srgb, var(--interface-ink) 10%, transparent);
    box-shadow: none;
    font: 400 16px/20px var(--sign-in-font);
  }
  .btn:hover:not(:disabled) { background: color-mix(in srgb, var(--interface-ink) 20%, transparent); }
  ::slotted(:is(img, lukso-icon)), :is(img, lukso-icon) { display: none; }
  .btn:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
`;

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
