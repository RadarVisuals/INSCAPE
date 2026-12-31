import { useEffect, useLayoutEffect, useState } from 'react';

function scrollerOf(node) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement)
    if (/auto|scroll/u.test(getComputedStyle(parent).overflowY)) return parent;
  return null;
}

// Whether a node is on screen, or at most one screen away from it. Once it has
// been near, it stays so. With `wait` false there is nothing to wait for.
export function useNearView(ref, wait) {
  const [near, setNear] = useState(false);
  const waiting = wait && !near;
  // In the first frame already, so a page that waits for its pictures before it
  // shows does not miss the ones in view.
  useLayoutEffect(() => {
    if (!waiting) return;
    const box = target(ref.current).getBoundingClientRect();
    if (box.width && box.bottom > -innerHeight && box.top < 2 * innerHeight && box.right > -innerWidth && box.left < 2 * innerWidth) setNear(true);
  }, [ref, waiting]);
  useEffect(() => {
    if (!waiting) return undefined;
    const node = target(ref.current);
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setNear(true);
    }, { root: scrollerOf(node), rootMargin: '100%' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, waiting]);
  return !waiting;
}

// A picture on a slide that is not showing lies outside its cell, so the cell
// decides. The slide is only laid out once a visitor comes to that cell.
const target = node => node.closest('.composition-cell-group') || node;
