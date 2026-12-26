// Shows LUKSO's sign-in modal straight on Inscape's ground: no box, and words
// at the foot instead of an X. The buttons themselves stay LUKSO's, so closing
// and going back keep working by mouse, touch and keyboard.
// The sheets join each component's styles before its first instance, so the
// package stays as it is. If a future version renames an element, that part
// falls back to LUKSO's own look.
const SHEETS = {
  'lukso-modal': `
    [data-testid='modal'] { background: var(--interface-environment); }
    [style*='--lukso-modal-resolved-bg'] {
      position: relative;
      padding-bottom: 44px;
      background: none !important;
      box-shadow: none;
    }
  `,
};
const HEADER = `
  modal-header { position: absolute; left: 0; right: 0; bottom: 12px; display: flex; justify-content: center; z-index: 1; }
  modal-header > button { min-height: 44px; padding: 0 16px; font-size: 14px; color: var(--color-text-secondary); cursor: pointer; }
  modal-header > button:hover { color: var(--interface-ink); }
  modal-header > button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  modal-header > button > lukso-icon { display: none; }
  modal-header > [slot='right']::after { content: 'Close'; }
  modal-header > [slot='left']::after { content: 'Back'; }
`;
SHEETS['connection-view'] = HEADER;
SHEETS['qr-code-view'] = HEADER;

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
