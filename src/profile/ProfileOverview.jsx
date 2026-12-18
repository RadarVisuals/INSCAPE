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
import { overviewRoomOpeners } from '../studio/StudioRooms.jsx';
import './visitorProfile.css';

const PublishedCanvasGallery = lazy(() => import('./PublishedCanvasGallery.jsx'));
const PublishedWriting = lazy(() => import('./PublishedWriting.jsx'));
const VisitorLanding = lazy(() => import('./VisitorLanding.jsx'));

export default function ProfileOverview({ document: publication, section, account, ownerDestinations,
  onReturnToSpace, unavailableTarget, onOpenCanvas, onOpenOverview,
  onOpenWriting, onConnect, onDisconnect, onReturn }) {
  const identity = useProfileIdentity(publication.profile.address);
  const model = useMemo(() => createPublishedIdentityRackViewModel({ document: publication, identity }), [publication, identity]);
  const works = section === 'Gallery', writing = section === 'Writing';
  const snapshot = useMemo(() => publishedPresentationSnapshot(publication), [publication]);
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
  const entries = useMemo(() => galleryEntries(snapshot.entries), [snapshot]);
  // Writing cannot be published yet, so it is always empty.
  const emptyTabs = entries.length ? ['Writing'] : ['Gallery', 'Writing'];
  const selectedId = gallery.selectedId;
  // Only the owner's own profile offers a way into Studio from an empty section.
  const studio = onReturnToSpace && ownerDestinations?.Studio;
  const makeScape = studio ? overviewRoomOpeners(studio).onScapes : undefined;
  const writeArticle = studio ? ownerDestinations.StudioWriting : undefined;
  return <div className="visitor-publication" data-section={writing ? 'writing' : works ? 'works' : 'profile'}>
    <VisitorLightField onSettled={setFieldReady} />
    <PublicWorkspaceHeader model={model} account={account} current={section} emptyTabs={emptyTabs}
      toolbarRef={works ? setToolbarHost : undefined} onProfile={onOpenOverview} onWorks={onOpenCanvas}
      onWriting={onOpenWriting} ownerDestinations={ownerDestinations}
      onConnect={onConnect} onDisconnect={onDisconnect} />
    {unavailableTarget && <p role="status" className="visitor-notice">That camera point is no longer in this publication.</p>}
    <Suspense fallback={<p role="status">Opening {section}.</p>}>
      {section !== 'Profile' && <StartupDestinationReady />}
      {writing ? <PublishedWriting onCreate={writeArticle} /> : landing ? <VisitorLanding snapshot={snapshot} entry={landing} profile={model} /> : <>
          {!works && <VisitorProfile model={model} identity={identity} backgroundReady={fieldReady} />}
          {works && <PublishedCanvasGallery entries={entries} snapshot={snapshot} persona={model}
            toolbarHost={toolbarHost} selectedId={selectedId} onSelect={id => changeGallery({ selectedId: id })}
            view={{ layout: gallery.layout, viewportSize: gallery.viewportSize }} onViewChange={changeGallery}
            cardSize={gallery.cardSize} cameraMemory={cameraMemory} onCreate={makeScape}
          />}</>}
    </Suspense>
  </div>;
}
