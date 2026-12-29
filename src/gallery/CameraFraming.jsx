import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CAMERA_TOUR_LIMITS, DEFAULT_CAMERA_TOUR } from '../studio/saving/domain/cameraPoints.js';

// The bar while setting camera points. What is inside the frame is what a point
// keeps in view on every screen: wider screens show more around it, narrower
// ones more above and below. Notes are written on the work (WorkNotes).
export default function CameraFraming({ editor, points, zoom, phone, setPhone }) {
  const { current, chosen, error, save, change } = editor;
  const order = chosen ? current.points.indexOf(chosen) : -1;
  const tour = current.tour || DEFAULT_CAMERA_TOUR;
  const rename = name => {
    const clean = name.trim();
    if (clean && clean !== chosen.name) change(chosen.id, item => ({ ...item, name: clean }));
  };
  const move = step => {
    const to = order + step;
    if (order < 0 || to < 0 || to >= current.points.length) return;
    const ordered = [...current.points];
    ordered.splice(to, 0, ...ordered.splice(order, 1));
    save({ ...current, points: ordered });
  };
  const setTour = (key, value) => {
    const { min, max } = CAMERA_TOUR_LIMITS[key];
    if (Number.isFinite(value)) save({ ...current, tour: { ...tour, [key]: Math.min(max, Math.max(min, value)) } });
  };
  return <div className="work-controls camera-framing">
    <div className="camera-framing-actions">
      <button type="button" title="A point in the middle of the frame, with or without a note" onClick={editor.add}>Add point</button>
      {chosen ? <>
        <input key={chosen.id} aria-label="Name of this camera point" defaultValue={chosen.name} maxLength={48}
          onBlur={event => rename(event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <button type="button" aria-label="Move earlier" title="Move earlier" disabled={order === 0} onClick={() => move(-1)}><ChevronLeft size={14} /></button>
        <button type="button" aria-label="Move later" title="Move later" disabled={order === current.points.length - 1} onClick={() => move(1)}><ChevronRight size={14} /></button>
        <button type="button" aria-pressed={current.startId === chosen.id}
          onClick={() => save({ ...current, startId: current.startId === chosen.id ? null : chosen.id })}>Start here</button>
      </> : editor.ready && !editor.openId && <span className="camera-framing-hint">Zoom in, then click the work to place a note.</span>}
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
  </div>;
}
