import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useCompositionRoom } from './compositionMorph.js';
import { chapterTitle, PAGE_SIZE } from './compositionPages.js';
import { ARTICLE_FONTS } from '../text/domain/article.js';

const SAMPLE = [{ name: 'Landing' }, { name: 'A chapter' }, { name: 'Another chapter' }];
const PREVIEW_WIDTH = 220, PREVIEW_HEIGHT = PREVIEW_WIDTH * PAGE_SIZE.height / PAGE_SIZE.width, MARGIN = 16;

// The chapters of the Profile page as a list of words, in the page's font.
// In the visitor's room each name opens its chapter, and pointing at a name
// shows its first page beside it; in the Studio the cell shows how the list
// will read, with the chapters it is given.
export default function ChapterIndexTile({ font, ink, interactive, scale, frame, chapters: given }) {
  const room = useCompositionRoom();
  const [shown, setShown] = useState(null);
  const chapters = room?.chapters || given || SAMPLE;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const show = (number, event) => setShown({ number, at: previewPlace(event.currentTarget) });
  const hide = () => setShown(null);
  return <nav className="composition-chapter-index" aria-label="Index"
    style={{ width: frame.width / scale, height: frame.height / scale, transform: `scale(${scale})`, color: ink,
      '--chapters': chapters.length,
      ...(family && { fontFamily: `'${family}', serif` }) }}>
    <ol>{chapters.map((chapter, number) => {
      const name = chapterTitle(chapter, number), current = room && number === room.chapter;
      const label = <><span aria-hidden="true">{String(number + 1).padStart(2, '0')}</span>{name}</>;
      return <li key={number}>{interactive && room
        ? <button type="button" aria-current={current ? 'true' : undefined} onClick={() => { hide(); room.onChapter(number); }}
          onPointerEnter={event => event.pointerType === 'mouse' && show(number, event)} onPointerLeave={hide}
          onFocus={event => show(number, event)} onBlur={hide}>{label}</button>
        : <span className="composition-chapter-index-name">{label}</span>}</li>;
    })}</ol>
    {shown && room?.previewChapter && createPortal(<span className="composition-chapter-preview" aria-hidden="true"
      style={{ left: shown.at.left, top: shown.at.top, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}>
      {room.previewChapter(shown.number, PREVIEW_WIDTH)}</span>, document.body)}
  </nav>;
}

// Beside the list, level with the name, on the side with room, and never off the screen.
function previewPlace(button) {
  const rect = button.getBoundingClientRect();
  const names = [...button.closest('ol').querySelectorAll('button')].map(item => item.getBoundingClientRect());
  const end = Math.max(...names.map(item => item.right)), start = Math.min(...names.map(item => item.left));
  const right = end + MARGIN + PREVIEW_WIDTH <= innerWidth;
  const left = right ? end + MARGIN : Math.max(MARGIN, start - MARGIN - PREVIEW_WIDTH);
  const top = Math.min(Math.max(MARGIN, rect.top + rect.height / 2 - PREVIEW_HEIGHT / 2), innerHeight - MARGIN - PREVIEW_HEIGHT);
  return { left, top };
}
