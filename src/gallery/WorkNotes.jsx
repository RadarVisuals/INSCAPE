import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { notesInView } from './cameraNotes.js';

// Small dots on the work where its maker wrote something. They follow the
// camera without React, like the drawn work itself (useCanvasViewport).
export const NoteDots = forwardRef(function NoteDots({ host, area, points, chosenId, onChoose, onHere }, ref) {
  const nodes = useRef(new Map()), camera = useRef(null), latest = useRef(null);
  latest.current = { area, points, chosenId, onHere };
  const place = () => {
    // The viewer's first camera comes after the dots are there.
    if (!host.current || !camera.current) return;
    const { clientWidth: width, clientHeight: height } = host.current;
    const { here, dots } = notesInView(latest.current.points, camera.current, width && height ? { width, height } : null, latest.current);
    for (const [id, node] of nodes.current) {
      const at = dots.get(id);
      node.toggleAttribute('data-away', !at);
      if (at) node.style.transform = `translate(${at.x}px, ${at.y}px)`;
    }
    latest.current.onHere(here);
  };
  useImperativeHandle(ref, () => ({ follow: next => { camera.current = next; place(); } }));
  useLayoutEffect(place, [host, points, chosenId, area]);
  return <div className="work-notes">
    {points.filter(point => point.note).map(point => <button key={point.id} type="button" className="work-note-dot" data-away=""
      ref={node => { if (node) nodes.current.set(point.id, node); else nodes.current.delete(point.id); }}
      aria-label={`Look closer: ${point.name}`} title={point.name} onClick={() => onChoose(point.id)} />)}
  </div>;
});

// The note of the detail in view, with the way back to the whole work. The last
// one stays drawn while it fades.
export function NoteCaption({ point, onBack }) {
  const [shown, setShown] = useState(point);
  if (point && point !== shown) setShown(point);
  return <aside className="work-note" data-shown={Boolean(point) || undefined} aria-live="polite">
    {shown && <div inert={point ? undefined : ''}>
      <h3>{shown.name}</h3>
      <p>{shown.note}</p>
      <button type="button" className="work-note-back" onClick={onBack}><ArrowLeft aria-hidden="true" />Whole work</button>
    </div>}
  </aside>;
}
