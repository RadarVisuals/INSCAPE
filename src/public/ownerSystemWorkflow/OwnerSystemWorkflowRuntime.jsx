import { browserStorage } from '../../workspace/profileWorkspace.js';
import { useWorkspaceSaveLabel } from '../../workspace/WorkspaceBoundary.jsx';
import './ownerSystemWorkflow.css';
import './displayInstruments.css';
import '../../lattice/rendering/latticeMenuSurface.css';
import useWorkbenchPublicationPanel from './useWorkbenchPublicationPanel.js';
import useWorkbenchPresentation, { useWorkbenchLayoutSession } from './useWorkbenchPresentation.js';
import OwnerWorkbenchSession from './OwnerWorkbenchSession.jsx';
import useWorkbenchModuleRegistry from './useWorkbenchModuleRegistry.js';
import useOwnerWorkbenchLibrary from './useOwnerWorkbenchLibrary.js';
import prepareWorkbenchPreview from './prepareWorkbenchPreview.js';
import workbenchCommands from './workbenchCommands.js';
import OwnerWorkbenchModules from './OwnerWorkbenchModules.jsx';
import { WorkbenchPlacement } from './WorkbenchPlacement.jsx';
import { WorkbenchViewProvider, WorkbenchViewControls } from './WorkbenchView.jsx';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import OwnerEditorMenuBar from './OwnerEditorMenuBar.jsx';
import OwnerWorkspaceMotion from './OwnerWorkspaceMotion.jsx';
import useEditorDeparture from './useEditorDeparture.js';
import WorkbenchToolDocks from './WorkbenchToolDocks.jsx';
import { createPortal } from 'react-dom';
import {
  SharedDisplayToolsProvider,
  SharedDisplayToolWindows,
  displayToolCommands,
} from './SharedDisplayTools.jsx';
import { ContextToolbarProvider, ContextToolbar } from './ContextToolbar.jsx';
import { SharedTextToolsProvider } from '../../text/SharedTextTools.jsx';
import WorkbenchAlignmentGrid from './WorkbenchAlignmentGrid.jsx';
import WorkbenchImageDropTarget from '../../imageModule/WorkbenchImageDropTarget.jsx';
import useDraftUndo from './useDraftUndo.js';
import OwnerSystemWorkflowPanelLayer from './OwnerSystemWorkflowPanelLayer.jsx';
import useOwnerSystemWorkflowActivity from './useOwnerSystemWorkflowActivity.js';
import useWorkbenchController from './useWorkbenchController.js';
import usePublicationProfile from './usePublicationProfile.js';
import useWorkbenchGalleryJourney from './useWorkbenchGalleryJourney.js';
import useWorkbenchSelection from './useWorkbenchSelection.js';
import useWorkbenchPreview from './useWorkbenchPreview.js';
import useTextRecovery from '../../text/useTextRecovery.js';
import { textRecoveries, TEXT_RECOVERY_MESSAGE } from '../../text/textEditRecovery.js';
import useOwnerSystemWorkflowLayout from './useOwnerSystemWorkflowLayout.js';
import useOwnerSystemWorkflowPanels from './useOwnerSystemWorkflowPanels.js';
import WorkbenchBackupControls from '../../systemWorkflow/WorkbenchBackupControls.jsx';
import WorkbenchCommandMenu from './WorkbenchCommandMenu.jsx';
import OwnerWorkbenchToolbar from './OwnerWorkbenchToolbar.jsx';
import WorkbenchSaveRecovery from './WorkbenchSaveRecovery.jsx';

const OwnerSystemWorkflowPublicationRack = lazy(() => import('./OwnerSystemWorkflowPublicationRack.jsx'));
const CompositionPreview = lazy(() => import('../workbenchOverview/CompositionPreview.jsx'));

export default function OwnerSystemWorkflowRuntime(props) {
  return <OwnerWorkbenchSession {...props} component={WorkbenchSession} />;
}

export function WorkbenchSession({
  getWalletPublicationContext,
  onOpenProfile,
  onOpenWriting,
  onOpenGallery,
  onReturnToWorks,
  initialPublicationReview,
  onPublicationReviewOpened,
  ownerDestinations,
  returnLabel = 'Gallery',
  onOpenWorkbenchOverview,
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
  focusWorkbench,
  keeperDockPositions,
  navigatorPosition,
  editorPreferences,
  workbenchPreferenceStore,
  documentNavigation,
  saveBeforeRoute,
  departureGuard,
}) {
  const workbenchController = useWorkbenchController(sharedStore);
  const storage = reviewStorage ?? browserStorage();
  const layoutSession = useWorkbenchLayoutSession({
    profileAddress,
    draft: workbenchController.draft,
    storage,
    workbenchId: sharedStore.getWorkbenchId(),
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
  const selectionState = useWorkbenchSelection(workbenchController.draft, {
    initialTargetId: workbenchController.draft.texts?.some(text => text.id === sharedTools.targetId)
      ? sharedTools.targetId
      : (initialTextTools.targetId ?? sharedTools.targetId),
    readContent: sharedStore.getSnapshot,
  });
  const activeModuleId = selectionState.targetId;
  const activateArtwork = selectionState.selectArtwork;
  const modules = useWorkbenchModuleRegistry();
  const { module: moduleTargetsRef } = modules.targets;
  const savedWorkbenchPreferences = useSyncExternalStore(
    workbenchPreferenceStore.subscribe,
    workbenchPreferenceStore.getSnapshot
  );
  const workbenchPreferences = savedWorkbenchPreferences;
  const setWorkbenchPreferences = workbenchPreferenceStore.update;
  const [notice, setNoticeState] = useState(
    restored
      ? { message: restoreWarning || 'Workbench restored and saved locally. Nothing was published.' }
      : null
  );
  const setNotice = useCallback(message => setNoticeState(message ? { message } : null), []);
  const dismissHostNotice = useCallback(
    () => setNoticeState(current => (current === notice ? null : current)),
    [notice]
  );
  const previewSession = useWorkbenchPreview(sharedStore, setNotice);
  const { preview, close: closePreview } = previewSession;
  const performHistory = useDraftUndo(
    sharedStore,
    Boolean(preview),
    setNotice,
    pendingText.length ? TEXT_RECOVERY_MESSAGE : null
  );
  const workspaceRef = useRef(null);
  const workbenchNavigationRef = useRef(null);
  const libraryTrigger = useRef(null);
  const workbenchImageTargetRef = useRef(null);
  const [workspaceMenu, setWorkspaceMenu] = useState(null);
  const layout = useOwnerSystemWorkflowLayout();
  const panels = useOwnerSystemWorkflowPanels({ blocked: Boolean(preview) });
  const {
    open: publicationOpen,
    presence: publicationPresence,
    close: closePublication,
    toggle: togglePublication,
  } = useWorkbenchPublicationPanel({
    closePanel: panels.closePanel,
    initialPublicationReview,
    onPublicationReviewOpened,
  });
  const panel = panels.activePanel;
  const artworkLayersOpen = layersVisible;
  const toggleArtworkLayers = () => changeTool({ type: artworkLayersOpen ? 'close' : 'open', tab: 'Layers' });
  const library = useOwnerWorkbenchLibrary({
    profileAddress,
    draft: workbenchController.draft,
    libraryOpen,
    reviewAssets,
    reviewCategories,
  });
  const { canonicalRecords, resolveAssetDimensions, libraryData } = library;
  const publicationProfile = usePublicationProfile(profileAddress, reviewProfile);
  const publishedDocument = ['RESOLVED', 'STALE'].includes(publishedResolution?.status)
    ? publishedResolution.document
    : null;
  const { projection: workbenchProjection, persistence: layoutPersistence } = useWorkbenchPresentation({
    profileAddress,
    draft: workbenchController.draft,
    store: sharedStore,
    storage,
    workbenchId: sharedStore.getWorkbenchId(),
    layoutSession,
    modules,
    activeModuleId,
  });
  const workbench = workbenchProjection.value;
  const { saveBeforeDeparture, afterSave } = useEditorDeparture({
    store: sharedStore,
    projection: workbenchProjection,
    flushLayout: layoutPersistence.flush,
    busy: publicationPresence.present || previewSession.preparing || Boolean(preview),
    saveBeforeRoute,
    departureGuard,
    setNotice,
  });
  const showWorkbenchOverview = afterSave(onOpenWorkbenchOverview);
  const selectDocument = id => {
    if (id !== documentNavigation.activeId) {
      saveBeforeDeparture();
      documentNavigation.select(id);
    }
  };
  const compositionId = documentNavigation?.activeId;
  const resolution = publishedResolution;
  const { journey, publicationState } = useWorkbenchGalleryJourney({
    profileAddress,
    compositionId,
    resolution,
    workbench,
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
  const activity = useOwnerSystemWorkflowActivity({
    active: panel === 'activity',
    fixture: reviewActivity,
    profileAddress,
  });
  const panelOccupied = Boolean(
    publicationPresence.present || panel || Object.values(panels.presence).some(({ present }) => present)
  );
  const noticeMessage = workbenchController.error || notice?.message;
  const dismissNotice = workbenchController.error ? workbenchController.clearError : dismissHostNotice;
  useEffect(() => {
    if (!noticeMessage || noticeMessage === restoreWarning) return undefined;
    const timeout = globalThis.setTimeout(dismissNotice, 4_500);
    return () => globalThis.clearTimeout(timeout);
  }, [noticeMessage, dismissNotice, restoreWarning]);
  const previewPresentation = JSON.stringify({ workbench, profile: publicationProfile });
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
        prepareWorkbenchPreview({
          current,
          draft: workbenchController.draft,
          store: sharedStore,
          profileAddress,
          workbench,
          projectionError: workbenchProjection.error,
          library,
          publicationProfile,
          activeWork: documentNavigation?.items.find(item => item.id === compositionId) || {
            id: sharedStore.getWorkbenchId(),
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
  const { addCommands, runCommand } = workbenchCommands({
    store: sharedStore,
    draft: workbenchController.draft,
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
    workbenchController.error ||
    layoutPersistence.error ||
    workbenchProjection.error ||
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
            <WorkbenchViewProvider
              navigatorPosition={navigatorPosition}
              sideDockPreferences={editorPreferences.section('sideDock')}
              key={profileAddress}
              store={sharedStore}
              profileAddress={profileAddress}
              presentation={workbench}
              content={workbenchController.draft}
              selectionState={selectionState}
            >
              <WorkbenchPlacement
                hostRef={workspaceRef}
                enabled={workbenchPreferences.edgeSnap && !previewing}
                editable={!previewing}
                gridEnabled={workbenchPreferences.shortcutSnap && !previewing}
                gridSpacing={workbenchPreferences.gridSpacing}
                gap={workbenchPreferences.moduleGap}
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
                  data-chrome-noise={workbenchPreferences.chromeNoise ? 'on' : 'off'}
                  data-lattice-menu-surface

                  data-reduced-motion={layout.reducedMotion || undefined}

                  data-previewing={previewing || undefined}
                  inert={previewing ? '' : undefined}
                >
                  <WorkbenchViewControls
                    bentoLibrary={library}
                    canvasColor={previewing ? null : workbenchPreferences.canvasColor}
                    gridSnap={workbenchPreferences.shortcutSnap}
                    gridSpacing={workbenchPreferences.gridSpacing}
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
                        preferences={workbenchPreferences}
                        onPreferencesChange={setWorkbenchPreferences}
                        history={sharedStore.getHistory()}
                        onHistory={performHistory}
                        historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                        navigationRef={workbenchNavigationRef}
                        focusOnMount={focusWorkbench}
                        hidden={previewing}
                        documentNavigation={
                          documentNavigation && { ...documentNavigation, select: selectDocument }
                        }
                        onReturnToWorks={afterSave(onReturnToWorks) || showWorkbenchOverview}
                        onManageCompositions={showWorkbenchOverview}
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
                  <OwnerWorkbenchToolbar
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
                    preferences={workbenchPreferences}
                    onPreferencesChange={change =>
                      setWorkbenchPreferences(current => ({ ...current, ...change }))
                    }
                    hidden={toolbarHidden}
                    onHistory={performHistory}
                    history={sharedStore.getHistory()}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                    onNotice={setNotice}
                  />
                  <WorkbenchImageDropTarget
                    targetRef={workbenchImageTargetRef}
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
                  <WorkbenchToolDocks
                    controller={toolDocks}
                    returnFocusRefs={{ Library: libraryTrigger }}
                    libraryProps={{
                      preferenceStore: editorPreferences.section('library'),
                      workbenchImageTargetRef,
                      moduleAssetTargetRef: moduleTargetsRef,
                      workspaceRef,
                      placementScope: profileAddress,
                      categoryCommands: library.categoryCommands,
                      data: { ...libraryData, onOpenCuration: workspaceDestinations.Curation },
                      resolveAssetDimensions,
                    }}
                    colourPreference={editorPreferences.section('colourPickers')}
                    hidden={Boolean(preview) || panelOccupied}

                    navigationRef={workbenchNavigationRef}
                    hostRef={workspaceRef}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                  />
                  <WorkbenchAlignmentGrid
                    spacing={workbenchPreferences.gridSpacing}
                    color={workbenchPreferences.gridColor}
                    mode={workbenchPreferences.gridMode}
                  />
                  <OwnerWorkbenchModules
                    reducedMotion={layout.reducedMotion}
                    store={sharedStore}
                    draft={workbenchController.draft}
                    profileAddress={profileAddress}
                    modules={modules}
                    restoredWorkspace={restoredWorkspace}
                    preferences={workbenchPreferences}
                    selectionState={selectionState}
                    library={library}
                    workspaceRef={workspaceRef}
                    workbenchNavigationRef={workbenchNavigationRef}
                    keeperDockPositions={keeperDockPositions}
                    suspended={canvasSuspended}
                  />
                  <OwnerSystemWorkflowPanelLayer
                    activity={activity}
                    profileAddress={profileAddress}

                    backupControls={
                      <WorkbenchBackupControls
                        store={sharedStore}
                        storage={storage}
                        recoveryPending={pendingText.length > 0}
                        getDraft={() => {
                          if (!workbench)
                            throw Error(
                              workbenchProjection.error || 'The current layout is not ready. Try again.'
                            );
                          return { ...sharedStore.getDraft(), workbench };
                        }}
                        onRestored={warning => {
                          layoutPersistence.discard();
                          onDraftRestored(warning);
                        }}
                      />
                    }
                    workbenchPreferences={workbenchPreferences}
                    canvasGuides
                    onWorkbenchPreferencesChange={change =>
                      setWorkbenchPreferences(current => ({ ...current, ...change }))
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
                      <WorkbenchCommandMenu
                        key={`${workspaceMenu.x}:${workspaceMenu.y}`}
                        anchor={workspaceMenu}
                        commands={[
                          { id: 'tools', label: 'TOOLS' },
                          { id: 'add', label: 'ADD' },
                          ...(workbenchController.draft.shapes?.length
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
                                ? [...(workbenchController.draft.shapes || [])]
                                    .reverse()
                                    .map(shape => ({ id: shape.id, label: shape.name }))
                                : addCommands.find(command => command.id === id)?.children || []
                        }
                        label="Workbench commands"

                        returnFocus={workspaceRef.current}
                        onClose={() => setWorkspaceMenu(null)}
                        onCommand={runCommand}
                        systemWorkflowOverlay
                      />,
                      document.body
                    )}
                  {pendingText.length > 0 && (
                    <p className="system-workflow__recovery-notice" role="alert">
                      {TEXT_RECOVERY_MESSAGE}
                    </p>
                  )}
                  <WorkbenchSaveRecovery
                    layoutPersistence={layoutPersistence}
                    editorPreferences={editorPreferences}
                    workbenchPreferences={workbenchPreferenceStore}
                    preparingPreview={previewSession.preparing}
                    onCancelPreview={() => closePreview()}
                  />
                  {publicationPresence.present && (
                    <Suspense fallback={null}>
                      <OwnerSystemWorkflowPublicationRack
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
                        systemWorkflowDraft={workbenchController.draft}
                        workbench={workbench}
                        onSaveWorkbench={() => workbenchController.saveWorkbench(workbench)}
                        preparationError={
                          pendingText.length ? TEXT_RECOVERY_MESSAGE : workbenchProjection.error
                        }
                      />
                    </Suspense>
                  )}
                </main>
              </WorkbenchPlacement>
            </WorkbenchViewProvider>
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
