import { useRef, useState } from 'react';
import { useProfileIdentity } from '../identity/state/useProfileIdentity.js';
import { shortProfileAddress } from '../identity/domain/profileIdentity.js';
import { useLinkedPersonas } from './LinkedProfiles.jsx';
import './personaSwipe.css';

const SWIPE_DISTANCE = 56;
const LEAVE_MS = 220;

function PersonaDot({ address, current, onSelect }) {
  const identity = useProfileIdentity(address);
  const name = identity?.name || shortProfileAddress(address);
  return <button type="button" className="persona-swipe-dot" aria-current={current || undefined}
    aria-label={current ? `${name}, shown now` : `Open ${name}`} title={name}
    onClick={current ? undefined : onSelect} />;
}

// The profile tile of a maker with linked profiles: swipe it sideways, or tap a
// dot, to open the same person's other persona.
export default function PersonaSwipe({ address, children }) {
  const linked = useLinkedPersonas(address);
  const start = useRef(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  const [leaving, setLeaving] = useState(0);
  if (!linked) return children;
  const { personas, visit } = linked;

  const open = (index, direction) => {
    if (leaving) return;
    setLeaving(direction);
    setTimeout(() => visit(personas[index]), LEAVE_MS);
  };
  const step = direction => open((personas.length + direction) % personas.length, direction);

  const onPointerDown = event => {
    if (event.button !== 0 || leaving) return;
    start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, horizontal: null };
    dragged.current = false;
  };
  const onPointerMove = event => {
    const gesture = start.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (gesture.horizontal === null && Math.hypot(dx, dy) > 8) {
      gesture.horizontal = Math.abs(dx) > Math.abs(dy);
      if (gesture.horizontal) event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!gesture.horizontal) return;
    // The bento's own cell swipe must not take this gesture as well.
    event.stopPropagation();
    dragged.current = true;
    setOffset(dx);
  };
  const onPointerEnd = event => {
    const gesture = start.current;
    start.current = null;
    if (!gesture?.horizontal) return;
    event.stopPropagation();
    const dx = event.clientX - gesture.x;
    setOffset(0);
    if (Math.abs(dx) >= SWIPE_DISTANCE) step(dx < 0 ? 1 : -1);
  };
  const onKeyDown = event => {
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
  };

  const style = leaving
    ? { '--persona-shift': `${-leaving * 40}%`, '--persona-fade': 0 }
    : { '--persona-shift': `${offset}px`, '--persona-fade': 1 - Math.min(Math.abs(offset) / 400, 0.4) };
  return <div className="persona-swipe" data-leaving={leaving || undefined} data-dragging={offset !== 0 || undefined}
    style={style} tabIndex={0} role="group" aria-roledescription="persona" aria-label="Swipe for the maker's other profiles"
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
    onClickCapture={event => { if (dragged.current) { event.preventDefault(); event.stopPropagation(); dragged.current = false; } }}
    onKeyDown={onKeyDown}>
    <div className="persona-swipe-card">{children}</div>
    <nav className="persona-swipe-dots" aria-label="This maker's profiles">
      {personas.map((persona, index) => <PersonaDot key={persona} address={persona} current={index === 0}
        onSelect={() => open(index, 1)} />)}
    </nav>
  </div>;
}
