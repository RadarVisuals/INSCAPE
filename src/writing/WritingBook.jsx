import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PageStrip, { flowStyle } from './PageStrip.jsx';
import { pageAt, pageCount, pageSize } from './writingPages.js';
import { releaseArtwork } from './writingExtensions.js';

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

// Loose pages, one at a time. The article is one text in columns as wide as a
// page, so the browser breaks the pages and the writer simply writes on.
export default function WritingBook({ editor, entry, back, tools, children }) {
  const room = useRef(null), flow = useRef(null), cursorPage = useRef(0);
  const size = useRoom(room);
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(1);
  const [revision, setRevision] = useState(0);
  const current = Math.min(page, count - 1);

  const measure = useCallback(() => {
    if (!size || !flow.current) return;
    setCount(pageCount(flow.current.scrollWidth, size));
    setRevision(value => value + 1);
  }, [size]);
  useLayoutEffect(measure, [measure, entry.article, entry.introduction]);
  useEffect(() => {
    let mounted = true;
    document.fonts?.ready.then(() => { if (mounted) measure(); });
    return () => { mounted = false; };
  }, [measure]);

  // The page with the cursor lies on the desk, also after a change of page size.
  const followCursor = useCallback(() => {
    if (!size || !editor || editor.isDestroyed) return;
    const { selection } = editor.state;
    // A selected work stays in view while its caption is typed above the page.
    if (!editor.view.hasFocus() && !selection.node) return;
    const cursor = selection.node ? editor.view.nodeDOM(selection.from).getBoundingClientRect()
      : editor.view.coordsAtPos(selection.head);
    cursorPage.current = pageAt(cursor.left - flow.current.getBoundingClientRect().left, size.step);
    setPage(cursorPage.current);
  }, [editor, size]);
  useEffect(() => {
    if (!editor) return undefined;
    const changed = () => { measure(); followCursor(); };
    followCursor();
    editor.on('update', changed);
    editor.on('selectionUpdate', followCursor);
    return () => { editor.off('update', changed); editor.off('selectionUpdate', followCursor); };
  }, [editor, measure, followCursor]);

  // A work gets its height once its image is in, and can then move to another
  // page. Go along, unless the writer has turned to another page meanwhile.
  const imageLoaded = () => {
    measure();
    if (page === cursorPage.current) followCursor();
  };

  // The writer turns to a page. The selection may still lie on another one, so
  // set the page last: following the cursor would turn back.
  const show = next => {
    if (next !== current && editor && !editor.isDestroyed) releaseArtwork(editor.state, editor.view.dispatch);
    setPage(next);
  };
  const turn = direction => show(Math.max(0, Math.min(count - 1, current + direction)));

  return <div className="writing-book" style={size ? { '--page-width': size.width + 'px' } : undefined} onKeyDown={event => {
    if (!['PageUp', 'PageDown'].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === 'PageDown' ? 1 : -1);
  }}>
    <div className="writing-side">
      {back}
      {size && <PageStrip flow={flow} size={size} count={count} revision={revision} current={current} onPage={show} />}
    </div>
    <div className="writing-stage">
      <div className="writing-tools">{tools}</div>
      <div className="writing-stage-room" ref={room}>
        <article className="writing-window" aria-label="Article" style={size ? { height: size.height } : undefined}
          onMouseDown={event => {
            // The empty rest of the last page belongs to the text as well.
            if (event.target.closest('textarea, .writing-body') || !editor || current < count - 1) return;
            event.preventDefault();
            editor.commands.focus('end');
          }}>
          <div className="writing-turning" style={size ? { transform: `translateX(${-current * size.step}px)` } : undefined}>
            {size && Array.from({ length: count }, (_, index) => <div key={index} className="writing-page" aria-hidden="true"
              style={{ left: index * size.step, width: size.width, height: size.height }} />)}
            <div className="writing-flow" ref={flow} style={size ? flowStyle(size) : undefined}
              onLoadCapture={imageLoaded}
              onFocus={event => { if (event.target.tagName === 'TEXTAREA') show(0); }}>{children}</div>
          </div>
        </article>
      </div>
      <div className="writing-pages">
        <button type="button" aria-label="Previous page" disabled={current === 0} onClick={() => turn(-1)}>
          <ChevronLeft size={18} aria-hidden="true" /></button>
        <span role="status">{`${current + 1} of ${count}`}</span>
        <button type="button" aria-label="Next page" disabled={current >= count - 1} onClick={() => turn(1)}>
          <ChevronRight size={18} aria-hidden="true" /></button>
        <p>Articles can’t be published yet.</p>
      </div>
    </div>
  </div>;
}
