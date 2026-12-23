import { EASE_MS } from './zoomGlide.js';

const LINE = 33, PAGE = 100; // Pixels; three lines make the usual notch of 100.
const NOTCH = 40, FASTEST = 240;
const SPEED = .002;
const DIRECT_MS = 25;

// How long the picture takes to follow (see zoomGlide.js). The notch of a mouse
// wheel glides; a trackpad or a fine wheel sends many small amounts and is only
// smoothed between two frames. A pinch arrives as a wheel with Ctrl: at once.
export const wheelEase = (amount, { deltaMode, ctrlKey }) => deltaMode || Math.abs(amount) >= NOTCH ? EASE_MS : ctrlKey ? 0 : DIRECT_MS;

// What a wheel or trackpad asks of a viewer: zoom by `factor`, or move
// `sideways`, both in `ease` ms.
export function wheelInput(event) {
  const { deltaX = 0, deltaY = 0, deltaMode, ctrlKey, metaKey, shiftKey } = event;
  const unit = [1, LINE, PAGE][deltaMode] || 1, x = deltaX * unit, y = deltaY * unit;
  if (!ctrlKey && !metaKey && (shiftKey || Math.abs(x) > 2 * Math.abs(y))) return { sideways: x || y, factor: 1, ease: wheelEase(x || y, event) };
  const amount = Math.max(-FASTEST, Math.min(FASTEST, y));
  return { sideways: 0, factor: Math.exp(-amount * SPEED), ease: wheelEase(amount, event) };
}
