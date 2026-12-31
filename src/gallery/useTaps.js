import { useEffect, useRef, useState } from 'react';

const SIDEWAYS = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';
const PHONE = '(max-width: 700px), ' + SIDEWAYS;
const DOUBLE_MS = 280, DOUBLE_SLOP = 24;

// Touches on the work: two quick taps look closer (`onDouble`), and on a phone
// one tap shows the work alone, on the whole screen; the next tap returns. A
// drag or pinch is never a tap, and neither is a press beside the work or on
// one of its own links or buttons, or on a work in a scape, which opens. Turned sideways, a phone starts alone.
export default function useTaps({ host, onWork, onDouble, single }) {
  const [alone, setAlone] = useState(() => matchMedia(SIDEWAYS).matches);
  const latest = useRef(null); latest.current = { onWork, onDouble, single };
  useEffect(() => {
    const node = host.current;
    if (!node) return undefined;
    const phone = matchMedia(PHONE), sideways = matchMedia(SIDEWAYS), touches = new Set();
    let tap = null, last = null, waiting = 0;
    const at = event => ({ x: event.clientX, y: event.clientY });
    const near = (a, b, slop) => Math.hypot(a.x - b.x, a.y - b.y) < slop;
    const down = event => {
      if (event.pointerType !== 'touch' || !node.contains(event.target) || event.target.closest('a[href], button, summary, input, select, textarea, [data-enterable]')) return;
      touches.add(event.pointerId);
      tap = touches.size === 1 && latest.current.onWork(event) ? { id: event.pointerId, point: at(event), time: event.timeStamp } : null;
    };
    const up = event => {
      touches.delete(event.pointerId);
      if (tap?.id !== event.pointerId) return;
      const { point, time } = tap;
      tap = null;
      if (!near(point, at(event), 8) || event.timeStamp - time > 350) return;
      clearTimeout(waiting);
      if (last && event.timeStamp - last.time < DOUBLE_MS && near(last.point, point, DOUBLE_SLOP)) {
        last = null;
        latest.current.onDouble(event);
        return;
      }
      last = { point, time: event.timeStamp };
      if (phone.matches && latest.current.single) waiting = setTimeout(() => setAlone(current => !current), DOUBLE_MS);
    };
    const cancel = event => { touches.delete(event.pointerId); tap = null; };
    const leave = () => { if (!phone.matches) setAlone(false); };
    const turn = () => setAlone(sideways.matches);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', cancel, true);
    phone.addEventListener('change', leave);
    sideways.addEventListener('change', turn);
    return () => {
      clearTimeout(waiting);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel, true);
      phone.removeEventListener('change', leave);
      sideways.removeEventListener('change', turn);
    };
  }, [host]);
  // The header and tabs belong to the page around the Gallery.
  useEffect(() => {
    if (!alone) return undefined;
    document.documentElement.dataset.galleryAlone = '';
    return () => { delete document.documentElement.dataset.galleryAlone; };
  }, [alone]);
  return alone;
}
