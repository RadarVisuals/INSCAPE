import { Check, Copy } from 'lucide-react';
import useCopyText from '../ui/useCopyText.js';
import { visitorPageUrl } from './domain/publicationOrigin.js';
import './pageLink.css';

// The address of a profile's page, to send to someone. `live` says it can be
// opened now; before the first publication it only promises where it will be.
export default function PageLink({ profileAddress, articleId, live, primary = false, children }) {
  const url = visitorPageUrl(window.location.origin, profileAddress, articleId);
  const { copy, field, copied, refused } = useCopyText(url);
  const Icon = copied ? Check : Copy;
  return (
    <div className="page-link">
      <label>
        <span>{articleId ? 'Your article' : live ? 'Your page' : 'Your page will be at'}</span>
        <input ref={field} type="text" readOnly value={url} onFocus={event => event.target.select()} />
      </label>
      <div className="studio-window-actions">
        <button type="button" className={primary ? 'studio-window-primary' : 'studio-window-button'} onClick={copy}>
          <Icon size={16} aria-hidden="true" />
          <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
        </button>
        {children}
      </div>
      {refused && <p role="status">Select and copy this link.</p>}
    </div>
  );
}
