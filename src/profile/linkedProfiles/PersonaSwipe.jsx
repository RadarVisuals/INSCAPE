import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useProfileIdentity } from '../identity/state/useProfileIdentity.js';
import { shortProfileAddress } from '../identity/domain/profileIdentity.js';
import './personaSwipe.css';

const SWIPE_DISTANCE = 56;
// A quick flick changes the card too, even when it travels less far.
const FLICK_DISTANCE = 16;
const FLICK_SPEED = 0.45; // px per ms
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
    setOffset(follow(dx, root.current?.offsetWidth || 300));
  };
  const onPointerEnd = event => {
    const gesture = start.current;
    if (gesture && gesture.id !== event.pointerId) return;
    start.current = null;
    if (!gesture?.horizontal) return;
    event.stopPropagation();
    const dx = event.clientX - gesture.x;
    // A pause before letting go is no flick.
    const speed = event.timeStamp - gesture.time > 100 ? 0 : gesture.speed;
    const flick = Math.abs(dx) >= FLICK_DISTANCE && Math.abs(speed) >= FLICK_SPEED && Math.sign(speed) === Math.sign(dx);
    setOffset(0);
    if (Math.abs(dx) >= SWIPE_DISTANCE || flick) step(dx < 0 ? 1 : -1);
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

  // The whole card moves, its frame and founder veil included, so it reads
  // as one card leaving and another arriving rather than content sliding
  // behind a window. In a bento that is the cell around the card.
  const root = useRef(null);
  const style = cardStyle(moving, offset);
  const dragging = offset !== 0, entering = moving?.phase === 'enter';
  useLayoutEffect(() => {
    const node = root.current?.closest('.composition-document-cell') || root.current;
    if (!node) return undefined;
    node.classList.add('persona-swipe-moves');
    for (const [name, value] of Object.entries(style)) node.style.setProperty(name, value);
    node.toggleAttribute('data-persona-dragging', dragging);
    node.toggleAttribute('data-persona-entering', entering);
    node.toggleAttribute('data-persona-away', Boolean(moving) || dragging);
    return undefined;
  });
  useLayoutEffect(() => () => {
    const node = root.current?.closest('.composition-document-cell') || root.current;
    if (!node) return;
    node.classList.remove('persona-swipe-moves');
    for (const name of ['--persona-shift', '--persona-fade', '--persona-tilt', '--persona-depth']) node.style.removeProperty(name);
    for (const name of ['data-persona-dragging', 'data-persona-entering', 'data-persona-away']) node.removeAttribute(name);
  }, []);
  const other = shown > 0 ? personas[shown] : null;
  return <div ref={root} className="persona-swipe"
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

// How far the card follows the hand: freely at first, then ever more
// reluctantly, never further than a quarter of its own width. The card
// stays in its place in the bento and only leans out of it.
const REACH = 0.25;
function follow(dx, width) {
  const limit = width * REACH;
  return limit * Math.tanh(dx * 0.6 / limit);
}

// Leaving and arriving, the card travels a little further than a drag can
// take it, so a swipe always carries on in its own direction.
function cardStyle(moving, offset) {
  // Like a card from a hand: it tips a little toward where it goes and
  // sinks back as it leaves, and rises up flat as the next one arrives.
  if (moving?.phase === 'leave') return { '--persona-shift': `${-moving.direction * 32}%`, '--persona-fade': 0,
    '--persona-tilt': `${-moving.direction * 4}deg`, '--persona-depth': 0.92 };
  if (moving?.phase === 'enter') return { '--persona-shift': `${moving.direction * 32}%`, '--persona-fade': 0,
    '--persona-tilt': `${moving.direction * 4}deg`, '--persona-depth': 0.92 };
  const lean = Math.abs(offset) / 400;
  // Solid while it is held: nothing behind it shows through.
  return { '--persona-shift': `${offset}px`, '--persona-fade': 1,
    '--persona-tilt': `${offset / 40}deg`, '--persona-depth': 1 - Math.min(lean * 0.2, 0.04) };
}
