import { useEffect, useLayoutEffect, useRef } from 'react';
import CanvasExplorer from './CanvasExplorer.jsx';
import './compositionIndex.css';
import './visitorWorksList.css';

// Where a scape's camera is remembered while the Gallery is open.
export const cameraMemoryKey = (scape, model) =>
  `${scape.draft.profileAddress}:${scape.id}:${JSON.stringify(model.area)}`;

// One published work at a time. The Gallery has no list beside the work:
// you step to the previous or next work, round and round.
export default function CompositionIndex({ framing, items, selected, model, profile, onSelect, memory: workspaceMemory }) {
  const inspector = useRef(null);
  const previousWork = useRef(selected.id);
  useLayoutEffect(() => {
    const changed = previousWork.current !== selected.id;
    previousWork.current = selected.id;
    if (!changed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const artwork = inspector.current?.querySelector('.composition-explorer-viewport > .composition-overview-preview');
    const reveal = artwork?.animate([{ opacity: 0.78 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    return () => reveal?.cancel();
  }, [selected.id]);
  const localMemories = useRef(new Map());
  const memories = workspaceMemory?.cameras || localMemories.current;
  const profileAddress = selected.draft.profileAddress;
  const key = cameraMemoryKey(selected, model);
  if (!memories.has(key)) memories.set(key, { current: null });
  const memory = memories.get(key);
  useEffect(() => {
    const retained = new Set(items.map(item => `${profileAddress}:${item.id}:`));
    for (const id of memories.keys()) {
      if (![...retained].some(prefix => id.startsWith(prefix))) memories.delete(id);
    }
  }, [items, profileAddress, memories]);
  const current = Math.max(0, items.findIndex(item => item.id === selected.id));
  const position = items.length > 1 ? `${current + 1} / ${items.length}` : '';
  const step = items.length > 1
    ? offset => onSelect(items[(current + offset + items.length) % items.length].id)
    : undefined;
  return <div className="composition-index">
    <div className="composition-index-body">
      <section className="composition-index-main" ref={inspector}>
        <CanvasExplorer key={key} artist={profile?.name} step={step} position={position}
          selected={selected} model={model} memory={memory} framing={framing} />
      </section>
    </div>
  </div>;
}
