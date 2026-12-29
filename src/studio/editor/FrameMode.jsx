import { useEffect, useRef } from 'react';
import { Check, Expand, Minus, Plus, Scan, Shrink } from 'lucide-react';
import { FRAME_ZOOM_STEP, listenToFrame } from './frameInput.js';
import './frameMode.css';

export function FrameButton({ className = 'editor-object-toolbar-button', disabled, title, onClick }) {
  return <button className={className} type="button" disabled={disabled} title={title} onClick={onClick}><Scan aria-hidden="true" />Frame</button>;
}

// Over a scape tile or an image while its maker frames it. `pan` and `zoom`
// give the next `value` without changing anything themselves.
export function FrameSurface({ label, style, value, pan, zoom, onChange, onFinish }) {
  const host = useRef(null), drag = useRef(null), latest = useRef(null);
  latest.current = { value, pan, zoom, onChange, onFinish };
  useEffect(() => {
    const stop = listenToFrame(host.current, () => latest.current);
    host.current.focus({ preventScroll: true });
    return stop;
  }, []);
  return <div ref={host} className="frame-mode-surface" data-frame-mode style={style} tabIndex={0} role="group"
    aria-label={`Frame the ${label}: drag to move, scroll to zoom, Escape when done`}
    onPointerDown={event => {
      event.stopPropagation();
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, value };
    }}
    onPointerMove={event => {
      const start = drag.current;
      if (start?.id !== event.pointerId) return;
      const box = event.currentTarget.getBoundingClientRect();
      onChange(pan(start.value, { x: (event.clientX - start.x) / box.width, y: (event.clientY - start.y) / box.height }));
    }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onDoubleClick={event => event.stopPropagation()} />;
}

// Show all of it or cover the whole frame, always side by side.
export function FitButtons({ label, fitted, filled, onFit, onFill, disabled }) {
  return <>
    <button className="editor-object-toolbar-button" type="button" aria-pressed={fitted} disabled={disabled}
      title={`Show the whole ${label}.`} onClick={onFit}><Shrink aria-hidden="true" />Fit</button>
    <button className="editor-object-toolbar-button" type="button" aria-pressed={filled} disabled={disabled}
      title={`Fill the frame with the ${label}, centred. Edges may be cropped.`} onClick={onFill}><Expand aria-hidden="true" />Fill</button>
  </>;
}

export function FrameControls({ label, value, zoom, fitted, filled, onFit, onFill, onChange, onFinish, children }) {
  const zoomButton = (name, Icon, factor) => <button className="editor-object-toolbar-button" type="button" data-icon-only="true"
    aria-label={name} title={name} onClick={() => onChange(zoom(value, factor))}><Icon aria-hidden="true" /></button>;
  return <>
    <span className="editor-object-toolbar-label">Frame</span>
    {zoomButton('Zoom out', Minus, 1 / FRAME_ZOOM_STEP)}
    {zoomButton('Zoom in', Plus, FRAME_ZOOM_STEP)}
    <FitButtons {...{ label, fitted, filled, onFit, onFill }} />
    {children}
    <button className="editor-object-toolbar-button" type="button" onClick={onFinish}><Check aria-hidden="true" />Done</button>
  </>;
}
