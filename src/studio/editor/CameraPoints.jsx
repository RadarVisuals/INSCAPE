import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, List, Minimize2, X } from 'lucide-react';
import CameraPointsRows from './CameraPointsRows.jsx';
import { SpaceWindow } from './DisplayInstrumentWindow.jsx';
import SpaceToolPanel from './SpaceToolPanel.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import { editCameraPoints } from '../saving/cameraPointsSession.js';
import { emptyCameraPoints, resolveCameraPoint, cameraPointAnchor } from '../saving/domain/cameraPoints.js';
import { readCameraPointsPanel, subscribeCameraPointsPanel, updateCameraPointsPanel } from './cameraPointsPanel.js';
import { canvasGroupWindowIds } from '../saving/domain/canvasGroups.js';
import { cameraPointCamera } from './spaceNavigation.js';
import './cameraPoints.css';

const empty = Object.freeze({});
const noSubscribe = () => () => {};

export default function CameraPoints({ hostRef, navigation, sceneRef, entryTarget, showTrigger = true }) {
  const view = useSpaceView(), owner = Boolean(view.store);
  const { setSelection } = view;
  const content = useSyncExternalStore(view.store?.subscribe || noSubscribe,
    view.store?.getSnapshot || (() => view.groupContent || empty));
  const storedIndex = content.cameraPoints;
  // The owner can open an empty panel; visitors only see published points.
  const index = storedIndex || (owner ? emptyCameraPoints() : null);
  const panelState = useSyncExternalStore(subscribeCameraPointsPanel, () => readCameraPointsPanel(view.profileAddress));
  const [visitorOpen, setVisitorOpen] = useState(true);
  const [visitorPosition, setVisitorPosition] = useState(null);
  const [compact, setCompact] = useState(false), [error, setError] = useState('');
  const [preferredId, setPreferredId] = useState(null), [activeId, setActiveId] = useState(null);
  const open = owner ? panelState.open : visitorOpen;
  const panelRoot = useRef(null);
  const returnToModeButton = useRef(false);
  const modeButton = useCallback(button => {
    if (button && returnToModeButton.current) {
      returnToModeButton.current = false;
      button.focus({ preventScroll: true });
    }
  }, []);
  const frame = useMemo(() => {
    if (!index) return null;
    const full = visitorPosition && !owner ? { ...panelState.frame, ...visitorPosition } : panelState.frame;
    if (!compact || !index.points.length) return full;
    return { ...full, width: Math.min(480, 90 + index.points.length * 32), height: 40 };
  }, [index, panelState.frame, compact, visitorPosition, owner]);
  const started = useRef(false), current = useRef(null);
  current.current = { content, index, navigation, preferredId };
  const getFrame = useCallback(id => view.frames.get(id)?.current, [view.frames]);
  const refreshActive = useCallback(() => {
    const { content, index, navigation, preferredId } = current.current;
    let match = null;
    if (!navigation.moving && index?.points.length) {
      const camera = navigation.getCamera(), viewport = navigation.navigationViewport();
      for (const item of index.points) {
        const bounds = resolveCameraPoint(item, content, getFrame);
        const target = cameraPointCamera(bounds, viewport, .25, 0);
        if (!target || Math.abs(target.scale - camera.scale) > 1e-7
          || Math.abs(target.offset.x - camera.offset.x) > .5 || Math.abs(target.offset.y - camera.offset.y) > .5) continue;
        // Two names can frame the same spot. Keep the one the user just chose.
        if (item.id === preferredId) { match = item.id; break; }
        match ??= item.id;
      }
    }
    setActiveId(match);
  }, [getFrame]);
  useLayoutEffect(() => {
    if (open) refreshActive();
  }, [open, navigation, content, preferredId, refreshActive, view.toolViewportBottom]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!open || !host) return;
    const size = new ResizeObserver(refreshActive), docks = new MutationObserver(refreshActive);
    size.observe(host);
    docks.observe(host, { attributes: true, attributeFilter: ['style'] });
    return () => { size.disconnect(); docks.disconnect(); };
  }, [hostRef, open, refreshActive]);
  const save = (next, label) => {
    try { editCameraPoints(view.store, view.profileAddress, storedIndex, next, label); setError(''); return true; }
    catch (failure) { setError(failure.message); return false; }
  };
  const visit = useCallback(id => {
    const { navigation } = current.current;
    return navigation.focusDestination({ padding: 0, onArrive: () => { setPreferredId(id); setSelection([]); },
      prepare: () => sceneRef.current?.restore(null),
      getBounds: () => {
        const { index, content } = current.current;
        return resolveCameraPoint(index?.points.find(item => item.id === id), content, getFrame);
      } });
  }, [sceneRef, getFrame, setSelection]);
  useEffect(() => {
    if (owner || entryTarget || started.current || !index?.startId || navigation.locked) return;
    let second;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
      if (visit(index.startId)) started.current = true;
    }); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [owner, entryTarget, index?.startId, navigation.locked, visit]);
  useLayoutEffect(() => {
    if (open && activeId) panelRoot.current?.querySelector('[data-active], [aria-current="location"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }, [open, activeId, compact]);
  if (!index) return null;
  const toggle = () => owner ? updateCameraPointsPanel(view.profileAddress, { open: !open }) : setVisitorOpen(!open);
  const update = (next, label = 'Edit camera point') => {
    const clearStart = next.visibility === 'PRIVATE' && index.startId === next.id;
    const points = index.points.map(item => item.id === next.id ? next : item);
    return save({ points, startId: clearStart ? null : index.startId }, label);
  };
  const withFollow = (item, groupId) => {
    const { follow: _follow, ...fixed } = item;
    if (!groupId) return fixed;
    const group = content.canvasGroups?.find(group => group.id === groupId);
    const anchorId = group && canvasGroupWindowIds(content, group).find(id =>
      cameraPointAnchor(content, { groupId, anchorId: id }, getFrame));
    const origin = anchorId && cameraPointAnchor(content, { groupId, anchorId }, getFrame);
    if (!origin) throw new Error('Open a member of this group before linking a camera point to it.');
    return { ...fixed, follow: { groupId, anchorId, origin: { left: origin.left, top: origin.top } } };
  };
  const capture = () => {
    if (Object.keys(view.presentationTransforms || {}).length) throw new Error('Return from the expanded group before saving its canvas view.');
    const region = navigation.captureView();
    if (!region) throw new Error('Let the camera settle before saving a camera point.');
    return region;
  };
  const run = action => { try { return action(); } catch (failure) { setError(failure.message); } };
  const isStrip = compact && index.points.length > 0;
  const go = id => {
    if (visit(id)) setError('');
    else { setError('This view is unavailable while another interaction is active.'); setCompact(false); }
  };
  const add = () => run(() => {
    let number = index.points.length + 1;
    while (index.points.some(item => item.name === `Point ${number}`)) number++;
    const item = { id: `camera-point:${crypto.randomUUID()}`, name: `Point ${number}`, view: capture(), visibility: 'PUBLIC' };
    if (save({ ...index, points: [...index.points, item] }, 'Save camera point')) { setPreferredId(item.id); return item.id; }
  });
  const replace = item => run(() => {
    if (update(withFollow({ ...item, view: capture() }, item.follow?.groupId), 'Update camera point')) setPreferredId(item.id);
  });
  const commitFrame = next => {
    const position = { left: next.left, top: next.top };
    if (!owner) { setVisitorPosition(position); return true; }
    updateCameraPointsPanel(view.profileAddress, { frame: isStrip ? { ...panelState.frame, ...position } : next });
    return true;
  };
  const modeLabel = isStrip ? 'Expand camera points' : 'Show compact camera points';
  const dockable = owner && !isStrip;
  const modeControl = <button type="button" ref={modeButton} aria-label={modeLabel} title={modeLabel}
    className={dockable ? 'space-tool-panel-close' : 'system-workflow__window-cap'}
    disabled={!index.points.length} onClick={() => { returnToModeButton.current = true; setCompact(!isStrip); }}>
    {isStrip ? <List /> : <Minimize2 />}
  </button>;
  const list = !isStrip && <div className="camera-points__body" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor">
    <CameraPointsRows {...{ index, owner, content, getFrame, navigation, go, save, update, add, replace, activeId }}
      follow={(item, groupId) => run(() => update(withFollow({ ...item, view: resolveCameraPoint(item, content, getFrame) }, groupId)))} />
    {error && <p role="alert">{error}</p>}
  </div>;
  const panel = open && hostRef.current && createPortal(dockable
    ? <SpaceToolPanel dockId="Camera points" title="Camera points" label="Camera points" role="complementary" moveLabel="Move camera points window"
        onClose={toggle} closeLabel="Close camera points" headerActions={modeControl} panelRef={panelRoot}
        chrome="flat" className="camera-points__editor space-utility-panel space-editor-panel"
        data-camera-points="true" data-system-workflow-panel="index" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor"
        frame={frame} onFrameChange={commitFrame} minimumWidth={240} minimumHeight={180} commitFloatingFrameOnRelease>{list}</SpaceToolPanel>
    : <div ref={panelRoot} className="camera-points" data-system-workflow-panel="index" data-camera-points="true">
    <SpaceWindow key={isStrip ? 'strip' : 'panel'} label="Camera points" title="Camera points" viewportBottom={globalThis.innerHeight - 8}
      chrome="flat" className={`space-tool-window camera-points__window${isStrip ? ' camera-points__strip' : ''}`}
      registerView={false} preserveAuthoredLayout width={frame.width} initialHeight={frame.height} initialX={frame.left} initialY={frame.top}
      minimumWidth={isStrip ? 80 : 240} minimumHeight={isStrip ? 40 : 180} resizableWidth resizable={false}
      committedFrame={frame} onLayoutCommit={commitFrame}
      titleContent={isStrip ? <>
        <GripVertical aria-hidden="true" />
        <nav className="camera-points__numbers" aria-label="Camera points">{index.points.map((item, order) =>
          <button type="button" key={item.id} aria-label={`Go to ${item.name}`} title={`${order + 1} · ${item.name}`} disabled={navigation.locked}
            aria-current={activeId === item.id ? 'location' : undefined} onClick={() => go(item.id)}>{order + 1}</button>)}</nav>
      </> : <strong>Camera points</strong>}
      controls={<>
        {modeControl}
        {!isStrip && <button type="button" aria-label="Close camera points" title="Close camera points" className="system-workflow__window-cap" onClick={toggle}><X /></button>}
      </>}>
      {list}
    </SpaceWindow>
  </div>, hostRef.current);
  return <>{showTrigger && <button className="workflow-tactile-control" type="button" aria-label="Toggle camera points" aria-expanded={open} disabled={navigation.locked} onClick={toggle}>Camera points</button>}{panel}</>;
}
