import { lazy, Suspense, useMemo, useState } from 'react';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import { StartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { publishedPresentationSnapshot } from '../gallery/presentationSources.js';
import { createPublishedIdentityRackViewModel } from './publishedIdentityRackViewModel.js';
import { readGalleryView, rememberGalleryView } from '../app/navigation/galleryViewMemory.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import VisitorProfile from './VisitorProfile.jsx';
import VisitorLightField from './VisitorLightField.jsx';
import { galleryEntries, landingEntry } from './landingEntry.js';
import { publishedCompositions } from '../publication/domain/publishedCompositions.js';
import './visitorProfile.css';

const PublishedCanvasGallery = lazy(() => import('./PublishedCanvasGallery.jsx'));
const PublishedWriting = lazy(() => import('./PublishedWriting.jsx'));
const VisitorLanding = lazy(() => import('./VisitorLanding.jsx'));

// The Gallery shows only when there are published scapes; Writing reaches
// visitors through the Profile page's cells.
const visitorRooms = publication => ['Profile', ...(galleryEntries(publishedCompositions(publication)).length ? ['Gallery'] : [])];

export default function ProfileOverview({ document: publication, section, account, ownerDestinations,
  onReturnToSpace, unavailableTarget, onOpenCanvas, onOpenOverview,
  onOpenWriting, onConnect, onDisconnect, onReturn }) {
  const identity = useProfileIdentity(publication.profile.address);
  const model = useMemo(() => createPublishedIdentityRackViewModel({ document: publication, identity }), [publication, identity]);
  const works = section === 'Gallery', writing = section === 'Writing';
  const snapshot = useMemo(() => writing ? null : publishedPresentationSnapshot(publication), [publication, writing]);
  const landing = section === 'Profile' ? landingEntry(snapshot) : null;
  const address = publication.profile.address;
  const [gallery, setGallery] = useState(() => ({
    layout: 'work', selectedId: null, cardSize: 2, viewportSize: 65,
    ...(onReturnToSpace && readGalleryView(address)),
  }));
  const changeGallery = patch => {
    if (onReturnToSpace) rememberGalleryView(address, patch);
    setGallery(current => ({ ...current, ...patch }));
  };
  const [fieldReady, setFieldReady] = useState(false);
  const [toolbarHost, setToolbarHost] = useState(null);
  const [cameraMemory] = useState(() => ({ cameras: new Map() }));
  const entries = useMemo(() => galleryEntries(snapshot?.entries || []), [snapshot]);
  const selectedId = gallery.selectedId;
  return <div className="visitor-publication" data-section={writing ? 'writing' : works ? 'works' : 'profile'}>
    <VisitorLightField onSettled={setFieldReady} />
    <PublicWorkspaceHeader model={model} account={account} current={section}
      toolbarRef={works ? setToolbarHost : undefined} onProfile={onOpenOverview} onWorks={onOpenCanvas}
      onWriting={onOpenWriting} ownerDestinations={ownerDestinations} rooms={visitorRooms(publication)}
      onConnect={onConnect} onDisconnect={onDisconnect} />
    {unavailableTarget && <p role="status" className="visitor-notice">That camera point is no longer in this publication.</p>}
    <Suspense fallback={<p role="status">Opening {section}.</p>}>
      {section !== 'Profile' && <StartupDestinationReady />}
      {writing ? <PublishedWriting /> : landing ? <VisitorLanding snapshot={snapshot} entry={landing} profile={model} linked /> : <>
          {!works && <VisitorProfile model={model} identity={identity} backgroundReady={fieldReady} />}
          {works && <PublishedCanvasGallery entries={entries} snapshot={snapshot} persona={model}
            toolbarHost={toolbarHost} selectedId={selectedId} onSelect={id => changeGallery({ selectedId: id })}
            view={{ layout: gallery.layout, viewportSize: gallery.viewportSize }} onViewChange={changeGallery} cardSize={gallery.cardSize} cameraMemory={cameraMemory}
          />}</>}
    </Suspense>
  </div>;
}
