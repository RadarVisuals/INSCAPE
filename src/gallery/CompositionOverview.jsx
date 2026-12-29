import { useCallback, useEffect, useRef, useState } from 'react';
import { TilePictures } from '../studio/image/fittingPicture.js';
import { ArtworkPaused } from '../artwork/ArtworkPaused.js';
import CompositionOverviewGrid from './CompositionOverviewGrid.jsx';
import { DarkSurroundings } from '../studio/composition/CompositionPresentation.jsx';
import WorkViewer from './WorkViewer.jsx';
import { captureOverviewCanvas } from './workPlaces.js';
import './compositionOverview.css';

// The published Gallery: every scape at a glance, and one of them in the viewer
// above that. A visitor may arrive in the viewer; the grid then follows when
// they first go back to it.
export default function CompositionOverview({ items, selected, view, onViewChange, profile, onSelect, cardSize, cameraMemory: memory }) {
  const root = useRef(null), list = useRef(null);
  const viewing = view.layout === 'work';
  const [gridShown, setGridShown] = useState(!viewing);
  const [over, setOver] = useState(!viewing);
  const card = useCallback(id => root.current?.querySelector(`[data-card-id="${CSS.escape(id)}"]`), []);
  const origin = useCallback(id => {
    const tile = card(id), node = tile?.querySelector('.composition-overview-preview');
    if (!node) { tile?.scrollIntoView({ block: 'nearest' }); return null; }
    const box = node.getBoundingClientRect(), room = list.current.getBoundingClientRect();
    if (box.bottom <= room.top || box.top >= room.bottom) { tile.scrollIntoView({ block: 'nearest' }); return null; }
    return { node, capture: model => captureOverviewCanvas(node, model, '') };
  }, [card]);
  const open = id => {
    onSelect(id);
    setOver(true);
    onViewChange({ ...view, layout: 'work' });
  };
  const returning = useRef(false);
  const close = () => {
    returning.current = true;
    onViewChange({ ...view, layout: 'grid' });
  };
  useEffect(() => {
    if (viewing || !returning.current) return;
    returning.current = false;
    card(selected.id)?.querySelector('.composition-overview-card-open')?.focus({ preventScroll: true });
  }, [viewing, card, selected.id]);
  return <div ref={root} className="composition-overview studio__token-scope" data-published-gallery data-visitor-header
    data-workflow-material="tactile" data-workflow-finish="flat" data-layout="grid">
    {gridShown && <div className="composition-overview-browse" inert={viewing ? '' : undefined}>
      <section className="composition-overview-main">
        <div className="composition-overview-grid-host">
          <ArtworkPaused.Provider value={viewing}>
            <TilePictures>
              <CompositionOverviewGrid items={items} selectedId={selected.id} hostRef={list}
                cardSize={cardSize} memory={memory} onOpen={open} />
            </TilePictures>
          </ArtworkPaused.Provider>
        </div>
        <div className="composition-overview-content">
          <header className="composition-overview-heading"><h1>Gallery</h1>
            <div>
              <p>Published scapes.</p>
              <span>{items.length} {items.length === 1 ? 'scape' : 'scapes'}</span>
            </div>
          </header>
        </div>
      </section>
    </div>}
    {viewing && <DarkSurroundings.Provider value={over}>
      <WorkViewer entry={selected} items={items} onSelect={onSelect} artist={profile?.name} cameras={memory?.cameras}
        origin={origin} over={over} onLeave={() => setGridShown(true)} onClose={close} />
    </DarkSurroundings.Provider>}
  </div>;
}
