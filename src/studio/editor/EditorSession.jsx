import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { beforeProfileEditorRelease } from '../saving/profileEditorLease.js';
import { assertCompositionName, LANDING_ID } from '../saving/domain/compositionCollection.js';
import { withWaitingPage } from '../composition/scapeTiles.js';
import { addFirstWork } from '../composition/firstWork.js';
import { CreatePage } from './createPageContext.js';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createEditorPreferencesStore } from './editorPreferencesStore.js';
import { createSpacePreferencesStore } from './spacePreferences.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { createCompositionTextMeasure } from '../composition/measureCompositionText.jsx';
import { StartupDestinationContext, StartupDestinationReady } from '../../signIn/StartupDestinationContext.jsx';
import StudioBackupControls from '../saving/StudioBackupControls.jsx';
import { compositionSaveError } from './compositionActions.js';
import { ensureProfilePage, hasProfilePage, openStudioSpace } from '../../publication/storage/ownerDraftReconciliation.js';

// Replacing a profile, restored backup or active composition remounts its editor.
export default function EditorSession({ component: Session, ...props }) {
  const [restored, setRestored] = useState({ revision: 0, warning: null });
  return (
    <LocalSpaceSession
      component={Session}
      key={`${props.profileAddress?.toLowerCase()}:${restored.revision}`}
      {...props}
      restored={restored.revision > 0}
      restoreWarning={restored.warning}
      onDraftRestored={warning => setRestored(value => ({ revision: value.revision + 1, warning }))}
    />
  );
}

function LocalSpaceSession({ component: Session, rootStore, ...props }) {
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
    rootStore || createStudioDraftStore({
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
  const [companionPositions] = useState(() => editorPreferences.ref('keeper'));
  const [spacePreferenceStore] = useState(() =>
    createSpacePreferencesStore({
      profile: props.profileAddress,
      storage: props.reviewStorage ?? globalThis.localStorage,
      canSave: store.hasWriteAccess,
    })
  );
  // Flush before the parent releases its editor lease, including page-cache exits.
  useLayoutEffect(() => {
    editorPreferences.resume();
    spacePreferenceStore.resume();
    spacePreferenceStore.flush();
    const flush = () => {
      editorPreferences.flush();
      spacePreferenceStore.flush();
    };
    const stop = beforeProfileEditorRelease(props.profileAddress, flush);
    addEventListener('beforeunload', flush);
    return () => {
      stop();
      removeEventListener('beforeunload', flush);
      editorPreferences.dispose();
      spacePreferenceStore.dispose();
    };
  }, [editorPreferences, spacePreferenceStore, props.profileAddress]);
  // Collection metadata can change without switching the active composition.
  // Observe accepted saves for menu labels; activation alone owns editor remounts.
  useSyncExternalStore(store.subscribe, store.getGeneration);
  const activation = store.getActivation();
  // The publication can arrive after the editor opened, so it is read when needed.
  const publication = useRef(null);
  publication.current = props.publishedResolution;
  const openEditor = useCallback(id => createCompositionEditorScope(store, {
    ...createCompositionTextMeasure(), documentId: id, publication: () => publication.current,
  }), [store]);
  const updateEditorRoute = (id, options) => {
    localNavigation.current = id;
    onEditorDocumentChange?.(id, options);
  };
  // Returns the editor scope of the scape that is open now.
  const activateCanvas = useCallback(id => {
    if (composition?.isCurrent() && composition.getCompositionId() === id) {
      setOpeningError(null); return composition;
    }
    if (composition?.isCurrent()) composition.checkTransition();
    // Switch first: failed persistence must leave the originating scope usable.
    if (!openStudioSpace(store, id, props.publishedResolution)) throw compositionSaveError(store);
    composition?.release();
    const opened = openEditor(id);
    setComposition(opened);
    setOpeningError(null);
    return opened;
  }, [openEditor, props.publishedResolution, composition, store]);
  const selectDocument = (id, options) => {
    const scope = activateCanvas(id);
    updateEditorRoute(id, options);
    return scope;
  };
  const prepareDocumentChange = () => {
    if (activation !== store.getActivation() || composition && !composition.isCurrent())
      throw new Error('The active scape changed. Open its menu again.');
    if (saveBeforeRoute.current && !saveBeforeRoute.current())
      throw new Error('Save the current changes before switching documents.');
    composition?.checkTransition();
  };
  const createDocument = (name, start, { placeOn, ...options } = {}) => {
    const title = name.trim();
    assertCompositionName(title);
    prepareDocumentChange();
    const id = store.createComposition(title, { start, placeOn });
    if (!id) throw compositionSaveError(store);
    return selectDocument(id, options);
  };
  // A new scape as a page behind a cell of the Profile page. It opens at once, to
  // put works on it, with the first one if the maker chose it already; the way
  // back, also with the browser, is then to the Profile page.
  const [newPage, setNewPage] = useState(null);
  const createPage = (cellId, name, artwork) => {
    const page = createDocument(name, 'series-page', { step: true, placeOn: { id: LANDING_ID, label: 'Add a page',
      change: (page, id) => withWaitingPage(page, cellId, { profileAddress: store.getProfileAddress(), compositionId: id }) } });
    setNewPage(page.getCompositionId());
    if (artwork) addFirstWork(page, artwork);
  };
  const openProfilePage = () => {
    prepareDocumentChange();
    selectDocument(ensureProfilePage(store, props.publishedResolution));
  };
  const removeDocument = () => {
    prepareDocumentChange();
    const id = store.deleteComposition(store.getCompositionId());
    if (id === false) throw compositionSaveError(store);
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
        const id = composition?.getCompositionId() || store.getCompositionId();
        localNavigation.current = id;
        onEditorDocumentChange?.(id, { replace: true });
        return;
      }
      try {
        activateCanvas(requestedWorkId || store.getCompositionId());
      } catch (error) { setOpeningError(error.message); }
    }
    setReadyRequest(request);
  }, [request, openingError, composition, store, requestedWorkId, onEditorDocumentChange, activateCanvas]);
  useEffect(() => () => composition?.release({ force: true }), [composition]);
  if (!readyRequest) return <p role="status">Opening Studio…</p>;
  if (openingError) return <main className="published-profile-status" data-published-focus-fallback tabIndex={-1}>
    <StartupDestinationReady />
    <section className="published-profile-status__card">
      <header><h1>Scape unavailable</h1></header>
      <div className="published-profile-status__body">
        <p role="alert">{openingError}</p>
        <button type="button" className="published-profile-retry" onClick={props.onReturnToWorks || props.onManageCompositions}>Back to {props.returnLabel || 'Studio'}</button>
        <StudioBackupControls store={store} storage={props.reviewStorage ?? globalThis.localStorage} onRestored={props.onDraftRestored} />
      </div>
    </section>
  </main>;
  // The manager route can commit after the store has already removed the final document.
  if (store.getCompositionId() === null) return null;
  const scope = composition?.isCurrent() ? composition : store.getCompositionScope();
  return (
    <StartupDestinationContext.Provider value={readyRequest === request ? onDestinationReady : null}>
      <CreatePage.Provider value={createPage}><Session key={activation} sharedStore={scope}
        {...props}
        saveBeforeRoute={saveBeforeRoute}
        onOpenCompositionOverview={props.onManageCompositions}
        documentNavigation={{ items: store.listCompositions(), activeId: scope.getCompositionId(), select: selectDocument, create: createDocument, openProfilePage,
          hasProfilePage: hasProfilePage(store, props.publishedResolution), remove: removeDocument, backToPage: newPage === scope.getCompositionId() }}
        editorPreferences={editorPreferences}
        spacePreferenceStore={spacePreferenceStore}
        companionPositions={companionPositions}
        focusSpace={activation > 0 || Boolean(props.requestedWorkId)}
      /></CreatePage.Provider>
    </StartupDestinationContext.Provider>
  );
}
