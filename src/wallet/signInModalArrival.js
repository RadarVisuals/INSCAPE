import { SIGN_IN_DRAWING } from '../signIn/signInFrame.js';
import { whenHere } from '../signIn/together.js';

const MOST_MS = 1000;
const LOOK_MS = 16;
const pause = ms => new Promise(resolve => { setTimeout(resolve, ms); });

async function whole(modal, stopped) {
  // LUKSO opens with one button and puts the other above it a moment later.
  while (!stopped() && modal.open && !modal.connectors?.length) await pause(LOOK_MS);
  await modal.updateComplete;
  const view = modal.shadowRoot?.querySelector('connection-view');
  await view?.updateComplete;
  await Promise.all([whenHere(SIGN_IN_DRAWING),
    ...[...view?.renderRoot?.querySelectorAll('img') || []].map(img => img.decode?.().catch(() => {}))]);
}

// Keeps the sign-in modal unseen until its buttons and its drawing are there, and
// then shows it in one go. It is open all along, so Escape and Back already work.
export async function showWhole(modal, { mostMs = MOST_MS } = {}) {
  let late = false;
  modal.toggleAttribute('data-arriving', true);
  try { await Promise.race([whole(modal, () => late), pause(mostMs)]); }
  finally {
    late = true;
    modal.toggleAttribute('data-arriving', false);
  }
}
