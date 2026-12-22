const LINE = 33, PAGE = 100; // Pixels; three lines make the usual notch of 100.
const NOTCH = 40, FASTEST = 240;
const SPEED = .002;

// What a wheel or trackpad asks of a viewer: zoom by `factor`, or move
// `sideways`. `stepped` marks the notch of a mouse wheel, which should glide;
// a trackpad sends many small amounts. A pinch arrives as a wheel with Ctrl.
export function wheelInput({ deltaX = 0, deltaY = 0, deltaMode, ctrlKey, metaKey, shiftKey }) {
  const unit = [1, LINE, PAGE][deltaMode] || 1, x = deltaX * unit, y = deltaY * unit;
  if (!ctrlKey && !metaKey && (shiftKey || Math.abs(x) > 2 * Math.abs(y))) return { sideways: x || y, factor: 1, stepped: false };
  const amount = Math.max(-FASTEST, Math.min(FASTEST, y));
  return { sideways: 0, factor: Math.exp(-amount * SPEED), stepped: Boolean(deltaMode) || Math.abs(amount) >= NOTCH };
}
