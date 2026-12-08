import { useLayoutEffect, useRef, useState } from 'react';
import GridCard from './CompositionOverviewCard.jsx';
import './compositionOverviewGrid.css';

// One accessible collection of cards. Only cards near the viewport paint a preview.
export default function CompositionOverviewGrid({ items, onOpen, selectedId, hostRef: root, cardSize, memory }) {
  const cycle = useRef(null);
  const [revealed, setRevealed] = useState(null);
  const [visibleIds, setVisibleIds] = useState(() => new Set());
  const [preparationSize, setPreparationSize] = useState(0);
  const initialSelection = useRef(selectedId);

  // Restore the scroll position, and on return make sure the last viewed scape is in view.
  useLayoutEffect(() => {
    const host = root.current;
    const measure = () => setPreparationSize(host.clientHeight);
    measure();
    host.scrollTop = memory?.scroll?.grid || 0;
    if (initialSelection.current) {
      cycle.current.querySelector(`[data-card-id="${CSS.escape(initialSelection.current)}"]`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      initialSelection.current = null;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [root, memory]);
  useLayoutEffect(() => {
    const intersecting = new Map();
    const updateVisible = () => {
      const next = new Set([...intersecting].filter(([, near]) => near).map(([card]) => card.dataset.cardId));
      setVisibleIds(current => current.size === next.size && [...next].every(id => current.has(id)) ? current : next);
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) intersecting.set(entry.target, entry.isIntersecting);
      updateVisible();
    }, { root: root.current, rootMargin: `${preparationSize}px` });
    // The first observer delivery can follow a paint. Seed only the cards in
    // the restored viewport so switching layouts never exposes empty tiles.
    const bounds = root.current.getBoundingClientRect();
    for (const card of root.current.querySelectorAll('.composition-overview-card')) {
      const box = card.getBoundingClientRect();
      const inView = box.right > bounds.left && box.left < bounds.right
        && box.bottom > bounds.top && box.top < bounds.bottom;
      intersecting.set(card, inView);
      observer.observe(card);
    }
    updateVisible();
    return () => observer.disconnect();
  }, [items, root, preparationSize]);
  const rememberScroll = () => {
    if (memory) memory.scroll = { ...memory.scroll, grid: root.current.scrollTop };
  };
  return <section className="composition-overview-gallery" aria-label="Scapes" ref={root}
    style={{ '--gallery-count': items.length }} data-card-size={cardSize} onScroll={rememberScroll}
    onWheel={() => setRevealed(null)} onTouchMove={() => setRevealed(null)}>
    <div ref={cycle} className="composition-overview-cycle">
      {items.map(item => <GridCard key={item.id} item={item} visible={visibleIds.has(item.id)}
        selected={selectedId === item.id} onOpen={onOpen}
        revealed={revealed === item.id} onReveal={() => setRevealed(item.id)} />)}
    </div>
  </section>;
}
