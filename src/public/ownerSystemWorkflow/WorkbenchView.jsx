import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { ArrowLeft, Scan, Hand } from 'lucide-react';
import { editArtworkLayers } from '../../systemWorkflow/artworkLayerSession.js';
import { useEditorCells } from '../../composition/EditorCellsContext.jsx';
import { useWorkbenchArea } from './WorkbenchAreaContext.jsx';
import { useWorkbenchView, workbenchModuleTransform } from './WorkbenchViewContext.js';
import { WorkbenchWorkspaceFrame } from './WorkbenchSideDock.jsx';
import useWorkbenchObjectPicker from './useWorkbenchObjectPicker.jsx';
import WorkbenchArea from './WorkbenchArea.jsx';
import { identityWorkbenchTransform, workbenchSelectionBounds } from './workbenchViewScale.js';
import { createWorkbenchGestures } from './workbenchGestures.js';
import { createWorkbenchTransformCommands } from './workbenchTransformCommands.js';
import { attachWorkbenchSelectionInput } from './workbenchSelectionInput.js';
import { useWorkbenchMovementSnap } from './WorkbenchPlacement.jsx';
import useWorkbenchNavigation from './useWorkbenchNavigation.js';
import { projectWorkbenchBounds } from './workbenchSpace.js';
import { workbenchPaintGeometry } from './workbenchPaintGeometry.js';
import './workflowTactile.css';
import './workflowFlat.css';
import './workbenchView.css';

export { WorkbenchViewProvider } from './WorkbenchViewProvider.jsx';
export {
  useWorkbenchView,
  useWorkbenchActions,
  workbenchModuleTransform,
  useWorkbenchViewRegistration,
} from './WorkbenchViewContext.js';

const WorkbenchCanvasControls = lazy(() => import('./WorkbenchCanvasControls.jsx'));
const WorkbenchGroups = lazy(() => import('./WorkbenchGroups.jsx'));
const WorkbenchNavigator = lazy(() => import('./WorkbenchNavigator.jsx'));
const WorkbenchIndex = lazy(() => import('./WorkbenchIndex.jsx'));
const PublishedWorkbenchGroups = lazy(() => import('./PublishedWorkbenchGroups.jsx'));
const CompositionBentoEditor = lazy(() => import('../../composition/CompositionBentoEditor.jsx'));

export function WorkbenchViewControls({
  hostRef,
  bentoLibrary,
  canvasColor,
  gridSnap,
  gridSpacing,
  bentoLibraryPreferences,
  flushBentoLayout,
  renderMenuBar,
  disabled = false,
  exiting = false,
  creationToolbarVisible = true,
  historyBlocked = null,
  showHandTool = true,
  entryTarget = null,
  frameCanvas = false,
}) {
  const { editingBounds: areaBounds, area, showOutside, setShowOutside } = useWorkbenchArea();
  const view = useWorkbenchView();
  const clusterDrag = useRef(null);
  const cells = useEditorCells(),
    latestCells = useRef(cells);
  latestCells.current = cells;
  const snapMovement = useWorkbenchMovementSnap();
  const { scale, transforms, selection = [], entries } = view;
  const revision = useSyncExternalStore(view.subscribe, view.snapshot);
  const latest = useRef(view);
  latest.current = view;
  const groupDrop = view.groupDrop;
  const cellDropNode = useRef(null);
  const groupScene = view.groupScene;
  const [moveError, setMoveError] = useState('');
  const [groupsOpen, setGroupsOpen] = useState(false);
  const canManageGroups = Boolean(view.store);
  // Owner group tools already render named and artwork stacks and own the
  // shared scene. The publication renderer is only the Visitor's scene owner.
  const stackContent = !view.store && view.groupContent?.workbenchGroups?.length ? view.groupContent : null;
  const groupsReturnFocus = useRef(null);
  const controlsRef = useRef(null),
    inspectionTarget = useRef(null);
  const [marquee, setMarquee] = useState(null),
    [bounds, setBounds] = useState(null);
  const selected = selection.filter(
    id =>
      entries.has(id) &&
      !entries
        .get(id)
        .matches('[data-workbench-group-hidden], [data-workbench-canvas-hidden], [data-editor-hidden]')
  );
  // The camera rail gets its own projection. Native tools and geometry keep
  // the same IDs; their selected input is not filtered.
  const focusSelected = view.selectionMode === 'activation' ? [] : selected;
  const currentSnap = useRef(snapMovement);
  currentSnap.current = snapMovement;
  const [gestures] = useState(() =>
    createWorkbenchGestures({
      getHost: () => hostRef.current,
      restoreTransforms: values => latest.current.setTransforms(values),
      replaceSelection: ids => latest.current.setSelection(ids),
      restoreSelection: state => latest.current.restoreSelection(state),
      previewMarquee: setMarquee,
      finishSnap: () => currentSnap.current.finish(),
      cancelDrop: () => {
        cellDropNode.current?.removeAttribute('data-cell-drop');
        cellDropNode.current = null;
        groupDrop.current?.cancel();
      },
    })
  );
  const cancelGesture = gestures.cancel,
    isEditing = gestures.isActive;
  const releaseAbandonedGesture = gestures.releaseAbandoned;
  useEffect(
    () =>
      view.store?.guardWorkbenchTransition?.(() =>
        gestures.isActive() ? 'Finish or cancel the canvas gesture before switching Workbenches.' : null
      ),
    [view.store, gestures]
  );
  const captureContext = useCallback(
    () => ({
      selection: latest.current.captureSelection(),
      group: groupScene.current?.capture(),
      focusId: document.activeElement?.closest('[data-workbench-view-id]')?.dataset.workbenchViewId,
    }),
    [groupScene]
  );
  const restoreContext = useCallback(
    context => {
      groupScene.current?.restore(context?.group);
      const current = latest.current;
      const selection = context?.selection;
      const ids = (selection?.ids || []).filter(id => current.entries.has(id));
      current.restoreSelection(selection ? { ...selection, ids } : null);
      const focusId = ids[0] || context?.focusId;
      inspectionTarget.current = ids.length <= 1 ? focusId || null : null;
      const node = current.entries.get(focusId);
      const target = node?.matches('[data-workbench-selectable]')
        ? node
        : node?.querySelector('[data-workbench-selectable]');
      (target || hostRef.current)?.focus({ preventScroll: true });
    },
    [hostRef, groupScene]
  );
  const navigation = useWorkbenchNavigation({
    hostRef,
    controlsRef,
    disabled,
    creationToolbarVisible,
    homeBounds: area,
    frameOnEntry: frameCanvas,
    interactionTool: view.interactionTool,
    setInteractionTool: view.setInteractionTool,
    onControlsTopChange: view.setToolViewportBottom,
    isEditing,
    cancelEditing: cancelGesture,
    releaseAbandonedGesture,
    captureContext,
    restoreContext,
    returnTargets: context => groupScene.current?.returnTargets(context?.group),
    resetPresentation: () => groupScene.current?.restore(null),
    entries,
  });
  useImperativeHandle(view.cancelInteractionRef, () => navigation.cancelInteraction, [
    navigation.cancelInteraction,
  ]);
  const { locked, focusDestination } = navigation;
  const objectPicker = useWorkbenchObjectPicker({
    hostRef,
    view,
    disabled,
    locked,
    historyBlocked,
    isBusy: () => gestures.isActive() || navigation.isPanning(),
  });
  const focusModules = useCallback(
    (moduleIds, toggle = false) => {
      const ids = [...new Set(moduleIds)].filter(id => {
        const node = latest.current.entries.get(id);
        return node && !node.hasAttribute('data-workbench-group-hidden');
      });
      const nodes = ids.map(id => latest.current.entries.get(id));
      if (!ids.length) return false;
      if (
        latest.current.store &&
        !showOutside &&
        ids.some(id => {
          const frame = latest.current.frames.get(id)?.current;
          return (
            frame &&
            (frame.left < area.left ||
              frame.top < area.top ||
              frame.left + frame.width > area.left + area.width ||
              frame.top + frame.height > area.top + area.height)
          );
        })
      )
        setShowOutside(true);
      const accepted = focusDestination({
        key: JSON.stringify([...ids].sort()),
        toggle,
        getBounds: () => {
          const current = latest.current;
          if (ids.some((id, index) => current.entries.get(id) !== nodes[index] || !nodes[index].isConnected))
            return null;
          const rectangles = ids.map(id => {
            const transform =
              current.presentationTransforms[id] || current.transforms[id] || identityWorkbenchTransform;
            const frame = transform.frame || current.frames.get(id)?.current;
            return (
              frame && {
                left: frame.left * transform.scale + transform.x,
                top: frame.top * transform.scale + transform.y,
                width: frame.width * transform.scale,
                height: frame.height * transform.scale,
              }
            );
          });
          return rectangles.every(Boolean) ? workbenchSelectionBounds(rectangles) : null;
        },
        onArrive: () => {
          // Release selection while retaining the single module tool target.
          latest.current.arriveAt(ids.length === 1 ? ids[0] : null);
        },
      });
      if (accepted) inspectionTarget.current = ids.length === 1 ? ids[0] : null;
      return accepted;
    },
    [focusDestination, area.left, area.top, area.width, area.height, showOutside, setShowOutside]
  );
  const focusSelection = () =>
    latest.current.selectionMode !== 'activation' && focusModules(latest.current.selection);
  useLayoutEffect(() => {
    // Modules request navigation through stable actions; the mounted camera owns it.
    view.focusModulesRef.current = focusModules;
    return () => {
      if (view.focusModulesRef.current === focusModules) view.focusModulesRef.current = null;
    };
  }, [view.focusModulesRef, focusModules]);
  useEffect(() => () => cancelGesture(false), [cancelGesture]);
  useLayoutEffect(() => {
    if (disabled || locked) cancelGesture();
  }, [disabled, locked, cancelGesture]);
  useLayoutEffect(() => {
    if (navigation.moving) return;
    // Registration can change between render and this layout effect (including
    // module replacement); stale selections must not dereference removed nodes.
    const next = workbenchSelectionBounds(
      selection
        .filter(id => !view.editorHiddenIds?.includes(id))
        .flatMap(id => {
          const node = entries.get(id);
          return node?.isConnected &&
            !node.matches(
              '[data-workbench-group-hidden], [data-workbench-canvas-hidden], [data-editor-hidden]'
            )
            ? [node.getBoundingClientRect()]
            : [];
        })
    );
    setBounds(current => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  }, [
    scale,
    transforms,
    selection,
    entries,
    view.editorHiddenIds,
    revision,
    navigation.offset,
    navigation.moving,
  ]);
  // During camera travel the authored rectangles are stable and already known.
  // Project them directly instead of forcing layout and a second React commit.
  const travellingBounds =
    navigation.moving &&
    workbenchSelectionBounds(
      selected.flatMap(id => {
        const transform = workbenchModuleTransform(view, id);
        const frame = transform.frame || view.frames.get(id)?.current;
        if (!frame) return [];
        const density = globalThis.devicePixelRatio || 1;
        const rectangle = workbenchPaintGeometry(
          {
            left: frame.left * transform.scale + transform.x + navigation.offset.x,
            top: frame.top * transform.scale + transform.y + navigation.offset.y,
            width: frame.width * transform.scale,
            height: frame.height * transform.scale,
          },
          density
        );
        return [Object.fromEntries(Object.entries(rectangle).map(([key, value]) => [key, value / density]))];
      })
    );
  const currentAreaBounds = useRef(areaBounds);
  currentAreaBounds.current = areaBounds;
  const workspaceBounds = () => {
    const camera = navigation.getCamera();
    return projectWorkbenchBounds(camera.scale, camera.offset, currentAreaBounds.current);
  };
  const { beginDuplicate, beginMove, moveByKey, beginResize, resizeByKey } = createWorkbenchTransformCommands(
    {
      readView: () => latest.current,
      readCells: () => latestCells.current,
      getHost: () => hostRef.current,
      gestures,
      navigation,
      snap: snapMovement,
      workspaceBounds,
      areaBounds: () => currentAreaBounds.current,
      canvasArea: () => area,
      selectionBounds: () => bounds,
      selectedIds: () => selected,
      dropTarget: cellDropNode,
      reportError: setMoveError,
      previewMarquee: setMarquee,
    }
  );
  const interactionActions = useRef(null);
  interactionActions.current = {
    navigation,
    moveByKey: (event, ids, step) => moveByKey(event, latest.current, ids, step),
    beginDuplicate,
    beginMove,
    pick: objectPicker.pick,
  };
  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;
    return attachWorkbenchSelectionInput({
      host,
      readView: () => latest.current,
      readCells: () => latestCells.current,
      readCommands: () => interactionActions.current,
      gestures,
      locked,
      focusModules,
      inspectionTarget,
      clusterDrag,
    });
  }, [hostRef, disabled, locked, gestures, focusModules]);
  const positionArtwork =
    view.store && !disabled && !locked && !historyBlocked
      ? (group, position) => {
          try {
            editArtworkLayers(view.store, view.profileAddress, {
              type: 'stack',
              id: group.id,
              position,
              from: group.position,
            });
            setMoveError('');
          } catch (error) {
            setMoveError(error.message);
          }
        }
      : undefined;
  const navigationTools = (
    <>
      {canManageGroups && (
        <Suspense fallback={null}>
          <WorkbenchGroups
            positionArtwork={positionArtwork}
            view={view}
            open={groupsOpen}
            onOpenChange={setGroupsOpen}
            returnFocus={groupsReturnFocus}
            showTrigger={!renderMenuBar}
            hostRef={hostRef}
            locked={locked}
            dropRef={groupDrop}
            historyBlocked={historyBlocked}
            navigation={navigation}
            sceneRef={groupScene}
            disabled={disabled}
          />
        </Suspense>
      )}
      {stackContent && (
        <Suspense fallback={null}>
          <PublishedWorkbenchGroups
            positionArtwork={positionArtwork}
            view={view}
            content={stackContent}
            hostRef={hostRef}
            navigation={navigation}
            sceneRef={groupScene}
            disabled={disabled}
            locked={locked}
          />
        </Suspense>
      )}
      {(view.store?.getSnapshot().workbenchIndex || view.groupContent?.workbenchIndex) && (
        <Suspense fallback={null}>
          <WorkbenchIndex
            showTrigger={!renderMenuBar}
            hostRef={hostRef}
            navigation={navigation}
            sceneRef={groupScene}
            entryTarget={entryTarget}
          />
        </Suspense>
      )}
    </>
  );
  return (
    <>
      {renderMenuBar?.({
        ...navigation,
        focusSelection,
        canFocusSelection: focusSelected.length > 0,
        openGroups: canManageGroups
          ? () => {
              groupsReturnFocus.current = document.activeElement;
              setGroupsOpen(true);
            }
          : undefined,
      })}
      {cells && (
        <Suspense fallback={null}>
          <CompositionBentoEditor
            gridSnap={gridSnap}
            gridSpacing={gridSpacing}
            clusterDrag={clusterDrag}
            hostRef={hostRef}
            disabled={disabled || Boolean(historyBlocked)}
            navigation={navigation}
            flushLayout={flushBentoLayout}
            library={bentoLibrary}
            libraryPreferences={bentoLibraryPreferences}
          />
        </Suspense>
      )}
      {(!disabled || exiting) && (
        <>
          <WorkbenchArea hostRef={hostRef} canvasColor={canvasColor} />
          {renderMenuBar && <WorkbenchWorkspaceFrame />}
          {objectPicker.element}
          {moveError && (
            <p className="workbench-move-error" role="alert" onClick={() => setMoveError('')}>
              {moveError}
            </p>
          )}
          {marquee && <div className="workbench-marquee" style={marquee} />}
          {!locked &&
            view.interactionTool === 'select' &&
            bounds &&
            selected.length > 0 &&
            !cells?.cells.some(cell => selected.includes(cell.id)) &&
            !view.moduleSelectionBounds && (
              <div
                className="workbench-selection"
                style={travellingBounds || bounds}
                role="group"
                tabIndex={0}
                aria-label={`${selected.length} selected Workbench modules`}
                aria-description={
                  cells
                    ? 'Drag to move. Ctrl-drag to duplicate the selection. Escape cancels the drag.'
                    : 'Drag to move the selection. Arrow keys move it; Shift moves further. Escape clears selection.'
                }
                onDoubleClick={event => {
                  const group = view.layers.find(layer =>
                    layer.children?.every(id => selection.includes(id))
                  );
                  if (!group) return;
                  event.preventDefault();
                  event.stopPropagation();
                  view.enterBlock(group.id);
                }}
                onPointerDown={event => {
                  if (event.target === event.currentTarget) beginMove(event);
                }}
                onKeyDown={event => {
                  if (
                    event.target !== event.currentTarget ||
                    gestures.isActive() ||
                    !['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  const step =
                    (event.altKey ? 1 : snapMovement.step(selected.map(id => entries.get(id)))) *
                    (event.shiftKey ? 10 : 1);
                  moveByKey(event, latest.current, selected, step);
                }}
              >
                {['nw', 'ne', 'sw', 'se'].map(corner => (
                  <button
                    key={corner}
                    className={`workbench-selection__handle is-${corner}`}
                    type="button"
                    aria-label={`Scale selected modules from ${corner}`}
                    onPointerDown={event => beginResize(event, corner)}
                    onKeyDown={event => resizeByKey(event, corner)}
                  />
                ))}
              </div>
            )}
          <Suspense fallback={null}>
            <WorkbenchNavigator hostRef={hostRef} navigation={navigation} />
          </Suspense>
          {renderMenuBar ? (
            navigationTools
          ) : (
            <div
              ref={controlsRef}
              className="workbench-view-controls"
              data-workflow-material="tactile"
              data-workflow-finish="flat"
              style={{
                '--view-controls-top':
                  view.toolViewportBottom == null ? undefined : `${view.toolViewportBottom}px`,
              }}
              role="group"
              aria-label="Workbench zoom"
            >
              {showHandTool && (
                <button
                  className="workflow-tactile-control workbench-view-controls__hand"
                  type="button"
                  disabled={locked}
                  aria-pressed={navigation.hand}
                  aria-label="Hand tool"
                  title="Drag to explore with momentum. Double-click Image artwork to focus its module; module positions stay fixed."
                  onClick={navigation.toggleHand}
                >
                  <Hand />
                </button>
              )}
              <button
                className="workflow-tactile-control"
                type="button"
                disabled={locked || !navigation.canGoBack}
                aria-label="Back to previous Workbench view"
                title="Return to the view before focusing (F, or Escape after clearing selection)"
                onClick={navigation.goBack}
              >
                <ArrowLeft />
              </button>
              <button
                className="workflow-tactile-control"
                type="button"
                disabled={locked || !focusSelected.length}
                aria-label="Focus selected Workbench modules"
                aria-keyshortcuts="F"
                title="Center the selected modules (F); press F again to return"
                onClick={focusSelection}
              >
                <Scan />
              </button>
              {focusSelected.length > 0 && (
                <span className="workbench-view-controls__selection-count">
                  {focusSelected.length} selected
                </span>
              )}
              {view.store && !renderMenuBar && (
                <Suspense fallback={null}>
                  <WorkbenchCanvasControls
                    hostRef={hostRef}
                    navigation={navigation}
                    historyBlocked={historyBlocked}
                  />
                </Suspense>
              )}
              {navigationTools}
            </div>
          )}
        </>
      )}
    </>
  );
}
