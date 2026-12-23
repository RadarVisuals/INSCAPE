import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PageStrip, { flowStyle } from './PageStrip.jsx';
import { pageAt, pageCount, pageSize, spreadStart } from './writingPages.js';

function useRoom(ref) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const measure = () => {
      const next = pageSize({ width: ref.current.clientWidth, height: ref.current.clientHeight });
      setSize(current => current && Object.keys(next).every(key => current[key] === next[key]) ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// The open book. The article is one text in columns as wide as a page, so the
// browser breaks the pages and the writer simply writes on.
export default function WritingBook({ editor, entry, children }) {
  const room = useRef(null), flow = useRef(null);
  const size = useRoom(room);
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(1);
  const [revision, setRevision] = useState(0);
  const perSpread = size?.perSpread || 1;
  const first = spreadStart(Math.min(page, count - 1), perSpread);

  const measure = useCallback(() => {
    if (!size || !flow.current) return;
    setCount(pageCount(flow.current.scrollWidth, size));
    setRevision(value => value + 1);
  }, [size]);
  useLayoutEffect(measure, [measure, entry.article, entry.introduction]);
  useEffect(() => {
    let current = true;
    document.fonts?.ready.then(() => { if (current) measure(); });
    return () => { current = false; };
  }, [measure]);

  // The book opens where the cursor goes, also after a change of page size.
  const followCursor = useCallback(() => {
    if (!size || !editor || editor.isDestroyed || !editor.view.hasFocus()) return;
    const cursor = editor.view.coordsAtPos(editor.state.selection.head);
    setPage(pageAt(cursor.left - flow.current.getBoundingClientRect().left, size.width));
  }, [editor, size]);
  useEffect(() => {
    if (!editor) return undefined;
    const changed = () => { measure(); followCursor(); };
    followCursor();
    editor.on('update', changed);
    editor.on('selectionUpdate', followCursor);
    return () => { editor.off('update', changed); editor.off('selectionUpdate', followCursor); };
  }, [editor, measure, followCursor]);

  const turn = direction => setPage(Math.max(0, Math.min(count - 1, first + direction * perSpread)));
  const last = Math.min(count, first + perSpread);

  return <div className="writing-book" onKeyDown={event => {
    if (!['PageUp', 'PageDown'].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === 'PageDown' ? 1 : -1);
  }}>
    {size ? <PageStrip flow={flow} size={size} count={count} revision={revision} first={first} onPage={setPage} /> : <span />}
    <div className="writing-stage">
      <div className="writing-stage-room" ref={room}>
        <article className="writing-spread" aria-label="Article" data-pages={perSpread}
          style={size ? { width: size.width * perSpread, height: size.height } : undefined}
          onMouseDown={event => {
            // The empty rest of the last page belongs to the text as well.
            if (event.target.closest('textarea, .writing-body') || !editor || last < count) return;
            event.preventDefault();
            editor.commands.focus('end');
          }}>
          <div className="writing-turning" style={size ? { transform: `translateX(${-first * size.width}px)` } : undefined}>
            <div className="writing-flow" ref={flow} style={size ? flowStyle(size) : undefined}
              onFocus={event => { if (event.target.tagName === 'TEXTAREA') setPage(0); }}>{children}</div>
          </div>
        </article>
      </div>
      <div className="writing-pages">
        <button type="button" aria-label="Previous pages" disabled={first === 0} onClick={() => turn(-1)}>
          <ChevronLeft size={18} aria-hidden="true" /></button>
        <span role="status">{last > first + 1 ? `${first + 1} and ${last} of ${count}` : `${first + 1} of ${count}`}</span>
        <button type="button" aria-label="Next pages" disabled={last >= count} onClick={() => turn(1)}>
          <ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </div>
  </div>;
}
