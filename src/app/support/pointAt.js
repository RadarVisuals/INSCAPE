import './pointAt.css';

const SHOWN_MS = 3200;
const LOOK_EVERY_MS = 100;
const LOOK_TIMES = 15;

function isVisible(node) {
  const box = node.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden' && !node.closest('[inert]');
}

function findFirst(selectors) {
  for (const selector of selectors) {
    const node = [...document.querySelectorAll(selector)].find(isVisible);
    if (node) return node;
  }
  return null;
}

function drawRing(node) {
  const box = node.getBoundingClientRect();
  const ring = document.createElement('div');
  ring.className = 'help-pointer';
  ring.setAttribute('aria-hidden', 'true');
  Object.assign(ring.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  document.body.append(ring);
  setTimeout(() => ring.remove(), SHOWN_MS);
}

// Whether there is an open page in Studio to point in.
export const canPoint = () => Boolean(document.querySelector('.editor-menu-bar'));

// Draws a ring around the first of these controls that is on screen. Tools
// come back a moment after a window closes, so it looks for them for a while.
export function pointAt(selectors, times = LOOK_TIMES) {
  const best = findFirst(selectors.slice(0, 1));
  const node = best || (times ? null : findFirst(selectors));
  if (node) {
    drawRing(node);
    node.focus({ preventScroll: true });
    return;
  }
  if (times) setTimeout(() => pointAt(selectors, times - 1), LOOK_EVERY_MS);
}
