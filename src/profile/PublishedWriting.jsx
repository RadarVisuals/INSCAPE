import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import ArticleCard from '../writing/ArticleCard.jsx';
import ArticleReader from '../writing/ArticleReader.jsx';
import { newestFirst } from '../writing/domain/articlePublication.js';
import '../studio/studioWindow.css';
import './publishedCompositions.css';

// The published articles, and the one that is open. The owner gets a way into
// Studio Writing; visitors and small screens do not.
export default function PublishedWriting({ articles = [], articleId, onOpenArticle, onClose, onCreate }) {
  const canWrite = !useSmallScreen() && onCreate;
  const open = articles.find(entry => entry.id === articleId);
  if (open) return <div className="writing-room"><ArticleReader key={open.id} entry={open} onClose={onClose} /></div>;
  return <main className="published-work-list published-writing writing-room" data-published-focus-fallback tabIndex={-1}>
    <h1>Writing</h1>
    {articleId && <p role="status">That article is no longer here.</p>}
    {articles.length ? <ul className="writing-cards">{newestFirst(articles).map(entry => <li key={entry.id} className="writing-card">
      <ArticleCard entry={entry} date={entry.createdAt} onOpen={() => onOpenArticle(entry.id)} /></li>)}</ul>
      : !articleId && <p>No published writing yet.</p>}
    {canWrite && <button type="button" className="studio-window-primary" onClick={onCreate}>Write in Studio</button>}
  </main>;
}
