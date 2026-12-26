import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { lukso } from 'viem/chains';
import { applicationRouteUrl } from '../app/navigation/applicationNavigation.js';
import PageLink from './PageLink.jsx';
import StudioWindow from '../studio/StudioWindow.jsx';
import '../studio/editor/editor.css';
import '../artwork/focus/focusMenuSurface.css';
import './publicationConfirmation.css';

export default function PublicationConfirmation({ confirmation, onClose }) {
  const { profileAddress, transactionHash, destination, articleId, removedTitles = [] } = confirmation;
  // The button that started this is often gone or switched off by now.
  const panel = useRef(null);
  useEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active.disabled) panel.current.focus({ preventScroll: true });
  }, []);
  const removed = removedTitles.length > 0;
  const writing = destination === 'writing';
  const place = writing ? 'Writing' : 'Gallery', things = writing ? 'articles' : 'scapes';
  const viewUrl = applicationRouteUrl(window.location, { kind: 'profile', address: profileAddress,
    gallery: destination === 'gallery', writing, articleId });
  const transactionUrl = /^0x[0-9a-f]{64}$/i.test(transactionHash || '')
    ? `${lukso.blockExplorers.default.url}/tx/${transactionHash}` : null;
  const transactionLink = transactionUrl
    && <a className="studio-window-button" href={transactionUrl} target="_blank" rel="noopener noreferrer">View transaction</a>;
  return createPortal(<StudioWindow title={removed ? `Removed from ${place}` : writing ? 'Your article is live' : 'Your page is live'} onClose={onClose} closeLabel="Dismiss publication confirmation"
    className="publication-confirmation" data-corner data-menu-surface
    panelRef={panel} tabIndex={-1} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}
    aria-label="Publication complete">
    <div className="studio-window-body">
    <div role="status" aria-live="polite" aria-atomic="true">
      {removedTitles.length > 1 ? <>
        <p>{removedTitles.length} {things} left your {place}.</p>
        <ul aria-label={`Removed ${things}`}>{removedTitles.map((title, index) => <li key={index}>{title}</li>)}</ul>
      </> : <p>{removed ? <><strong>{removedTitles[0]}</strong> left your {place}.</> : 'Confirmed on LUKSO. Send this link to anyone.'}</p>}
    </div>
    {removed ? <nav className="studio-window-actions" aria-label="Publication links">
      <a className="studio-window-primary" href={viewUrl} target="_blank" rel="noopener noreferrer">View {place}</a>
      {transactionLink}
    </nav> : <>
      <PageLink profileAddress={profileAddress} articleId={articleId} live primary>
        <a className="studio-window-button" href={viewUrl} target="_blank" rel="noopener noreferrer">View it live</a>
        {transactionLink}
      </PageLink>
      <p className="studio-window-hint">Changed something later? Publish again and this link shows the new version.</p>
    </>}
    </div>
  </StudioWindow>, document.body);
}
