import { useLayoutEffect, useRef } from 'react';

// A room of Studio, under its breadcrumb (StudioBreadcrumb.jsx). It opens at the
// top, and takes the keyboard over from the breadcrumb, so that its
// keys scroll. Give it a key for each room.
export default function StudioRoom({ className = '', children }) {
  const room = useRef(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active?.closest('.studio-breadcrumb')) room.current.focus({ preventScroll: true });
  }, []);
  return <main ref={room} tabIndex={-1} className={`studio-overview ${className}`.trim()}>{children}</main>;
}
