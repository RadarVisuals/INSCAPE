import { useEffect, useRef, useState } from 'react';
import { usePersona } from './usePersona.js';
import './personaSwipe.css';

const SWIPE_DISTANCE = 56;
// A quick flick goes to the other profile too, even when it travels less far.
const FLICK_DISTANCE = 16;
const FLICK_SPEED = 0.45; // px per ms

function PersonaDot({ address, current, onSelect }) {
  const { name } = usePersona(address);
  return <button type="button" className="persona-dot" aria-current={current || undefined}
    aria-label={current ? `${name}, shown now` : `Go to ${name}`} title={name}
    onClick={current ? undefined : onSelect} />;
}

// One dot for each of the maker's linked profiles, always in the same order,
// so the lit dot moves when the page does.
export function PersonaDots({ personas, address, onVisit }) {
  return <nav className="persona-dots" aria-label="This maker's profiles">
    {[...personas].sort().map(persona => <PersonaDot key={persona} address={persona}
      current={persona === address} onSelect={() => onVisit(persona)} />)}
  </nav>;
}

// The profile tile of a maker with linked profiles: swipe it sideways, or use
// the arrow keys, to go to the same person's other profile. The whole page
// changes with it (personaSlide.js). `personas` lists this page's own first.
export default function PersonaSwipe({ personas, onVisit, children }) {
  const start = useRef(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  const step = direction => onVisit(personas[(direction + personas.length) % personas.length]);

  // A gesture whose release this card never saw (the button went up over
  // another element) must end anyway, or the card would follow the bare
  // pointer from then on.
  const drop = () => {
    if (!start.current) return;
    start.current = null;
    setOffset(0);
  };
  useEffect(() => {
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    window.addEventListener('blur', drop);
    return () => {
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', drop);
      window.removeEventListener('blur', drop);
    };
  }, []);

  const onPointerDown = event => {
    if (event.button !== 0) return;
    start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, horizontal: null,
      lastX: event.clientX, time: event.timeStamp, speed: 0 };
    dragged.current = false;
  };
  const onPointerMove = event => {
    const gesture = start.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    // The button is no longer held: the gesture is over.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) { drop(); return; }
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (gesture.horizontal === null) {
      if (Math.hypot(dx, dy) <= 8) {
        // Still undecided, but heading sideways: keep the bento's own cell
        // swipe from grabbing the pointer before this card can.
        if (Math.abs(dx) >= Math.abs(dy)) event.stopPropagation();
        return;
      }
      gesture.horizontal = Math.abs(dx) > Math.abs(dy);
      if (gesture.horizontal) {
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
      }
    }
    if (!gesture.horizontal) return;
    // The bento's own cell swipe must not take this gesture as well.
    event.stopPropagation();
    dragged.current = true;
    const dt = event.timeStamp - gesture.time;
    if (dt > 0) {
      const sample = (event.clientX - gesture.lastX) / dt;
      gesture.speed = dt > 80 ? sample : gesture.speed * 0.4 + sample * 0.6;
      gesture.lastX = event.clientX;
      gesture.time = event.timeStamp;
    }
    setOffset(follow(dx, event.currentTarget.offsetWidth || 300));
  };
  const onPointerEnd = event => {
    const gesture = start.current;
    if (gesture && gesture.id !== event.pointerId) return;
    start.current = null;
    // The release still reaches the bento's cell, so the cell swipe that
    // began with the same press ends too and does not follow the mouse.
    if (!gesture?.horizontal) return;
    const dx = event.clientX - gesture.x;
    // A pause before letting go is no flick.
    const speed = event.timeStamp - gesture.time > 100 ? 0 : gesture.speed;
    const flick = Math.abs(dx) >= FLICK_DISTANCE && Math.abs(speed) >= FLICK_SPEED && Math.sign(speed) === Math.sign(dx);
    setOffset(0);
    if (event.type !== 'pointercancel' && (Math.abs(dx) >= SWIPE_DISTANCE || flick)) step(dx < 0 ? 1 : -1);
  };
  const onKeyDown = event => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  };
  const onClickCapture = event => {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
    dragged.current = false;
  };

  return <div className="persona-swipe" style={{ '--persona-shift': `${offset}px` }}
    data-dragging={offset !== 0 || undefined}
    tabIndex={0} role="group" aria-roledescription="persona"
    aria-label="Swipe for the maker's other profiles"
    onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
    onLostPointerCapture={event => { if (start.current?.id === event.pointerId) drop(); }}
    onClickCapture={onClickCapture} onKeyDown={onKeyDown}
    onDragStart={event => event.preventDefault()}>
    <div className="persona-swipe-card">{children}</div>
  </div>;
}

// The card's content follows the hand only a little: freely at first, then
// ever more reluctantly, never more than a tenth of the card's width. So it
// never slides far behind the card's edge.
const REACH = 0.1;
function follow(dx, width) {
  const limit = width * REACH;
  return limit * Math.tanh(dx * 0.5 / limit);
}
