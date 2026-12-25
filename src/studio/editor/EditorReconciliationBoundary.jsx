import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { StartupDestinationFailure } from '../../signIn/StartupDestinationContext.jsx';
import { rememberOwnPageColours } from '../../profile/ownPageColours.js';
import { draftPageColours } from '../draftPageColours.js';
import ProfileEditingBoundary from '../saving/ProfileEditingBoundary.jsx';
import StudioBackupControls from '../saving/StudioBackupControls.jsx';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { bindTextWindowRecovery } from '../text/textEditRecovery.js';

const EditorRuntime = lazy(() => import('./EditorRuntime.jsx'));

const CompositionManager = lazy(() => import('../StudioOverview.jsx'));

export default function EditorReconciliationBoundary(props) {
  return <OwnerProfileWorkspace key={props.profileAddress} {...props} />;
}

function OwnerProfileWorkspace(props) {
  const [managerMemory] = useState(() => ({ cameras: new Map(), scroll: null }));
  // Studio opens on the overview of all scapes unless a specific scape is requested.
  const overview = !props.requestedWorkId;
  return (
    <OwnerWorkspace
      {...props}
      canvasOverviewRequested={props.canvasOverviewRequested || overview}
      managerMemory={managerMemory}
    />
  );
}

function OwnerWorkspace(props) {
  return (
    <ProfileEditingBoundary
      profileAddress={props.profileAddress}
      onView={props.onOpenProfile}
      viewLabel="View published profile"
    >
      <ReconciliationSession
        key={props.canvasOverviewRequested || props.initialNew ? 'manager' : props.profileAddress}
        {...props}
      />
    </ProfileEditingBoundary>
  );
}

function ReconciliationSession(props) {
  const { profileAddress, reviewStorage, requestedWorkId } = props;
  const openStore = () =>
    createStudioDraftStore({
      profileAddress,
      storage: reviewStorage ?? globalThis.localStorage,
      requireEditor: true,
      // No local drafts means an empty Studio. Published scapes are never copied
      // back automatically; "Edit in Studio" recovers one scape on request.
      startEmpty: true,
    });
  const [store, setStore] = useState(openStore);
  // A requested scape that is not a local draft is recovered from the publication.
  const needsPublication = useMemo(
    () => Boolean(requestedWorkId) && !store.listCompositions().some(item => item.id === requestedWorkId),
    [store, requestedWorkId]
  );
  const publishedResolution = props.publishedResolution;
  const waiting = Boolean(needsPublication && publishedResolution?.status === 'LOADING');
  const [state, setState] = useState('LOADING');
  const [failure, setFailure] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(null);
  const reopen = () => {
    setState('LOADING');
    setStore(openStore());
  };
  useEffect(() => {
    if (waiting) return;
    if (store.getCompositionId()) bindTextWindowRecovery(store);
    const record = store.getRecordState();
    if (['absent', 'valid'].includes(record.status)) {
      setFailure(null);
      setState('READY');
      return;
    }
    setFailure({
      code: 'LOCAL_DRAFT_UNAVAILABLE',
      reason: record.reason,
      issues: record.issues || [],
      fingerprint: record.fingerprint,
      store,
    });
    setState('ERROR');
  }, [waiting, store]);
  // Unreadable drafts say nothing about the colours; the last known ones stay.
  useLayoutEffect(() => {
    if (!['absent', 'valid'].includes(store.getRecordState().status)) return undefined;
    const keepColours = () => rememberOwnPageColours(profileAddress, draftPageColours(store));
    keepColours();
    return store.subscribe(keepColours);
  }, [store, profileAddress]);
  // Disposal cancels a reset before it can affect a different profile or request.
  useEffect(() => {
    if (!resetting || !failure?.fingerprint) return undefined;
    let active = true;
    import('../saving/studioDraftStore.js')
      .then(({ createStudioDraftStore }) => {
        if (!active) return;
        const store = createStudioDraftStore({
          profileAddress,
          storage: reviewStorage ?? globalThis.localStorage,
          requireEditor: true,
          startEmpty: true,
        });
        const reset = store.resetCorruptDraft({ expectedFingerprint: failure.fingerprint, profileAddress });
        setResetting(false);
        if (reset) {
          setState('LOADING');
          setStore(store);
        } else
          setResetError('The draft changed or browser storage is unavailable. Reload before trying again.');
      })
      .catch(() => {
        if (!active) return;
        setResetting(false);
        setResetError('The local draft could not be reset. Reload to try again.');
      });
    return () => {
      active = false;
    };
  }, [resetting, failure, profileAddress, reviewStorage]);
  if (waiting || state === 'LOADING') return null;
  if (state === 'ERROR')
    return (
      <StartupDestinationFailure title="Your local drafts could not be opened">
        <p>The drafts saved in this browser could not be read, for example because they come from an older version of Inscape. Nothing has been overwritten.</p>
        {failure?.fingerprint && (
          <>
            <p>Start fresh by removing this profile’s unreadable drafts. Everything you published stays online.</p>
            <button
              className="published-profile-retry"
              type="button"
              disabled={resetting}
              onClick={() => {
                setResetError(null);
                setResetting(true);
              }}
            >
              {resetting ? 'Resetting…' : 'Reset local drafts and reload'}
            </button>
          </>
        )}
        {resetError && <p role="alert">{resetError}</p>}
        {failure?.store && (
          <StudioBackupControls
            store={failure.store}
            storage={reviewStorage ?? globalThis.localStorage}
            onRestored={warning => {
              if (!warning) reopen();
            }}
          />
        )}
        <details className="published-profile-details">
          <summary>Technical details</summary>
          <code>
            {failure?.code}
            {failure?.reason ? ` / ${failure.reason}` : ''}
          </code>
          {failure?.issues?.map((issue, index) => (
            <code key={index}>
              {issue.path}: {issue.code}
              {issue.message ? ` — ${issue.message}` : ''}
            </code>
          ))}
        </details>
      </StartupDestinationFailure>
    );
  if (props.canvasOverviewRequested || props.initialNew)
    return (
      <Suspense fallback={null}>
        <CompositionManager
          key={profileAddress}
          memory={props.managerMemory}
          store={store}
          profileAddress={profileAddress}
          storage={reviewStorage ?? globalThis.localStorage}
          resolution={publishedResolution}
          onRetryPublication={props.onRetryPublication}
          getWalletPublicationContext={props.getWalletPublicationContext}
          onPublicationConfirmed={props.onPublicationConfirmed}
          account={props.connectedProfile}
          onDisconnect={props.onDisconnect}
          ownerDestinations={props.ownerDestinations}
          initialNew={props.initialNew}
          onNewOpened={props.onNewOpened}
          initialPublish={props.initialPublicationReview}
          onPublishOpened={props.onPublicationReviewOpened}
          onEdit={props.onEditorDocumentChange}
          onOpenGallery={props.onOpenGallery}
          onOpenProfile={props.onOpenProfile}
          onOpenWriting={props.onOpenWriting}
          reviewAssets={props.reviewAssets}
          reviewCategories={props.reviewCategories}
        />
      </Suspense>
    );
  return (
    <Suspense fallback={null}>
      <EditorRuntime {...props} rootStore={store} />
    </Suspense>
  );
}
