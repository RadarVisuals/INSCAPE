import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useProfileIdentity } from '../identity/state/useProfileIdentity.js';
import { shortProfileAddress } from '../identity/domain/profileIdentity.js';
import './personaSwipe.css';

const SWIPE_DISTANCE = 56;
const LEAVE_MS = 220;

function usePersonaName(address) {
  const identity = useProfileIdentity(address);
  return identity?.name || shortProfileAddress(address);
}

function PersonaDot({ address, current, onSelect }) {
  const name = usePersonaName(address);
  return <button type="button" className="persona-swipe-dot" aria-current={current || undefined}
    aria-label={current ? `${name}, shown now` : `Show ${name}`} title={name}
    onClick={current ? undefined : onSelect} />;
}

function VisitPersona({ address, onVisit }) {
  const name = usePersonaName(address);
  return <button type="button" className="persona-swipe-visit"
    aria-label={`Go to ${name}`} title={`Go to ${name}`}
    onClick={() => onVisit(address)}>
    <ArrowUpRight size={16} aria-hidden="true" />
  </button>;
}

// The profile tile of a maker with linked profiles: swipe it sideways, or tap
// a dot, to show the card of the same person's other persona right here. A
// small arrow on that card takes the visitor to that persona's page.
// `personas` lists this page's own profile first; `shown` is the index of the
// card on view.
export default function PersonaSwipe({ personas, shown, onShow, onVisit, children }) {
  const start = useRef(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  // While the card changes: the side it moves to, and whether it is leaving
  // or coming back in from the other side.
  const [moving, setMoving] = useState(null);

  const show = (index, direction) => {
    if (moving || index === shown) return;
    setMoving({ phase: 'leave', direction });
    setTimeout(() => {
      onShow(index);
      setMoving({ phase: 'enter', direction });
      requestAnimationFrame(() => requestAnimationFrame(() => setMoving(null)));
    }, LEAVE_MS);
  };
  const step = direction => show((shown + direction + personas.length) % personas.length, direction);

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
    if (event.button !== 0 || moving) return;
    start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, horizontal: null };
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
    setOffset(dx);
  };
  const onPointerEnd = event => {
    const gesture = start.current;
    if (gesture && gesture.id !== event.pointerId) return;
    start.current = null;
    if (!gesture?.horizontal) return;
    event.stopPropagation();
    const dx = event.clientX - gesture.x;
    setOffset(0);
    if (Math.abs(dx) >= SWIPE_DISTANCE) step(dx < 0 ? 1 : -1);
  };
  const onKeyDown = event => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    }
  };
  const onClickCapture = event => {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
    dragged.current = false;
  };

  const style = cardStyle(moving, offset);
  const other = shown > 0 ? personas[shown] : null;
  return <div className="persona-swipe" style={style}
    data-entering={moving?.phase === 'enter' || undefined}
    data-dragging={offset !== 0 || undefined}
    tabIndex={0} role="group" aria-roledescription="persona"
    aria-label="Swipe for the maker's other profiles"
    onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
    onLostPointerCapture={event => { if (start.current?.id === event.pointerId) drop(); }}
    onClickCapture={onClickCapture} onKeyDown={onKeyDown}
    onDragStart={event => event.preventDefault()}>
    <div className="persona-swipe-card">{children}</div>
    {other && <VisitPersona key={other} address={other} onVisit={onVisit} />}
    <nav className="persona-swipe-dots" aria-label="This maker's profiles">
      {personas.map((persona, index) => <PersonaDot key={persona} address={persona}
        current={index === shown}
        onSelect={() => show(index, index > shown ? 1 : -1)} />)}
    </nav>
  </div>;
}

function cardStyle(moving, offset) {
  if (moving?.phase === 'leave') return { '--persona-shift': `${-moving.direction * 40}%`, '--persona-fade': 0 };
  if (moving?.phase === 'enter') return { '--persona-shift': `${moving.direction * 40}%`, '--persona-fade': 0 };
  const fade = 1 - Math.min(Math.abs(offset) / 400, 0.4);
  return { '--persona-shift': `${offset}px`, '--persona-fade': fade };
}
