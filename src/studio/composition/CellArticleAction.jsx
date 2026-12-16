import { BookOpen } from 'lucide-react';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { useWriting } from '../../writing/writingStore.js';
import { articlesByRecentChange } from '../../writing/domain/writingCollection.js';

// Places a copy of an article from Writing in the cell. Where it is longer
// than the cell, the visitor reads the rest in the reader the cell opens.
export default function CellArticleAction({ profile, disabled, reason, onPlace }) {
  const { writing, error } = useWriting(profile);
  const articles = writing ? articlesByRecentChange(writing) : [];
  return <EditorToolbarPopover label={reason || 'Place an article from Writing'} disabled={disabled || Boolean(reason)}
    trigger={<BookOpen aria-hidden="true" />}>
    <div className="composition-bento-link-form composition-article-choices">
      <strong>An article from Writing</strong>
      {error && <p role="alert">{error}</p>}
      {!error && !articles.length && <p>Write an article in Writing first.</p>}
      {articles.length > 0 && <ul>{articles.map(entry => <li key={entry.id}>
        <button type="button" className="workflow-tactile-control"
          onClick={event => { if (onPlace(entry.article)) event.currentTarget.closest('[popover]')?.hidePopover(); }}>
          {entry.article.title || 'Untitled article'}</button></li>)}</ul>}
    </div>
  </EditorToolbarPopover>;
}
