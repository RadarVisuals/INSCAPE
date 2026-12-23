import { memo, useContext, useLayoutEffect, useState } from 'react';
import { ArtworkPaused } from '../../artwork/ArtworkPaused.js';
import NativeComposition from '../NativeComposition.jsx';
import { pagePlace, pageRoute } from './pageRoute.js';
import { stageLayout } from './pageStageLayout.js';
import './pageStage.css';

const Page = memo(function Page({ page }) { return <NativeComposition composition={page} interactive fit="whole" />; });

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
