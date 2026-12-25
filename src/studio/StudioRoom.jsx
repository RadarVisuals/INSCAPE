import { useLayoutEffect, useRef } from 'react';

// What stands under the words of the rooms (StudioRooms.jsx). It opens at the
// top, and takes the keyboard over from the word that opened it, so that its
// keys scroll. Give it a key for each room.
export default function StudioRoom({ className = '', children }) {
  const room = useRef(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active?.closest('.studio-rooms')) room.current.focus({ preventScroll: true });
  }, []);
  return <main ref={room} tabIndex={-1} className={`studio-overview ${className}`.trim()}>{children}</main>;
}
