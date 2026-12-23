import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import { publishedPresentationSnapshot } from '../gallery/presentationSources.js';
import { landingEntry } from '../profile/landingEntry.js';
import { LinkedProfilesProvider } from '../profile/linkedProfiles/LinkedProfiles.jsx';
import { usePersona } from '../profile/linkedProfiles/usePersona.js';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import VisitorProfile from '../profile/VisitorProfile.jsx';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import { createPublishedIdentityRackViewModel } from '../profile/publishedIdentityRackViewModel.js';
import { usePublishedProfile } from '../publication/state/usePublishedProfile.js';
import { usePreviewedProfile } from './usePreviewedProfile.js';
import '../profile/visitorProfile.css';
import './studioScapes.css';

function OwnPage({ snapshot, entry, publication, pageMemory }) {
  const identity = useProfileIdentity(snapshot.profileAddress);
  // The editor previews a publication document: its profile tiles read it as
  // visitors do, so the picture chosen in Inscape shows as it will once published.
  const source = publication || (entry.draft.documentType ? entry.draft : null);
  const profile = useMemo(() => source ? createPublishedIdentityRackViewModel({ document: source, identity }) : null, [source, identity]);
  return <VisitorLanding {...{ snapshot, entry, profile, pageMemory }} />;
}

// The maker's other profile, as visitors see it now: this preview belongs to
// one profile, so it knows the drafts of that one only.
function OtherPage({ address, pageMemory }) {
  const identity = useProfileIdentity(address);
  const [publication] = usePublishedProfile(address);
  const document = publication?.document;
  const snapshot = useMemo(() => document ? publishedPresentationSnapshot(document) : null, [document]);
  const profile = useMemo(() => document ? createPublishedIdentityRackViewModel({ document, identity }) : null, [document, identity]);
  if (!document) return <p role="status" className="visitor-notice">This profile has nothing published yet.</p>;
  const landing = landingEntry(snapshot);
  return landing ? <VisitorLanding {...{ snapshot, profile, pageMemory }} entry={landing} />
    : <VisitorProfile model={profile} identity={identity} backgroundReady />;
}

function OtherPageNote({ address }) {
  const { name } = usePersona(address);
  return <span>{name}, as published now.</span>;
}

// "View as visitor" for the landing: the Profile page as published (with its
// publication), or as it will look once this device's draft is published. A
// swipe to the maker's other profile shows that page here too.
export default function StudioVisitorPreview({ snapshot, entry, publication, back: backLabel = 'Back to Profile', onClose }) {
  const back = useRef(null), published = Boolean(publication);
  const ownAddress = snapshot.profileAddress;
  const [address, visit] = usePreviewedProfile(ownAddress);
  const own = address === ownAddress;
  const [pageMemory] = useState(() => new Map()); // Every preview starts on the first page.
  // Whatever had the focus leaves with its page, and Escape must keep working.
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, [address]);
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
      {own ? <span>{published ? 'Your Profile page as visitors see it now.' : 'Your Profile page as visitors will see it once you publish.'}</span>
        : <OtherPageNote address={address} />}
    </div>
    <div className="studio-visitor-scroll">
      <LinkedProfilesProvider key={address} address={address} onVisit={visit}>
        {own ? <OwnPage snapshot={snapshot} entry={entry} publication={publication} pageMemory={pageMemory} /> : <OtherPage address={address} pageMemory={pageMemory} />}
      </LinkedProfilesProvider>
    </div>
  </div>, document.body);
}
