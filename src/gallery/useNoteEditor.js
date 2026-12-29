import { useEffect, useState } from 'react';
import { MAX_CAMERA_POINTS } from '../studio/saving/domain/cameraPoints.js';
import { centredOn, onWork, seesWhole, spotOf } from './cameraNotes.js';

const FRAMING_INSET = 24, PHONE_RATIO = 9 / 19.5;

// Camera points and their notes while the maker sets them. A click on the work
// starts a point there (`fresh`); it is kept only once something is written.
export default function useNoteEditor({ framing, host, area, navigation, phone }) {
  const current = framing?.value || { points: [], startId: null };
  const [openId, setOpenId] = useState(null), [fresh, setFresh] = useState(null), [error, setError] = useState('');
  // The point gone to with the rings opens too.
  useEffect(() => { if (framing && navigation.cameraPointId) { setOpenId(navigation.cameraPointId); setFresh(null); } }, [framing, navigation.cameraPointId]);
  if (!framing) return null;

  const save = (next, done) => {
    try { framing.onSave(next); setError(''); done?.(); }
    catch (failure) { setError(failure.message); }
  };
  const change = (id, edit) => {
    if (fresh?.id === id) { setFresh(edit(fresh)); return; }
    save({ ...current, points: current.points.map(item => item.id === id ? edit(item) : item) });
  };
  // What the frame holds, in the scape's own coordinates. For a phone the
  // frame is upright, so the point shows the same on a phone held upright.
  const view = () => {
    const camera = navigation.camera, node = host.current;
    if (!camera || !node) return null;
    const height = node.clientHeight - FRAMING_INSET * 2, room = node.clientWidth - FRAMING_INSET * 2;
    const width = phone ? Math.min(room, height * PHONE_RATIO) : room;
    const corner = onWork({ x: (node.clientWidth - width) / 2, y: FRAMING_INSET }, camera);
    return { ...corner, width: width / camera.scale, height: height / camera.scale };
  };
  const newPoint = () => {
    const region = view();
    if (!region) return null;
    if (current.points.length >= MAX_CAMERA_POINTS) { setError(`A scape can hold ${MAX_CAMERA_POINTS} points.`); return null; }
    let number = current.points.length + 1;
    while (current.points.some(item => item.name === `Point ${number}`)) number++;
    return { id: `camera-point:${crypto.randomUUID()}`, name: `Point ${number}`, view: region, visibility: 'PUBLIC' };
  };
  const close = () => { setOpenId(null); setFresh(null); };
  return {
    current, error, save, change, close, openId,
    // The window opens a moment before the work lies in it. Until then a click
    // has no place on the work.
    ready: Boolean(navigation.camera),
    points: fresh ? [...current.points, fresh] : current.points,
    chosen: current.points.find(item => item.id === openId),
    open: id => { setOpenId(id); if (fresh?.id !== id) setFresh(null); },
    // A click beside an open balloon only closes it.
    press: at => {
      if (openId) { close(); return; }
      const point = newPoint();
      if (!point) return;
      // Visitors come as close as the maker is now, with the spot in the middle.
      const spot = onWork(at, navigation.camera), size = { width: host.current.clientWidth, height: host.current.clientHeight };
      setFresh({ ...point, spot, view: seesWhole(navigation.camera, size, area) ? point.view : centredOn(spot, point.view) });
      setOpenId(point.id);
    },
    add: () => {
      const point = newPoint();
      if (point) save({ ...current, points: [...current.points, point] }, () => { setFresh(null); setOpenId(point.id); });
    },
    write: (id, text) => {
      const note = text.replace(/\t/g, ' ').trim();
      if (fresh?.id === id) {
        if (note) save({ ...current, points: [...current.points, { ...fresh, note }] }, () => setFresh(null));
      } else if (note !== (current.points.find(item => item.id === id)?.note || '')) {
        change(id, ({ note: _note, ...item }) => note ? { ...item, note } : item);
      }
    },
    // A point set by hand keeps exactly this place, so it no longer follows a group.
    // A view with the spot in its middle comes along; one framed by hand stays.
    move: (id, spot) => change(id, ({ follow: _follow, ...item }) => {
      const before = spotOf(item), middle = spotOf({ view: item.view });
      const centred = Math.hypot(before.left - middle.left, before.top - middle.top) < item.view.width / 1000;
      return { ...item, spot, view: centred ? centredOn(spot, item.view) : item.view };
    }),
    setView: id => { const region = view(); if (region) change(id, ({ follow: _follow, ...item }) => ({ ...item, view: region })); },
    setColor: color => save({ ...current, color }),
    remove: id => {
      if (fresh?.id === id) { close(); return; }
      save({ ...current, points: current.points.filter(item => item.id !== id), startId: current.startId === id ? null : current.startId }, close);
    },
  };
}
