import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { renderNode } from '../studio/text/ArticleView.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import LiveImage from '../artwork/LiveImage.jsx';
import WritingPages, { useLoosePages } from './WritingPages.jsx';
import './writing.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const KEYS = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 };
const SWIPE = 40;

// The same blocks as on the desk, so an article reads as it was written.
const PAGED_BLOCKS = {
  pageBreak: (node, key) => <hr key={key} data-page-break="" />,
  artwork: ({ attrs: { asset, alt, caption, layout } }, key) => <figure key={key} data-layout={layout || undefined}>
    <LiveImage src={resolvePublishedAssetUrl(asset.media.url)} alt={alt} width={asset.media.width} height={asset.media.height} draggable="false" />
    {caption && <figcaption>{caption}</figcaption>}
  </figure>,
};

// The empty lines a writer leaves at the end would make an empty last page.
function readBlocks({ content: { content } }) {
  const empty = node => node.type === 'pageBreak' || node.type === 'paragraph' && !node.content?.length;
  return content.slice(0, content.findLastIndex(node => !empty(node)) + 1);
}

export default function ArticleReader({ entry, onClose }) {
  const pages = useLoosePages(entry);
  const [page, setPage] = useState(0);
  const current = Math.min(page, pages.count - 1);
  const touch = useRef(null);
  const turn = direction => setPage(Math.max(0, Math.min(pages.count - 1, current + direction)));
  const latest = useRef(turn);
  latest.current = turn;
  useEffect(() => {
    const key = event => {
      if (!KEYS[event.key] || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey
        || event.target.closest?.('input, textarea, select, dialog, [role="menu"]')) return;
      event.preventDefault();
      latest.current(KEYS[event.key]);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const swipe = {
    onTouchStart: ({ touches }) => { touch.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null; },
    onTouchEnd: ({ changedTouches: [end] }) => {
      if (!touch.current) return;
      const x = end.clientX - touch.current.x, y = end.clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(x) > SWIPE && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
    },
  };
  // A focused link on another page brings that page along.
  const followFocus = event => {
    const left = event.target.getBoundingClientRect().left - pages.flow.current.getBoundingClientRect().left;
    setPage(Math.floor((left + 4) / pages.size.step));
  };
  return <main className="writing-desk writing-reader" data-published-focus-fallback tabIndex={-1}
    style={pages.size ? { '--page-width': pages.size.width + 'px' } : undefined}>
    <button type="button" className="writing-back" onClick={onClose}><ArrowLeft size={16} aria-hidden="true" />Writing</button>
    <div className="writing-stage">
      <WritingPages pages={pages} current={current} onTurn={turn} windowProps={swipe}
        flowProps={{ onLoadCapture: pages.measure, onFocus: followFocus }}>
        <time className="writing-date" dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
        <h1 className="writing-title">{entry.article.title}</h1>
        {entry.introduction && <p className="writing-introduction">{entry.introduction}</p>}
        <div className="writing-body-host"><div className="writing-body">
          {readBlocks(entry.article).map((node, index) => renderNode(node, index, PAGED_BLOCKS))}
        </div></div>
      </WritingPages>
    </div>
  </main>;
}
