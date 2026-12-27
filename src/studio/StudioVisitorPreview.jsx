import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import { useShownPageColours } from '../app/theme/interfaceTheme.js';
import { publishedPresentationSnapshot } from '../gallery/presentationSources.js';
import { landingEntry } from '../profile/landingEntry.js';
import { LinkedProfilesProvider } from '../profile/linkedProfiles/LinkedProfiles.jsx';
import { usePersona } from '../profile/linkedProfiles/usePersona.js';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import VisitorProfile from '../profile/VisitorProfile.jsx';
import { shownPageColours } from '../profile/identity/ownBranding.js';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import { createPublishedIdentityRackViewModel } from '../profile/publishedIdentityRackViewModel.js';
import { usePublishedProfile } from '../publication/state/usePublishedProfile.js';
import { usePreviewedProfile } from './usePreviewedProfile.js';
import useBackButton from '../ui/useBackButton.js';
import '../profile/visitorProfile.css';
import './studioScapes.css';

function OwnPage({ snapshot, entry, publication, ...doors }) {
  useShownPageColours(shownPageColours(snapshot.profileAddress, (publication || entry.draft).identityPresentation.brand));
  const identity = useProfileIdentity(snapshot.profileAddress);
  // The editor previews a publication document: its profile tiles read it as
  // visitors do, so the picture chosen in Inscape shows as it will once published.
  const source = publication || (entry.draft.documentType ? entry.draft : null);
  const profile = useMemo(() => source ? createPublishedIdentityRackViewModel({ document: source, identity }) : null, [source, identity]);
  return <VisitorLanding snapshot={snapshot} entry={entry} profile={profile} {...doors} />;
}

// The maker's other profile, as visitors see it now: this preview belongs to
// one profile, so it knows the drafts of that one only.
function OtherPage({ address, ...doors }) {
  const identity = useProfileIdentity(address);
  const [publication] = usePublishedProfile(address);
  const document = publication?.document;
  useShownPageColours(document ? shownPageColours(address, document.identityPresentation.brand) : null);
  const snapshot = useMemo(() => document ? publishedPresentationSnapshot(document) : null, [document]);
  const profile = useMemo(() => document ? createPublishedIdentityRackViewModel({ document, identity }) : null, [document, identity]);
  if (!document) return <p role="status" className="visitor-notice">This profile has nothing published yet.</p>;
  const landing = landingEntry(snapshot);
  return landing ? <VisitorLanding snapshot={snapshot} entry={landing} profile={profile} {...doors} />
    : <VisitorProfile model={profile} identity={identity} backgroundReady />;
}

function OtherPageNote({ address }) {
  const { name } = usePersona(address);
  return <span>{name}, as published now.</span>;
}

// "View as visitor" for the landing: the Profile page as published (with its
// publication), or as it will look once this device's draft is published. A
// swipe to the maker's other profile shows that page here too. With a folderId it
// starts in that folder of the page.
export default function StudioVisitorPreview({ snapshot, entry, publication, folderId = null, back: backLabel = 'Back to Profile', onClose }) {
  const back = useRef(null), published = Boolean(publication);
  const ownAddress = snapshot.profileAddress;
  const { address, scapeId, visit, openDoor } = usePreviewedProfile(ownAddress, folderId);
  const doors = { scapeId, onOpenDoor: openDoor };
  const own = address === ownAddress;
  // The browser's back button: to the maker's own Profile page first, then out.
  useBackButton(true, onClose);
  useBackButton(address !== ownAddress, () => visit(ownAddress));
  useBackButton(Boolean(scapeId), () => openDoor(null));
  // Whatever had the focus leaves with its page, and Escape must keep working.
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, [address]);
  return createPortal(<div className="studio-visitor-preview visitor-publication" data-section="profile" role="dialog" aria-modal="true"
    aria-label="Your Profile page as visitors see it"
    onKeyDown={event => {
      // A work or scape opened from the page closes itself first, and the page
      // behind a door goes back to the Profile page.
      if (event.key !== 'Escape' || event.target.closest('dialog, [role="dialog"]') !== event.currentTarget) return;
      event.preventDefault();
      if (scapeId) openDoor(null); else onClose();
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
        {own ? <OwnPage snapshot={snapshot} entry={entry} publication={publication} {...doors} /> : <OtherPage address={address} {...doors} />}
      </LinkedProfilesProvider>
    </div>
  </div>, document.body);
}
