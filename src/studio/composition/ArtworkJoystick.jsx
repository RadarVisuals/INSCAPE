import { useEffect, useRef } from 'react';
import { joystickState } from './artworkJoystick.js';

// For a thumb in the bottom left corner: it presses the arrow keys of the work.
export default function ArtworkJoystick({ onSteer }) {
  const pad = useRef(null), thumb = useRef(null), pressed = useRef('');
  const move = (x, y) => {
    const { keys, knob } = joystickState(x, y);
    pad.current?.style.setProperty('--thumb-x', `${knob.x}px`);
    pad.current?.style.setProperty('--thumb-y', `${knob.y}px`);
    if (keys.join() === pressed.current) return;
    pressed.current = keys.join();
    onSteer(keys);
  };
  const follow = event => {
    if (event.pointerId !== thumb.current) return;
    const { left, top, width, height } = pad.current.getBoundingClientRect();
    move(event.clientX - left - width / 2, event.clientY - top - height / 2);
  };
  const release = event => {
    if (event.pointerId !== thumb.current) return;
    thumb.current = null;
    move(0, 0);
  };
  useEffect(() => () => onSteer([]), [onSteer]);
  return <div ref={pad} className="artwork-joystick" aria-hidden="true"
    onPointerDown={event => {
      if (thumb.current !== null) return;
      thumb.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event);
    }}
    onPointerMove={follow} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onContextMenu={event => event.preventDefault()} />;
}
