// Builds LUKSO's sign-in modal into Inscape's landing drawing: the eye and the
// stem are the left edge of the frame, "nscape" stands at the stem's foot and
// the tail of its p runs on to the bottom of the screen.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
const FRAME_LINE = 'color-mix(in srgb, var(--interface-ink) 35%, transparent)';

// The dialog's bottom edge is the baseline of the word. The stem and the p are
// long drawings cut off where they end, so the frame follows the height of the
// content while the shapes keep their size.
const FRAME = `
  [data-testid='modal'] { background: var(--interface-environment); }
  [data-testid='modal'] > div { overflow: clip; }
  /* Inscape's grain (inscapeGrain.css) over the whole screen, logo and all. */
  [data-testid='modal']::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 2000;
    background: url('/assets/noise-samples/grain-inscape.png') 0 0 / calc(128 * var(--device-pixel, 1px));
    pointer-events: none;
  }
  [style*='--lukso-modal-resolved-bg'] {
    --line: linear-gradient(${FRAME_LINE}, ${FRAME_LINE});
    position: relative;
    box-sizing: border-box;
    min-height: 582px;
    padding: 132px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background:
      var(--line) 100% 0 / calc(100% - 150px) 2px no-repeat,
      var(--line) 100% 2px / 2px calc(100% - 14px) no-repeat,
      var(--line) 100% calc(100% - 10px) / calc(100% - 150px) 2px no-repeat !important;
  }
  [style*='--lukso-modal-resolved-bg']::before,
  [style*='--lukso-modal-resolved-bg']::after {
    content: '';
    position: absolute;
    left: 0;
    background: var(--interface-ink);
    pointer-events: none;
  }
  [style*='--lukso-modal-resolved-bg']::before {
    top: 0;
    bottom: 0;
    width: 132px;
    mask: url('/assets/brand/sign-in-eye-stem.svg') 0 0 / 132px 2400px no-repeat;
  }
  [style*='--lukso-modal-resolved-bg']::after {
    top: calc(100% - 24px);
    width: 144px;
    height: 2400px;
    mask: url('/assets/brand/sign-in-letters.svg') 0 0 / 144px 2400px no-repeat;
  }
`;

const CONTENT = `
  @media (min-width: 640px) { lukso-modal > div.p-6 { box-sizing: border-box; width: 440px; padding-inline: 58px; } }
`;

// Words at the foot instead of an X, so a phone and a keyboard keep a way out.
const HEADER = `
  modal-header { position: absolute; left: 0; right: 0; bottom: 32px; display: flex; justify-content: center; z-index: 1; }
  modal-header > button { min-height: 44px; padding: 0 16px; font-size: 14px; color: var(--color-text-secondary); cursor: pointer; }
  modal-header > button:hover { color: var(--interface-ink); }
  modal-header > button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  modal-header > button > lukso-icon { display: none; }
  modal-header > [slot='right']::after { content: 'Close'; }
  modal-header > [slot='left']::after { content: 'Back'; }
`;

const QR_CODE = `
  @media (max-height: 719px) { lukso-qr-code { zoom: .75; } }
  @media (max-width: 639px) {
    modal-header + div { padding-top: 32px; }
    lukso-qr-code { zoom: .9; }
  }
`;

// Open boxes in the frame's own line; the line lights up under the pointer.
const BUTTON = `
  .btn, .btn:hover:not(:disabled) {
    min-height: 48px;
    border: 1px solid ${FRAME_LINE};
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    font-weight: 500;
  }
  .btn:hover:not(:disabled) { border-color: var(--interface-ink); }
  .btn:focus-visible { outline: 2px solid var(--interface-ink); outline-offset: 2px; }
`;

const SHEETS = {
  'lukso-modal': FRAME,
  'connect-modal': CONTENT,
  'connection-view': HEADER,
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
