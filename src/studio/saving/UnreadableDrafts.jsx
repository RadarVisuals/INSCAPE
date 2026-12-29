import { useState } from 'react';
import { useJsonDownload } from './workspace/useJsonDownload.js';

// Drafts this version cannot read: first a file to keep, then, once asked again,
// removing them to start fresh.
export default function UnreadableDrafts({ store, profileAddress, removing, onRemove }) {
  const downloadJson = useJsonDownload(store);
  const [message, setMessage] = useState(''), [asking, setAsking] = useState(false);
  const download = () => {
    try {
      const saved = store.readSavedDrafts();
      if (saved === null) throw new Error('The drafts are no longer in this browser. Reload to look again.');
      downloadJson(saved, `inscape-unreadable-drafts-${profileAddress.slice(2, 10)}.json`);
      setMessage('Check your browser’s downloads and keep the file: a later version of Inscape may read it.');
    } catch (error) { setMessage(error.message); }
  };
  return <>
    <div className="published-profile-actions">
      <button className="published-profile-retry" type="button" onClick={download}>Download these drafts</button>
      {!asking && <button className="published-profile-retry" type="button" onClick={() => setAsking(true)}>Start fresh…</button>}
    </div>
    {message && <p role="status">{message}</p>}
    {asking && <>
      <p><strong>Remove every draft of this profile from this browser?</strong> This cannot be undone. Everything you published stays online.</p>
      <div className="published-profile-actions">
        <button className="published-profile-retry" type="button" disabled={removing} onClick={() => setAsking(false)}>Cancel</button>
        <button className="published-profile-retry" type="button" disabled={removing} onClick={onRemove}>
          {removing ? 'Removing…' : 'Remove drafts'}</button>
      </div>
    </>}
  </>;
}
