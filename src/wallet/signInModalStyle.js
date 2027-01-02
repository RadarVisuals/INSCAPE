// Builds LUKSO's sign-in modal into Inscape's landing: the same two panels
// in the same place, with the ways to sign in on its paper.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
import {
  ON_PHONE, signInFrame, signInLink, signInNote, signInPaper, signInRow, signInRows, signInTitle,
} from '../signIn/signInFrame.js';

// The modal shows itself in one go, once all of it is there (signInModalArrival.js).
const MODAL = `
  ${signInFrame("[data-testid='modal']", "[style*='--lukso-modal-resolved-bg']")}
  [data-testid='modal'] { animation: none; }
  /* LUKSO dims and blurs what lies behind, and the wall has to stay as it is. */
  :host([is-open][is-open][is-open]) {
    background: none !important; backdrop-filter: none !important;
    opacity: var(--sign-in-shown, 1); transition: opacity 200ms ease-out;
  }
`;

// Next to the code a low phone has less room for the cover.
const CONTENT = `
  ${signInPaper('lukso-modal > div.p-6')}
  lukso-modal:has(qr-code-view) { --low-cover-share: .3; }
  @media (max-height: 760px) { lukso-modal:has(qr-code-view) { --cover-share: .3; } }
`;

// Close is a cross in the corner of the screen, 28px from its edges, or on a phone
// in that of the cover. The room to
// press it is larger. Back is a word on the paper, level with the title.
const HEADER = `
  modal-header lukso-icon { display: none; }
  modal-header > button { min-width: 44px; height: 44px; cursor: pointer; }
  modal-header > button[slot='right'] {
    position: fixed; z-index: 1; top: 15px; right: 15px;
    display: var(--sign-in-close, grid); place-items: center;
    color: #ebece7;
  }
  modal-header > button[slot='right']::before,
  modal-header > button[slot='right']::after {
    content: ''; grid-area: 1 / 1; width: 24px; height: 1.3px; background: currentColor; rotate: 45deg;
  }
  modal-header > button[slot='right']::after { rotate: -45deg; }
  modal-header > button[slot='left'] {
    position: absolute; top: calc(var(--top) + .734 * var(--code-title) - 22px - .34em); left: calc(var(--edge) - 1px);
    color: var(--interface-ink); font: 400 var(--note-text)/44px "Inscape Wordmark", sans-serif; text-align: left;
  }
  modal-header > button[slot='left']::before { content: 'Back'; }
  modal-header > button[slot='left']:hover { text-decoration: underline; text-underline-offset: 3px; }
  modal-header > button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
  /* Where the panels come near the corner it moves into the strip of wall beside them. */
  @media (max-width: 847px) and (max-height: 553px) { modal-header > button[slot='right'] { top: -6px; right: -6px; } }
  ${ON_PHONE} {
    modal-header > button[slot='right'] {
      top: calc(27px + env(safe-area-inset-top)); right: calc(27px + env(safe-area-inset-right));
    }
  }
`;

// `:host` makes these rules outweigh LUKSO's own classes. The rows say enough without LUKSO's purple cube and icons.
const START = `
  modal-header + div > img, up-modal-button > :is(img, lukso-icon) { display: none; }
  ${signInTitle(':host modal-header + div > h2')}
  ${signInRows(':host modal-header + div > div:has(up-modal-button)')}
  ${signInNote('.sign-in-note')}
`;

// The code is dark on the paper itself. Its picture has an empty edge, which hangs
// over, so that the code ends where the text does.
const CODE_EDGE = 46;
const QR_CODE = `
  :host { --code-title: 20px; --code-size: 1; }
  ${signInTitle(':host modal-header + div > h2', 'var(--code-title)')}
  modal-header + div > .mb-4:not(h2) {
    position: absolute; top: calc(var(--top) + 30px); right: var(--edge); width: 240px; margin: 0;
    color: var(--interface-ink); font-size: var(--small-text); line-height: 1.45; text-align: right; text-wrap: balance;
  }
  modal-header + div > .overflow-hidden {
    position: absolute; right: calc(var(--edge) - ${CODE_EDGE}px * var(--code-size)); bottom: calc(var(--edge) - ${CODE_EDGE}px * var(--code-size));
    border-radius: 0; background: none; mix-blend-mode: multiply; clip-path: inset(calc(${CODE_EDGE - 1}px * var(--code-size)));
  }
  lukso-qr-code { zoom: var(--code-size); }
  ${ON_PHONE} {
    :host { --code-title: 24px; --code-size: .85; }
    modal-header + div > .mb-4:not(h2) { top: calc(var(--top) + 34px); width: 280px; }
  }
`;

const SHEETS = {
  'lukso-modal': MODAL,
  'connect-modal': CONTENT,
  'connection-view': HEADER + START + signInLink('modal-header ~ .sign-in-link, modal-header + div > a'),
  'qr-code-view': HEADER + QR_CODE,
  'up-modal-button': signInRow('.btn'),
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
