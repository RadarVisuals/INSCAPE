import { Check, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorPanelPresence } from './useEditorPanels.js';
import { clearEditorDocumentSelection } from './editorSelection.js';
import StudioWindow from '../StudioWindow.jsx';
import './activity.css';

const TABS = ['ALL', 'ASSETS', 'LYX', 'SOCIAL'];
const HISTORY_FILTERS = ['ALL', 'UNREAD', 'ASSETS', 'LYX', 'SOCIAL'];
const displayFilter = value => value === 'LYX' ? value : `${value.charAt(0)}${value.slice(1).toLowerCase()}`;
// Activity types arrive as ASSET RECEIVED; show them as a sentence.
const readable = text => text && text === text.toUpperCase()
  ? `${text.charAt(0)}${text.slice(1).toLowerCase()}`.replace(/\blyx\b/giu, 'LYX') : text;

function RetryButton({ activity }) {
  return <button className="studio-window-link" onClick={activity.retry} type="button">Try again</button>;
}

function ActivityFeedback({ activity, empty }) {
  const failed = activity.status === 'error';
  return <div className="studio-activity-feedback">
    {activity.status === 'loading' && <p role="status">{empty ? 'Loading your activity from LUKSO…' : 'Checking for new activity…'}</p>}
    {activity.partialError && <p role="status">Some activity could not be loaded. {activity.partialError}</p>}
    {activity.persistenceError && <p role="alert">{activity.persistenceError}
      {failed && !activity.error && <> <RetryButton activity={activity} /></>}</p>}
    {failed && (activity.error || !activity.persistenceError) && <p role="alert">{activity.error || 'Activity could not be loaded.'}
      {' '}<RetryButton activity={activity} /></p>}
    {empty && activity.status !== 'loading' && !failed && <p role="status">
      {activity.entries.length ? 'Nothing here for this filter.' : 'No activity yet. Assets and LYX you send or receive show up here.'}</p>}
  </div>;
}

export default function EditorActivity({ activity, onClose, phase }) {
  const [tab, setTab] = useState('ALL'), [historyOpen, setHistoryOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('ALL'), [query, setQuery] = useState('');
  const historyTrigger = useRef(null), search = useRef(null), returning = useRef(null);
  const keyboardHistory = useRef(false);
  const historyPresence = useEditorPanelPresence(historyOpen);
  const closeHistory = () => {
    clearEditorDocumentSelection();
    returning.current = document.activeElement;
    setHistoryOpen(false);
  };
  useEffect(() => {
    if (!historyOpen) return undefined;
    const escape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); closeHistory();
    };
    globalThis.addEventListener('keydown', escape, true);
    return () => globalThis.removeEventListener('keydown', escape, true);
  }, [historyOpen]);
  useEffect(() => {
    if (historyOpen && historyPresence.present && keyboardHistory.current) search.current?.focus({ preventScroll: true });
    if (historyOpen || historyPresence.present || !returning.current) return undefined;
    const previous = returning.current; returning.current = null;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement === previous)
        historyTrigger.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [historyOpen, historyPresence.present]);
  const drawerEntries = activity.entries.filter(entry => tab === 'ALL' || entry.type === tab).slice(0, 5);
  const historyEntries = useMemo(() => activity.entries.filter(entry => {
    if (historyFilter === 'UNREAD' && !entry.unread) return false;
    if (!['ALL', 'UNREAD'].includes(historyFilter) && entry.type !== historyFilter) return false;
    return !query.trim() || `${entry.label} ${entry.detail}`.toLowerCase().includes(query.trim().toLowerCase());
  }), [activity.entries, historyFilter, query]);
  const expanded = historyPresence.present, entries = expanded ? historyEntries : drawerEntries;
  const closing = phase === 'closing' || expanded && historyPresence.phase === 'closing';
  const filter = expanded ? historyFilter : tab;
  const setFilter = expanded ? setHistoryFilter : setTab;
  return <StudioWindow as={expanded ? 'section' : 'aside'}
    title={expanded ? 'All activity' : 'Activity'}
    aria-label={expanded ? 'Full activity history' : 'Activity'}
    closeLabel={expanded ? 'Back to recent activity' : 'Close activity'}
    onClose={expanded ? closeHistory : onClose}
    className="studio-activity" data-expanded={expanded || undefined}
    aria-hidden={closing || undefined} inert={closing ? '' : undefined}
    data-panel-phase={expanded ? historyPresence.phase : undefined}
    onTransitionEnd={event => { if (expanded && event.propertyName === 'transform') historyPresence.completeTransition(); }}>
    <div className="studio-activity-tools">
      {expanded && <label className="studio-activity-search"><Search aria-hidden="true" size={15} />
        <input ref={search} aria-label="Search activity" onChange={event => setQuery(event.target.value)}
          placeholder="Search activity" type="search" value={query} /></label>}
      <nav className="studio-window-segments" aria-label={expanded ? 'Full activity history filters' : 'Activity filters'}>
        {(expanded ? HISTORY_FILTERS : TABS).map(value => <button aria-pressed={filter === value}
          key={value} onClick={() => setFilter(value)} type="button">{displayFilter(value)}</button>)}
      </nav>
    </div>
    <div className="studio-window-body studio-activity-body">
      <ActivityFeedback activity={activity} empty={!entries.length} />
      {entries.length > 0 && <ol className="studio-activity-list" aria-label={expanded ? 'Activity history entries' : 'Recent activity'}>
        {entries.map(entry => <li data-unread={entry.unread || undefined} key={entry.id}>
          <i aria-hidden="true" />
          <div className="studio-activity-entry">
            <strong>{readable(entry.label)}</strong>
            {entry.detail && <span>{entry.detail}</span>}
            <small><time>{expanded ? `${entry.date}, ${entry.time}` : entry.time}</time>
              {expanded && ` · ${displayFilter(entry.type)}`}</small>
          </div>
          {entry.unread
            ? <button className="studio-window-link" aria-label={`Mark ${entry.label} as read`}
              onClick={() => activity.markRead(entry.id)} type="button">Mark read</button>
            : <Check className="studio-activity-read" aria-label={`${entry.label}, read`} size={15} />}
        </li>)}
      </ol>}
    </div>
    <footer className="studio-window-footer">
      {expanded ? <>
        <button className="studio-window-button" aria-label="Mark all activity read" disabled={!activity.unreadCount}
          onClick={() => activity.markRead()} type="button"><Check aria-hidden="true" />Mark all as read</button>
        <button className="studio-window-button" aria-label={activity.status === 'loading' ? 'Syncing activity' : 'Refresh activity'}
          disabled={activity.status === 'loading'} onClick={activity.refresh} type="button">
          <RefreshCw aria-hidden="true" />{activity.status === 'loading' ? 'Checking…' : 'Refresh'}</button>
      </> : <button className="studio-window-button" aria-label="Open full activity history" ref={historyTrigger} type="button"
        onClick={event => { keyboardHistory.current = event.detail === 0; setHistoryOpen(true); }}>See all activity</button>}
    </footer>
  </StudioWindow>;
}
