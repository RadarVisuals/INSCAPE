import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Scan, Trash2 } from 'lucide-react';
import { balloonPlace, notesInView, onScreen, onWork, spotOf } from './cameraNotes.js';
import { DEFAULT_NOTE_COLOR, NOTE_MAX_LENGTH } from '../studio/saving/domain/cameraPoints.js';
import { relativeLuminance } from '../ui/colorContrast.js';

const channels = hex => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
const inkOn = color => relativeLuminance(channels(color)) > .18 ? '#111111' : '#ffffff';

// The part of the work that open information leaves in sight: it covers the
// left side, or the bottom on a phone.
function freeRoom(host, { width, height }) {
  const free = { left: 0, right: width, bottom: height };
  const cover = host.closest('.composition-explorer-stage')?.querySelector('.work-information:not([data-leaving])')?.getBoundingClientRect();
  if (!cover) return free;
  const box = host.getBoundingClientRect();
  return cover.right < box.right ? { ...free, left: cover.right - box.left } : { ...free, bottom: cover.top - box.top };
}

// Small dots on the work where its maker wrote something, and the balloon at
// the one you look at. They follow the camera without React, like the drawn
// work itself (useCanvasViewport). With an `editor` (useNoteEditor) every point
// has its dot, to open, write in and drag.
const WorkNotes = forwardRef(function WorkNotes({ host, area, points, chosenId, hereId, color = DEFAULT_NOTE_COLOR, onChoose, onHere, editor, panel }, ref) {
  const nodes = useRef(new Map()), balloon = useRef(null), camera = useRef(null), dragged = useRef(null);
  const openId = editor ? editor.openId : hereId, open = points.find(point => point.id === openId);
  const latest = useRef(null);
  latest.current = { area, points, chosenId, onHere, open, editing: Boolean(editor) };
  const place = () => {
    // The viewer's first camera comes after the dots are there.
    if (!host.current || !camera.current) return;
    const { points, open, editing, onHere } = latest.current;
    const size = { width: host.current.clientWidth, height: host.current.clientHeight };
    if (!size.width || !size.height) return;
    const placeOf = point => onScreen(dragged.current?.id === point.id ? dragged.current.spot : spotOf(point), camera.current);
    const { here, dots } = editing ? { dots: new Map(points.map(point => [point.id, placeOf(point)])) }
      : notesInView(points, camera.current, size, latest.current);
    for (const [id, node] of nodes.current) {
      const at = dots.get(id);
      node.toggleAttribute('data-away', !at);
      if (at) node.style.transform = `translate(${at.x}px, ${at.y}px)`;
    }
    const node = balloon.current;
    if (open && node) {
      const at = balloonPlace(placeOf(open), { width: node.offsetWidth, height: node.offsetHeight }, freeRoom(host.current, size));
      node.toggleAttribute('data-away', !at);
      if (at) {
        node.style.transform = `translate(${at.x}px, ${at.y}px)`;
        node.style.setProperty('--tail', `${at.tail}px`);
        node.dataset.side = at.above ? 'above' : 'below';
      }
    }
    if (!editing) onHere(here);
  };
  useImperativeHandle(ref, () => ({ follow: next => { camera.current = next; place(); } }));
  useLayoutEffect(place, [host, points, chosenId, openId, area, panel]);
  const spotAt = event => {
    const box = host.current.getBoundingClientRect();
    return onWork({ x: event.clientX - box.left, y: event.clientY - box.top }, camera.current);
  };
  const drag = point => ({
    onPointerDown: event => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragged.current = { id: point.id, spot: spotOf(point), x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove: event => {
      const held = dragged.current;
      if (!held || !held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 4) return;
      held.moved = true; held.spot = spotAt(event);
      place();
    },
    onPointerUp: () => {
      const held = dragged.current;
      if (held?.moved) editor.move(held.id, held.spot);
      dragged.current = null;
    },
    onPointerCancel: () => { dragged.current = null; place(); },
  });
  return <div className="work-notes" style={{ '--note-color': color, '--note-ink': inkOn(color) }}>
    {points.filter(point => editor || point.note).map(point => <button key={point.id} type="button" className="work-note-dot" data-away=""
      data-open={editor && point.id === openId || undefined} data-empty={!point.note || undefined}
      ref={node => { if (node) nodes.current.set(point.id, node); else nodes.current.delete(point.id); }}
      aria-label={editor ? `Edit ${point.name}` : `Look closer: ${point.name}`} title={editor ? `${point.name}: drag to move` : point.name}
      onClick={() => (editor ? editor.open : onChoose)(point.id)} {...(editor && drag(point))} />)}
    {open && <div key={open.id} ref={balloon} className="work-balloon" role="note" aria-label={open.name} aria-live="polite">
      {editor ? <NoteEditor point={open} editor={editor} color={color} onSize={place} /> : <p>{open.note}</p>}
    </div>}
  </div>;
});
export default WorkNotes;

// The balloon as its maker writes it, with what belongs to this point.
function NoteEditor({ point, editor, color, onSize }) {
  const field = useRef(null), [text, setText] = useState(point.note || '');
  useLayoutEffect(() => { if (matchMedia('(pointer: fine)').matches) field.current.focus({ preventScroll: true }); }, []);
  const sized = useRef(onSize); sized.current = onSize;
  useLayoutEffect(() => {
    field.current.style.height = 'auto';
    field.current.style.height = `${field.current.scrollHeight}px`;
    sized.current();
  }, [text]);
  return <>
    <textarea ref={field} rows={1} value={text} maxLength={NOTE_MAX_LENGTH} aria-label={`Note at ${point.name}`} placeholder="Write a note"
      onChange={event => setText(event.currentTarget.value)} onBlur={() => editor.write(point.id, text)} />
    <div className="work-balloon-tools">
      <NoteColor color={color} onChange={editor.setColor} />
      <button type="button" title="Visitors come as close as you are now" onClick={() => editor.setView(point.id)}><Scan aria-hidden="true" />Use this view</button>
      <button type="button" aria-label="Remove this point" title="Remove this point" onClick={() => editor.remove(point.id)}><Trash2 aria-hidden="true" /></button>
    </div>
  </>;
}

// One colour for all notes of a scape. It is kept once the choice is made, not
// for every shade passed on the way.
function NoteColor({ color, onChange }) {
  const input = useRef(null), latest = useRef(onChange); latest.current = onChange;
  useLayoutEffect(() => {
    const node = input.current, keep = () => latest.current(node.value);
    node.addEventListener('change', keep);
    return () => node.removeEventListener('change', keep);
  }, []);
  return <input ref={input} key={color} type="color" defaultValue={color} aria-label="Color of all notes" title="Color of all notes" />;
}
