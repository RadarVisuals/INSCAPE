import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { PRESENTATION_EASING } from './useCanvasPresentationMotion.js';
import GridCard from './CompositionOverviewCard.jsx';
import './compositionOverviewGrid.css';

// One accessible collection of cards. Only cards near the viewport paint a preview.
export default function CompositionOverviewGrid({ selection, revealSelected, items, onOpen, onEdit, removeAction, onDeleteDraft, onManage, selectedId, hostRef: root, cardSize, arranging, onFinishArrange, onReorder, memory, movingCanvasId }) {
  const cycle = useRef(null);
  const [revealed, setRevealed] = useState(null);
  const [visibleIds, setVisibleIds] = useState(() => new Set());
  const [drag, setDrag] = useState(null), [announcement, setAnnouncement] = useState('');
  const dragging = useRef(null), previous = useRef(new Map()), motions = useRef([]), dropFrame = useRef(0);
  const [preparationSize, setPreparationSize] = useState(0);
  const initialSelection = useRef(selectedId);
  const reorder = (id, targetId) => {
    const ids = items.map(item => item.id), from = ids.indexOf(id), to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ...ids.splice(from, 1)); onReorder(ids);
  };
  const move = (id, amount) => {
    const index = items.findIndex(item => item.id === id), next = items[index + amount];
    if (next) reorder(id, next.id);
  };
  const endDrag = (commit, event) => {
    if (event && dragging.current && event.pointerId !== dragging.current.pointer) return;
    const current = dragging.current; dragging.current = null; setDrag(null);
    if (current && event?.target.hasPointerCapture?.(event.pointerId)) event.target.releasePointerCapture(event.pointerId);
    // Finish pointer capture before moving the dragged DOM node.
    if (commit && current) dropFrame.current = requestAnimationFrame(() => reorder(current.id, current.target));
  };
  useLayoutEffect(() => {
    const cards = [...cycle.current.querySelectorAll('.composition-overview-card')];
    const current = new Map(cards.map(card => [card.dataset.cardId, card.getBoundingClientRect()]));
    motions.current.forEach(animation => animation.cancel()); motions.current = [];
    if (arranging && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (const card of cards) {
      const before = previous.current.get(card.dataset.cardId), after = current.get(card.dataset.cardId);
      if (before && (before.left !== after.left || before.top !== after.top)) motions.current.push(card.animate([
        { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` }, { transform: 'none' },
      ], { duration: 600, easing: PRESENTATION_EASING }));
    }
    previous.current = current;
    if (arranging) setAnnouncement(items.map((item, index) => `${index + 1}. ${item.name}`).join(', '));
  }, [items, arranging, cardSize]);
  useEffect(() => () => { motions.current.forEach(animation => animation.cancel()); cancelAnimationFrame(dropFrame.current); }, []);
  useEffect(() => {
    const node = root.current;
    const claimDrag = event => { if (event.target.closest('.composition-overview-drag')) event.preventDefault(); };
    node.addEventListener('touchstart', claimDrag, { passive: false });
    return () => node.removeEventListener('touchstart', claimDrag);
  }, [root]);

  // Restore the scroll position, and on return make sure the last viewed scape is in view.
  useLayoutEffect(() => {
    const host = root.current;
    const measure = () => setPreparationSize(host.clientHeight);
    measure();
    host.scrollTop = memory?.scroll?.grid || 0;
    if (initialSelection.current && revealSelected) {
      cycle.current.querySelector(`[data-card-id="${CSS.escape(initialSelection.current)}"]`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      initialSelection.current = null;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [root, memory, revealSelected]);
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
      intersecting.set(card, box.right > bounds.left && box.left < bounds.right && box.bottom > bounds.top && box.top < bounds.bottom);
      observer.observe(card);
    }
    updateVisible();
    return () => observer.disconnect();
  }, [items, root, preparationSize]);
  const rememberScroll = () => {
    if (memory) memory.scroll = { ...memory.scroll, grid: root.current.scrollTop };
  };
  const handleGridKey = event => {
    if (event.key === 'Escape' && arranging) {
      event.preventDefault();
      if (dragging.current) endDrag(false);
      else onFinishArrange();
    }
  };
  const gallery = <section className="composition-overview-gallery" aria-label="Scapes" ref={root}
    style={{ '--gallery-count': items.length }} data-card-size={cardSize} data-arranging={arranging || undefined} onScroll={rememberScroll}
    onKeyDown={handleGridKey}
    onPointerMove={event => {
      if (!dragging.current || dragging.current.pointer !== event.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-card-id]');
      if (hit && root.current.contains(hit)) dragging.current.target = hit.dataset.cardId;
      const bounds = root.current.getBoundingClientRect();
      if (event.clientY < bounds.top + 60) root.current.scrollTop -= 24;
      if (event.clientY > bounds.bottom - 60) root.current.scrollTop += 24;
      setDrag({ ...dragging.current, x: event.clientX, y: event.clientY });
    }}
    onPointerUp={event => endDrag(true, event)} onPointerCancel={event => endDrag(false, event)} onLostPointerCapture={event => endDrag(false, event)}
    onWheel={() => setRevealed(null)} onTouchMove={() => setRevealed(null)}>
    <div ref={cycle} className="composition-overview-cycle">
      {items.map((item, index) => <GridCard selection={selection} key={item.id} item={item} visible={visibleIds.has(item.id)} selected={selectedId === item.id} moving={movingCanvasId === item.id}
        arranging={arranging} index={index} count={items.length} onMove={move} dropTarget={drag?.target === item.id && drag.id !== item.id}
        onDrag={(event, id) => {
          if (event.button !== 0 || !event.isPrimary || dragging.current) return;
          if (event.pointerType === 'mouse') event.preventDefault();
          event.currentTarget.focus(); root.current.setPointerCapture(event.pointerId);
          dragging.current = { id, target: id, pointer: event.pointerId, name: item.name, x: event.clientX, y: event.clientY };
          setDrag(dragging.current);
        }}
        onOpen={onOpen} onEdit={onEdit} onRemove={removeAction?.(item.id)} onDeleteDraft={onDeleteDraft} onManage={onManage} revealed={revealed === item.id} onReveal={() => setRevealed(item.id)} />)}
    </div>
    {drag && <div className="composition-overview-drag-label" style={{ left: drag.x + 16, top: drag.y + 12 }}>{drag.name}</div>}
    <p className="composition-overview-announcement" role="status">{announcement}</p>
  </section>;
  return <>
    {arranging && <div className="composition-overview-arrange-help"><span>Drag to arrange</span>
      <button type="button" onKeyDown={handleGridKey} onClick={onFinishArrange}><Check size={16} />Done</button></div>}
    {gallery}
  </>;
}
