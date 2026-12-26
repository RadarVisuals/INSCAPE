import { useEffect, useRef } from 'react';
import { createWindowHistory } from './windowHistory.js';

const opened = createWindowHistory(window);

// While `open`, the browser's back button calls `close` instead of leaving the page.
// A `close` that returns false stays open.
export default function useBackButton(open, close) {
  const latest = useRef(null); latest.current = close;
  useEffect(() => {
    if (!open) return undefined;
    return opened(() => latest.current());
  }, [open]);
}
