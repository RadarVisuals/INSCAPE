import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { pagesAround } from './pageRoute.js';

export const TURN_MS = 620;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const together = (a, b) => [...new Set([...a, ...b])].sort((x, y) => x - y);

const startAt = (groups, index) => {
  const shown = groups.map(group => group.pages.includes(index) ? index : group.pages[0]);
  return { index, shown, mounted: pagesAround(groups, shown, index), moving: false, still: true };
};

// The page on show and how the pages lie around it. Before a turn, the page to
// come is put in line and mounted; then everything moves one place at once.
export default function usePageJourney(groups, stage, first = 0) {
  const [state, setState] = useState(() => startAt(groups, first));
  const latest = useRef(state), timer = useRef(0);
  latest.current = state;
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = useCallback((target, { still = false } = {}) => {
    const now = latest.current;
    if (target === null || target === now.index) return;
    clearTimeout(timer.current);
    if (still || reducedMotion()) { setState(startAt(groups, target)); return; }
    const shown = groups.map((group, at) => group.pages.includes(target) ? target : group.pages.includes(now.index) ? now.index : now.shown[at]);
    const mounted = together(now.mounted, pagesAround(groups, shown, target));
    flushSync(() => setState({ index: now.index, shown, mounted, moving: now.moving, still: !now.moving }));
    stage.current?.getBoundingClientRect(); // The new places count before the turn starts.
    setState({ index: target, shown, mounted, moving: true, still: false });
    timer.current = setTimeout(() => setState(current => ({ ...current, mounted: pagesAround(groups, shown, target), moving: false })), TURN_MS);
  }, [groups, stage]);
  return { ...state, go };
}
