import { followWithEye } from '../signIn/signInEye.js';
import { holdWall } from '../signIn/signInWall.js';

const RETURN_MS = 3000;

// The page is drawn anew when sign-in closes, so the button that opened it may
// be another element by then. Wait for it, unless the visitor moves on first.
export function returnToSignInButton() {
  const watching = new AbortController();
  const until = performance.now() + RETURN_MS;
  for (const type of ['keydown', 'pointerdown', 'popstate']) {
    window.addEventListener(type, () => watching.abort(), { capture: true, signal: watching.signal });
  }
  const look = () => {
    if (watching.signal.aborted) return;
    const button = [...document.querySelectorAll('[data-sign-in-return]')]
      .find(node => node.getClientRects().length && !node.closest('[inert]'));
    if (button) button.focus({ preventScroll: true });
    if (button || performance.now() > until) watching.abort();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// While the sign-in modal is open the page behind it cannot be reached, and
// Escape closes it the way its own Close does. LUKSO's modal does neither.
// On the landing there is nothing to close it for: there Escape only leaves the
// QR code. Returns the release, for an owner that takes the modal away itself.
export function holdSignInModal(modal, { page = document.getElementById('root'), landing = false, onGone } = {}) {
  if (!modal?.open || !page || page.inert) return null;
  const held = new AbortController();
  const { signal } = held;
  const restEye = followWithEye();
  const leaveWall = holdWall(document.body);
  const release = () => {
    if (signal.aborted) return;
    restEye();
    leaveWall();
    held.abort();
    observer.disconnect();
    page.inert = false;
    onGone?.();
  };
  const releaseWhenGone = () => { if (!modal.open || !modal.isConnected) release(); };

  // The events come at once. The observers catch a modal that closes or is
  // removed without one, so the page can never stay out of reach.
  const observer = new MutationObserver(releaseWhenGone);
  observer.observe(modal, { attributes: true, attributeFilter: ['open'] });
  observer.observe(modal.parentNode, { childList: true });
  modal.addEventListener('on-connect', releaseWhenGone, { signal });
  let leaving = false;
  modal.addEventListener('on-close', () => {
    if (modal.open) return;
    release();
    if (!leaving && !landing) returnToSignInButton();
  }, { signal });

  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (landing) modal.modalView = 'up_connection';
    else modal.handleClose();
  }, { capture: true, signal });
  if (landing) window.addEventListener('on-backdrop-click', event => event.stopPropagation(), { capture: true, signal });
  // The browser's own Back still works here, and sign-in belongs to the page it left.
  window.addEventListener('popstate', () => {
    leaving = true;
    modal.handleClose();
  }, { capture: true, signal });
  page.inert = true;
  return release;
}
