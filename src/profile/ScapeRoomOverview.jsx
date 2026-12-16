import { useEffect, useRef } from 'react';
import { m } from 'motion/react';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { PAGE_SIZE, chapterTitle } from '../studio/composition/compositionPages.js';

const CARD_WIDTH = 240;

// Every chapter at a glance, each by its first page: the page the visitor is
// on steps back and the chapters lie side by side. A click opens one; G or
// Escape returns to where the visitor was.
export default function ScapeRoomOverview({ chapters, current, documentAt, onChapter, onClose, reduced }) {
  const grid = useRef(null);
  useEffect(() => {
    grid.current?.querySelector('[aria-current]')?.focus({ preventScroll: true });
    // Escape closes the overview and nothing behind it (the Studio's preview listens too).
    const close = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [onClose]);
  const seconds = reduced ? 0.15 : 0.35;
  return <m.div className="scape-room-overview" role="dialog" aria-label="All chapters"
    initial={{ opacity: 0, scale: reduced ? 1 : 1.04 }} animate={{ opacity: 1, scale: 1, transition: { duration: seconds, ease: 'easeOut' } }}
    exit={{ opacity: 0, scale: reduced ? 1 : 1.04, transition: { duration: seconds * 0.7, ease: 'easeIn' } }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <ol ref={grid}>{chapters.map((chapter, number) => {
      const page = documentAt(chapter.start), pages = chapter.end - chapter.start + 1;
      return <li key={chapter.start}>
        <button type="button" aria-current={number === current ? 'true' : undefined} onClick={() => { onChapter(number); onClose(); }}>
          <span className="scape-room-overview-page" style={{ width: CARD_WIDTH, height: CARD_WIDTH * PAGE_SIZE.height / PAGE_SIZE.width }}>
            {page && <NativeComposition composition={page} interactive={false} layoutWidth={PAGE_SIZE.width} paintScale={CARD_WIDTH / PAGE_SIZE.width} />}
          </span>
          <span className="scape-room-overview-name">{chapterTitle(chapter, number)}</span>
          {pages > 1 && <span className="scape-room-overview-count">{pages} pages</span>}
        </button>
      </li>;
    })}</ol>
  </m.div>;
}
