import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import LiveImage from '../artwork/LiveImage.jsx';
import './writing.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// An article as a small page: its first work, title and opening words. See
// `articleSummary` for what it needs.
export default function ArticleCard({ summary, date = summary.updatedAt, onOpen }) {
  const { cover, introduction, opening } = summary;
  const title = summary.title || 'Untitled article';
  return <button type="button" className="writing-card-page" onClick={onOpen} aria-label={'Open ' + title}>
    {cover && <LiveImage className="writing-card-cover" src={resolvePublishedAssetUrl(cover)} alt="" loading="lazy" />}
    <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
    <strong>{title}</strong>
    {introduction && <span className="writing-card-introduction">{introduction}</span>}
    <span className="writing-card-opening">
      {opening.map((block, index) => <span key={index} data-heading={block.heading || undefined}>{block.text}</span>)}
    </span>
  </button>;
}
