// Builds LUKSO's sign-in modal into Inscape's landing drawing: marble over the
// whole screen, the eye and the stem as the left edge of the frame, the word at
// the stem's foot and the tail of its p running on to the bottom of the screen.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
import { signInFrame, signInInside, signInLink } from '../signIn/signInFrame.js';

// The drawing already stands there, so the modal does not fade in.
const MODAL = `
  ${signInFrame("[data-testid='modal']", "[style*='--lukso-modal-resolved-bg']")}
  [data-testid='modal'] { animation: none; }
`;

const CONTENT = `
  ${signInInside('lukso-modal > div.p-6')}
  lukso-modal > div.p-6 { box-sizing: border-box; width: 100%; padding-inline: 48px 24px; }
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
  modal-header + div { padding-top: 8px; }
  modal-header + div > img { content: url('/assets/brand/sign-in-up.svg'); width: 85px !important; height: 80px; margin-bottom: 36px; animation: none; }
  modal-header + div > h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sign-in-note {
    position: absolute; top: 506px; left: 48px; right: 24px; margin: 0;
    color: var(--color-text-secondary); font-size: 14px; line-height: 20px; text-align: center;
  }
`;

// The frame never changes size, so the code's text stands beside the drawing
// and the code itself is just small enough for the room under it.
const QR_CODE = `
  modal-header + div { padding-top: 4px; }
  modal-header + div > :is(h2, .mb-4) { position: absolute; left: 150px; right: 28px; margin: 0; text-align: left; }
  modal-header + div > h2 { top: 44px; }
  modal-header + div > .mb-4:not(h2) { top: 78px; font-size: 14px; line-height: 20px; }
  lukso-qr-code { zoom: .85; }
  @media (max-width: 639px) {
    modal-header + div > h2 { top: 28px; }
    modal-header + div > .mb-4:not(h2) { top: 60px; }
    lukso-qr-code { zoom: .8; }
  }
  @media (max-width: 374px) { modal-header + div > h2 { font-size: 18px !important; } }
  @media (max-width: 359px) {
    modal-header + div > .mb-4:not(h2) { display: none; }
    lukso-qr-code { zoom: .7; }
  }
`;

// Soft areas without a line; they light up under the pointer.
const BUTTON = `
  .btn, .btn:hover:not(:disabled) {
    min-height: 48px;
    border: 0;
    border-radius: 8px;
    background: color-mix(in srgb, var(--interface-ink) 12%, transparent);
    box-shadow: none;
    font-weight: 500;
  }
  .btn:hover:not(:disabled) { background: color-mix(in srgb, var(--interface-ink) 22%, transparent); }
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
