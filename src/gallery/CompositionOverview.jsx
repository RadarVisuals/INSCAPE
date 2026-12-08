import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid, List } from 'lucide-react';
import CompositionIndex from './CompositionIndex.jsx';
import '../studio/editor/workflowTactile.css';
import '../studio/editor/workflowFlat.css';
import './compositionOverview.css';
import CanvasJourney from './CanvasJourney.jsx';
import useGalleryLayoutJourney from './useGalleryLayoutJourney.js';
import { overviewCanvasNode } from './overviewCanvasFrame.js';
import CompositionOverviewGrid from './CompositionOverviewGrid.jsx';

// The published Gallery: every scape as a tile in the grid, or one work at a
// time. It only shows; managing scapes happens in the Studio.
export default function CompositionOverview({
  toolbarHost,
  items,
  selected,
  model,
  view,
  onViewChange,
  profile,
  onSelect,
  cardSize,
  cameraMemory: memory,
  framing,
}) {
  const root = useRef(null);
  const grid = view.layout === 'grid';
  const layoutFlight = useGalleryLayoutJourney({ root, selected, model, layout: view.layout, onViewChange });
  const inspectingTile = layoutFlight.fromTile;
  const backgroundPress = useRef(false);
  const isInspectorBackground = target => root.current?.contains(target) && !target.closest(
    '.composition-explorer-stage, button, a, input, select, textarea, summary, [role="dialog"], [popover]'
  );
  const restoreTileFocus = useRef(false);
  const backToTiles = () => {
    restoreTileFocus.current = true;
    layoutFlight.switchView({ ...view, layout: 'grid' });
  };
  useEffect(() => {
    if (!inspectingTile) return;
    const escape = event => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented) return;
      if (document.querySelector('dialog[open], :popover-open')) return;
      event.preventDefault();
      backToTiles();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  });
  const lastLayout = useRef(view.layout);
  useLayoutEffect(() => {
    const switched = lastLayout.current !== view.layout;
    lastLayout.current = view.layout;
    if (switched && grid && restoreTileFocus.current) {
      restoreTileFocus.current = false;
      const tile = overviewCanvasNode(root.current, selected.id)?.querySelector('.composition-overview-card-open');
      if (tile) {
        tile.focus({ preventScroll: true });
        return;
      }
    }
    if (switched) {
      const layoutSwitch = (toolbarHost || root.current)?.querySelector('.gallery-layout-switch');
      layoutSwitch?.focus({ preventScroll: true });
    }
  }, [view.layout, toolbarHost, grid, selected.id]);
  const list = useRef(null);
  useEffect(() => {
    const selectedTile = list.current?.querySelector('button[data-previewed="true"]');
    selectedTile?.focus({ preventScroll: true });
  }, [memory]);
  const preview = id => onSelect?.(id);
  const open = (id, trigger) => {
    const tile = trigger.closest('.composition-overview-card');
    preview(id);
    const item = items.find(entry => entry.id === id);
    layoutFlight.switchView({ ...view, layout: 'work' }, item, tile);
  };
  useLayoutEffect(() => {
    if (!memory || grid) return;
    const node = root.current;
    node.scrollTop = memory.scroll?.list || 0;
    return () => {
      memory.scroll = { ...memory.scroll, list: node.scrollTop };
    };
  }, [grid, memory]);
  const LayoutIcon = grid ? List : LayoutGrid;
  const layoutSwitch = <button type="button" className="workspace-theme-button gallery-layout-switch"
    aria-label={grid ? 'Show one work' : 'Show all as a grid'} title={grid ? 'Work' : 'Grid'}
    onClick={() => layoutFlight.switchView({ ...view, layout: grid ? 'work' : 'grid' })}>
    <LayoutIcon size={17} aria-hidden="true" />
  </button>;
  const toolbar = toolbarHost && createPortal(
    <div className="gallery-header-toolbar" role="group" aria-label="Gallery controls">{layoutSwitch}</div>,
    toolbarHost,
  );
  const pressBackground = event => {
    backgroundPress.current = event.button === 0 && isInspectorBackground(event.target);
  };
  const clickBackground = event => {
    const dismiss = backgroundPress.current && isInspectorBackground(event.target);
    backgroundPress.current = false;
    if (dismiss) backToTiles();
  };
  const flight = layoutFlight.journey;
  return <div ref={root}
    onPointerDownCapture={inspectingTile ? pressBackground : undefined}
    onClick={inspectingTile ? clickBackground : undefined}
    data-published-gallery className="composition-overview studio__token-scope"
    data-workflow-material="tactile" data-workflow-finish="flat"
    data-layout={view.layout} data-layout-journey={flight?.direction} data-visitor-header>
    {toolbar}
    {grid ? <div className="composition-overview-browse">
      <section className="composition-overview-main">
        <div className="composition-overview-grid-host">
          <CompositionOverviewGrid items={items} selectedId={selected.id} hostRef={list}
            cardSize={cardSize} memory={memory} onOpen={open} />
        </div>
        <div className="composition-overview-content">
          <header className="composition-overview-heading"><h1>Gallery</h1>
            <div>
              <p>Published compositions.</p>
              <span>{items.length} {items.length === 1 ? 'composition' : 'compositions'}</span>
            </div>
          </header>
        </div>
      </section>
    </div> : <CompositionIndex framing={framing} items={items} selected={selected} model={model}
      profile={profile} memory={memory} onSelect={preview} />}
    {flight && <div className="gallery-layout-flight" style={{ clipPath: `inset(${flight.clipTop}px 0 0)` }}>
      <CanvasJourney key={flight.direction} journey={flight} duration={340} hostRef={root}
        surface={layoutFlight.surface} resolveTarget={layoutFlight.resolveTarget} onComplete={layoutFlight.finish} />
    </div>}
  </div>;
}
