const DEAD_ZONE = 10, REACH = 30;

// Where the thumb is, from the centre of the ring, as the arrow keys of eight
// directions, and where the knob goes.
export function joystickState(x, y) {
  const length = Math.hypot(x, y), knob = Math.min(1, REACH / (length || 1));
  // Within 22.5 degrees of an axis only that axis counts.
  const side = value => length > DEAD_ZONE && Math.abs(value) > length * Math.sin(Math.PI / 8);
  return {
    keys: [side(y) && (y < 0 ? 'ArrowUp' : 'ArrowDown'), side(x) && (x < 0 ? 'ArrowLeft' : 'ArrowRight')].filter(Boolean),
    knob: { x: x * knob, y: y * knob },
  };
}
