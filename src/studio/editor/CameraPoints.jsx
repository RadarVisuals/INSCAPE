import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, List, Minimize2, Star, X } from 'lucide-react';
import { SpaceWindow } from './DisplayInstrumentWindow.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import { resolveCameraPoint } from '../saving/domain/cameraPoints.js';
import { cameraPointCamera } from '../../canvas/spaceNavigation.js';
import './cameraPoints.css';

// The published camera points of a profile document, for visitors: a small
// window listing them, or a strip of numbers. Artists set camera points from
// the Scapes page in the Studio, not here.
const PANEL = Object.freeze({ left: 24, top: 80, width: 300, height: 200 });

export default function CameraPoints({ hostRef, navigation, sceneRef, entryTarget, showTrigger = true }) {
  const view = useSpaceView();
  const { setSelection } = view;
  const content = view.groupContent;
  const index = content?.cameraPoints || null;
  const [open, setOpen] = useState(true), [position, setPosition] = useState(null);
  const [compact, setCompact] = useState(false), [error, setError] = useState('');
  const [preferredId, setPreferredId] = useState(null), [activeId, setActiveId] = useState(null);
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
    const full = position ? { ...PANEL, ...position } : PANEL;
    if (!compact || !index.points.length) return full;
    return { ...full, width: Math.min(480, 90 + index.points.length * 32), height: 40 };
  }, [index, compact, position]);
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
        // Two names can frame the same spot. Keep the one the visitor just chose.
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
    if (entryTarget || started.current || !index?.startId || navigation.locked) return;
    let second;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
      if (visit(index.startId)) started.current = true;
    }); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [entryTarget, index?.startId, navigation.locked, visit]);
  useLayoutEffect(() => {
    if (open && activeId) panelRoot.current?.querySelector('[aria-current="location"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }, [open, activeId, compact]);
  if (!index) return null;
  const toggle = () => setOpen(!open);
  const isStrip = compact && index.points.length > 0;
  const go = id => {
    if (visit(id)) setError('');
    else { setError('This view is unavailable while another interaction is active.'); setCompact(false); }
  };
  const commitFrame = next => { setPosition({ left: next.left, top: next.top }); return true; };
  const modeLabel = isStrip ? 'Expand camera points' : 'Show compact camera points';
  const modeControl = <button type="button" ref={modeButton} aria-label={modeLabel} title={modeLabel} className="studio__window-cap"
    disabled={!index.points.length} onClick={() => { returnToModeButton.current = true; setCompact(!isStrip); }}>
    {isStrip ? <List /> : <Minimize2 />}
  </button>;
  const list = !isStrip && <div className="camera-points__body" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor">
    <nav className="camera-points__list" aria-label="Camera points">
      <ol>{index.points.map((item, order) => <li key={item.id}>
        <button type="button" className="camera-points__visitor-row" aria-label={`Go to ${item.name}`} aria-current={activeId === item.id ? 'location' : undefined}
          disabled={navigation.locked} onClick={() => go(item.id)}>
          <span>{order + 1}</span>{item.name}{index.startId === item.id && <Star aria-label="Starting view" fill="currentColor" />}
        </button>
      </li>)}</ol>
    </nav>
    {error && <p role="alert">{error}</p>}
  </div>;
  const panel = open && hostRef.current && createPortal(<div ref={panelRoot} className="camera-points" data-studio-panel="index" data-camera-points="true">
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
        {!isStrip && <button type="button" aria-label="Close camera points" title="Close camera points" className="studio__window-cap" onClick={toggle}><X /></button>}
      </>}>
      {list}
    </SpaceWindow>
  </div>, hostRef.current);
  return <>{showTrigger && <button className="workflow-tactile-control" type="button" aria-label="Toggle camera points" aria-expanded={open} disabled={navigation.locked} onClick={toggle}>Camera points</button>}{panel}</>;
}
