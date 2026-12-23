import { createPortal } from 'react-dom';
import { lukso } from 'viem/chains';
import { applicationRouteUrl } from '../app/navigation/applicationNavigation.js';
import PageLink from './PageLink.jsx';
import StudioWindow from '../studio/StudioWindow.jsx';
import '../studio/editor/editor.css';
import '../artwork/focus/focusMenuSurface.css';
import './publicationConfirmation.css';

export default function PublicationConfirmation({ confirmation, onClose }) {
  const { profileAddress, transactionHash, destination, removedTitles = [] } = confirmation;
  const removed = removedTitles.length > 0;
  const viewUrl = applicationRouteUrl(window.location, { kind: 'profile', address: profileAddress,
    gallery: destination === 'gallery' });
  const transactionUrl = /^0x[0-9a-f]{64}$/i.test(transactionHash || '')
    ? `${lukso.blockExplorers.default.url}/tx/${transactionHash}` : null;
  const transactionLink = transactionUrl
    && <a className="studio-window-button" href={transactionUrl} target="_blank" rel="noopener noreferrer">View transaction</a>;
  return createPortal(<StudioWindow title={removed ? 'Removed from Gallery' : 'Your page is live'} onClose={onClose} closeLabel="Dismiss publication confirmation"
    className="publication-confirmation" data-corner data-menu-surface
    aria-label="Publication complete">
    <div className="studio-window-body">
    <div role="status" aria-live="polite" aria-atomic="true">
      {removedTitles.length > 1 ? <>
        <p>{removedTitles.length} scapes left your Gallery.</p>
        <ul aria-label="Removed scapes">{removedTitles.map((title, index) => <li key={index}>{title}</li>)}</ul>
      </> : <p>{removed ? <><strong>{removedTitles[0]}</strong> left your Gallery.</> : 'Confirmed on LUKSO. Send this link to anyone.'}</p>}
    </div>
    {removed ? <nav className="studio-window-actions" aria-label="Publication links">
      <a className="studio-window-primary" href={viewUrl} target="_blank" rel="noopener noreferrer">View Gallery</a>
      {transactionLink}
    </nav> : <>
      <PageLink profileAddress={profileAddress} live primary>
        <a className="studio-window-button" href={viewUrl} target="_blank" rel="noopener noreferrer">View it live</a>
        {transactionLink}
      </PageLink>
      <p className="studio-window-hint">Changed something later? Publish again and this link shows the new version.</p>
    </>}
    </div>
  </StudioWindow>, document.body);
}
