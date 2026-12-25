import { useCallback, useEffect, useRef, useState } from 'react';
import PageStrip from './PageStrip.jsx';
import WritingPages, { useLoosePages } from './WritingPages.jsx';
import { pageAt } from './writingPages.js';
import { releaseArtwork } from './writingExtensions.js';

// The pages on the desk: the small ones at the left, the open one with its
// tools above it, and what goes with the whole article at the right.
export default function WritingBook({ editor, entry, back, tools, end, children }) {
  const pages = useLoosePages(entry);
  const { flow, size, count, revision, measure } = pages;
  const cursorPage = useRef(0);
  const [page, setPage] = useState(0);
  const current = Math.min(page, count - 1);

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
  }, [editor, size, flow]);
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
      <WritingPages pages={pages} current={current} onTurn={turn}
        windowProps={{ onMouseDown: event => {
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
