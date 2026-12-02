import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { beforeProfileEditorRelease } from '../../systemWorkflow/profileEditorLease.js';
import { assertWorkbenchName } from '../../systemWorkflow/domain/workbenchCollection.js';
import { createSystemWorkflowDraftStore } from '../../systemWorkflow/systemWorkflowDraftStore.js';
import { createEditorPreferencesStore } from './editorPreferencesStore.js';
import { createWorkbenchPreferencesStore } from './workbenchPreferences.js';
import { createCompositionEditorScope } from '../../composition/compositionEditorScope.js';
import { createCompositionTextMeasure } from '../../composition/measureCompositionText.jsx';
import { StartupDestinationContext, StartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import WorkbenchBackupControls from '../../systemWorkflow/WorkbenchBackupControls.jsx';
import { workbenchSaveError } from './namedWorkbenchActions.js';
import { openStudioWorkbench } from '../../profileDocument/storage/ownerDraftReconciliation.js';

// Replacing a profile, restored backup or active composition remounts its editor.
export default function OwnerWorkbenchSession({ component: Session, ...props }) {
  const [restored, setRestored] = useState({ revision: 0, warning: null });
  return (
    <LocalWorkbenchSession
      component={Session}
      key={`${props.profileAddress?.toLowerCase()}:${restored.revision}`}
      {...props}
      restored={restored.revision > 0}
      restoreWarning={restored.warning}
      onDraftRestored={warning => setRestored(value => ({ revision: value.revision + 1, warning }))}
    />
  );
}

function LocalWorkbenchSession({ component: Session, rootStore, ...props }) {
  const saveBeforeRoute = useRef(null);
  const localNavigation = useRef(null);
  const [composition, setComposition] = useState(null);
  const [openingError, setOpeningError] = useState(null);
  const appliedRequest = useRef(null);
  const { requestedWorkId, onEditorDocumentChange } = props;
  const request = requestedWorkId || 'canvas';
  const [readyRequest, setReadyRequest] = useState(null);
  const onDestinationReady = useContext(StartupDestinationContext);
  const [store] = useState(() =>
    rootStore || createSystemWorkflowDraftStore({
      profileAddress: props.profileAddress,
      storage: props.reviewStorage ?? globalThis.localStorage,
      requireEditor: true,
    })
  );
  const [editorPreferences] = useState(() =>
    createEditorPreferencesStore({
      profile: props.profileAddress,
      storage: props.reviewStorage ?? globalThis.localStorage,
      canSave: store.hasWriteAccess,
      width: innerWidth,
    })
  );
  const [keeperDockPositions] = useState(() => editorPreferences.ref('keeper'));
  const [workbenchPreferenceStore] = useState(() =>
    createWorkbenchPreferencesStore({
      profile: props.profileAddress,
      storage: props.reviewStorage ?? globalThis.localStorage,
      canSave: store.hasWriteAccess,
      fresh: store.getRecordState().status === 'absent',
    })
  );
  const [navigatorPosition] = useState(() => editorPreferences.ref('navigator'));
  // Flush before the parent releases its editor lease, including page-cache exits.
  useLayoutEffect(() => {
    editorPreferences.resume();
    workbenchPreferenceStore.resume();
    workbenchPreferenceStore.flush();
    const flush = () => {
      editorPreferences.flush();
      workbenchPreferenceStore.flush();
    };
    const stop = beforeProfileEditorRelease(props.profileAddress, flush);
    addEventListener('beforeunload', flush);
    return () => {
      stop();
      removeEventListener('beforeunload', flush);
      editorPreferences.dispose();
      workbenchPreferenceStore.dispose();
    };
  }, [editorPreferences, workbenchPreferenceStore, props.profileAddress]);
  // Collection metadata can change without switching the active composition.
  // Observe accepted saves for menu labels; activation alone owns editor remounts.
  useSyncExternalStore(store.subscribe, store.getGeneration);
  const activation = store.getActivation();
  const openEditor = useCallback(id => createCompositionEditorScope(store, {
    ...createCompositionTextMeasure(), documentId: id,
  }), [store]);
  const updateEditorRoute = id => {
    localNavigation.current = id;
    onEditorDocumentChange?.(id);
  };
  const activateCanvas = useCallback(id => {
    if (composition?.isCurrent() && composition.getWorkbenchId() === id) {
      setOpeningError(null); return;
    }
    if (composition?.isCurrent()) composition.checkTransition();
    // Switch first: failed persistence must leave the originating scope usable.
    if (!openStudioWorkbench(store, id, props.publishedResolution)) throw workbenchSaveError(store);
    composition?.release();
    setComposition(openEditor(id));
    setOpeningError(null);
  }, [openEditor, props.publishedResolution, composition, store]);
  const selectDocument = id => {
    activateCanvas(id);
    updateEditorRoute(id);
  };
  const prepareDocumentChange = () => {
    if (activation !== store.getActivation() || composition && !composition.isCurrent())
      throw new Error('The active composition changed. Open its menu again.');
    if (saveBeforeRoute.current && !saveBeforeRoute.current())
      throw new Error('Save the current changes before switching documents.');
    composition?.checkTransition();
  };
  const createDocument = (name, layout) => {
    const title = name.trim();
    assertWorkbenchName(title);
    prepareDocumentChange();
    const id = store.createWorkbench(title, { layout });
    if (!id) throw workbenchSaveError(store);
    selectDocument(id);
  };
  const renameDocument = name => {
    const title = name.trim();
    assertWorkbenchName(title);
    prepareDocumentChange();
    if (!store.renameWorkbench(title)) throw workbenchSaveError(store);
  };
  const removeDocument = () => {
    prepareDocumentChange();
    const id = store.deleteWorkbench(store.getWorkbenchId());
    if (id === false) throw workbenchSaveError(store);
    if (id === null) props.onManageCompositions();
    else selectDocument(id);
  };
  // UI commands already saved and activated their document. Only an external
  // route (reload or browser history) needs to perform that transition here.
  useLayoutEffect(() => {
    if (appliedRequest.current === request) return;
    const previous = appliedRequest.current;
    appliedRequest.current = request;
    const handled = localNavigation.current === request;
    localNavigation.current = null;
    if (!handled) {
      if (previous && !openingError && saveBeforeRoute.current && !saveBeforeRoute.current()) {
        const id = composition?.getWorkbenchId() || store.getWorkbenchId();
        localNavigation.current = id;
        onEditorDocumentChange?.(id, { replace: true });
        return;
      }
      try {
        activateCanvas(requestedWorkId || store.getWorkbenchId());
      } catch (error) { setOpeningError(error.message); }
    }
    setReadyRequest(request);
  }, [request, openingError, composition, store, requestedWorkId, onEditorDocumentChange, activateCanvas]);
  useEffect(() => () => composition?.release({ force: true }), [composition]);
  if (!readyRequest) return <p role="status">Opening Studio…</p>;
  if (openingError) return <main className="published-profile-status" data-published-focus-fallback tabIndex={-1}>
    <StartupDestinationReady />
    <section className="published-profile-status__card">
      <header><span>INSCAPE</span><h1>Composition unavailable</h1></header>
      <div className="published-profile-status__body">
        <p role="alert">{openingError}</p>
        <button type="button" className="published-profile-retry" onClick={props.onReturnToWorks || props.onManageCompositions}>Back to {props.returnLabel || 'Studio'}</button>
        <WorkbenchBackupControls store={store} storage={props.reviewStorage ?? globalThis.localStorage} onRestored={props.onDraftRestored} />
      </div>
    </section>
  </main>;
  // The manager route can commit after the store has already removed the final document.
  if (store.getWorkbenchId() === null) return null;
  const scope = composition?.isCurrent() ? composition : store.getWorkbenchScope();
  return (
    <StartupDestinationContext.Provider value={readyRequest === request ? onDestinationReady : null}>
      <Session key={activation} sharedStore={scope}
        {...props}
        saveBeforeRoute={saveBeforeRoute}
        onOpenWorkbenchOverview={props.onManageCompositions}
        documentNavigation={{ items: store.listWorkbenches(), activeId: scope.getWorkbenchId(), select: selectDocument, create: createDocument, rename: renameDocument, remove: removeDocument }}
        editorPreferences={editorPreferences}
        workbenchPreferenceStore={workbenchPreferenceStore}
        keeperDockPositions={keeperDockPositions}
        navigatorPosition={navigatorPosition}
        focusWorkbench={activation > 0 || Boolean(props.requestedWorkId)}
      />
    </StartupDestinationContext.Provider>
  );
}
