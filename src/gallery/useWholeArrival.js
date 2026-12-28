import { useLayoutEffect } from 'react';

// How long a slow picture may keep the rest of its scape waiting.
const PATIENCE = 4000, LOOK_AGAIN = 50, ARRIVE_MS = 400;
const UNFINISHED = '[data-artwork-module-pending], .composition-artwork:empty, [data-media-state="loading"]';

const unfinished = canvas => !canvas.querySelector('.composition-document-canvas') || Boolean(canvas.querySelector(UNFINISHED));

// A scape appears as one picture. Works that fade in one by one let its ground
// through, each at its own moment, so their edges and overlaps show.
export default function useWholeArrival(canvas, enabled) {
  useLayoutEffect(() => {
    const node = canvas.current;
    if (!enabled) return undefined;
    let timer = 0, waiting = null, left = false;
    const began = performance.now();
    const look = () => {
      if (unfinished(node) && performance.now() - began < PATIENCE) { timer = setTimeout(look, LOOK_AGAIN); return; }
      waiting.cancel();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) node.animate({ opacity: [0, 1] }, { duration: ARRIVE_MS, easing: 'ease-out' });
    };
    // Works that were shown before are only drawn once the layout effects are
    // done, still before the first paint: they never have to wait.
    queueMicrotask(() => {
      if (left || !unfinished(node)) return;
      waiting = node.animate({ opacity: [0, 0] }, { duration: 1, fill: 'both' });
      look();
    });
    return () => { left = true; clearTimeout(timer); waiting?.cancel(); };
  }, [canvas, enabled]);
}
