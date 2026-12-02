import { useStartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createWorkbenchPreferencesStore } from '../ownerSystemWorkflow/workbenchPreferences.js';
import { ArrowLeft, Plus } from 'lucide-react';
import { StudioHeaderTools, WorkspaceBrand } from '../menus/WorkspaceHeader.jsx';
import '../ownerSystemWorkflow/editorMenuBar.css';
import { workbenchSaveError } from '../ownerSystemWorkflow/namedWorkbenchActions.js';
import { workbenchOverviewModel } from './workbenchOverviewModel.js';
import WorkbenchOverview from './WorkbenchOverview.jsx';
import CompositionDetailsForm from './CompositionDetailsForm.jsx';
import { MAX_WORKBENCHES } from '../../systemWorkflow/domain/workbenchCollection.js';
import PublicWorkspaceHeader from '../../profileDocument/components/PublicWorkspaceHeader.jsx';
import CompositionSources from './CompositionSources.jsx';
import VisitorLightField from '../../profileDocument/components/VisitorLightField.jsx';
import '../../profileDocument/components/visitorProfile.css';

import { publishedPresentationSnapshot } from '../../presentation/presentationSources.js';
import useDeferredFocusReturn from '../useDeferredFocusReturn.js';

const CompositionRemovalReview = lazy(() => import('./CompositionRemovalReview.jsx'));

function StudioCollectionHeader({ ownerDestinations, onEdit, onPanel }) {
  const trigger = useRef(null);
  return (
    <header className="workspace-header editor-menu-bar">
      <div className="editor-menu-start">
        <WorkspaceBrand
          current="Studio"
          destinations={ownerDestinations}
          trigger={trigger}
          onPanel={onPanel}
        />
        {ownerDestinations.Studio && (
          <button
            type="button"
            className="editor-return-link"
            aria-label="Back to Studio"
            onClick={ownerDestinations.Studio}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Studio
          </button>
        )}
        <span className="editor-workspace-context">
          <span className="editor-workspace-name">Works</span>
        </span>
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

export default function OwnerWorkbenchOverview({
  store,
  storage,
  profileAddress,
  memory,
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
  const [view, setView] = useState(
    () => memory.view || { layout: innerWidth < 900 ? 'grid' : 'list', wrap: true }
  );
  const onViewChange = next => {
    memory.view = next;
    setView(next);
  };
  const [preferences] = useState(() =>
    createWorkbenchPreferencesStore({ profile: profileAddress, storage, canSave: store.hasWriteAccess })
  );
  useEffect(() => {
    preferences.resume();
    return () => preferences.dispose();
  }, [preferences]);
  const generation = useSyncExternalStore(store.subscribe, store.getGeneration);
  const { galleryCardSize } = useSyncExternalStore(preferences.subscribe, preferences.getSnapshot);
  const preferenceError = useSyncExternalStore(preferences.subscribe, preferences.getError);
  const [previewedId, setSelectedId] = useState(store.getWorkbenchId);
  const [navigationError, setNavigationError] = useState('');
  const [published, setPublished] = useState(false);
  const [creating, setCreating] = useState(Boolean(initialNew));
  const newButton = useRef(null);
  const [removal, setRemoval] = useState(null);
  const [selecting, setSelecting] = useState(false),
    [chosenIds, setChosenIds] = useState([]);
  const [notice, setNotice] = useState('');
  const { restoreFocus } = useDeferredFocusReturn();
  const document =
    ['RESOLVED', 'STALE'].includes(resolution?.status) &&
    resolution.document?.profile.address === profileAddress
      ? resolution.document
      : null;
  const publicSnapshot = useMemo(
    () => (document ? publishedPresentationSnapshot(document) : null),
    [document]
  );
  const drafts = store.listWorkbenches();
  const items = published ? publicSnapshot?.entries || [] : drafts;
  const selectedId = items.some(item => item.id === previewedId)
    ? previewedId
    : published
      ? items[0]?.id
      : store.getWorkbenchId();
  const selectedItem = published ? null : store.readWorkbench(selectedId);
  const hasLinks = Boolean(selectedItem?.draft.links?.length);
  // Read the complete collection only when tiles or linked sources need it.
  const previewId = view.layout === 'grid' || hasLinks ? null : selectedId;
  const snapshot = useMemo(
    () =>
      published
        ? publicSnapshot
        : {
            kind: 'local',
            profileAddress: store.getProfileAddress(),
            generation,
            revision: String(generation),
            entries: previewId
              ? [store.readWorkbench(previewId)]
              : store.listWorkbenches().map(item => store.readWorkbench(item.id)),
          },
    [store, generation, previewId, published, publicSnapshot]
  );
  const previews = useMemo(
    () => (snapshot?.entries || []).map(item => ({ ...item, model: workbenchOverviewModel(item.draft) })),
    [snapshot]
  );
  const selected = previews.find(item => item.id === selectedId);
  const authorized =
    account?.address?.toLowerCase() === profileAddress &&
    getWalletPublicationContext &&
    onPublicationConfirmed &&
    onRetryPublication;
  const publicEntries = publicSnapshot?.entries || [];
  const verified =
    !resolution?.busy &&
    ((resolution?.status === 'RESOLVED' && Boolean(document)) ||
      (resolution?.status === 'UNAVAILABLE' && resolution.address === profileAddress));
  const canRemovePublished = authorized && verified;
  const selectedIds = chosenIds.filter(id => items.some(item => item.id === id));
  const switchCollection = value => {
    setPublished(value);
    setSelecting(false);
    setChosenIds([]);
    setNotice('');
  };
  const review = (kind, ids, trigger) => {
    setNotice('');
    const local =
      kind === 'blank' ? drafts : kind === 'drafts' ? drafts.filter(item => ids.includes(item.id)) : [];
    setRemoval({
      kind,
      document,
      profileAddress,
      ids: kind === 'blank' ? publicEntries.map(item => item.id) : kind === 'gallery' ? ids : [],
      drafts: local.map(({ id, name }) => ({ id, name })),
      generation: store.getGeneration(),
      trigger,
    });
  };
  const removeAction = id =>
    canRemovePublished && publicEntries.some(item => item.id === id)
      ? trigger => review('gallery', [id], trigger)
      : undefined;
  const closeRemoval = () => {
    setRemoval(null);
    restoreFocus(() =>
      removal.trigger?.isConnected ? removal.trigger : tabsRef.current?.querySelector('[aria-pressed="true"]')
    );
  };
  const selection = selecting
    ? {
        ids: selectedIds,
        toggle: id =>
          setChosenIds(current =>
            current.includes(id) ? current.filter(value => value !== id) : [...current, id]
          ),
      }
    : undefined;
  const tabsRef = useRef(null);
  const previousCollection = useRef(published);
  useLayoutEffect(() => {
    if (previousCollection.current !== published)
      tabsRef.current?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    previousCollection.current = published;
  }, [published]);
  const newForm = creating && (
    <CompositionDetailsForm
      creating
      onCancel={() => {
        setCreating(false);
        restoreFocus(() => newButton.current);
      }}
      onSave={({ name, layout }) => {
        const id = store.createWorkbench(name, { layout });
        if (!id) throw workbenchSaveError(store);
        onEdit(id);
      }}
    />
  );
  const collectionControls = busy => (
    <div className="manager-controls">
      <div ref={tabsRef} className="manager-collections" role="group" aria-label="Composition collection">
        <button
          ref={newButton}
          type="button"
          className="manager-new-composition"
          title="New composition"
          aria-label="New composition"
          disabled={busy || creating || drafts.length >= MAX_WORKBENCHES}
          onClick={() => setCreating(true)}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Published in Gallery"
          aria-description={verified ? `${publicEntries.length} works` : 'Publication unverified'}
          disabled={creating || busy}
          aria-pressed={published}
          onClick={() => switchCollection(true)}
        >
          Published in Gallery <span>{verified ? publicEntries.length : '…'}</span>
        </button>
        <button
          type="button"
          aria-label="Drafts on this device"
          aria-description={`${drafts.length} drafts`}
          disabled={creating || busy}
          aria-pressed={!published}
          onClick={() => switchCollection(false)}
        >
          Drafts on this device <span>{drafts.length}</span>
        </button>
        <button
          type="button"
          disabled={creating || busy || !items.length}
          aria-pressed={selecting}
          onClick={() => {
            setSelecting(!selecting);
            setChosenIds([]);
          }}
        >
          {selecting ? 'Done selecting' : 'Select works'}
        </button>
        <button
          type="button"
          disabled={creating || busy || !canRemovePublished || (!publicEntries.length && !drafts.length)}
          onClick={event => review('blank', [], event.currentTarget)}
        >
          Start blank…
        </button>
      </div>
      <p className="manager-collection-help">
        {published
          ? 'Visible to everyone in Gallery. Removing published works keeps local drafts.'
          : 'Saved only in this browser. Deleting drafts keeps published Gallery works.'}
      </p>
      {selecting && (
        <div className="manager-selection" role="group" aria-label="Selected works">
          <label>
            <input
              type="checkbox"
              aria-label="Select all works"
              checked={items.length > 0 && selectedIds.length === items.length}
              onChange={event => setChosenIds(event.target.checked ? items.map(item => item.id) : [])}
            />
            Select all ({items.length})
          </label>
          <span role="status">{selectedIds.length} selected</span>
          <button
            type="button"
            disabled={!selectedIds.length || (published && !canRemovePublished)}
            onClick={event => review(published ? 'gallery' : 'drafts', selectedIds, event.currentTarget)}
          >
            {published ? 'Remove selected from Gallery' : 'Delete selected drafts'}
          </button>
        </div>
      )}
    </div>
  );
  const openEditor = callback => () => {
    try {
      setNavigationError('');
      callback();
    } catch (failure) {
      setNavigationError(failure.message);
    }
  };
  return (
    <div className="visitor-publication owner-works" data-section="compositions">
      <VisitorLightField />
      <PublicWorkspaceHeader
        component={StudioCollectionHeader}
        model={null}
        account={account}
        current="Studio"
        onEdit={selected && openEditor(() => onEdit(selectedId))}
        ownerDestinations={{
          Profile: onOpenProfile,
          Gallery: onOpenGallery,
          Writing: onOpenWriting,
          ...ownerDestinations,
        }}
      />
      {navigationError && (
        <p role="alert" className="visitor-notice">
          {navigationError}
        </p>
      )}
      {notice && (
        <p role="status" className="visitor-notice">
          {notice}
        </p>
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
              closeRemoval();
              setChosenIds([]);
              setSelecting(false);
              setNotice(message);
            }}
          />
        </Suspense>
      )}
      {!verified && (
        <p role="status" className="visitor-notice">
          {resolution?.busy || resolution?.status === 'LOADING' ? (
            'Checking publication…'
          ) : (
            <>
              Could not verify Gallery. Start blank is unavailable until it can be checked.{' '}
              <button onClick={onRetryPublication}>Retry</button>
            </>
          )}
        </p>
      )}
      {selected ? (
        <CompositionSources key={published ? 'published' : 'local'} snapshot={snapshot}>
          <WorkbenchOverview
            collectionControls={collectionControls}
            newForm={newForm}
            selection={selection}
            removeAction={removeAction}
            collectionManager
            visitorHeader
            items={items}
            selected={selected}
            model={selected.model}
            previews={previews}
            view={view}
            onViewChange={onViewChange}
            onSelect={setSelectedId}
            cardSize={galleryCardSize}
            onCardSize={value => preferences.update(current => ({ ...current, galleryCardSize: value }))}
            preferenceError={preferenceError}
            onRetryPreferences={preferences.retry}
            onDeleteDraft={
              published
                ? undefined
                : item => {
                    review('drafts', [item.id], tabsRef.current?.querySelector('[aria-pressed="true"]'));
                    return false;
                  }
            }
            onRename={
              published
                ? undefined
                : (id, name) => {
                    const item = store.readWorkbench(id);
                    if (
                      !item ||
                      !store.updateWorkbenchDetails(id, { name, introduction: item.introduction || '' })
                    )
                      throw workbenchSaveError(store);
                  }
            }
            onReorder={
              published
                ? undefined
                : ids => {
                    if (!store.reorderWorkbenches(ids)) throw workbenchSaveError(store);
                  }
            }
            cameraMemory={memory}
            profile={{ name: account?.name, avatarUrl: account?.avatarUrl }}
            onEdit={id => onEdit(id)}
            onSave={
              published
                ? undefined
                : details => {
                    if (!store.updateWorkbenchDetails(selectedId, details)) throw workbenchSaveError(store);
                  }
            }
          />
        </CompositionSources>
      ) : (
        <section
          className="workbench-overview system-workflow__token-scope"
          data-visitor-header
          data-layout={view.layout}
          data-workflow-material="tactile"
          data-workflow-finish="flat"
        >
          <div className="gallery-layout-toolbar">{collectionControls(false)}</div>
          <div className="manager-empty-collection">
            {newForm ||
              (!published ? (
                <p>No drafts on this device.</p>
              ) : (
                verified && <p>No published works in Gallery.</p>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
