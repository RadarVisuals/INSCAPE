import { firstArtwork } from './domain/writingCollection.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import './writing.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const wordsOf = node => node.type === 'text' ? node.text : (node.content || []).map(wordsOf).join(node.type === 'listItem' ? ' ' : '');

// The first blocks of the body, for the miniature page in the overview.
function opening(entry) {
  const blocks = [];
  let length = 0;
  for (const node of entry.article.content.content || []) {
    const text = wordsOf(node).trim();
    if (!text) continue;
    blocks.push({ heading: node.type === 'heading', text });
    length += text.length;
    if (length > 420) break;
  }
  return blocks;
}

// An article as a small page: its first work, title and opening words.
export default function ArticleCard({ entry, date = entry.updatedAt, onOpen }) {
  const title = entry.article.title || 'Untitled article';
  const cover = firstArtwork(entry);
  return <button type="button" className="writing-card-page" onClick={onOpen} aria-label={'Open ' + title}>
    {cover && <img className="writing-card-cover" src={resolvePublishedAssetUrl(cover.attrs.asset.media.url)} alt="" loading="lazy" />}
    <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
    <strong>{title}</strong>
    {entry.introduction && <span className="writing-card-introduction">{entry.introduction}</span>}
    <span className="writing-card-opening">
      {opening(entry).map((block, index) => <span key={index} data-heading={block.heading || undefined}>{block.text}</span>)}
    </span>
  </button>;
}
