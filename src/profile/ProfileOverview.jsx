import { lazy, Suspense, useMemo, useState } from 'react';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import { StartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { publishedPresentationSnapshot } from '../gallery/presentationSources.js';
import { createPublishedIdentityRackViewModel } from './publishedIdentityRackViewModel.js';
import { readGalleryView, rememberGalleryView } from '../app/navigation/galleryViewMemory.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import MadeWithInscape from './MadeWithInscape.jsx';
import VisitorProfile from './VisitorProfile.jsx';
import VisitorLightField from './VisitorLightField.jsx';
import { galleryEntries, landingEntry } from './landingEntry.js';
import { overviewRoomOpeners } from '../studio/studioRoom.js';
import useMediaQuery, { PHONE_WIDTH } from '../ui/useMediaQuery.js';
import './visitorProfile.css';

const PublishedCanvasGallery = lazy(() => import('./PublishedCanvasGallery.jsx'));
const PublishedWriting = lazy(() => import('./PublishedWriting.jsx'));
const VisitorLanding = lazy(() => import('./VisitorLanding.jsx'));

export default function ProfileOverview({ document: publication, section, scapeId, articleId, account, ownerDestinations,
  onReturnToSpace, unavailableTarget, onOpenCanvas, onOpenOverview, onOpenDoor,
  onOpenWriting, onOpenArticle, onConnect, onDisconnect, onReturn }) {
  const identity = useProfileIdentity(publication.profile.address);
  const model = useMemo(() => createPublishedIdentityRackViewModel({ document: publication, identity }), [publication, identity]);
  const works = section === 'Gallery', writing = section === 'Writing';
  const snapshot = useMemo(() => publishedPresentationSnapshot(publication), [publication]);
  const landing = section === 'Profile' ? landingEntry(snapshot) : null;
  const address = publication.profile.address;
  const phone = useMediaQuery(PHONE_WIDTH);
  // On a phone the Gallery opens on its grid, where the pill is in reach.
  const [gallery, setGallery] = useState(() => ({
    layout: 'work', selectedId: null, cardSize: 2,
    ...(onReturnToSpace && readGalleryView(address)),
    ...(phone && { layout: 'grid' }),
  }));
  const openGallery = () => {
    if (phone) setGallery(current => ({ ...current, layout: 'grid' }));
    onOpenCanvas();
  };
  const changeGallery = patch => {
    if (onReturnToSpace) rememberGalleryView(address, patch);
    setGallery(current => ({ ...current, ...patch }));
  };
  const [fieldReady, setFieldReady] = useState(false);
  const [cameraMemory] = useState(() => ({ cameras: new Map() }));
  const entries = useMemo(() => galleryEntries(snapshot.entries), [snapshot]);
  const articles = publication.articles || [];
  const emptyTabs = [...(entries.length ? [] : ['Gallery']), ...(articles.length ? [] : ['Writing'])];
  const selectedId = gallery.selectedId;
  // Only the owner's own profile offers a way into Studio from an empty section.
  const studio = onReturnToSpace && ownerDestinations?.Studio;
  const makeScape = studio ? overviewRoomOpeners(studio).onScapes : undefined;
  const writeArticle = studio ? ownerDestinations.StudioWriting : undefined;
  return <div className="visitor-publication" data-section={writing ? 'writing' : works ? 'works' : 'profile'}>
    <VisitorLightField onSettled={setFieldReady} />
    <PublicWorkspaceHeader model={model} account={account} current={section} emptyTabs={emptyTabs}
      onProfile={onOpenOverview} onWorks={openGallery}
      onWriting={onOpenWriting} ownerDestinations={ownerDestinations}
      onConnect={onConnect} onDisconnect={onDisconnect} />
    {unavailableTarget && <p role="status" className="visitor-notice">That camera point is no longer in this publication.</p>}
    <Suspense fallback={<p role="status">Opening {section}.</p>}>
      {section !== 'Profile' && <StartupDestinationReady />}
      {writing ? <PublishedWriting articles={articles} articleId={articleId}
        onOpenArticle={onOpenArticle} onClose={onOpenWriting} onCreate={writeArticle} /> : landing
        ? <VisitorLanding snapshot={snapshot} entry={landing} profile={model} scapeId={scapeId} onOpenDoor={onOpenDoor} /> : <>
          {!works && <VisitorProfile model={model} identity={identity} backgroundReady={fieldReady} />}
          {works && <PublishedCanvasGallery entries={entries} snapshot={snapshot} persona={model}
            selectedId={selectedId} onSelect={id => changeGallery({ selectedId: id })}
            view={{ layout: gallery.layout }} onViewChange={changeGallery}
            cardSize={gallery.cardSize} cameraMemory={cameraMemory} onCreate={makeScape}
          />}</>}
      {!works && !writing && <MadeWithInscape address={address} />}
    </Suspense>
  </div>;
}
