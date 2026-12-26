import { useCallback, useEffect, useRef, useState } from 'react';
import PageStrip from './PageStrip.jsx';
import WritingPages, { useLoosePages } from './WritingPages.jsx';
import { cursorPage } from './cursorPage.js';
import { releaseArtwork } from './writingExtensions.js';

// The pages on the desk: the small ones at the left, the open one with its
// tools above it, and what goes with the whole article at the right.
export default function WritingBook({ editor, entry, back, tools, end, children }) {
  const pages = useLoosePages(entry);
  const { flow, size, count, revision, measure } = pages;
  const lastCursorPage = useRef(0);
  const pointing = useRef(false);
  const [page, setPage] = useState(0);
  const current = Math.min(page, count - 1);

  // The page with the cursor lies on the desk, also after a change of page size.
  const followCursor = useCallback(() => {
    if (!size || !editor || editor.isDestroyed) return;
    // A selected work stays in view while its caption is typed above the page.
    if (!editor.view.hasFocus() && !editor.state.selection.node) return;
    lastCursorPage.current = cursorPage(editor.view, flow.current, size);
    setPage(lastCursorPage.current);
  }, [editor, size, flow]);
  useEffect(() => {
    if (!editor) return undefined;
    const changed = () => { measure(); followCursor(); };
    // What you point at is on the page before you, so that page stays.
    const moved = () => { if (!pointing.current) followCursor(); };
    followCursor();
    editor.on('update', changed);
    editor.on('selectionUpdate', moved);
    return () => { editor.off('update', changed); editor.off('selectionUpdate', moved); };
  }, [editor, measure, followCursor]);

  // A work gets its height once its image is in, and can then move to another
  // page. Go along, unless the writer has turned to another page meanwhile.
  const imageLoaded = () => {
    measure();
    if (page === lastCursorPage.current) followCursor();
  };

  // The writer turns to a page. The selection may still lie on another one, so
  // set the page last: following the cursor would turn back.
  const show = next => {
    if (next !== current && editor && !editor.isDestroyed) releaseArtwork(editor.state, editor.view.dispatch);
    setPage(next);
  };
  const turn = direction => show(Math.max(0, Math.min(count - 1, current + direction)));

  return <div className="writing-book" style={size ? { '--page-width': size.width + 'px' } : undefined} onKeyDownCapture={() => { pointing.current = false; }} onKeyDown={event => {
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
      <WritingPages pages={pages} current={current} onTurn={turn}
        windowProps={{ onMouseDownCapture: () => { pointing.current = true; lastCursorPage.current = current; }, onMouseDown: event => {
          // The empty rest of the last page belongs to the text as well.
          if (event.target.closest('textarea, .writing-body') || !editor || current < count - 1) return;
          event.preventDefault();
          editor.commands.focus('end');
        } }}
        flowProps={{ onLoadCapture: imageLoaded,
          onFocus: event => { if (event.target.tagName === 'TEXTAREA') show(0); } }}>{children}</WritingPages>
    </div>
    <div className="writing-end">{end}</div>
  </div>;
}
