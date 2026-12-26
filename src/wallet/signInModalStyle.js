// Builds LUKSO's sign-in modal into Inscape's landing drawing: marble over the
// whole screen, the eye and the stem as the left edge of the frame, the word at
// the stem's foot and the tail of its p running on to the bottom of the screen.
// The buttons and what they do stay LUKSO's. The sheets join each component's
// styles before its first instance, so the package stays as it is. If a future
// version renames an element, that part falls back to LUKSO's own look.
const ink = share => `color-mix(in srgb, var(--interface-ink) ${share}%, transparent)`;
const flat = colour => `linear-gradient(${colour}, ${colour})`;
const FRAME_LINE = ink(35);

// The dialog's bottom edge is the baseline of the word. The stem and the p are
// long drawings cut off where they end, so should LUKSO's content ever outgrow the
// frame, it grows along while the shapes keep their size. The stem stops 34px above the
// baseline; the dot and the foot of the i are in the drawing of the word.
const FRAME = `
  [data-testid='modal'] { background: var(--interface-environment); }
  [data-testid='modal'] > div { overflow: clip; }
  [data-testid='modal']::before,
  [data-testid='modal']::after {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  [data-testid='modal']::before {
    z-index: -1;
    background: ${ink(2)};
    mask: url('/assets/brand/sign-in-marble.svg') 50% 50% / cover no-repeat;
  }
  /* Inscape's grain (inscapeGrain.css) over the whole screen, logo and all. */
  [data-testid='modal']::after {
    z-index: 2000;
    background: url('/assets/noise-samples/grain-inscape.png') 0 0 / calc(128 * var(--device-pixel, 1px));
  }
  [style*='--lukso-modal-resolved-bg'] {
    --panel: color-mix(in srgb, color-mix(in srgb, var(--interface-ink) 2.5%, var(--interface-environment)) 84%, transparent);
    position: relative;
    box-sizing: border-box;
    width: min(440px, 100%);
    min-height: 582px;
    padding: 132px 0 64px;
    border-radius: 0 !important;
    box-shadow: none;
    background:
      ${flat(FRAME_LINE)} 100% 0 / calc(100% - 150px) 2px no-repeat,
      ${flat(FRAME_LINE)} 100% 2px / 2px calc(100% - 14px) no-repeat,
      ${flat(FRAME_LINE)} 100% calc(100% - 10px) / calc(100% - 150px) 2px no-repeat,
      ${flat(ink(2))} 9px 9px / calc(100% - 18px) 3px no-repeat,
      ${flat(ink(2))} 9px calc(100% - 19px) / calc(100% - 18px) 3px no-repeat,
      ${flat(ink(2))} 9px 12px / 3px calc(100% - 34px) no-repeat,
      ${flat(ink(2))} calc(100% - 9px) 12px / 3px calc(100% - 34px) no-repeat,
      ${flat('var(--panel)')} 9px 9px / calc(100% - 18px) calc(100% - 28px) no-repeat !important;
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
    bottom: 34px;
    width: 132px;
    mask: url('/assets/brand/sign-in-eye-stem.svg') 0 0 / 132px 2400px no-repeat;
  }
  [style*='--lukso-modal-resolved-bg']::after {
    top: calc(100% - 34px);
    width: 144px;
    height: 2400px;
    mask: url('/assets/brand/sign-in-letters.svg') 0 0 / 144px 2400px no-repeat;
  }
`;

const CONTENT = `
  lukso-modal > div.p-6 { box-sizing: border-box; width: 100%; }
  @media (min-width: 640px) { lukso-modal > div.p-6 { padding-inline: 58px; } }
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
  /* Close stays where it was when Back joins it. */
  modal-header > [slot='left'] { position: absolute; right: calc(50% + 36px); }
`;

// The cube, in the greys of the drawing, and the buttons say enough; the title
// is still read out.
const START = `
  modal-header + div { padding-top: 32px; }
  modal-header + div > img { margin-bottom: 44px; filter: grayscale(1) brightness(1.15); }
  modal-header + div > h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`;

// The frame never changes size, so the code's text stands beside the drawing
// and the code itself is just small enough for the room under it.
const QR_CODE = `
  modal-header + div { padding-top: 36px; }
  modal-header + div > :is(h2, .mb-4) { position: absolute; left: 150px; right: 28px; margin: 0; text-align: left; }
  modal-header + div > h2 { top: 44px; }
  modal-header + div > .mb-4:not(h2) { top: 78px; font-size: 14px; line-height: 20px; }
  lukso-qr-code { zoom: .9; filter: grayscale(1); }
  @media (max-width: 639px) {
    modal-header + div { padding-top: 56px; }
    modal-header + div > h2 { top: 28px; }
    modal-header + div > .mb-4:not(h2) { top: 60px; }
    lukso-qr-code { zoom: .8; }
  }
  @media (max-width: 359px) {
    modal-header + div > .mb-4:not(h2) { display: none; }
    lukso-qr-code { zoom: .7; }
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
  'connection-view': HEADER + START,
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
