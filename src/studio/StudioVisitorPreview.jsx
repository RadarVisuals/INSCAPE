import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import { createPublishedIdentityRackViewModel } from '../profile/publishedIdentityRackViewModel.js';
import '../profile/visitorProfile.css';
import './studioScapes.css';

// "View as visitor" for the landing: the Profile page as published (with its
// publication), or as it will look once this device's draft is published.
export default function StudioVisitorPreview({ snapshot, entry, publication, back: backLabel = 'Back to Profile', onClose }) {
  const back = useRef(null), published = Boolean(publication);
  const identity = useProfileIdentity(snapshot.profileAddress);
  // The editor previews a publication document: its profile tiles read it as
  // visitors do, so the picture chosen in Inscape shows as it will once published.
  const source = publication || (entry.draft.documentType ? entry.draft : null);
  const profile = useMemo(() => source ? createPublishedIdentityRackViewModel({ document: source, identity }) : null, [source, identity]);
  useEffect(() => { back.current?.focus(); }, []);
  return createPortal(<div className="studio-visitor-preview visitor-publication" data-section="profile" role="dialog" aria-modal="true"
    aria-label="Your Profile page as visitors see it"
    onKeyDown={event => {
      // A work or scape opened from the page closes itself first.
      if (event.key !== 'Escape' || event.target.closest('dialog, [role="dialog"]') !== event.currentTarget) return;
      event.preventDefault();
      onClose();
    }}>
    <VisitorLightField />
    <div className="studio-visitor-bar">
      <button ref={back} type="button" className="studio-quiet-button" onClick={onClose}>
        <ArrowLeft size={14} aria-hidden="true" /> {backLabel}</button>
      <span>{published ? 'Your Profile page as visitors see it now.' : 'Your Profile page as visitors will see it once you publish.'}</span>
    </div>
    <div className="studio-visitor-scroll"><VisitorLanding snapshot={snapshot} entry={entry} profile={profile} /></div>
  </div>, document.body);
}
