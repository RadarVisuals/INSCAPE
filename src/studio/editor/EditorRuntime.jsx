import { browserStorage } from '../saving/workspace/profileWorkspace.js';
import { onPreviewAsked } from './previewSignal.js';
import { useWorkspaceSaveLabel } from '../saving/workspace/WorkspaceBoundary.jsx';
import './editor.css';
import './displayInstruments.css';
import '../../artwork/focus/focusMenuSurface.css';
import useCanvasLayout, { useSpaceLayoutSession } from './useCanvasLayout.js';
import EditorSession from './EditorSession.jsx';
import StudioSmallScreen, { useSmallScreen } from './StudioSmallScreen.jsx';
import useSpaceModuleRegistry from './useSpaceModuleRegistry.js';
import useEditorLibrary from './useEditorLibrary.js';
import prepareSpacePreview from './prepareSpacePreview.js';
import spaceCommands from './spaceCommands.js';
import EditorModules from './EditorModules.jsx';
import { SpacePlacement } from './SpacePlacement.jsx';
import { SpaceViewProvider, SpaceViewControls } from './SpaceView.jsx';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import OwnerEditorMenuBar from './OwnerEditorMenuBar.jsx';
import StudioEntryReady from './StudioEntryReady.jsx';
import useEditorDeparture from './useEditorDeparture.js';
import SpaceToolDocks from './SpaceToolDocks.jsx';
import { LibraryChoiceProvider } from './LibraryChoice.jsx';
import { createPortal } from 'react-dom';
import {
  SharedDisplayToolsProvider,
  SharedDisplayToolWindows,
} from './SharedDisplayTools.jsx';
import { ContextToolbarProvider } from './ContextToolbar.jsx';
import { SharedTextToolsProvider } from '../text/SharedTextTools.jsx';
import SpaceAlignmentGrid from './SpaceAlignmentGrid.jsx';
import ImageDropTarget from '../image/ImageDropTarget.jsx';
import CanvasStart from './CanvasStart.jsx';
import useDraftUndo from './useDraftUndo.js';
import EditorPanelLayer from './EditorPanelLayer.jsx';
import useEditorActivity from './useEditorActivity.js';
import useSpaceController from './useSpaceController.js';
import usePublicationProfile from './usePublicationProfile.js';
import { spacePublicationState } from './spacePublicationState.js';
import useSpaceSelection from './useSpaceSelection.js';
import useSpacePreview from './useSpacePreview.js';
import useEmptyTextCleanup from '../text/useEmptyTextCleanup.js';
import useTextRecovery from '../text/useTextRecovery.js';
import { textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';
import useEditorLayout from './useEditorLayout.js';
import useEditorPanels from './useEditorPanels.js';
import { askStudio, publishFromEditor, rememberStudioRoom } from '../studioRoom.js';
import StudioBackupControls from '../saving/StudioBackupControls.jsx';
import SpaceCommandMenu from './SpaceCommandMenu.jsx';
import EditorToolbar from './EditorToolbar.jsx';
import SpaceSaveRecovery from './SpaceSaveRecovery.jsx';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { relativeLuminance } from '../../ui/colorContrast.js';
import { canvasColor } from '../composition/scapeColors.js';
import { isProfilePage } from '../composition/profilePage.js';

// A maker's own canvas colour keeps the alignment grid faint, light page or dark.
const pageGridInk = page => {
  if (!page) return null;
  const channels = [1, 3, 5].map(offset => parseInt(page.slice(offset, offset + 2), 16));
  return relativeLuminance(channels) > 0.4 ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.08)';
};

const CompositionPreview = lazy(() => import('../../gallery/CompositionPreview.jsx'));
const StudioVisitorPreview = lazy(() => import('../StudioVisitorPreview.jsx'));

export default function EditorRuntime(props) {
  const small = useSmallScreen();
  return <EditorSession {...props} component={small ? StudioSmallScreen : SpaceSession} />;
}

export function SpaceSession({
  onOpenProfile,
  onOpenWriting,
  onOpenGallery,
  onReturnToWorks,
  ownerDestinations,
  returnLabel = 'Gallery',
  onOpenCompositionOverview,
  onPublishScapes,
  onDisconnect,
  profileAddress,
  publishedResolution,
  newerOnline,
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
  const commandSource = useRef(null);
  const requestCommandSearch = trigger => setCommandSearchRequest({ trigger });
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
  const navigatorPreference = editorPreferences.section('navigator');
  const navigatorOpen =
    useSyncExternalStore(navigatorPreference.subscribe, navigatorPreference.getSnapshot) === true;
  const creationBarPreference = editorPreferences.section('creationBar');
  const creationBarVisible =
    useSyncExternalStore(creationBarPreference.subscribe, creationBarPreference.getSnapshot) ?? true;
  const toolDocks = editorPreferences.tools;
  const layersShown = useSyncExternalStore(toolDocks.subscribe, () => toolDocks.shown('Layers'));
  const libraryShown = useSyncExternalStore(toolDocks.subscribe, () => toolDocks.shown('Library'));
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
  const panel = panels.activePanel;
  const toggleArtworkLayers = () => changeTool({ type: layersShown ? 'close' : 'open', tab: 'Layers', focus: !layersShown });
  const library = useEditorLibrary({
    profileAddress,
    draft: spaceController.draft,
    libraryOpen,
    reviewAssets,
    reviewCategories,
  });
  const { resolveAssetDimensions, libraryData } = library;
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
    busy: previewSession.preparing || Boolean(preview),
    saveBeforeRoute,
    departureGuard,
    setNotice,
  });
  const saveAndShowOverview = afterSave(onOpenCompositionOverview);
  const showCompositionOverview = saveAndShowOverview && (() => {
    rememberStudioRoom('scapes');
    return saveAndShowOverview();
  });
  // The Profile page opened from Start, and goes back there.
  const saveAndReturn = afterSave(onReturnToWorks);
  const returnToWorks = saveAndReturn && (() => {
    if (documentNavigation?.activeId === LANDING_ID) rememberStudioRoom('start');
    return saveAndReturn();
  });
  // The overview reviews it, as it does for every work that goes offline.
  const unpublishPage = returnToWorks && (() => {
    askStudio('unpublish-page');
    return returnToWorks();
  });
  const publishScapes = afterSave(onPublishScapes && (() => {
    publishFromEditor(documentNavigation?.activeId);
    onPublishScapes();
  }));
  const selectDocument = id => {
    if (id !== documentNavigation.activeId) {
      saveBeforeDeparture();
      documentNavigation.select(id);
    }
  };
  const compositionId = documentNavigation?.activeId;
  const resolution = publishedResolution;
  const { published, label: publicationState } = spacePublicationState(resolution, profileAddress, compositionId, newerOnline);
  const workspaceDestinations = {
    Studio: afterSave(ownerDestinations?.Studio),
    Curation: afterSave(ownerDestinations?.Curation),
    Profile: afterSave(onOpenProfile),
    Gallery: afterSave(onOpenGallery),
    Writing: afterSave(onOpenWriting),
  };
  // The shelf of the maker's scapes starts over when another version of the
  // publication arrives.
  const publicationKey = [resolution?.status, resolution?.busy, publishedDocument?.documentId, publishedDocument?.revision].join();
  const dockedLibraryData = { ...libraryData, onOpenCuration: workspaceDestinations.Curation, scapeShelf: { publication: publicationKey } };
  const activity = useEditorActivity({
    active: panel === 'activity',
    fixture: reviewActivity,
    profileAddress,
  });
  const panelOccupied = Boolean(
    panel || Object.values(panels.presence).some(({ present }) => present)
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
            name: 'Scape',
          },
          publishedDocument,
        }),
      () => livePreviewPresentation.current === previewPresentation,
      trigger
    );
  };
  useEffect(() => onPreviewAsked(() => openPreview(workspaceRef.current)));
  const openDockPanel = (name, trigger) => {
    panels.togglePanel(name, trigger);
  };
  const openLibrary = trigger => {
    panels.closePanel({ returnFocus: false });
    libraryTrigger.current = trigger?.isConnected ? trigger : workspaceRef.current;
    changeTool({ type: 'open', tab: 'Library', focus: true });
  };
  const toggleLibrary = trigger => {
    if (libraryShown) changeTool({ type: 'close', tab: 'Library' });
    else openLibrary(trigger);
  };
  const instrumentsObscured = panelOccupied;
  const emptyText = useEmptyTextCleanup({
    store: sharedStore,
    profileAddress,
    targetId: activeModuleId,
    canvas,
    onError: setNotice,
  });
  const { addCommands, runCommand } = spaceCommands({
    store: sharedStore,
    draft: spaceController.draft,
    profileAddress,
    workspaceRef,
    setNotice,
    activateArtwork,
    onTextAdded: emptyText.remember,
    setTextToolsOpen,
    openLibrary,
    openPreview,
    setWorkspaceMenu,
  });
  const previewing = Boolean(preview);
  const canvasSuspended = previewing;
  const committedLabel = useWorkspaceSaveLabel(profileAddress, 'Saved on this computer');
  // Saving is only news once something changed in this session.
  const generation = useSyncExternalStore(sharedStore.subscribe, sharedStore.getGeneration);
  const [openedGeneration] = useState(generation);
  const savedLabel = generation === openedGeneration ? '' : committedLabel;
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
          ? savedLabel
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
              showNavigator={navigatorOpen}
              sideDockPreferences={editorPreferences.section('sideDock')}
              key={profileAddress}
              store={sharedStore}
              profileAddress={profileAddress}
              presentation={canvas}
              content={spaceController.draft}
              selectionState={selectionState}
            >
              <LibraryChoiceProvider docks={toolDocks}>
              <SpacePlacement
                hostRef={workspaceRef}
                enabled={spacePreferences.snap && !previewing}
                editable={!previewing}
                guides={spacePreferences.gridMode !== 'NONE'}
                gap={spacePreferences.moduleGap}
              >
                <main
                  tabIndex={-1}
                  ref={workspaceRef}
                  aria-hidden={previewing || undefined}
                  className="studio"
                  data-editor-menu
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
                  data-menu-surface

                  data-reduced-motion={layout.reducedMotion || undefined}

                  data-previewing={previewing || undefined}
                  inert={previewing ? '' : undefined}
                >
                  <SpaceViewControls
                    snap={spacePreferences.snap}
                    flushBentoLayout={layoutPersistence.flush}
                    onOpenInspector={() => changeTool({ type: 'open', tab: 'Inspector', focus: true })}
                    renderMenuBar={navigation => (
                      <OwnerEditorMenuBar
                        hostRef={workspaceRef}
                        commandSource={commandSource}
                        navigation={navigation}
                        editorPreferences={editorPreferences}
                        artworkLayersOpen={layersShown}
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
                        onReturnToWorks={returnToWorks || showCompositionOverview}
                        onManageCompositions={showCompositionOverview}
                        onPublish={publishScapes}
                        onUnpublishPage={published ? unpublishPage : undefined}
                        onDisconnect={afterSave(onDisconnect)}
                        returnLabel={returnLabel}
                        workspaceDestinations={workspaceDestinations}
                        saveState={saveState}
                        publicationState={publicationState}
                        onPreview={openPreview}
                        onLibrary={toggleLibrary}
                        onOpenPanel={openDockPanel}
                        openPanels={libraryShown ? [...panels.openPanels, 'library'] : panels.openPanels}
                        busy={previewSession.preparing}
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
                    onOpenSharedTool={section => changeTool({ type: 'open', tab: 'Inspector', section, focus: true })}
                    hostRef={workspaceRef}
                    commandSource={commandSource}
                    commands={addCommands}
                    onCommand={runCommand}
                    onToggleLibrary={toggleLibrary}
                    libraryOpen={libraryShown}
                    hidden={toolbarHidden}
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
                  <CanvasStart
                    hidden={canvasSuspended || pendingText.length > 0}
                    onAddWork={openLibrary}
                    onAddText={placement => runCommand('text', placement)}
                  />
                  <SharedDisplayToolWindows
                    fallbackFocus={workspaceRef}

                    hidden={Boolean(preview) || instrumentsObscured}
                  />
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
                      data: dockedLibraryData,
                      resolveAssetDimensions,
                    }}
                    colourPreference={editorPreferences.section('colourPickers')}
                    hidden={Boolean(preview) || panelOccupied}

                    onPlacingWork={emptyText.leave}
                    onWorkPlaced={activateArtwork}
                    navigationRef={spaceNavigationRef}
                    hostRef={workspaceRef}
                    historyBlocked={pendingText.length ? TEXT_RECOVERY_MESSAGE : null}
                  />
                  <SpaceAlignmentGrid
                    color={spacePreferences.gridColor || pageGridInk(!isProfilePage(compositionId) && canvasColor(spaceController.draft))}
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
                    workspaceRef={workspaceRef}
                    spaceNavigationRef={spaceNavigationRef}
                    companionPositions={companionPositions}
                    suspended={canvasSuspended}
                  />
                  <EditorPanelLayer
                    activity={activity}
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
                    profileAddress={profileAddress}
                  />
                  <StudioEntryReady hostRef={workspaceRef} />
                  {noticeMessage && (
                    <button
                      aria-label="Dismiss notification"
                      className="studio__notice"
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
                          ...addCommands,
                          { id: 'library', label: 'Library' },
                          { id: 'preview', label: 'Preview' },
                        ]}
                        label="Studio commands"

                        returnFocus={workspaceRef.current}
                        onClose={() => setWorkspaceMenu(null)}
                        onCommand={runCommand}
                        studioOverlay
                      />,
                      document.body
                    )}
                  {pendingText.length > 0 && (
                    <p className="studio__recovery-notice" role="alert">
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
                </main>
              </SpacePlacement>
              </LibraryChoiceProvider>
            </SpaceViewProvider>
          </SharedTextToolsProvider>
        </SharedDisplayToolsProvider>
      </ContextToolbarProvider>
      {preview && (
        <Suspense fallback={<p role="status">Opening scape preview.</p>}>
          {/* The landing is the Profile page, so it previews as visitors will see that page. So does a folder on it. */}
          {preview.entry.id === LANDING_ID
            ? <StudioVisitorPreview entry={preview.entry} snapshot={preview.snapshot} folderId={preview.folderId} back="Back to editing" onClose={closePreview} />
            : <CompositionPreview entry={preview.entry} snapshot={preview.snapshot} artist={publicationProfile?.name} onClose={closePreview} />}
        </Suspense>
      )}
    </>
  );
}
