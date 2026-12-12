// Moves focus for keyboard and screen-reader users without drawing a ring on
// load. Chrome ignores focus({ focusVisible: false }), so the ring is held
// back by an attribute until the user presses a key or focus moves on.
export function focusQuietly(node) {
  if (!node) return;
  const show = () => {
    node.removeAttribute('data-quiet-focus');
    node.removeEventListener('keydown', show);
    node.removeEventListener('blur', show);
  };
  node.setAttribute('data-quiet-focus', '');
  node.addEventListener('keydown', show);
  node.addEventListener('blur', show);
  node.focus({ preventScroll: true });
}
