import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { compositionPageDocument } from '../studio/composition/compositionPages.js';
import { profileTileInk } from '../studio/composition/profileTileInk.js';
import './scapePages.css';

// Keys that belong to what has the focus: a swiping cell, a field, a dialog.
const OWN_KEYS = '[data-swipe-key], input, textarea, select, [contenteditable="true"], [role="slider"], iframe';

// One page of a scape at a time. Only the page on show is mounted, so living
// works on the other pages do not keep running.
export function useScapePages(scape, { keyboard = false } = {}) {
  const [chosen, setChosen] = useState(0);
  const count = scape?.pages?.length || 1, index = Math.min(chosen, count - 1);
  const page = useMemo(() => scape && compositionPageDocument(scape, index), [scape, index]);
  useEffect(() => {
    if (!keyboard || count < 2) return undefined;
    const turn = event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[event.key];
      if (!step || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || event.target.closest?.(OWN_KEYS) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setChosen(Math.max(0, Math.min(count - 1, index + step)));
    };
    window.addEventListener('keydown', turn);
    return () => window.removeEventListener('keydown', turn);
  }, [keyboard, count, index]);
  return { count, index, page, show: setChosen };
}

export function ScapePageNavigation({ pages, background }) {
  const { count, index, show } = pages;
  if (count < 2) return null;
  const arrow = (label, Icon, target) => <button type="button" className="scape-pages-step" aria-label={label} title={label}
    disabled={target < 0 || target >= count} onClick={() => show(target)}><Icon size={18} aria-hidden="true" /></button>;
  return <nav className="scape-pages" aria-label="Pages" style={background ? { color: profileTileInk(null, background) } : undefined}>
    {arrow('Previous page', ChevronLeft, index - 1)}
    {Array.from({ length: count }, (_, at) => <button key={at} type="button" className="scape-pages-dot"
      aria-label={`Page ${at + 1} of ${count}`} aria-current={at === index ? 'page' : undefined} onClick={() => show(at)} />)}
    {arrow('Next page', ChevronRight, index + 1)}
  </nav>;
}
