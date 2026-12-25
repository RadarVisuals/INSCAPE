import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_GAP, pageCount, pageSize } from './writingPages.js';

export function flowStyle(size) {
  const width = size.width - 2 * size.padding;
  return { left: size.padding, top: size.padding, width, height: size.height - 2 * size.padding,
    columnWidth: width, columnGap: 2 * size.padding + PAGE_GAP,
    '--page-text-height': size.height - 2 * size.padding + 'px', '--page-padding': size.padding + 'px' };
}

function useRoom(ref) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const measure = () => {
      const next = pageSize({ width: ref.current.clientWidth, height: ref.current.clientHeight });
      setSize(current => current && Object.keys(next).every(key => current[key] === next[key]) ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// How many pages the words of an entry fill, in the room there is. `revision`
// goes up each time they are laid out again.
export function useLoosePages({ article, introduction }) {
  const room = useRef(null), flow = useRef(null);
  const size = useRoom(room);
  const [count, setCount] = useState(1);
  const [revision, setRevision] = useState(0);
  const measure = useCallback(() => {
    if (!size || !flow.current) return;
    setCount(pageCount(flow.current.scrollWidth, size));
    setRevision(value => value + 1);
  }, [size]);
  useLayoutEffect(measure, [measure, article, introduction]);
  useEffect(() => {
    let mounted = true;
    document.fonts?.ready.then(() => { if (mounted) measure(); });
    return () => { mounted = false; };
  }, [measure]);
  return { room, flow, size, count, revision, measure };
}

// Loose pages, one at a time, with the way to the next one below. The article
// is one text in columns as wide as a page, so the browser breaks the pages.
export default function WritingPages({ pages: { room, flow, size, count }, current, onTurn, windowProps, flowProps, children }) {
  return <>
    <div className="writing-stage-room" ref={room}>
      <article className="writing-window" aria-label="Article" style={size ? { height: size.height } : undefined} {...windowProps}>
        <div className="writing-turning" style={size ? { transform: `translateX(${-current * size.step}px)` } : undefined}>
          {size && Array.from({ length: count }, (_, index) => <div key={index} className="writing-page" aria-hidden="true"
            style={{ left: index * size.step, width: size.width, height: size.height }} />)}
          <div className="writing-flow" ref={flow} style={size ? flowStyle(size) : undefined} {...flowProps}>{children}</div>
        </div>
      </article>
    </div>
    <div className="writing-pages">
      <button type="button" aria-label="Previous page" disabled={current === 0} onClick={() => onTurn(-1)}>
        <ChevronLeft size={18} aria-hidden="true" /></button>
      <span role="status">{`${current + 1} of ${count}`}</span>
      <button type="button" aria-label="Next page" disabled={current >= count - 1} onClick={() => onTurn(1)}>
        <ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  </>;
}
