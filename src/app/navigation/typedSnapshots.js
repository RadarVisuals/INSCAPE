// Whether the browser can animate from one page to the next with snapshots
// of both, and tell one kind of page change from another.
export function supportsTypedSnapshots() {
  return Boolean(document.startViewTransition && globalThis.ViewTransition?.prototype
    && 'types' in ViewTransition.prototype);
}
