import { useCompositionRoom } from './compositionMorph.js';
import { chapterTitle } from './compositionPages.js';
import { ARTICLE_FONTS } from '../text/domain/article.js';

const SAMPLE = [{ name: 'Landing' }, { name: 'A chapter' }, { name: 'Another chapter' }];

// The chapters of the Profile page as a list of words, in the page's font.
// In the visitor's room each name opens its chapter; in the Studio the cell
// shows how the list will read.
export default function ChapterIndexTile({ font, ink, interactive, scale, frame }) {
  const room = useCompositionRoom();
  const chapters = room?.chapters || SAMPLE;
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  return <nav className="composition-chapter-index" aria-label="Index"
    style={{ width: frame.width / scale, height: frame.height / scale, transform: `scale(${scale})`, color: ink,
      ...(family && { fontFamily: `'${family}', serif` }) }}>
    <ol>{chapters.map((chapter, number) => {
      const name = chapterTitle(chapter, number), current = room && number === room.chapter;
      const label = <><span aria-hidden="true">{String(number + 1).padStart(2, '0')}</span>{name}</>;
      return <li key={number}>{interactive && room
        ? <button type="button" aria-current={current ? 'true' : undefined} onClick={() => room.onChapter(number)}>{label}</button>
        : <span className="composition-chapter-index-name">{label}</span>}</li>;
    })}</ol>
  </nav>;
}
