import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Pencil, Check } from 'lucide-react';
import { houseEntry } from './house/houseDocument.js';
import { compositionPages, compositionChapters } from './composition/compositionPages.js';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import { createPublishedIdentityRackViewModel } from '../profile/publishedIdentityRackViewModel.js';
import '../profile/visitorProfile.css';
import './studioScapes.css';

const HouseEditing = lazy(() => import('./house/HouseEditing.jsx'));

// With `house`, the Profile page follows the Studio's store, so what is
// changed on the page itself shows at once.
function useLivePreview(house, entry, snapshot) {
  const [live, setLive] = useState({ entry, snapshot });
  useEffect(() => {
    if (!house) return undefined;
    // Only an edit changes the page; showing another page in the Studio does not.
    let generation = house.store.getGeneration();
    const update = () => {
      if (house.store.getGeneration() === generation) return;
      generation = house.store.getGeneration();
      try { setLive(houseEntry(house, entry, snapshot)); } catch { /* The last good page stays. */ }
    };
    return house.store.subscribe(update);
  }, [house, entry, snapshot]);
  return live;
}

function statusText(editing, published) {
  if (editing) return 'Editing your Profile page. It is saved on this device; nothing is published.';
  return published ? 'Your Profile page as visitors see it now.'
    : 'Your Profile page as visitors will see it once you publish.';
}

// How to walk the room, for a page with somewhere to walk to.
function walkHint(draft) {
  const pages = compositionPages(draft);
  if (pages.length < 2) return '';
  return compositionChapters(pages).length > 1 ? '→ or scroll to walk · G for all chapters' : '→ or scroll to walk';
}

// "View as visitor" for the landing: the Profile page as published (with its
// publication), or as it will look once this device's draft is published.
export default function StudioVisitorPreview({
  snapshot: given, entry: shown, publication, house = null, back: backLabel = 'Back to Scapes', onClose,
}) {
  const back = useRef(null), room = useRef(null), published = Boolean(publication);
  const [editing, setEditing] = useState(false);
  // The preview walks into the page being edited, from the page before it.
  const [arrive] = useState(() => house?.store.getPage?.() || 0);
  const { entry, snapshot } = useLivePreview(house, shown, given);
  const identity = useProfileIdentity(snapshot.profileAddress);
  // The editor previews a publication document: its profile tiles read it as
  // visitors do, so the picture chosen in Inscape shows as it will once published.
  const source = publication || (entry.draft.documentType ? entry.draft : null);
  const profile = useMemo(() => source ? createPublishedIdentityRackViewModel({ document: source, identity }) : null, [source, identity]);
  useEffect(() => { back.current?.focus(); }, []);
  const hint = !editing && walkHint(entry.draft);
  return createPortal(<div className="studio-visitor-preview visitor-publication" data-section="profile" role="dialog" aria-modal="true"
    data-house-editing={editing || undefined}
    aria-label="Your Profile page as visitors see it"
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
    <VisitorLightField />
    <div className="studio-visitor-bar">
      <button ref={back} type="button" className="studio-quiet-button" onClick={onClose}>
        <ArrowLeft size={14} aria-hidden="true" /> {backLabel}</button>
      <span>{statusText(editing, published)}</span>
      {hint && <span className="studio-visitor-hint">{hint}</span>}
      {house && <button type="button" className="studio-visitor-edit" aria-pressed={editing}
        onClick={() => setEditing(value => !value)}>
        {editing ? <><Check size={14} aria-hidden="true" /> Done</> : <><Pencil size={14} aria-hidden="true" /> Edit</>}
      </button>}
    </div>
    <div className="studio-visitor-scroll" ref={room}>
      <VisitorLanding snapshot={snapshot} entry={entry} profile={profile} arrive={arrive} />
    </div>
    {editing && <Suspense fallback={null}><HouseEditing house={house} room={room} /></Suspense>}
  </div>, document.body);
}
