import { useEffect, useRef } from 'react';
import { createWindowHistory } from './windowHistory.js';

let opened = null;

// While `open`, the browser's back button calls `close` instead of leaving the page.
export default function useBackButton(open, close) {
  const latest = useRef(null); latest.current = close;
  useEffect(() => {
    if (!open) return undefined;
    opened ||= createWindowHistory(window);
    return opened(() => latest.current());
  }, [open]);
}
