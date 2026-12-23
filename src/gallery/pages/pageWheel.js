const HOLD_MS = 650; // One page needs this long to arrive.
const QUIET_MS = 140; // A trackpad keeps sending for a while after the hand left it.
const NOTCH = 100, NOTCH_GAP_MS = 40; // A mouse wheel sends large, separate steps.
const LEAST = 4;

// One turn of the wheel, or one stroke on a trackpad, is one page. Gives the
// direction, 1 or -1, once per gesture and 0 for everything else in it.
export function createPageWheel() {
  let turned = -Infinity, last = -Infinity;
  return ({ deltaX, deltaY, deltaMode, timeStamp }) => {
    const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    const gap = timeStamp - last;
    last = timeStamp;
    if (!deltaMode && Math.abs(delta) < LEAST || timeStamp - turned < HOLD_MS) return 0;
    const notch = (deltaMode || Math.abs(delta) >= NOTCH) && gap >= NOTCH_GAP_MS;
    if (gap < QUIET_MS && !notch) return 0;
    turned = timeStamp;
    return Math.sign(delta);
  };
}

// Whether something under the pointer scrolls by itself in this direction.
export function scrollsItself(target, stage, { deltaX, deltaY }) {
  const sideways = Math.abs(deltaX) > Math.abs(deltaY), delta = sideways ? deltaX : deltaY;
  for (let node = target; node && node !== stage; node = node.parentElement) {
    const [size, room, at] = sideways ? [node.scrollWidth, node.clientWidth, node.scrollLeft]
      : [node.scrollHeight, node.clientHeight, node.scrollTop];
    if (size <= room + 1) continue;
    const style = getComputedStyle(node);
    if (!/auto|scroll/u.test(sideways ? style.overflowX : style.overflowY)) continue;
    if (delta < 0 ? at > 0 : at + room < size - 1) return true;
  }
  return false;
}
