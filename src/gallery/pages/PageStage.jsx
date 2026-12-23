import { memo, useContext, useLayoutEffect, useState } from 'react';
import { ArtworkPaused } from '../../artwork/ArtworkPaused.js';
import NativeComposition from '../NativeComposition.jsx';
import { pagePlace, pageRoute } from './pageRoute.js';
import './pageStage.css';

const EDGE = 28; // What shows of the pages around this one, in pixels.
const GAP = 16;

const Page = memo(function Page({ page }) { return <NativeComposition composition={page} interactive fit="whole" />; });

// The largest page that leaves the edges of its neighbours in view, and how far
// its neighbours lie from it. `margin` is the empty rim of a page, as a part of
// its width: that counts as space between two pages.
export function stageLayout({ width, height }, { aspect, margin }, groups, density = 1) {
  const beside = groups.some(group => group.pages.length > 1), below = groups.length > 1;
  const reserve = 2 * (EDGE + GAP);
  const across = beside ? Math.min(width, (width - reserve) / (1 - 2 * margin)) : width;
  const down = below ? Math.min(height, (height - reserve) / (1 - 2 * margin * aspect)) : height;
  const pageWidth = Math.floor(Math.max(1, Math.min(across, down * aspect))), pageHeight = pageWidth / aspect;
  // Whole screen pixels, so a page that moved is as sharp as one that did not.
  const whole = value => Math.round(value * density) / density, rim = margin * pageWidth;
  return { width: pageWidth, height: pageHeight, left: whole((width - pageWidth) / 2), top: whole((height - pageHeight) / 2),
    stepX: whole((width + pageWidth) / 2 - EDGE - rim), stepY: whole((height + pageHeight) / 2 - EDGE - rim) };
}

function useSize(node) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const measure = () => setSize({ width: node.current.clientWidth, height: node.current.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node.current);
    return () => observer.disconnect();
  }, [node]);
  return size;
}

// One page whole, with the edges of the next work and the next group around it.
// Only the pages one step away are mounted, and only this one is alive.
export default function PageStage({ stage, groups, journey, pageAt, shape }) {
  const { index, shown, mounted, moving, still, go } = journey;
  const size = useSize(stage), layout = size?.width > 0 && size.height > 0 && stageLayout(size, shape, groups, globalThis.devicePixelRatio);
  const heldStill = useContext(ArtworkPaused);
  const { next, previous, down, up } = pageRoute(groups, index);
  // A page above may be the last one read of its group: Up still goes to its first.
  const target = ({ x, y }) => y > 0 ? down : y < 0 ? up : x > 0 ? next : previous;
  return <div ref={stage} className="page-stage" data-still={still || undefined} data-moving={moving || undefined}>
    {layout && mounted.map(page => {
      const place = pagePlace(groups, shown, mounted, index, page), current = page === index;
      const hidden = !moving && Math.abs(place.x) + Math.abs(place.y) > 1;
      return <div key={page} className="page-stage-page" data-page={page} data-current={current || undefined} data-hidden={hidden || undefined}
        style={{ left: layout.left, top: layout.top, width: layout.width, height: layout.height,
          transform: `translate(${place.x * layout.stepX}px, ${place.y * layout.stepY}px)` }}>
        <div inert={current ? undefined : ''}>
          <ArtworkPaused.Provider value={heldStill || !current || moving}><Page page={pageAt(page)} /></ArtworkPaused.Provider>
        </div>
        {!current && !hidden && <button type="button" className="page-stage-edge" tabIndex={-1} aria-hidden="true" onClick={() => go(target(place))} />}
      </div>;
    })}
  </div>;
}
