import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { WorkbenchView, WorkbenchHostView, WorkbenchActions } from './WorkbenchViewContext.js';
import { WorkbenchCameraProvider, useWorkbenchCameraScale } from './WorkbenchCamera.jsx';
import { WorkbenchAreaProvider } from './WorkbenchAreaContext.jsx';
import { WorkbenchSideDockProvider } from './WorkbenchSideDock.jsx';
import { createWorkbenchMiniatures } from './workbenchMiniatures.js';
import useWorkbenchSelection from './useWorkbenchSelection.js';
import { artworkLayers } from '../../systemWorkflow/domain/artworkLayers.js';
import { EditorCellsProvider } from '../../composition/EditorCellsContext.jsx';
import { editorCellPreviewTransforms } from '../../composition/editorCellGeometry.js';

// Session-only view transforms, never module content or publication geometry.
export function WorkbenchViewProvider(props) {
  return (
    <WorkbenchCameraProvider>
      <WorkbenchAreaProvider store={props.store} groupContent={props.groupContent}>
        {props.selectionState ? (
          <WorkbenchViewStateProvider {...props} />
        ) : (
          <LocalWorkbenchSelection {...props} />
        )}
      </WorkbenchAreaProvider>
    </WorkbenchCameraProvider>
  );
}

// Standalone/Visitor hosts have one local selection owner. Owner Runtime passes
// its existing owner explicitly; it never mounts this local alternative.
function LocalWorkbenchSelection(props) {
  const content = useSyncExternalStore(
    props.store?.subscribe || emptySubscribe,
    props.store?.getSnapshot || (() => props.groupContent)
  );
  const selectionState = useWorkbenchSelection(content, { readContent: props.store?.getSnapshot });
  return <WorkbenchViewStateProvider {...props} content={content} selectionState={selectionState} />;
}

function WorkbenchViewStateProvider({
  children,
  store,
  profileAddress,
  presentation,
  groupContent,
  content,
  selectionState,
  navigatorPosition,
  sideDockPreferences,
}) {
  const localNavigatorPosition = useRef(null);
  const [miniatures] = useState(createWorkbenchMiniatures);
  const utilityWindows = useRef(new Map());
  const [utilitySettings, setUtilitySettings] = useState(() => new Set());
  // Editors need scale for projection, but panning must not render them again.
  const { scale, setScale } = useWorkbenchCameraScale();
  const [transforms, setTransforms] = useState({});
  const paintedTransforms = editorCellPreviewTransforms(
    store?.getCells?.() || [],
    transforms,
    presentation,
    content
  );
  const [presentationTransforms, setPresentationTransforms] = useState({});
  const [hiddenModuleIds, setHiddenModuleIds] = useState([]);
  const {
    selection,
    setSelection,
    selectArtwork,
    focusModule,
    arriveAt,
    selectionMode,
    moduleSelectionBounds,
    editingBlockId,
    enterBlock,
    leaveBlock,
    selectLayers,
    clearSelection,
    captureSelection,
    restoreSelection,
  } = selectionState;
  const [editorHiddenIds, setEditorHiddenIds] = useState([]);
  const layers = useMemo(() => artworkLayers(content), [content]);
  const artworkOpeners = useRef(new Map());
  const registerArtworkOpener = useCallback((id, action) => {
    artworkOpeners.current.set(id, action);
    return () => {
      if (artworkOpeners.current.get(id) === action) artworkOpeners.current.delete(id);
    };
  }, []);
  const openArtwork = useCallback(id => artworkOpeners.current.get(id)?.current?.(), []);
  const [interactionTool, setInteractionTool] = useState('select');
  const [navigationTop, setNavigationTop] = useState(0);
  const [toolViewportBottom, setToolViewportBottom] = useState(null);
  const entries = useRef(new Map());
  const frames = useRef(new Map());
  const resizeTargets = useRef(new Map());
  const toolSources = useRef(new Map()),
    toolRevision = useRef(0),
    toolListeners = useRef(new Set());
  // A color preview updates its tool without forcing canvas geometry reads.
  const toolsChanged = useCallback(() => {
    toolRevision.current += 1;
    toolListeners.current.forEach(listener => listener());
  }, []);
  const subscribeTools = useCallback(listener => {
    toolListeners.current.add(listener);
    return () => toolListeners.current.delete(listener);
  }, []);
  const toolsSnapshot = useCallback(() => toolRevision.current, []);
  const presentationRef = useRef(presentation);
  presentationRef.current = presentation;
  const getPresentation = useCallback(() => presentationRef.current, []);
  const selectedRef = useRef(selection);
  selectedRef.current = selection;
  const getSelection = useCallback(() => selectedRef.current.filter(id => entries.current.has(id)), []);
  // Content that only needs commands must not subscribe to camera geometry.
  const focusModulesRef = useRef(null);
  const groupScene = useRef(null);
  const groupDrop = useRef(null);
  const cancelInteractionRef = useRef(null);
  const inspections = useRef(new Map());
  const registerInspection = useCallback((id, action) => {
    inspections.current.set(id, action);
    return () => {
      if (inspections.current.get(id) === action) inspections.current.delete(id);
    };
  }, []);
  const actions = useMemo(
    () => ({
      getPresentation,
      setSelection,
      selectArtwork,
      getSelection,
      registerInspection,
      registerArtworkOpener,
      openArtwork,
      focusModules: ids => focusModulesRef.current?.(ids) ?? false,
    }),
    [
      getPresentation,
      getSelection,
      setSelection,
      selectArtwork,
      registerInspection,
      registerArtworkOpener,
      openArtwork,
    ]
  );
  const revision = useRef(0),
    listeners = useRef(new Set());
  const resizeObserver = useRef(null);
  // One observer delivers one geometry notification for all resized modules.
  // Individual observers caused a synchronous overlay commit per module on
  // every camera frame, followed by another layout read and bounds update.
  const changed = useCallback(() => {
    revision.current += 1;
    listeners.current.forEach(listener => listener());
  }, []);
  const subscribe = useCallback(listener => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);
  const snapshot = useCallback(() => revision.current, []);
  const register = useCallback(
    (id, node) => {
      const previous = entries.current.get(id);
      if (previous) resizeObserver.current?.unobserve(previous);
      if (node) entries.current.set(id, node);
      else entries.current.delete(id);
      if (node) {
        resizeObserver.current ??= new ResizeObserver(changed);
        resizeObserver.current.observe(node);
      }
      changed();
    },
    [changed]
  );
  useLayoutEffect(
    () => () => {
      resizeObserver.current?.disconnect();
      resizeObserver.current = null;
    },
    []
  );
  const value = useMemo(
    () => ({
      navigationTop,
      setNavigationTop,
      utilitySettings,
      setUtilitySettings,
      miniatures,
      utilityWindows: utilityWindows.current,
      navigatorPosition: navigatorPosition || localNavigatorPosition,
      scale,
      setScale,
      transforms: paintedTransforms,
      setTransforms,
      presentationTransforms,
      setPresentationTransforms,
      hiddenModuleIds,
      setHiddenModuleIds,
      selection,
      setSelection,
      interactionTool,
      setInteractionTool,
      toolViewportBottom,
      setToolViewportBottom,
      focusModulesRef,
      groupScene,
      groupDrop,
      cancelInteractionRef,
      inspections: inspections.current,
      entries: entries.current,
      frames: frames.current,
      resizeTargets: resizeTargets.current,
      toolSources: toolSources.current,
      toolsChanged,
      subscribeTools,
      toolsSnapshot,
      store,
      profileAddress,
      groupContent,
      getPresentation,
      subscribe,
      snapshot,
      register,
      changed,
    }),
    [
      navigationTop,
      scale,
      setScale,
      paintedTransforms,
      presentationTransforms,
      hiddenModuleIds,
      selection,
      setSelection,
      interactionTool,
      toolViewportBottom,
      store,
      profileAddress,
      groupContent,
      getPresentation,
      subscribe,
      snapshot,
      register,
      changed,
      toolsChanged,
      subscribeTools,
      toolsSnapshot,
      miniatures,
      navigatorPosition,
      utilitySettings,
    ]
  );
  const artworkView = useMemo(
    () => ({
      ...value,
      content,
      layers,
      editorHiddenIds,
      setEditorHiddenIds,
      editingBlockId,
      enterBlock,
      leaveBlock,
      selectLayers,
      clearSelection,
      captureSelection,
      restoreSelection,
      openArtwork,
      selectArtwork,
      focusModule,
      arriveAt,
      selectionMode,
      moduleSelectionBounds,
    }),
    [
      value,
      content,
      layers,
      editorHiddenIds,
      editingBlockId,
      enterBlock,
      leaveBlock,
      selectLayers,
      clearSelection,
      captureSelection,
      restoreSelection,
      openArtwork,
      selectArtwork,
      focusModule,
      arriveAt,
      selectionMode,
      moduleSelectionBounds,
    ]
  );
  return (
    <WorkbenchView.Provider value={artworkView}>
      <WorkbenchHostView.Provider value={value}>
        <WorkbenchActions.Provider value={actions}>
          <WorkbenchSideDockProvider preferences={sideDockPreferences}>
            <EditorCellsProvider store={store} selection={selectionState}>
              {children}
            </EditorCellsProvider>
          </WorkbenchSideDockProvider>
        </WorkbenchActions.Provider>
      </WorkbenchHostView.Provider>
    </WorkbenchView.Provider>
  );
}
const emptySubscribe = () => () => {};
