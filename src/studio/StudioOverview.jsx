import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { StudioHeaderTools, WorkspaceBrand } from '../app/menus/WorkspaceHeader.jsx';
import './editor/editorMenuBar.css';
import { workbenchSaveError } from './editor/namedWorkbenchActions.js';
import { MAX_WORKBENCHES } from './saving/domain/workbenchCollection.js';
import { workbenchOverviewModel } from '../gallery/workbenchOverviewModel.js';
import CompositionDetailsForm from '../gallery/CompositionDetailsForm.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import { publishedPresentationSnapshot } from '../gallery/presentationSources.js';
import PublicWorkspaceHeader from '../profile/PublicWorkspaceHeader.jsx';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';
import useDeferredFocusReturn from '../ui/useDeferredFocusReturn.js';
import StudioScapes from './StudioScapes.jsx';

const CompositionRemovalReview = lazy(() => import('../gallery/CompositionRemovalReview.jsx'));
const ThumbnailCropForm = lazy(() => import('../gallery/ThumbnailCropForm.jsx'));

function StudioHeader({ ownerDestinations, onEdit, onPanel }) {
  const trigger = useRef(null);
  return (
    <header className="workspace-header editor-menu-bar">
      <div className="editor-menu-start">
        <WorkspaceBrand current="Studio" destinations={ownerDestinations} trigger={trigger} onPanel={onPanel} />
      </div>
      <div className="editor-header-actions">
        <StudioHeaderTools>
          {onEdit && (
            <button type="button" onClick={onEdit}>
              Edit
            </button>
          )}
        </StudioHeaderTools>
      </div>
    </header>
  );
}

// The rooms of the Studio. Only Scapes exists today; .ID and Writing follow.
function StudioRooms() {
  return (
    <nav className="studio-rooms" aria-label="Studio">
      <span aria-disabled="true" title="Your .ID card. Coming after the alpha.">.ID</span>
      <button type="button" aria-current="page">Scapes</button>
      <span aria-disabled="true" title="Articles and texts linked to your scapes. Coming soon.">Writing</span>
    </nav>
  );
}

function Dialog({ onClose, children }) {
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
  resolution,
  onRetryPublication,
  getWalletPublicationContext,
  onPublicationConfirmed,
  onEdit,
  onOpenProfile,
  onOpenGallery,
  onOpenWriting,
  ownerDestinations,
  initialNew,
  onNewOpened,
}) {
  useStartupDestinationReady();
  useEffect(() => {
    if (initialNew) onNewOpened?.();
  }, [initialNew, onNewOpened]);
  const generation = useSyncExternalStore(store.subscribe, store.getGeneration);
  const { restoreFocus } = useDeferredFocusReturn();
  const [dialog, setDialog] = useState(initialNew ? { kind: 'new' } : null);
  const [removal, setRemoval] = useState(null);
  const [notice, setNotice] = useState('');
  const [navigationError, setNavigationError] = useState('');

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
      entries: store.listWorkbenches().map(item => store.readWorkbench(item.id)),
    }),
    [store, generation]
  );

  // Every scape once: local drafts first, then scapes that only exist in the Gallery.
  const scapes = useMemo(() => {
    const publishedIds = new Set(publicEntries.map(entry => entry.id));
    const localIds = new Set(localSnapshot.entries.map(entry => entry.id));
    const toScape = (entry, draft) => ({
      id: entry.id,
      name: entry.name,
      introduction: entry.introduction || '',
      thumbnailCrop: entry.thumbnailCrop || null,
      model: workbenchOverviewModel(entry.draft),
      draft,
      published: publishedIds.has(entry.id),
    });
    return [
      ...localSnapshot.entries.map(entry => toScape(entry, true)),
      ...publicEntries.filter(entry => !localIds.has(entry.id)).map(entry => toScape(entry, false)),
    ];
  }, [localSnapshot, publicEntries]);

  const openEditor = id => {
    try {
      setNavigationError('');
      onEdit(id);
    } catch (failure) {
      setNavigationError(failure.message);
    }
  };
  const review = (kind, ids, trigger, done) => {
    setNotice('');
    setRemoval({
      kind,
      document,
      profileAddress,
      ids: kind === 'gallery' ? ids : [],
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
    const current = store.readWorkbench(scape.id);
    const ok = store.updateWorkbenchDetails(scape.id, {
      name: details.name ?? current.name,
      introduction: details.introduction ?? current.introduction ?? '',
      thumbnailCrop: 'thumbnailCrop' in details ? details.thumbnailCrop : current.thumbnailCrop,
    });
    if (!ok) throw workbenchSaveError(store);
    closeDialog();
  };

  const actions = {
    canRemovePublished: Boolean(authorized && verified),
    edit: scape => openEditor(scape.id),
    details: scape => setDialog({ kind: 'details', scape }),
    thumbnail: scape => setDialog({ kind: 'thumbnail', scape }),
    deleteDraft: scape => review('drafts', [scape.id]),
    removeFromGallery: scape => review('gallery', [scape.id]),
  };
  const lastOpened = store.getWorkbenchId();

  return (
    <div className="visitor-publication owner-works" data-section="compositions">
      <VisitorLightField />
      <PublicWorkspaceHeader
        component={StudioHeader}
        model={null}
        account={account}
        current="Studio"
        onEdit={lastOpened ? () => openEditor(lastOpened) : undefined}
        ownerDestinations={{ Profile: onOpenProfile, Gallery: onOpenGallery, Writing: onOpenWriting, ...ownerDestinations }}
      />
      <main className="studio-overview">
        <h1 className="studio-overview-title">Studio</h1>
        <StudioRooms />
        {navigationError && <p role="alert" className="visitor-notice">{navigationError}</p>}
        {notice && <p role="status" className="visitor-notice">{notice}</p>}
        {!verified && (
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
        <CompositionSources snapshot={localSnapshot}>
          <StudioScapes
            scapes={scapes}
            actions={actions}
            canCreate={localSnapshot.entries.length < MAX_WORKBENCHES}
            onNew={() => setDialog({ kind: 'new' })}
            onReview={review}
          />
        </CompositionSources>
      </main>

      {dialog?.kind === 'new' && (
        <Dialog onClose={closeDialog}>
          <CompositionDetailsForm
            creating
            onCancel={closeDialog}
            onSave={({ name, layout }) => {
              const id = store.createWorkbench(name, { layout });
              if (!id) throw workbenchSaveError(store);
              openEditor(id);
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'details' && (
        <Dialog onClose={closeDialog}>
          <CompositionDetailsForm
            selected={dialog.scape}
            onCancel={closeDialog}
            onSave={details => saveDetails(dialog.scape, details)}
          />
        </Dialog>
      )}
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
    </div>
  );
}
