import { browserStorage } from '../saving/workspace/profileWorkspace.js';
import { useWorkspaceSaveLabel } from '../saving/workspace/WorkspaceBoundary.jsx';
import './editor.css';
import './displayInstruments.css';
import '../../artwork/focus/focusMenuSurface.css';
import useSpacePublicationPanel from './useSpacePublicationPanel.js';
import useCanvasLayout, { useSpaceLayoutSession } from './useCanvasLayout.js';
import EditorSession from './EditorSession.jsx';
import useSpaceModuleRegistry from './useSpaceModuleRegistry.js';
import useEditorLibrary from './useEditorLibrary.js';
import prepareSpacePreview from './prepareSpacePreview.js';
import spaceCommands from './spaceCommands.js';
import EditorModules from './EditorModules.jsx';
import { SpacePlacement } from './SpacePlacement.jsx';
import { SpaceViewProvider, SpaceViewControls } from './SpaceView.jsx';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import OwnerEditorMenuBar from './OwnerEditorMenuBar.jsx';
import OwnerWorkspaceMotion from './OwnerWorkspaceMotion.jsx';
import useEditorDeparture from './useEditorDeparture.js';
import SpaceToolDocks from './SpaceToolDocks.jsx';
import { createPortal } from 'react-dom';
import {
  SharedDisplayToolsProvider,
  SharedDisplayToolWindows,
  displayToolCommands,
} from './SharedDisplayTools.jsx';
import { ContextToolbarProvider, ContextToolbar } from './ContextToolbar.jsx';
import { SharedTextToolsProvider } from '../text/SharedTextTools.jsx';
import SpaceAlignmentGrid from './SpaceAlignmentGrid.jsx';
import ImageDropTarget from '../image/ImageDropTarget.jsx';
import useDraftUndo from './useDraftUndo.js';
import EditorPanelLayer from './EditorPanelLayer.jsx';
import useEditorActivity from './useEditorActivity.js';
import useSpaceController from './useSpaceController.js';
import usePublicationProfile from './usePublicationProfile.js';
import useSpaceGalleryJourney from './useSpaceGalleryJourney.js';
import useSpaceSelection from './useSpaceSelection.js';
import useSpacePreview from './useSpacePreview.js';
import useTextRecovery from '../text/useTextRecovery.js';
import { textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';
import useEditorLayout from './useEditorLayout.js';
import useEditorPanels from './useEditorPanels.js';
import StudioBackupControls from '../saving/StudioBackupControls.jsx';
import SpaceCommandMenu from './SpaceCommandMenu.jsx';
import EditorToolbar from './EditorToolbar.jsx';
import SpaceSaveRecovery from './SpaceSaveRecovery.jsx';

const EditorPublicationRack = lazy(() => import('./EditorPublicationRack.jsx'));
const CompositionPreview = lazy(() => import('../../gallery/CompositionPreview.jsx'));

export default function EditorRuntime(props) {
  return <EditorSession {...props} component={SpaceSession} />;
}

export function SpaceSession({
  getWalletPublicationContext,
  onOpenProfile,
  onOpenWriting,
  onOpenGallery,
  onReturnToWorks,
  initialPublicationReview,
  onPublicationReviewOpened,
  ownerDestinations,
  returnLabel = 'Gallery',
  onOpenCompositionOverview,
  onPublicationConfirmed,
  profileAddress,
  publishedResolution,
  reviewStorage,
  reviewAssets,
  reviewCategories,
  reviewActivity,
  reviewProfile,
  restored,
  restoreWarning,
  onDraftRestored,
  sharedStore,
  focusSpace,
  companionPositions,
  navigatorPosition,
  editorPreferences,
  spacePreferenceStore,
  documentNavigation,
  saveBeforeRoute,
  departureGuard,
}) {
  const spaceController = useSpaceController(sharedStore);
  const storage = reviewStorage ?? browserStorage();
  const layoutSession = useSpaceLayoutSession({
    profileAddress,
    draft: spaceController.draft,
    storage,
    compositionId: sharedStore.getCompositionId(),
    cells: sharedStore.getCells?.(),
    restored,
  });
  const { restoredWorkspace, sharedTools, setSharedTools, initialTextTools } = layoutSession;
  const pendingText = useTextRecovery(sharedStore, profileAddress);
  const [commandSearchRequest, setCommandSearchRequest] = useState(null);
  const requestCommandSearch = trigger => setCommandSearchRequest({ trigger });
  const workspaceMotion = useRef(null);
  const textPreference = editorPreferences.section('textOpen');
  const textToolsOpen =
    useSyncExternalStore(textPreference.subscribe, textPreference.getSnapshot) ?? initialTextTools.open;
  const setTextToolsOpen = useCallback(
    open => {
      textPreference.update(open);
      if (open) editorPreferences.tools.change({ type: 'open', tab: 'Inspector', section: 'Text' });
    },
    [textPreference, editorPreferences]
  );
  const creationBarPreference = editorPreferences.section('creationBar');
  const creationBarVisible =
    useSyncExternalStore(creationBarPreference.subscribe, creationBarPreference.getSnapshot) ?? true;
  const toolDocks = editorPreferences.tools;
  const layersVisible = useSyncExternalStore(toolDocks.subscribe, toolDocks.layersVisible);
  const inspectorVisible = useSyncExternalStore(toolDocks.subscribe, toolDocks.infoVisible);
  const libraryOpen = useSyncExternalStore(toolDocks.subscribe, toolDocks.libraryVisible);
  const changeTool = toolDocks.change;
  const selectionState = useSpaceSelection(spaceController.draft, {
    initialTargetId: spaceController.draft.texts?.some(text => text.id === sharedTools.targetId)
      ? sharedTools.targetId
      : (initialTextTools.targetId ?? sharedTools.targetId),
    readContent: sharedStore.getSnapshot,
  });
  const activeModuleId = selectionState.targetId;
  const activateArtwork = selectionState.selectArtwork;
  const modules = useSpaceModuleRegistry();
  const { module: moduleTargetsRef } = modules.targets;
  const savedSpacePreferences = useSyncExternalStore(
    spacePreferenceStore.subscribe,
    spacePreferenceStore.getSnapshot
  );
  const spacePreferences = savedSpacePreferences;
  const setSpacePreferences = spacePreferenceStore.update;
  const [notice, setNoticeState] = useState(
    restored
      ? { message: restoreWarning || 'Backup restored and saved locally. Nothing was published.' }
      : null
  );
  const setNotice = useCallback(message => setNoticeState(message ? { message } : null), []);
  const dismissHostNotice = useCallback(
    () => setNoticeState(current => (current === notice ? null : current)),
    [notice]
  );
  const previewSession = useSpacePreview(sharedStore, setNotice);
  const { preview, close: closePreview } = previewSession;
  const performHistory = useDraftUndo(
    sharedStore,
    Boolean(preview),
    setNotice,
    pendingText.length ? TEXT_RECOVERY_MESSAGE : null
  );
  const workspaceRef = useRef(null);
  const spaceNavigationRef = useRef(null);
  const libraryTrigger = useRef(null);
  const imageDropTargetRef = useRef(null);
  const [workspaceMenu, setWorkspaceMenu] = useState(null);
  const layout = useEditorLayout();
  const panels = useEditorPanels({ blocked: Boolean(preview) });
  const {
    open: publicationOpen,
    presence: publicationPresence,
    close: closePublication,
    toggle: togglePublication,
  } = useSpacePublicationPanel({
    closePanel: panels.closePanel,
    initialPublicationReview,
    onPublicationReviewOpened,
  });
  const panel = panels.activePanel;
  const artworkLayersOpen = layersVisible;
  const toggleArtworkLayers = () => changeTool({ type: artworkLayersOpen ? 'close' : 'open', tab: 'Layers' });
  const library = useEditorLibrary({
    profileAddress,
    draft: spaceController.draft,
    libraryOpen,
    reviewAssets,
    reviewCategories,
  });
  const { canonicalRecords, resolveAssetDimensions, libraryData } = library;
  const publicationProfile = usePublicationProfile(profileAddress, reviewProfile);
  const publishedDocument = ['RESOLVED', 'STALE'].includes(publishedResolution?.status)
    ? publishedResolution.document
    : null;
  const { projection: spaceProjection, persistence: layoutPersistence } = useCanvasLayout({
    profileAddress,
    draft: spaceController.draft,
    store: sharedStore,
    storage,
    compositionId: sharedStore.getCompositionId(),
    layoutSession,
    modules,
    activeModuleId,
  });
  const canvas = spaceProjection.value;
  const { saveBeforeDeparture, afterSave } = useEditorDeparture({
    store: sharedStore,
    projection: spaceProjection,
    flushLayout: layoutPersistence.flush,
    busy: publicationPresence.present || previewSession.preparing || Boolean(preview),
    saveBeforeRoute,
    departureGuard,
    setNotice,
  });
  const showCompositionOverview = afterSave(onOpenCompositionOverview);
  const selectDocument = id => {
    if (id !== documentNavigation.activeId) {
      saveBeforeDeparture();
      documentNavigation.select(id);
    }
  };
  const compositionId = documentNavigation?.activeId;
  const resolution = publishedResolution;
  const { journey, publicationState } = useSpaceGalleryJourney({
    profileAddress,
    compositionId,
    resolution,
    canvas: canvas,
    workspaceMotion,
    workspaceRef,
  });
  const workspaceDestinations = {
    Studio: afterSave(ownerDestinations?.Studio),
    Curation: afterSave(ownerDestinations?.Curation),
    Profile: afterSave(onOpenProfile),
    Gallery: afterSave(onOpenGallery),
    Writing: afterSave(onOpenWriting),
  };
  const activity = useEditorActivity({
    active: panel === 'activity',
    fixture: reviewActivity,
    profileAddress,
  });
  const panelOccupied = Boolean(
    publicationPresence.present || panel || Object.values(panels.presence).some(({ present }) => present)
  );
  const noticeMessage = spaceController.error || notice?.message;
  const dismissNotice = spaceController.error ? spaceController.clearError : dismissHostNotice;
  useEffect(() => {
    if (!noticeMessage || noticeMessage === restoreWarning) return undefined;
    const timeout = globalThis.setTimeout(dismissNotice, 4_500);
    return () => globalThis.clearTimeout(timeout);
  }, [noticeMessage, dismissNotice, restoreWarning]);
  const previewPresentation = JSON.stringify({ canvas: canvas, profile: publicationProfile });
  const livePreviewPresentation = useRef(previewPresentation);
  livePreviewPresentation.current = previewPresentation;
  const openPreview = trigger => {
    if (publicationOpen) closePublication({ returnFocus: false });
    if (textRecoveries(sharedStore, profileAddress).length) {
      setNotice(TEXT_RECOVERY_MESSAGE);
      return;
    }
    panels.closePanel({ returnFocus: false });
    previewSession.open(
      current =>
        prepareSpacePreview({
          current,
          draft: spaceController.draft,
          store: sharedStore,
          profileAddress,
          canvas: canvas,
          projectionError: spaceProjection.error,
          library,
          publicationProfile,
          activeWork: documentNavigation?.items.find(item => item.id === compositionId) || {
            id: sharedStore.getCompositionId(),
            name: 'Composition',
          },
          publishedDocument,
        }),
      () => livePreviewPresentation.current === previewPresentation,
      trigger
    );
  };
  const openDockPanel = (name, trigger) => {
    if (publicationOpen) closePublication({ returnFocus: false });
    panels.togglePanel(name, trigger);
  };
  const openLibrary = trigger => {
    if (publicationOpen) closePublication({ returnFocus: false });
    panels.closePanel({ returnFocus: false });
    libraryTrigger.current = trigger?.isConnected ? trigger : workspaceRef.current;
    changeTool({ type: 'open', tab: 'Library', focus: true });
  };
  const instrumentsObscured = panelOccupied;
  const revealInstruments = () => {
    if (publicationOpen) closePublication({ returnFocus: false });
    if (instrumentsObscured) panels.closePanel({ returnFocus: false });
  };
  const { addCommands, runCommand } = spaceCommands({
    store: sharedStore,
    draft: spaceController.draft,
    profileAddress,
    workspaceRef,
    setNotice,
    activateArtwork,
    setTextToolsOpen,
    revealInstruments,
    changeTool,
    openLibrary,
    openPreview,
    togglePublication,
    setWorkspaceMenu,
  });
  const previewing = Boolean(preview);
  const canvasSuspended = previewing;
  const committedLabel = useWorkspaceSaveLabel(profileAddress, 'Saved locally');
  const recordStatus = sharedStore.getRecordState().status;
  const commitFailure = useSyncExternalStore(sharedStore.subscribe, sharedStore.getLastCommitFailure);
  const saveState =
    pendingText.length ||
    commitFailure ||
    spaceController.error ||
    layoutPersistence.error ||
    spaceProjection.error ||
    !sharedStore.hasWriteAccess()
      ? 'Changes need attention'
      : layoutPersistence.pending
        ? 'Saving layout'
        : recordStatus === 'valid'
          ? committedLabel
          : 'No saved draft';
  const toolbarHidden = previewing || instrumentsObscured || !creationBarVisible;
  return (
    <>
      <ContextToolbarProvider target={activeModuleId}>
        <SharedDisplayToolsProvider
          metadataDock={toolDocks}
          value={sharedTools}
          onChange={setSharedTools}
          targetId={activeModuleId}
          onTargetChange={selectionState.selectArtwork}
        >
          <SharedTextToolsProvider
            activeModuleId={activeModuleId}
            onActivate={selectionState.focusModule}
            open={textToolsOpen && inspectorVisible}
            onOpenChange={setTextToolsOpen}
          >
            <SpaceViewProvider
              navigatorPosition={navigatorPosition}
              sideDockPreferences={editorPreferences.section('sideDock')}
              key={profileAddress}
              store={sharedStore}
              profileAddress={profileAddress}
              presentation={canvas}
              content={spaceController.draft}
              selectionState={selectionState}
            >
              <SpacePlacement
                hostRef={workspaceRef}
                enabled={spacePreferences.edgeSnap && !previewing}
                editable={!previewing}
                gridEnabled={spacePreferences.shortcutSnap && !previewing}
                gridSpacing={spacePreferences.gridSpacing}
                gap={spacePreferences.moduleGap}
              >
                <main
                  tabIndex={-1}
                  ref={workspaceRef}
                  aria-hidden={previewing || undefined}
                  className="system-workflow"
                  data-editor-menu
                  data-workspace-journey={journey?.direction}
                  data-gallery-entry={journey?.direction === 'editor' || undefined}
                  data-creation-toolbar={!toolbarHidden || undefined}
                  data-canvas-context="composition"
                  data-composition-editor
                  data-layout={layout.mode}
                  onContextMenu={event => {
                    if (event.target === event.currentTarget) {
                      event.preventDefault();
                      setWorkspaceMenu({ x: event.clientX, y: event.clientY });
                    }
                  }}
                  style={{ '--workflow-dock-height': '0px' }}
                  onKeyDown={event => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
                    ) {
                      event.preventDefault();
                      setWorkspaceMenu({ x: 16, y: 16 });
                    }
                  }}
                  data-chrome-noise={spacePreferences.chromeNoise ? 'on' : 'off'}
                  data-lattice-menu-surface

                  data-reduced-motion={layout.reducedMotion || undefined}

                  data-previewing={previewing || undefined}
                  inert={previewing ? '' : undefined}
                >
                  <SpaceViewControls
                    bentoLibrary={library}
                    canvasColor={previewing ? null : spacePreferences.canvasColor}
                    gridSnap={spacePreferences.shortcutSnap}
                    gridSpacing={spacePreferences.gridSpacing}
                    bentoLibraryPreferences={editorPreferences.section('library')}
                    flushBentoLayout={layoutPersistence.flush}
                    renderMenuBar={navigation => (
                      <OwnerEditorMenuBar
                        hostRef={workspaceRef}
                        navigation={navigation}
                        editorPreferences={editorPreferences}
                        artworkLayersOpen={artworkLayersOpen}
                        onToggleLayers={toggleArtworkLayers}
                        creationBarVisible={creationBarVisible}
                        onCreationBarChange={creationBarPreference.update}
                        onSearchCommands={
                          !previewing && !instrumentsObscured ? requestCommandSearch : undefined
                        }
                        preferences={spacePreferences}
                        onPreferencesChange={setSpacePreferences}
                        history={sharedStore.getHistory()}
                        onHistory={performHistory}
                        historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                        navigationRef={spaceNavigationRef}
                        focusOnMount={focusSpace}
                        hidden={previewing}
                        documentNavigation={
                          documentNavigation && { ...documentNavigation, select: selectDocument }
                        }
                        onReturnToWorks={afterSave(onReturnToWorks) || showCompositionOverview}
                        onManageCompositions={showCompositionOverview}
                        returnLabel={returnLabel}
                        workspaceDestinations={workspaceDestinations}
                        onPublish={togglePublication}
                        publicationOpen={publicationOpen}
                        saveState={saveState}
                        publicationState={publicationState}
                        onPreview={openPreview}
                        onLibrary={openLibrary}
                        onOpenPanel={openDockPanel}
                        openPanels={libraryOpen ? [...panels.openPanels, 'library'] : panels.openPanels}
                        busy={publicationPresence.present || previewSession.preparing}
                      />
                    )}
                    hostRef={workspaceRef}
                    frameCanvas
                    showHandTool={false}
                    disabled={previewing}
                    creationToolbarVisible={!toolbarHidden}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                  />
                  <EditorToolbar
                    shapePreference={editorPreferences.section('lastShape')}
                    searchRequest={commandSearchRequest}
                    searchEnabled={!previewing && !instrumentsObscured}
                    onRevealCreationTools={() => {
                      if (!creationBarVisible) creationBarPreference.update(true);
                    }}
                    onOpenSharedTool={section => changeTool({ type: 'open', tab: 'Inspector', section })}
                    hostRef={workspaceRef}
                    artworkLayersOpen={artworkLayersOpen}
                    onToggleArtworkLayers={toggleArtworkLayers}
                    commands={addCommands}
                    onCommand={runCommand}
                    onOpenLibrary={openLibrary}
                    libraryOpen={libraryOpen}
                    preferences={spacePreferences}
                    onPreferencesChange={change =>
                      setSpacePreferences(current => ({ ...current, ...change }))
                    }
                    hidden={toolbarHidden}
                    onHistory={performHistory}
                    history={sharedStore.getHistory()}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                    onNotice={setNotice}
                  />
                  <ImageDropTarget
                    targetRef={imageDropTargetRef}
                    hostRef={workspaceRef}
                    suspended={canvasSuspended}
                    onCreated={activateArtwork}
                    onError={setNotice}
                  />
                  <SharedDisplayToolWindows
                    fallbackFocus={workspaceRef}

                    hidden={Boolean(preview) || instrumentsObscured}
                  />
                  <ContextToolbar hidden={Boolean(preview) || instrumentsObscured} />
                  <SpaceToolDocks
                    controller={toolDocks}
                    returnFocusRefs={{ Library: libraryTrigger }}
                    libraryProps={{
                      preferenceStore: editorPreferences.section('library'),
                      imageDropTargetRef,
                      moduleAssetTargetRef: moduleTargetsRef,
                      workspaceRef,
                      placementScope: profileAddress,
                      categoryCommands: library.categoryCommands,
                      data: { ...libraryData, onOpenCuration: workspaceDestinations.Curation },
                      resolveAssetDimensions,
                    }}
                    colourPreference={editorPreferences.section('colourPickers')}
                    hidden={Boolean(preview) || panelOccupied}

                    navigationRef={spaceNavigationRef}
                    hostRef={workspaceRef}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                  />
                  <SpaceAlignmentGrid
                    spacing={spacePreferences.gridSpacing}
                    color={spacePreferences.gridColor}
                    mode={spacePreferences.gridMode}
                  />
                  <EditorModules
                    reducedMotion={layout.reducedMotion}
                    store={sharedStore}
                    draft={spaceController.draft}
                    profileAddress={profileAddress}
                    modules={modules}
                    restoredWorkspace={restoredWorkspace}
                    preferences={spacePreferences}
                    selectionState={selectionState}
                    library={library}
                    workspaceRef={workspaceRef}
                    spaceNavigationRef={spaceNavigationRef}
                    companionPositions={companionPositions}
                    suspended={canvasSuspended}
                  />
                  <EditorPanelLayer
                    activity={activity}
                    profileAddress={profileAddress}

                    backupControls={
                      <StudioBackupControls
                        store={sharedStore}
                        storage={storage}
                        recoveryPending={pendingText.length > 0}
                        getDraft={() => {
                          if (!canvas)
                            throw Error(
                              spaceProjection.error || 'The current layout is not ready. Try again.'
                            );
                          return { ...sharedStore.getDraft(), canvas: canvas };
                        }}
                        onRestored={warning => {
                          layoutPersistence.discard();
                          onDraftRestored(warning);
                        }}
                      />
                    }
                    spacePreferences={spacePreferences}
                    canvasGuides
                    onSpacePreferencesChange={change =>
                      setSpacePreferences(current => ({ ...current, ...change }))
                    }
                    onClose={() => panels.closePanel()}
                    panels={panels}
                  />
                  <OwnerWorkspaceMotion
                    hostRef={workspaceRef}
                    motionRef={workspaceMotion}
                    journey={journey}
                  />
                  {noticeMessage && (
                    <button
                      aria-label="Dismiss notification"
                      className="system-workflow__notice"
                      type="button"
                      onClick={dismissNotice}
                    >
                      {noticeMessage}
                    </button>
                  )}
                  {workspaceMenu &&
                    createPortal(
                      <SpaceCommandMenu
                        key={`${workspaceMenu.x}:${workspaceMenu.y}`}
                        anchor={workspaceMenu}
                        commands={[
                          { id: 'tools', label: 'TOOLS' },
                          { id: 'add', label: 'ADD' },
                          ...(spaceController.draft.shapes?.length
                            ? [{ id: 'shapes', label: 'SHAPES' }]
                            : []),
                          { id: 'library', label: 'LIBRARY' },
                          { id: 'preview', label: 'PREVIEW' },
                          { id: 'publish', label: 'PUBLISH' },
                        ]}
                        getSubmenuCommands={id =>
                          id === 'tools'
                            ? displayToolCommands()
                            : id === 'add'
                              ? addCommands
                              : id === 'shapes'
                                ? [...(spaceController.draft.shapes || [])]
                                    .reverse()
                                    .map(shape => ({ id: shape.id, label: shape.name }))
                                : addCommands.find(command => command.id === id)?.children || []
                        }
                        label="Studio commands"

                        returnFocus={workspaceRef.current}
                        onClose={() => setWorkspaceMenu(null)}
                        onCommand={runCommand}
                        studioOverlay
                      />,
                      document.body
                    )}
                  {pendingText.length > 0 && (
                    <p className="system-workflow__recovery-notice" role="alert">
                      {TEXT_RECOVERY_MESSAGE}
                    </p>
                  )}
                  <SpaceSaveRecovery
                    layoutPersistence={layoutPersistence}
                    editorPreferences={editorPreferences}
                    spacePreferences={spacePreferenceStore}
                    preparingPreview={previewSession.preparing}
                    onCancelPreview={() => closePreview()}
                  />
                  {publicationPresence.present && (
                    <Suspense fallback={null}>
                      <EditorPublicationRack
                        store={sharedStore}
                        assetRecords={canonicalRecords}
                        getWalletPublicationContext={getWalletPublicationContext}

                        onClose={closePublication}
                        onMotionComplete={publicationPresence.completeTransition}
                        onPublished={(result, context) => {
                          closePublication();
                          onPublicationConfirmed?.(result, context);
                        }}
                        profile={publicationProfile}
                        profileAddress={profileAddress}
                        publishedResolution={publishedResolution}
                        phase={publicationPresence.phase}
                        studioDraft={spaceController.draft}
                        canvas={canvas}
                        onSaveSpace={() => spaceController.saveSpace(canvas)}
                        preparationError={
                          pendingText.length ? TEXT_RECOVERY_MESSAGE : spaceProjection.error
                        }
                      />
                    </Suspense>
                  )}
                </main>
              </SpacePlacement>
            </SpaceViewProvider>
          </SharedTextToolsProvider>
        </SharedDisplayToolsProvider>
      </ContextToolbarProvider>
      {preview && (
        <Suspense fallback={<p role="status">Opening composition preview.</p>}>
          <CompositionPreview entry={preview.entry} snapshot={preview.snapshot} onClose={closePreview} />
        </Suspense>
      )}
    </>
  );
}
