import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { clampCamera, zoomCamera, RESTING } from './compositionExplore.js';

const WHEEL_ZOOM = 0.0025, BUTTON_ZOOM = 1.6;
// A turn to a detail glides; dragging and zooming follow the hand.
const GLIDE = 'transform .9s cubic-bezier(.6, 0, .2, 1)';

const resting = camera => camera.scale === 1 && camera.x === 0 && camera.y === 0;

// A work the visitor explores in its cell, as in the Gallery's viewer: drag
// it, zoom with Ctrl + wheel or a pinch, double-click to return. Cells on the
// page that show a detail of it turn the camera here through `request`.
// The cell keeps its explorer from one `page` of a room to the next, so the
// work travels with it; each page shows the work whole again.
export default function CompositionCellExplorer({ size, radius, zIndex, label, request, page, children }) {
  const node = useRef(null);
  const [camera, setCamera] = useState(RESTING), [glide, setGlide] = useState(false);
  const pointers = useRef(new Map());
  const move = useCallback((next, smooth = false) => {
    setGlide(smooth);
    setCamera(previous => clampCamera(typeof next === 'function' ? next(previous) : next, size));
  }, [size]);
  // A turn is made once, when it is asked: not again when the cell is drawn
  // anew, and not when the visitor comes back to the page it was asked on.
  const answered = useRef(request);
  useEffect(() => {
    if (!request || request === answered.current) return;
    answered.current = request;
    move(request.camera, true);
  }, [request, move]);
  // A layout effect: the camera is back before Motion measures the page's
  // cells for their way there, which it does right after this commit.
  useLayoutEffect(() => {
    setGlide(false);
    setCamera(RESTING);
  }, [page]);
  // A point of the cell under the pointer, in the cell's own pixels.
  const pointIn = useCallback((clientX, clientY) => {
    const box = node.current.getBoundingClientRect(), ratio = box.width / node.current.offsetWidth || 1;
    return { x: (clientX - box.left) / ratio, y: (clientY - box.top) / ratio };
  }, []);

  useEffect(() => {
    const element = node.current;
    const wheel = event => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      move(previous => zoomCamera(previous, Math.exp(-event.deltaY * WHEEL_ZOOM), pointIn(event.clientX, event.clientY), size));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [move, pointIn, size]);

  const down = event => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const drag = event => {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const ratio = node.current.getBoundingClientRect().width / node.current.offsetWidth || 1;
    if (pointers.current.size === 1) {
      const dx = (event.clientX - last.x) / ratio, dy = (event.clientY - last.y) / ratio;
      move(previous => ({ ...previous, x: previous.x + dx, y: previous.y + dy }));
    } else {
      // Two fingers: the distance between them zooms about their middle.
      const [a, b] = [...pointers.current.values()];
      const other = a === last ? b : a;
      const spread = Math.hypot(last.x - other.x, last.y - other.y), next = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (spread > 0) move(previous => zoomCamera(previous, next / spread, pointIn((event.clientX + other.x) / 2, (event.clientY + other.y) / 2), size));
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const up = event => { pointers.current.delete(event.pointerId); };
  const keys = event => {
    const zoom = { '+': BUTTON_ZOOM, '=': BUTTON_ZOOM, '-': 1 / BUTTON_ZOOM }[event.key];
    const pan = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (zoom) move(previous => zoomCamera(previous, zoom, { x: size.width / 2, y: size.height / 2 }, size), true);
    else if (pan && !resting(camera)) move(previous => ({ ...previous, x: previous.x + pan[0] * size.width / 4, y: previous.y + pan[1] * size.height / 4 }), true);
    else if (event.key === '0') move(RESTING, true);
    else return;
    event.preventDefault(); event.stopPropagation();
  };

  return <div ref={node} className="composition-explore" data-explore data-moved={!resting(camera) || undefined} tabIndex={0} role="group"
    aria-label={`${label}: drag to look around, Ctrl + wheel or + and − to zoom, 0 to return`}
    style={{ borderRadius: radius, zIndex }} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
    onDoubleClick={() => move(RESTING, true)} onKeyDown={keys}>
    <div className="composition-explore-view" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
      transition: glide ? GLIDE : 'none' }}>{children}</div>
    {!resting(camera) && <button type="button" className="composition-explore-return" aria-label="Show the whole work" title="Show the whole work"
      onPointerDown={event => event.stopPropagation()} onClick={() => move(RESTING, true)}><RotateCcw aria-hidden="true" /></button>}
  </div>;
}
