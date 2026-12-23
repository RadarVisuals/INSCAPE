import { Fragment, useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import SpaceToolPanel from './SpaceToolPanel.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { NavigatorHome, NavigatorMap, NavigatorZoom } from './NavigatorContent.jsx';
import SpaceMiniature from '../../artwork/SpaceMiniature.jsx';
import { ArtworkPaused } from '../../artwork/ArtworkPaused.js';
import CellMiniature from '../composition/CellMiniature.jsx';
import CompositionPresentation from '../composition/CompositionPresentation.jsx';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { editorCellClip } from '../composition/editorCellGeometry.js';
import { memberShows } from '../composition/cellSlides.js';
import { navigatorBounds, navigatorCentre, navigatorFrame, navigatorViewport } from './spaceNavigatorGeometry.js';
import useSpaceUtilityWindow from './useSpaceUtilityWindow.js';

export default function SpaceNavigator({ hostRef, navigation }) {
  const view = useSpaceView(), { area, showOutside } = useCanvasArea();
  const camera = useSpaceCamera();
  const { getCamera, subscribeCameraPaint } = camera;
  const revision = useSyncExternalStore(view.subscribe, view.snapshot);
  const mediaRevision = useSyncExternalStore(view.miniatures.subscribe, view.miniatures.snapshot);
  const scene = useRef(null), map = useRef(null), zoom = useRef(null), root = useRef(null), mapping = useRef(null), dragging = useRef(false);
  const current = useRef(null), resizeObserver = useRef(null), chromeNodes = useRef(new Set());
  const utility = useSpaceUtilityWindow(view.content?.companions?.length ? 1 : 0, view.navigatorPosition.current,
    position => { view.navigatorPosition.current = position; });
  const context = useEditorCells(), cells = context?.cells, slidePositions = context?.slidePositions, composition = context?.store.getComposition();
  const { items } = useMemo(() => {
    const cellsById = new Map((cells || []).map(cell => [cell.id, cell]));
    const owners = new Map((cells || []).flatMap(cell => cell.members.map(id => [id, cell])));
    const order = layerIds(view.layers || []), hidden = new Set(view.editorHiddenIds);
    const place = id => {
      const transform = view.presentationTransforms?.[id] || view.transforms[id] || { scale: 1, x: 0, y: 0 };
      const base = transform.frame || view.frames.get(id)?.current;
      return base && { scale: transform.scale, frame: { left: base.left * transform.scale + transform.x, top: base.top * transform.scale + transform.y,
        width: base.width * transform.scale, height: base.height * transform.scale } };
    };
    return { revision, mediaRevision, items: [...view.frames.keys()].flatMap(id => {
      const owner = owners.get(id);
      if (owner && !memberShows(owner, id, slidePositions)) return [];
      const node = view.entries.get(id);
      if (!node?.closest('.space-canvas-content') || node.hasAttribute('data-canvas-group-hidden') || hidden.has(id)) return [];
      const placed = place(id);
      if (!placed) return [];
      const parent = owner && owner.clipContent !== false && place(owner.id)?.frame;
      return [{ id, ...placed, cell: cellsById.get(id), clip: parent ? editorCellClip(parent, placed.frame, owner.radius) : undefined, source: view.miniatures.sources.get(id)?.current, name: node.getAttribute('aria-label'), order: order.indexOf(id) }];
    }).sort((a, b) => a.order - b.order) };
  }, [revision, mediaRevision, cells, slidePositions, view.layers, view.editorHiddenIds, view.transforms, view.presentationTransforms, view.frames, view.entries, view.miniatures]);
  current.current = { navigation, area, showOutside, items };
  // Content still updates the miniatures, but only geometry can change the map
  // projection. Compare coordinates rather than freshly allocated item objects.
  const extent = JSON.stringify([area.left, area.top, area.width, area.height, showOutside,
    showOutside ? items.map(item => item.frame) : null]);
  const paint = useCallback(camera => {
    const { navigation, area, showOutside, items } = current.current;
    const viewport = navigation.navigationViewport(), element = map.current?.node();
    if (!viewport || !element?.clientWidth || !element.clientHeight) return;
    const visible = navigatorViewport(camera, viewport);
    if (!dragging.current || !mapping.current) mapping.current = navigatorBounds([area, visible, ...(showOutside ? items.map(item => item.frame) : [])], { width: element.clientWidth, height: element.clientHeight });
    const bounds = mapping.current;
    if (!bounds) return;
    if (scene.current) scene.current.style.transform = `scale(${bounds.scale}) translate(${-bounds.left}px, ${-bounds.top}px)`;
    map.current.paint(navigatorFrame(visible, bounds)); zoom.current?.paint(camera.scale * 100);
  }, []);
  useLayoutEffect(() => {
    const refresh = () => { map.current?.cancel(); paint(getCamera()); };
    const unsubscribe = subscribeCameraPaint(paint), observer = new ResizeObserver(refresh);
    resizeObserver.current = observer;
    // The header and docks change the host's viewport insets without resizing the host.
    const insets = new MutationObserver(refresh);
    if (map.current?.node()) observer.observe(map.current.node());
    if (hostRef.current) {
      observer.observe(hostRef.current);
      insets.observe(hostRef.current, { attributes: true, attributeFilter: ['style'] });
    }
    return () => {
      resizeObserver.current = null; chromeNodes.current.clear();
      insets.disconnect(); observer.disconnect(); unsubscribe();
    };
  }, [paint, getCamera, subscribeCameraPaint, hostRef]);
  // Rails can wrap or mount independently of a host resize. Refresh their
  // observed nodes after rendering without measuring layout on each text save.
  useLayoutEffect(() => {
    const nodes = new Set(hostRef.current?.querySelectorAll('.space-view-controls, [data-space-toolbar]'));
    for (const node of chromeNodes.current) if (!nodes.has(node)) resizeObserver.current?.unobserve(node);
    for (const node of nodes) if (!chromeNodes.current.has(node)) resizeObserver.current?.observe(node);
    chromeNodes.current = nodes;
  });
  useLayoutEffect(() => { paint(getCamera()); }, [paint, getCamera, camera.scale, camera.offset.x, camera.offset.y, extent]);
  useLayoutEffect(() => {
    const node = root.current?.closest('.space-navigator');
    if (node) view.utilityWindows.set('navigator', node);
    return () => view.utilityWindows.delete('navigator');
  }, [view.utilityWindows]);
  useLayoutEffect(() => view.store?.guardSpaceTransition?.(() => dragging.current ? 'Finish or cancel Navigator movement before switching scapes.' : null), [view.store]);
  const begin = () => {
    paint(camera.getCamera());
    if (!mapping.current || !navigation.beginNavigator()) return false;
    dragging.current = true; return true;
  };
  const end = cancelled => { navigation.endNavigator(cancelled); dragging.current = false; paint(camera.getCamera()); };
  const readView = () => navigatorFrame(navigatorViewport(camera.getCamera(), navigation.navigationViewport()), mapping.current).view;
  return createPortal(<div data-space-navigator data-space-selection-tools data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette={view.store ? 'editor' : undefined}>
    <SpaceToolPanel label="Navigator" title="Navigator"
      dockId={view.store ? 'Navigator' : 'Visitor navigator'} moveLabel="Move Navigator window" titleContent={<strong>Navigator</strong>} chrome="flat" className="space-navigator space-utility-panel space-editor-panel"
      minimumWidth={160} minimumHeight={120} zIndex={85}
      frame={utility.frame} onFrameChange={utility.commit}
      headerActions={<NavigatorHome disabled={navigation.locked} onClick={navigation.navigatorHome} />}>
      <div ref={root}>
        <NavigatorMap ref={map} disabled={navigation.locked} view={{ x: 50, y: 50 }} frameSize={{ width: 45, height: 45 }} readView={readView}
          onBegin={begin} onEnd={end} onViewChange={point => { if (mapping.current) navigation.moveNavigator(navigatorCentre(point, mapping.current)); }}>
          <div ref={scene} className="navigator-scene">
            <div className="navigator-canvas" style={area} />
            <div style={showOutside ? undefined : { position: 'absolute', left: area.left, top: area.top, width: area.width, height: area.height, overflow: 'hidden' }}>
              <div style={showOutside ? undefined : { position: 'absolute', left: -area.left, top: -area.top }}>
                <ArtworkPaused.Provider value><CompositionPresentation snapshot={context?.scapeSnapshot}>
                  {items.map(({ cell, ...item }) => <Fragment key={item.id}><SpaceMiniature item={item} />
                    {cell && <CellMiniature composition={composition} cell={cell} frame={item.frame} profileAddress={view.profileAddress}
                      scapeColor={context.paintedTileColor?.id === cell.id ? context.paintedTileColor.color : undefined}
                      slidePositions={slidePositions} stripPicks={context.stripPicks} />}</Fragment>)}
                </CompositionPresentation></ArtworkPaused.Provider>
              </div>
            </div>
          </div>
        </NavigatorMap>
        <NavigatorZoom ref={zoom} disabled={navigation.locked} zoom={camera.getCamera().scale * 100} onChange={navigation.navigatorZoom} />
      </div>
    </SpaceToolPanel>
  </div>, hostRef.current || document.body);
}
