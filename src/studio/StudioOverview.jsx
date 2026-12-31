import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { compositionSaveError } from './editor/compositionActions.js';
import { LANDING_ID, MAX_COMPOSITIONS, nextScapeName } from './saving/domain/compositionCollection.js';
import { compositionOverviewModel } from '../gallery/compositionOverviewModel.js';
import CompositionDetailsForm from './CompositionDetailsForm.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import { publishedPresentationSnapshot, studioPresentationSnapshot } from '../gallery/presentationSources.js';
import { folderIds } from '../profile/doors.js';
import { withFoldersOfPage } from '../publication/domain/compositionPublication.js';
import PublicWorkspaceHeader from '../profile/PublicWorkspaceHeader.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';
import useBackButton from '../ui/useBackButton.js';
import useDeferredFocusReturn from '../ui/useDeferredFocusReturn.js';
import StudioScapes from './StudioScapes.jsx';
import StudioRoom from './StudioRoom.jsx';
import StudioBreadcrumb from './StudioBreadcrumb.jsx';
import StudioStart from './StudioStart.jsx';
import PublishingInvitation from '../publication/PublishingInvitation.jsx';
import {
  askedOfStudio, askStudio, defaultStudioRoom, lastVisitedRoom, markStudioRoom, openStudioRoom, rememberStudioRoom,
  shownStudioRoom, studioOverviewRoom, subscribeStudioRoom, takePublishingEditor,
} from './studioRoom.js';
import StudioProfileRoom from './StudioProfileRoom.jsx';
import NewerOnline from './NewerOnline.jsx';
import { useScapesOnline } from '../publication/state/useScapesOnline.js';
import { createScape, ensureProfilePage, knownPublication } from '../publication/storage/ownerDraftReconciliation.js';
import { takeOnlineVersions } from '../publication/storage/takeOnlineVersions.js';
import { profilePageView } from './composition/profilePage.js';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import { useSmallScreen } from './editor/StudioSmallScreen.jsx';
import { StudioSmallScreenNotice } from './StudioOnComputer.jsx';


const CompositionRemovalReview = lazy(() => import('./CompositionRemovalReview.jsx'));
const StudioPublishDialog = lazy(() => import('./StudioPublishDialog.jsx'));
const ThumbnailCropForm = lazy(() => import('./ThumbnailCropForm.jsx'));
const CompositionPreview = lazy(() => import('../gallery/CompositionPreview.jsx'));
const StudioVisitorPreview = lazy(() => import('./StudioVisitorPreview.jsx'));

function Dialog({ onClose, children }) {
  useBackButton(true, onClose);
  return (
    <div
      className="studio-dialog"
      onPointerDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

export default function StudioOverview({
  store,
  profileAddress,
  account,
  onDisconnect,
  resolution,
  onRetryPublication,
  getWalletPublicationContext,
  onPublicationConfirmed,
  onEdit,
  onOpenProfile,
  onOpenGallery,
  onOpenWriting,
  ownerDestinations,
  initialPublish,
  onPublishOpened,
  reviewAssets,
  reviewCategories,
}) {
  useStartupDestinationReady();
  // On a phone the maker can look around, but making scapes needs a larger screen.
  const small = useSmallScreen();
  const generation = useSyncExternalStore(store.subscribe, store.getGeneration);
  const { restoreFocus } = useDeferredFocusReturn();
  const [dialog, setDialog] = useState(null);
  // Coming back from the editor opens the room the work was opened from.
  // The menu can choose a room too, also while this page is already open.
  const chosenRoom = useSyncExternalStore(subscribeStudioRoom, studioOverviewRoom);
  const [lastVisited] = useState(() => lastVisitedRoom());
  const asked = useSyncExternalStore(subscribeStudioRoom, askedOfStudio);
  const [removal, setRemoval] = useState(null);
  const [publishing, setPublishing] = useState(null);
  // Also when this page is already open: the first steps ask for it there.
  useEffect(() => {
    if (!initialPublish) return;
    const editor = takePublishingEditor();
    setPublishing(current => current || { ids: null, editor });
    onPublishOpened?.();
  }, [initialPublish, onPublishOpened]);
  const [notice, setNotice] = useState('');
  const [navigationError, setNavigationError] = useState('');
  const [startingScape, setStartingScape] = useState(false);

  const document =
    ['RESOLVED', 'STALE'].includes(resolution?.status) && resolution.document?.profile.address === profileAddress
      ? resolution.document
      : null;
  const publicSnapshot = useMemo(() => (document ? publishedPresentationSnapshot(document) : null), [document]);
  const publicEntries = useMemo(() => publicSnapshot?.entries || [], [publicSnapshot]);
  const verified =
    !resolution?.busy &&
    ((resolution?.status === 'RESOLVED' && Boolean(document)) ||
      (resolution?.status === 'UNAVAILABLE' && resolution.address === profileAddress));
  const profilePagePublished = document ? publicEntries.some(entry => entry.id === LANDING_ID)
    : resolution?.status === 'UNAVAILABLE' ? false : undefined;
  const room = shownStudioRoom(defaultStudioRoom(chosenRoom, profilePagePublished, lastVisited), small);
  useEffect(() => markStudioRoom(room), [room]);
  const rooms = {
    onStart: () => openStudioRoom('start'),
    onProfile: () => (small ? openStudioRoom('profile') : askStudio('edit-page')),
    onScapes: () => openStudioRoom('scapes'),
    onWriting: ownerDestinations?.StudioWriting,
    onLibrary: ownerDestinations?.Curation,
  };
  const authorized =
    account?.address?.toLowerCase() === profileAddress &&
    getWalletPublicationContext &&
    onPublicationConfirmed &&
    onRetryPublication;

  const localSnapshot = useMemo(
    () => ({
      kind: 'local',
      profileAddress: store.getProfileAddress(),
      generation,
      revision: String(generation),
      entries: store.listCompositions().map(item => store.readComposition(item.id)),
    }),
    [store, generation]
  );
  const landingDraft = localSnapshot.entries.find(entry => entry.id === LANDING_ID)?.draft || null;
  const loading = !document && Boolean(resolution?.busy || resolution?.status === 'LOADING');
  const studioSnapshot = useMemo(() => studioPresentationSnapshot(localSnapshot, publicSnapshot, loading),
    [localSnapshot, publicSnapshot, loading]);
  const canCreate = localSnapshot.entries.length < MAX_COMPOSITIONS;

  const online = useScapesOnline(store, resolution, generation);

  const { mode } = useInterfaceTheme();
  const scapes = useMemo(() => {
    const publishedIds = new Set(publicEntries.map(entry => entry.id));
    const localIds = new Set(localSnapshot.entries.map(entry => entry.id));
    // A folder belongs to its page. Online without that page it stands in the
    // Gallery by itself, so it shows here too and can be removed.
    const folders = folderIds(studioSnapshot.entries.find(entry => entry.id === LANDING_ID)?.draft)
      .filter(id => !publishedIds.has(id) || publishedIds.has(LANDING_ID));
    const toScape = (entry, draft) => ({
      id: entry.id,
      name: entry.name,
      introduction: entry.introduction || '',
      thumbnailCrop: entry.thumbnailCrop || null,
      model: compositionOverviewModel(entry.id === LANDING_ID ? profilePageView(entry.draft, mode) : entry.draft),
      draft,
      published: publishedIds.has(entry.id),
      landing: entry.id === LANDING_ID,
      folder: folders.includes(entry.id),
    });
    return studioSnapshot.entries.map(entry => toScape(entry, localIds.has(entry.id)));
  }, [localSnapshot, studioSnapshot, publicEntries, mode]);

  const openEditor = id => {
    try {
      setNavigationError('');
      onEdit(id);
    } catch (failure) {
      setNavigationError(failure.message);
    }
  };
  const closePublishing = () => {
    setPublishing(null);
    if (publishing.editor) openEditor(publishing.editor);
  };
  const review = (kind, ids, trigger, done) => {
    setNotice('');
    setRemoval({
      kind,
      document,
      profileAddress,
      ids: kind === 'gallery' ? withFoldersOfPage(document, ids) : [],
      drafts: kind === 'drafts' ? scapes.filter(scape => ids.includes(scape.id)).map(({ id, name }) => ({ id, name })) : [],
      generation: store.getGeneration(),
      trigger,
      done,
    });
  };
  const closeRemoval = () => {
    const trigger = removal?.trigger;
    setRemoval(null);
    restoreFocus(() => (trigger?.isConnected ? trigger : null));
  };
  const closeDialog = () => setDialog(null);
  const saveDetails = (scape, details) => {
    const current = store.readComposition(scape.id);
    const ok = store.updateSpaceDetails(scape.id, {
      name: details.name ?? current.name,
      introduction: details.introduction ?? current.introduction ?? '',
      thumbnailCrop: 'thumbnailCrop' in details ? details.thumbnailCrop : current.thumbnailCrop,
    });
    if (!ok) throw compositionSaveError(store);
    closeDialog();
  };

  const actions = {
    canRemovePublished: Boolean(authorized && verified),
    edit: scape => openEditor(scape.id),
    details: scape => setDialog({ kind: 'details', scape }),
    thumbnail: scape => setDialog({ kind: 'thumbnail', scape }),
    view: scape => setDialog({ kind: scape.landing ? 'visitor' : 'view', id: scape.id, local: scape.draft }),
    cameraPoints: scape => setDialog({ kind: 'cameraPoints', id: scape.id, local: true }),
    deleteDraft: scape => review('drafts', [scape.id]),
    removeFromGallery: scape => review('gallery', [scape.id]),
    canPublish: Boolean(authorized),
    publish: ids => { setNotice(''); setPublishing({ ids: ids?.length ? ids : null }); },
  };

  // What is made after reading the publication again belongs to the window it
  // was asked in: closing that window, or leaving, calls it off.
  const openDialog = useRef(null);
  useEffect(() => {
    openDialog.current = dialog;
    return () => { openDialog.current = undefined; };
  }, [dialog]);
  const afterPublication = async (needed, make) => {
    const askedIn = openDialog.current;
    const publication = needed ? await knownPublication(store, resolution, onRetryPublication) : resolution;
    if (openDialog.current === askedIn) make(publication);
  };
  const openProfilePage = () => afterPublication(!landingDraft,
    publication => openEditor(ensureProfilePage(store, publication)));
  // A new scape opens on its empty canvas at once. Its name can change later.
  const startScape = async () => {
    if (startingScape) return;
    setStartingScape(true);
    setNavigationError('');
    const name = nextScapeName(scapes.filter(scape => !scape.landing).map(scape => scape.name));
    try {
      await afterPublication(store.getRecordState().status === 'absent',
        publication => openEditor(createScape(store, name, { resolution: publication })));
    } catch (failure) {
      setNavigationError(failure.message);
    } finally {
      setStartingScape(false);
    }
  };
  const unpublishProfilePage = () => {
    if (actions.canRemovePublished && profilePagePublished) review('gallery', [LANDING_ID]);
    else if (actions.canRemovePublished) setNavigationError('Your Profile page is not online.');
    else setNavigationError('Your Profile page could not be checked. Connect this profile and try again.');
  };
  // Until the publication is read, a new page could take the place of a published one.
  const answer = useRef(null);
  answer.current = () => {
    const what = askedOfStudio();
    if (!what || !small && loading) return;
    askStudio(null);
    if (small) return;
    rememberStudioRoom('start');
    if (what === 'edit-page') {
      setNavigationError('');
      openProfilePage().catch(failure => setNavigationError(failure.message));
    }
    else unpublishProfilePage();
  };
  useEffect(() => answer.current(), [asked, small, loading]);

  return (
    <div className="visitor-publication owner-works" data-section="compositions">
      <VisitorLightField />
      <PublicWorkspaceHeader
        model={{ address: profileAddress }}
        account={account}
        onDisconnect={onDisconnect}
        current="Studio"
        onProfile={onOpenProfile}
        onWorks={onOpenGallery}
        onWriting={onOpenWriting}
        ownerDestinations={{ Profile: onOpenProfile, Gallery: onOpenGallery, Writing: onOpenWriting, ...ownerDestinations }}
      />
      <StudioBreadcrumb current={room} onStart={rooms.onStart} />
      <StudioRoom key={room}>
        <h1 className="studio-visually-hidden">Studio</h1>
        {small && <StudioSmallScreenNotice />}
        {navigationError && <p role="alert" className="visitor-notice">{navigationError}</p>}
        {asked && !small && <p role="status" className="visitor-notice">Opening your Profile page…</p>}
        {startingScape && <p role="status" className="visitor-notice">Opening a new scape…</p>}
        {notice && <p role="status" className="visitor-notice">{notice}</p>}
        {!publishing && <NewerOnline comparison={online} scapes={scapes} onUse={ids => takeOnlineVersions(store, ids, resolution)} />}
        {!verified && room !== 'start' && (
          <p role="status" className="visitor-notice">
            {resolution?.busy || resolution?.status === 'LOADING' ? (
              'Checking your Gallery…'
            ) : (
              <>
                Your Gallery could not be checked, so published scapes may be missing here.{' '}
                <button type="button" onClick={onRetryPublication}>Try again</button>
              </>
            )}
          </p>
        )}
        <CompositionSources snapshot={studioSnapshot}>
          <PublishingInvitation className="visitor-notice" profileAddress={profileAddress} />
          {room === 'start' ? <StudioStart {...rooms} /> : room === 'profile' ? (
            <StudioProfileRoom landing={scapes.find(scape => scape.landing)} actions={actions}
              details={{
                store,
                profileAddress,
                page: landingDraft,
                saved: landingDraft?.identityPresentation,
                reviewAssets,
                reviewCategories,
              }} />
          ) : (
            <StudioScapes
              scapes={scapes.filter(scape => !scape.landing && !scape.folder)}
              actions={actions}
              canCreate={canCreate}
              onNew={small ? undefined : startScape}
              onReview={review}
            />
          )}
        </CompositionSources>
      </StudioRoom>

      {dialog?.kind === 'details' && (
        <Dialog onClose={closeDialog}>
          <CompositionDetailsForm
            selected={dialog.scape}
            onCancel={closeDialog}
            onSave={details => saveDetails(dialog.scape, details)}
          />
        </Dialog>
      )}
      {['view', 'cameraPoints'].includes(dialog?.kind) && (() => {
        // Both look at the scape as visitors will see it; camera points are set
        // there, on this device's version.
        const snapshot = dialog.local ? studioSnapshot : publicSnapshot;
        const entry = snapshot?.entries.find(item => item.id === dialog.id);
        if (!entry) return null;
        const framing = dialog.kind === 'cameraPoints' ? {
          value: entry.draft.cameraPoints || null,
          onSave: next => { if (!store.updateSpaceCameraPoints(dialog.id, next)) throw compositionSaveError(store); },
        } : undefined;
        return <Suspense fallback={<p role="status">Opening scape…</p>}>
          <CompositionPreview entry={entry} snapshot={snapshot} framing={framing} back={framing ? 'Done' : 'Back to Scapes'} onClose={closeDialog} />
        </Suspense>;
      })()}
      {dialog?.kind === 'visitor' && (() => {
        const snapshot = dialog.local ? studioSnapshot : publicSnapshot;
        const entry = snapshot?.entries.find(item => item.id === dialog.id);
        return entry && <Suspense fallback={<p role="status">Opening your Profile page…</p>}>
          <StudioVisitorPreview snapshot={snapshot} entry={entry} publication={dialog.local ? null : document}
            onClose={closeDialog} />
        </Suspense>;
      })()}
      {dialog?.kind === 'thumbnail' && (
        <Dialog onClose={closeDialog}>
          <Suspense fallback={<p role="status">Opening thumbnail…</p>}>
            <ThumbnailCropForm
              selected={dialog.scape}
              model={dialog.scape.model}
              ratio={1}
              onCancel={closeDialog}
              onSave={thumbnailCrop => saveDetails(dialog.scape, { thumbnailCrop })}
            />
          </Suspense>
        </Dialog>
      )}
      {removal && (
        <Suspense fallback={<p role="status">Opening removal review…</p>}>
          <CompositionRemovalReview
            request={removal}
            store={store}
            onRetry={onRetryPublication}
            getWalletPublicationContext={getWalletPublicationContext}
            onClose={closeRemoval}
            onPublicationConfirmed={onPublicationConfirmed}
            onComplete={message => {
              removal.done?.();
              closeRemoval();
              setNotice(message);
            }}
          />
        </Suspense>
      )}
      {publishing && (
        <Suspense fallback={<p role="status">Opening Publish…</p>}>
          <StudioPublishDialog
            store={store}
            profileAddress={profileAddress}
            resolution={resolution}
            initialSelectedIds={publishing.ids}
            cameFrom={publishing.editor}
            scapes={scapes}
            snapshot={studioSnapshot}
            getWalletPublicationContext={getWalletPublicationContext}
            onPublicationConfirmed={onPublicationConfirmed}
            onClose={closePublishing}
          />
        </Suspense>
      )}
    </div>
  );
}
