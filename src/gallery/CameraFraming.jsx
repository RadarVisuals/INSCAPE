import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MAX_CAMERA_POINTS, NOTE_MAX_LENGTH, CAMERA_TOUR_LIMITS, DEFAULT_CAMERA_TOUR } from '../studio/saving/domain/cameraPoints.js';

const FRAMING_INSET = 24, PHONE_RATIO = 9 / 19.5;

// Setting camera points while looking at the scape as visitors see it. What
// is inside the frame is what a point keeps in view on every screen: wider
// screens show more around it, narrower ones more above and below.
export default function CameraFraming({ framing, host, navigation, points, zoom, phone, setPhone }) {
  const current = framing.value || { points: [], startId: null };
  // The point last gone to stays chosen while you adjust the view, so you can
  // update it to what you see now.
  const [chosenId, setChosenId] = useState(null);
  useEffect(() => { if (navigation.cameraPointId) setChosenId(navigation.cameraPointId); }, [navigation.cameraPointId]);
  const chosen = current.points.find(item => item.id === chosenId);
  const order = chosen ? current.points.indexOf(chosen) : -1;
  const tour = current.tour || DEFAULT_CAMERA_TOUR;
  const [error, setError] = useState('');
  // What the frame holds, in the scape's own coordinates. For a phone the
  // frame is upright, so the point shows the same on a phone held upright.
  const view = () => {
    const camera = navigation.camera, node = host.current;
    if (!camera || !node) return null;
    const height = node.clientHeight - FRAMING_INSET * 2;
    const width = phone ? Math.min(node.clientWidth - FRAMING_INSET * 2, height * PHONE_RATIO) : node.clientWidth - FRAMING_INSET * 2;
    const left = (node.clientWidth - width) / 2;
    return { left: (left - camera.offset.x) / camera.scale, top: (FRAMING_INSET - camera.offset.y) / camera.scale,
      width: width / camera.scale, height: height / camera.scale };
  };
  const save = (next, done) => {
    try { framing.onSave(next); setError(''); done?.(); }
    catch (failure) { setError(failure.message); }
  };
  const change = (id, edit) => save({ ...current, points: current.points.map(item => item.id === id ? edit(item) : item) });
  const add = () => {
    const region = view();
    if (!region) return;
    let number = current.points.length + 1;
    while (current.points.some(item => item.name === `Point ${number}`)) number++;
    const id = `camera-point:${crypto.randomUUID()}`;
    save({ ...current, points: [...current.points, { id, name: `Point ${number}`, view: region, visibility: 'PUBLIC' }] }, () => setChosenId(id));
  };
  // An updated point keeps exactly this view, so it no longer follows a group.
  const update = () => {
    const region = view();
    if (region && chosen) change(chosen.id, ({ follow: _follow, ...item }) => ({ ...item, view: region }));
  };
  const rename = name => {
    const clean = name.trim();
    if (chosen && clean && clean !== chosen.name) change(chosen.id, item => ({ ...item, name: clean }));
  };
  const [length, setLength] = useState(0);
  useEffect(() => { setLength(chosen?.note?.length || 0); }, [chosenId, chosen?.note]);
  const write = text => {
    const note = text.replace(/\t/g, ' ').trim();
    if (chosen && note !== (chosen.note || '')) change(chosen.id, ({ note: _note, ...item }) => note ? { ...item, note } : item);
  };
  const move = step => {
    const to = order + step;
    if (order < 0 || to < 0 || to >= current.points.length) return;
    const ordered = [...current.points];
    ordered.splice(to, 0, ...ordered.splice(order, 1));
    save({ ...current, points: ordered });
  };
  const remove = () => {
    if (!chosen) return;
    save({ ...current, points: current.points.filter(item => item.id !== chosen.id), startId: current.startId === chosen.id ? null : current.startId },
      () => { setChosenId(null); navigation.choose(null); });
  };
  const setTour = (key, value) => {
    const { min, max } = CAMERA_TOUR_LIMITS[key];
    if (Number.isFinite(value)) save({ ...current, tour: { ...tour, [key]: Math.min(max, Math.max(min, value)) } });
  };
  return <>
  {/* The note is written where visitors will read it. */}
  {chosen && <div className="camera-framing-note">
    <textarea key={chosen.id} aria-label={`Note at ${chosen.name}`} placeholder="Write a note. Visitors read it when they come close."
      defaultValue={chosen.note || ''} maxLength={NOTE_MAX_LENGTH} rows={4}
      onChange={event => setLength(event.currentTarget.value.length)} onBlur={event => write(event.currentTarget.value)} />
    <span>{length} / {NOTE_MAX_LENGTH}</span>
  </div>}
  <div className="work-controls camera-framing">
    <div className="camera-framing-actions">
      <button type="button" onClick={add} disabled={current.points.length >= MAX_CAMERA_POINTS}>Add point</button>
      {chosen && <>
        <input key={chosen.id} aria-label="Name of this camera point" defaultValue={chosen.name} maxLength={48}
          onBlur={event => rename(event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <button type="button" onClick={update}>Update to this view</button>
        <button type="button" aria-label="Move earlier" title="Move earlier" disabled={order === 0} onClick={() => move(-1)}><ChevronLeft size={14} /></button>
        <button type="button" aria-label="Move later" title="Move later" disabled={order === current.points.length - 1} onClick={() => move(1)}><ChevronRight size={14} /></button>
        <button type="button" aria-pressed={current.startId === chosen.id}
          onClick={() => save({ ...current, startId: current.startId === chosen.id ? null : chosen.id })}>Start here</button>
        <button type="button" data-danger onClick={remove}>Remove</button>
      </>}
      {error && <span role="alert">{error}</span>}
    </div>
    <div className="work-controls-points">{points}</div>
    <div className="work-controls-tools camera-framing-settings">
      <label>Travel <input type="number" min={CAMERA_TOUR_LIMITS.travel.min} max={CAMERA_TOUR_LIMITS.travel.max} step=".5" defaultValue={tour.travel}
        key={`travel-${tour.travel}`} onBlur={event => setTour('travel', event.currentTarget.valueAsNumber)} /> s</label>
      <label>Pause <input type="number" min={CAMERA_TOUR_LIMITS.pause.min} max={CAMERA_TOUR_LIMITS.pause.max} step=".5" defaultValue={tour.pause}
        key={`pause-${tour.pause}`} onBlur={event => setTour('pause', event.currentTarget.valueAsNumber)} /> s</label>
      <button type="button" aria-pressed={phone} title="Frame for a phone held upright" onClick={() => setPhone(value => !value)}>Phone</button>
      {zoom}
    </div>
  </div>
  </>;
}
