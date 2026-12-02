import { lazy, Suspense, useContext, useMemo, useState } from 'react';
import { useProfileIdentity } from '../../profileIdentity/state/useProfileIdentity.js';
import { StartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import { publishedPresentationSnapshot } from '../../presentation/presentationSources.js';
import { createPublishedIdentityRackViewModel } from './publishedIdentityRackViewModel.js';
import { GalleryStudioMotion } from '../../navigation/galleryStudioMotion.js';
import { readGalleryView, rememberGalleryView } from '../../navigation/galleryViewMemory.js';
import PublicWorkspaceHeader from './PublicWorkspaceHeader.jsx';
import VisitorProfile from './VisitorProfile.jsx';
import VisitorLightField from './VisitorLightField.jsx';
import './visitorProfile.css';

const PublishedCanvasGallery = lazy(() => import('./PublishedCanvasGallery.jsx'));
const PublishedWriting = lazy(() => import('./PublishedWriting.jsx'));

export default function ProfileOverview({ document: publication, works, writing, account, ownerDestinations,
  onReturnToWorkbench, onEditComposition, unavailableTarget, onOpenCanvas, onOpenOverview,
  onOpenWriting, onManageWorks, onNewComposition, onConnect, onDisconnect, onReturn }) {
  const identity = useProfileIdentity(publication.profile.address);
  const model = useMemo(() => createPublishedIdentityRackViewModel({ document: publication, identity }), [publication, identity]);
  const snapshot = useMemo(() => works && !writing ? publishedPresentationSnapshot(publication) : null, [publication, works, writing]);
  const address = publication.profile.address;
  const [gallery, setGallery] = useState(() => ({
    layout: 'list', wrap: true, quickView: false, selectedId: null, cardSize: 2, viewportSize: 65,
    ...(onReturnToWorkbench && readGalleryView(address)),
  }));
  const changeGallery = patch => {
    if (onReturnToWorkbench) rememberGalleryView(address, patch);
    setGallery(current => ({ ...current, ...patch }));
  };
  const [fieldReady, setFieldReady] = useState(false);
  const [toolbarHost, setToolbarHost] = useState(null);
  const motion = useContext(GalleryStudioMotion);
  const [cameraMemory] = useState(() => onReturnToWorkbench && motion?.galleryMemory.current?.address === address
    ? motion.galleryMemory.current.memory : { cameras: new Map() });
  const entries = snapshot?.entries || [];
  const current = writing ? 'Writing' : works ? 'Gallery' : 'Profile';
  const selectedId = gallery.selectedId;
  const edit = id => {
    if (works) changeGallery({ selectedId: id });
    onEditComposition?.(id);
  };
  return <div className="visitor-publication" data-section={writing ? 'writing' : works ? 'works' : 'profile'}>
    <VisitorLightField onSettled={setFieldReady} />
    <PublicWorkspaceHeader model={model} account={account} current={current} toolbarRef={works && !writing ? setToolbarHost : undefined} onProfile={onOpenOverview} onWorks={onOpenCanvas}
      onWriting={onOpenWriting} ownerDestinations={ownerDestinations}
      onConnect={onConnect} onDisconnect={onDisconnect} />
    {unavailableTarget && <p role="status" className="visitor-notice">That destination is no longer in this publication.</p>}
    <Suspense fallback={<p role="status">Opening {current}.</p>}>
      {current !== 'Profile' && <StartupDestinationReady />}
      {writing ? <PublishedWriting /> : <>{!works && <VisitorProfile model={model} identity={identity} backgroundReady={fieldReady} />}
          {works && <PublishedCanvasGallery entries={entries} snapshot={snapshot} persona={model}
            toolbarHost={toolbarHost} onManageWorks={onManageWorks} onNewComposition={onNewComposition} selectedId={selectedId} onSelect={id => changeGallery({ selectedId: id })}
            view={{ layout: gallery.layout, wrap: gallery.wrap, quickView: gallery.quickView, viewportSize: gallery.viewportSize }} onViewChange={changeGallery} cardSize={gallery.cardSize} onCardSize={cardSize => changeGallery({ cardSize })} cameraMemory={cameraMemory}
            onEdit={onReturnToWorkbench && onEditComposition ? edit : undefined} />}</>}
    </Suspense>
  </div>;
}
