// Work that redraws the whole Library waits until scrolling pauses, so a
// list that is still loading scrolls as smoothly as a loaded one.
const IDLE_MS = 250;
let lastScrollAt = -Infinity;
if (typeof document !== 'undefined') {
  document.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { capture: true, passive: true });
}

export function afterScrollPause(callback, delay = IDLE_MS) {
  let timer = null;
  const run = () => {
    if (performance.now() - lastScrollAt < IDLE_MS) { timer = setTimeout(run, IDLE_MS); return; }
    timer = null;
    callback();
  };
  timer = setTimeout(run, delay);
  return () => clearTimeout(timer);
}
