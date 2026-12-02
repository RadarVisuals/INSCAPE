import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  StartupDestinationReady,
  StartupDestinationFailure,
} from '../../signIn/StartupDestinationContext.jsx';
import { usePublishedProfile } from '../../publication/state/usePublishedProfile.js';
import ProfileEditingBoundary from '../saving/ProfileEditingBoundary.jsx';
import WorkbenchBackupControls from '../saving/WorkbenchBackupControls.jsx';
import { createSystemWorkflowDraftStore } from '../saving/systemWorkflowDraftStore.js';
import { bindWorkbenchTextRecovery } from '../text/textEditRecovery.js';

const OwnerSystemWorkflowRuntime = lazy(() => import('./OwnerSystemWorkflowRuntime.jsx'));

const CompositionManager = lazy(() => import('../../gallery/OwnerWorkbenchOverview.jsx'));

function ResumeDocument({ id, onOpen, onManage, reviewPublication }) {
  useLayoutEffect(() => {
    if (id) onOpen(id, { reviewPublication, replace: Boolean(reviewPublication) });
    else onManage();
  }, [id, onOpen, onManage, reviewPublication]);
  return <p role="status">Opening composition.</p>;
}

function StudioHome(props) {
  const [resume, setResume] = useState(false);
  if (resume) return <OwnerWorkspace {...props} resume />;
  return (
    <main className="published-profile-status" aria-label="Studio">
      <StartupDestinationReady />
      <section className="published-profile-status__card">
        <header>
          <h1>Studio</h1>
        </header>
        <div className="published-profile-actions">
          <button onClick={() => setResume(true)}>Continue working</button>
          <button onClick={props.onManageCompositions}>Manage compositions</button>
          {props.ownerDestinations?.Curation && (
            <button onClick={props.ownerDestinations.Curation}>Curate assets</button>
          )}
          <button onClick={props.onOpenProfile}>View profile</button>
        </div>
      </section>
    </main>
  );
}

export default function OwnerSystemWorkflowReconciliationBoundary(props) {
  return <OwnerProfileWorkspace key={props.profileAddress} {...props} />;
}

function OwnerProfileWorkspace(props) {
  const [managerMemory] = useState(() => ({ cameras: new Map(), scroll: null }));
  if (
    !props.requestedWorkId &&
    !props.canvasOverviewRequested &&
    !props.initialNew &&
    !props.initialPublicationReview
  )
    return <StudioHome {...props} />;
  return <OwnerWorkspace {...props} managerMemory={managerMemory} />;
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
    createSystemWorkflowDraftStore({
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
    () => Boolean(requestedWorkId) && !store.listWorkbenches().some(item => item.id === requestedWorkId),
    [store, requestedWorkId]
  );
  const resumeLookup =
    props.resume && needsPublication && props.publishedResolution?.status === 'CONTEXT_REQUIRED';
  const [resumeResolution] = usePublishedProfile(resumeLookup ? profileAddress : null);
  const publishedResolution = resumeLookup ? resumeResolution : props.publishedResolution;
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
    if (store.getWorkbenchId()) bindWorkbenchTextRecovery(store);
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
  // Disposal cancels a reset before it can affect a different profile or request.
  useEffect(() => {
    if (!resetting || !failure?.fingerprint) return undefined;
    let active = true;
    import('../saving/systemWorkflowDraftStore.js')
      .then(({ createSystemWorkflowDraftStore }) => {
        if (!active) return;
        const store = createSystemWorkflowDraftStore({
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
      <StartupDestinationFailure title="Local workspace could not be opened">
        <p>The saved drafts could not be read. They have not been replaced.</p>
        <p>
          Details: {failure?.code}
          {failure?.reason ? ` / ${failure.reason}` : ''}
        </p>
        {failure?.issues?.map((issue, index) => (
          <p key={index}>
            {issue.path}: {issue.code}
            {issue.message ? ` — ${issue.message}` : ''}
          </p>
        ))}
        {failure?.store && (
          <WorkbenchBackupControls
            store={failure.store}
            storage={reviewStorage ?? globalThis.localStorage}
            onRestored={warning => {
              if (!warning) reopen();
            }}
          />
        )}
        {failure?.fingerprint && (
          <>
            <p>Discard this profile’s unreadable local drafts. Published scapes stay online.</p>
            <button
              className="published-profile-retry"
              type="button"
              disabled={resetting}
              onClick={() => {
                setResetError(null);
                setResetting(true);
              }}
            >
              {resetting ? 'RESETTING…' : 'RESET LOCAL DRAFT AND RELOAD'}
            </button>
          </>
        )}
        {resetError && <p role="alert">{resetError}</p>}
      </StartupDestinationFailure>
    );
  if (props.resume || (props.initialPublicationReview && !props.requestedWorkId))
    return (
      <ResumeDocument
        reviewPublication={props.initialPublicationReview}
        id={store.getWorkbenchId()}
        onOpen={props.onEditorDocumentChange}
        onManage={props.onManageCompositions}
      />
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
          ownerDestinations={props.ownerDestinations}
          initialNew={props.initialNew}
          onNewOpened={props.onNewOpened}
          onEdit={props.onEditorDocumentChange}
          onOpenGallery={props.onOpenGallery}
          onOpenProfile={props.onOpenProfile}
          onOpenWriting={props.onOpenWriting}
        />
      </Suspense>
    );
  return (
    <Suspense fallback={null}>
      <OwnerSystemWorkflowRuntime {...props} />
    </Suspense>
  );
}
