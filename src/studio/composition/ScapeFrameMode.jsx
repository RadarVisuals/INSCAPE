import { useEffect, useRef } from 'react';
import { Check, Expand, Minus, Plus, Shrink } from 'lucide-react';
import { resolveCameraPoint } from '../saving/domain/cameraPoints.js';
import { panRegion, SCAPE_FILL, zoomRegion } from './scapeFraming.js';

const ZOOM_STEP = 1.25;
const NUDGE = 20;
const ARROWS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const isOwn = target => Boolean(target?.closest?.('[data-scape-framing]'));

// Over a scape tile while its maker frames it: drag to move the scape, use the
// wheel to zoom. Escape, Done or a click elsewhere keeps the result.
export function ScapeFrameSurface({ style, region, area, onChange, onFinish }) {
  const host = useRef(null), drag = useRef(null), latest = useRef(null);
  latest.current = { size: { width: style.width, height: style.height }, region, area, onChange, onFinish };
  useEffect(() => {
    host.current.focus({ preventScroll: true });
    // On the window, before the editor's own wheel and keys.
    const wheel = event => {
      if (event.target !== host.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const { size, region, area, onChange } = latest.current, box = host.current.getBoundingClientRect();
      onChange(zoomRegion(region, size, Math.exp(-event.deltaY / 500), area, { x: event.clientX - box.left, y: event.clientY - box.top }));
    };
    const key = event => {
      const { size, region, area, onChange, onFinish } = latest.current;
      const onTile = event.target === host.current;
      // Undo and other shortcuts act on the finished frame.
      if (event.ctrlKey || event.metaKey) { onFinish(); return; }
      if (event.key !== 'Escape' && (!onTile || event.key === 'Tab')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape' || event.key === 'Enter') onFinish();
      else if (ARROWS[event.key]) {
        const [x, y] = ARROWS[event.key];
        onChange(panRegion(region, size, { x: x * NUDGE, y: y * NUDGE }, area));
      } else if (['+', '='].includes(event.key)) onChange(zoomRegion(region, size, ZOOM_STEP, area));
      else if (event.key === '-') onChange(zoomRegion(region, size, 1 / ZOOM_STEP, area));
    };
    const away = event => { if (!isOwn(event.target)) latest.current.onFinish(); };
    window.addEventListener('wheel', wheel, { passive: false, capture: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('focusin', away, true);
    return () => {
      window.removeEventListener('wheel', wheel, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('focusin', away, true);
    };
  }, []);
  return <div ref={host} className="composition-scape-framing" data-scape-framing style={style} tabIndex={0} role="group"
    aria-label="Frame the scape: drag to move, scroll to zoom, Escape when done"
    onPointerDown={event => {
      event.stopPropagation();
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, region };
    }}
    onPointerMove={event => {
      const start = drag.current;
      if (start?.id !== event.pointerId) return;
      onChange(panRegion(start.region, latest.current.size, { x: event.clientX - start.x, y: event.clientY - start.y }, area));
    }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onDoubleClick={event => event.stopPropagation()} />;
}

export function ScapeFrameControls({ draft, view, size, region, area, onChange, onFinish }) {
  const points = draft.cameraPoints?.points || [];
  const button = (label, Icon, onClick) => <button className="editor-object-toolbar-button" type="button" data-icon-only="true"
    aria-label={label} title={label} onClick={onClick}><Icon aria-hidden="true" /></button>;
  return <>
    {button('Zoom out', Minus, () => onChange(zoomRegion(region, size, 1 / ZOOM_STEP, area)))}
    {button('Zoom in', Plus, () => onChange(zoomRegion(region, size, ZOOM_STEP, area)))}
    <button className="editor-object-toolbar-button" type="button" aria-pressed={!view} aria-label="Fit cell"
      title="Show everything on the scape." onClick={() => onChange(null)}><Shrink aria-hidden="true" />Fit</button>
    <button className="editor-object-toolbar-button" type="button" aria-pressed={view === SCAPE_FILL} aria-label="Fill cell"
      title="Fill this cell with the scape. Edges may be cropped." onClick={() => onChange(SCAPE_FILL)}><Expand aria-hidden="true" />Fill</button>
    {points.length > 0 && <select className="editor-object-toolbar-button" aria-label="Frame a camera point" value=""
      onChange={event => onChange({ ...resolveCameraPoint(points.find(point => point.id === event.target.value), draft) })}>
      <option value="" disabled>Camera point</option>
      {points.map(point => <option key={point.id} value={point.id}>{point.name}</option>)}
    </select>}
    <button className="editor-object-toolbar-button" type="button" onClick={onFinish}><Check aria-hidden="true" />Done</button>
  </>;
}
