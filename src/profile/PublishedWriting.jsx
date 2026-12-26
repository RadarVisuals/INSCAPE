import { ArrowLeft } from 'lucide-react';
import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import ArticleCard from '../writing/ArticleCard.jsx';
import ArticleReader from '../writing/ArticleReader.jsx';
import { useLoadedArticle } from '../writing/loadArticle.js';
import { newestFirst } from '../writing/domain/articlePublication.js';
import '../studio/studioWindow.css';
import './publishedCompositions.css';

// The published articles, and the one that is open. The owner gets a way into
// Studio Writing; visitors and small screens do not.
export default function PublishedWriting({ articles = [], articleId, onOpenArticle, onClose, onCreate }) {
  const canWrite = !useSmallScreen() && onCreate;
  const open = articles.find(item => item.id === articleId);
  const { entry, failed, retry } = useLoadedArticle(open);
  if (entry) return <div className="writing-room"><ArticleReader key={open.file.verification.data} entry={entry} onClose={onClose} /></div>;
  if (open) return <main className="published-work-list published-writing writing-room" data-published-focus-fallback tabIndex={-1}>
    <button type="button" className="writing-back" onClick={onClose}><ArrowLeft size={16} aria-hidden="true" />Writing</button>
    <h1>{open.title}</h1>
    <p role="status">{failed ? 'This article could not be loaded.' : 'Opening the article…'}</p>
    {failed && <button type="button" className="studio-window-primary" onClick={retry}>Try again</button>}
  </main>;
  return <main className="published-work-list published-writing writing-room" data-published-focus-fallback tabIndex={-1}>
    <h1>Writing</h1>
    {articleId && <p role="status">That article is no longer here.</p>}
    {articles.length ? <ul className="writing-cards">{newestFirst(articles).map(item => <li key={item.id} className="writing-card">
      <ArticleCard summary={item} date={item.createdAt} onOpen={() => onOpenArticle(item.id)} /></li>)}</ul>
      : !articleId && <p>No published writing yet.</p>}
    {canWrite && <button type="button" className="studio-window-primary" onClick={onCreate}>Write in Studio</button>}
  </main>;
}
