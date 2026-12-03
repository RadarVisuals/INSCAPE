import { lazy, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CompositionDetailsForm from './CompositionDetailsForm.jsx';
import { LayoutGrid, List } from 'lucide-react';
import CompositionIndex from './CompositionIndex.jsx';
import useDeferredFocusReturn from '../ui/useDeferredFocusReturn.js';
import '../studio/editor/workflowTactile.css';
import '../studio/editor/workflowFlat.css';
import './compositionOverview.css';
import CanvasJourney from './CanvasJourney.jsx';
import useGalleryLayoutJourney from './useGalleryLayoutJourney.js';
import { GalleryStudioMotion, useGalleryStudioDestination, useGalleryStudioEndpoint } from '../app/navigation/galleryStudioMotion.js';
import { fitCanvasRegion } from './fitCanvasRegion.js';
import { captureOverviewCanvas, overviewCanvasNode } from './overviewCanvasFrame.js';

import CompositionOverviewGrid from './CompositionOverviewGrid.jsx';
const CanvasPresentation = lazy(() => import('./CanvasPresentation.jsx'));
const ThumbnailCropForm = lazy(() => import('./ThumbnailCropForm.jsx'));

export default function CompositionOverview({ toolbarHost, items, selected, model, previews, view, onViewChange, profile, onSelect, onEdit, newForm, onDeleteDraft, removeAction, selection, collectionControls, collectionManager, onSave, onOpenProfile,
  cardSize, onCardSize, onRename, onReorder, preferenceError, onRetryPreferences, visitorHeader, galleryAddress, cameraMemory }) {
  const [editKind, setEditKind] = useState(null), [error, setError] = useState('');
  const editing = Boolean(editKind || newForm);
  const [arranging, setArranging] = useState(false);
  const [presentation, setPresentation] = useState(null);
  const [cropRatio, setCropRatio] = useState(1);
  const root = useRef(null), memory = cameraMemory;
  const editFrame = useRef(null);
  const routeMotion = useContext(GalleryStudioMotion);
  const capture = (item, node) => captureOverviewCanvas(node || overviewCanvasNode(root.current, item.id), item.model, item.name, item.id);
  const incoming = useGalleryStudioEndpoint('gallery', galleryAddress, id => {
    const item = previews.find(entry => entry.id === id);
    if (!item) return null;
    const tile = editFrame.current?.closest('[data-card-id]') || presentation?.origin;
    routeMotion.galleryMemory.current = { address: galleryAddress, memory,
      tileCycle: tile?.closest('[data-gallery-cycle]')?.dataset.galleryCycle };
    const surface = routeMotion.surface.current;
    return capture(item, surface?.dataset.canvasId === id ? surface : editFrame.current);
  }, root, CanvasJourney);
  const routeJourney = useMemo(() => incoming?.source.id === selected.id ? {
    ...incoming, source: { ...incoming.source, model: selected.model, name: selected.name,
      paint: incoming.source.fitPublished ? fitCanvasRegion(selected.model.area, selected.model.area, incoming.source.frame, 0) : incoming.source.paint },
  } : null, [incoming, selected]);
  const returnTile = useRef(null);
  useLayoutEffect(() => () => {
    returnTile.current?.removeAttribute('data-studio-return-tile');
    returnTile.current = null;
  }, [routeJourney]);
  useGalleryStudioDestination(incoming, routeJourney, root, () => {
    const cycle = routeMotion.galleryMemory.current?.tileCycle;
    const node = overviewCanvasNode(root.current, selected.id, cycle);
    const target = node && capture(selected, node);
    if (target && node.matches('[data-card-id]')) {
      returnTile.current?.removeAttribute('data-studio-return-tile');
      node.setAttribute('data-studio-return-tile', '');
      returnTile.current = node;
    }
    return target;
  });
  const movingCanvasId = routeJourney?.source.id;
  const list = useRef(null), menuButton = useRef(null), returnFocus = useRef(null);
  const published = visitorHeader && !collectionManager;
  const [hiddenRails, setHiddenRails] = useState(() => {
    try { return Number(localStorage.getItem('inscape.gallery.hiddenRails')) & 3; }
    catch { return 0; }
  });
  function toggleRail(bit) {
    const next = hiddenRails ^ bit;
    setHiddenRails(next);
    try { localStorage.setItem('inscape.gallery.hiddenRails', String(next)); }
    catch { /* Retain the choice for this visit when storage is unavailable. */ }
  }
  const grid = view.layout === 'grid';
  const layoutFlight = useGalleryLayoutJourney({ root, selected, model, layout: view.layout, onViewChange });
  const inspectingTile = published && layoutFlight.fromTile && !editing && !presentation;
  const backgroundPress = useRef(false);
  const isInspectorBackground = target => root.current?.contains(target) && !target.closest(
    '.composition-explorer-stage, .composition-index-sidebar > *, .visitor-work-details > *, button, a, input, select, textarea, summary, [role="dialog"], [popover]'
  );
  const restoreTileFocus = useRef(false);
  const backToTiles = () => {
    restoreTileFocus.current = true;
    layoutFlight.switchView({ ...view, layout: 'grid' });
  };
  useEffect(() => {
    if (!inspectingTile) return;
    const escape = event => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented ||
          document.querySelector('dialog[open], :popover-open') ||
          root.current?.querySelector('.composition-index[data-expanded]')) return;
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
      if (tile) { tile.focus({ preventScroll: true }); return; }
    }
    if (switched) (toolbarHost || root.current)?.querySelector('.gallery-layout-switch')?.focus({ preventScroll: true });
  }, [view.layout, toolbarHost, grid, selected.id]);
  const { restoreFocus } = useDeferredFocusReturn();
  const selectedButton = () => list.current?.querySelector('button[data-previewed="true"]');
  useEffect(() => {
    const trigger = memory?.returnToDetails && root.current?.querySelector('.gallery-edit-work');
    if (memory) delete memory.returnToDetails;
    if (collectionManager && root.current?.contains(document.activeElement)) return;
    (trigger || selectedButton())?.focus({ preventScroll: true });
  }, [memory, collectionManager]);
  const run = action => { try { action(); setError(''); } catch (failure) { setError(failure.message); } };
  const closeForm = () => { setEditKind(null); restoreFocus(() => {
    if (!grid && editKind === 'details') return list.current?.closest('.composition-index')?.querySelector('.composition-explorer-secondary button');
    return returnFocus.current?.isConnected ? returnFocus.current : selectedButton();
  }); };
  const preview = id => { if (!editing && !presentation) { setError(''); onSelect(id); } };
  const manage = (id, kind, trigger) => {
    preview(id);
    const card = trigger?.closest('.composition-overview-card'), bounds = card?.getBoundingClientRect();
    returnFocus.current = card?.querySelector('.composition-overview-card-open') || trigger;
    if (kind === 'crop') setCropRatio(bounds ? bounds.width / bounds.height : 1);
    setEditKind(kind);
  };
  const open = (id, trigger) => {
    const tile = trigger.closest('.composition-overview-card');
    preview(id);
    if (published) {
      const item = previews.find(entry => entry.id === id);
      if (memory) memory.expanded = false;
      layoutFlight.switchView({ ...view, layout: 'list' }, item, tile);
    } else {
      setPresentation({ origin: tile, trigger });
    }
  };
  const closePresentation = () => {
    const trigger = presentation?.trigger;
    setPresentation(null);
    restoreFocus(() => trigger?.isConnected && !trigger.closest('[aria-hidden="true"]') ? trigger : selectedButton());
  };
  const edit = (id, node, action) => run(() => {
    if (memory && node && document.activeElement?.classList.contains('gallery-edit-work')) memory.returnToDetails = true;
    editFrame.current = node;
    try { onEdit(id, undefined, action); }
    finally { editFrame.current = null; }
    // A Gallery route change will unmount the dialog. Keep the clicked artwork
    // visible while the browser captures it and Studio prepares its first frame.
    if (!galleryAddress) setPresentation(null);
  });
  useLayoutEffect(() => {
    if (!memory || grid) return;
    const node = root.current;
    node.scrollTop = memory.scroll?.list || 0;
    return () => { memory.scroll = { ...memory.scroll, list: node.scrollTop }; };
  }, [grid, memory]);
  const settings = newForm || (editKind === 'crop' ? <Suspense fallback={<p role="status">Opening crop controls…</p>}><ThumbnailCropForm key={selected.id} selected={selected} model={model} ratio={cropRatio}
    onCancel={closeForm} onSave={thumbnailCrop => { onSave({ name: selected.name, introduction: selected.introduction, thumbnailCrop }); closeForm(); }} /></Suspense>
    : editKind ? <CompositionDetailsForm key={selected.id} selected={selected} onCancel={closeForm}
      onSave={details => { onSave(details); closeForm(); }} /> : null);
  const gridRequested = layoutFlight.requestedLayout === 'grid';
  const LayoutIcon = gridRequested ? List : LayoutGrid;
  const layoutSwitch = visitorHeader && <button type="button" className="workspace-theme-button gallery-layout-switch" disabled={Boolean(editing || arranging)}
        aria-label={gridRequested ? 'Show one at a time' : 'Show all as a grid'} title={gridRequested ? 'One at a time' : 'Grid'}
        onClick={() => layoutFlight.switchView({ ...view, layout: gridRequested ? 'list' : 'grid' })}><LayoutIcon size={17} aria-hidden="true" /></button>;
  const publishedToolbar = published && toolbarHost && createPortal(
    <div className="gallery-header-toolbar" role="group" aria-label="Gallery controls" inert={presentation ? '' : undefined}>
      {layoutSwitch}
    </div>, toolbarHost);
  return <div ref={root}
    onPointerDownCapture={inspectingTile ? event => { backgroundPress.current = event.button === 0 && isInspectorBackground(event.target); } : undefined}
    onClick={inspectingTile ? event => {
      const dismiss = backgroundPress.current && isInspectorBackground(event.target);
      backgroundPress.current = false;
      if (dismiss) backToTiles();
    } : undefined}
    data-published-gallery={published || undefined} style={published ? { '--gallery-work-ratio': model.area.width / model.area.height } : undefined} className="composition-overview system-workflow__token-scope" data-workflow-material="tactile" data-workflow-finish="flat"
     data-layout={view.layout} data-layout-journey={layoutFlight.journey?.direction} data-visitor-header={visitorHeader || undefined}>
    {publishedToolbar}
    {visitorHeader && !published && <div className="gallery-layout-toolbar" inert={presentation ? '' : undefined}>{collectionControls(editing || arranging)}
      {layoutSwitch}
    </div>}
    {grid ? <div className="composition-overview-browse" inert={presentation ? '' : undefined}>
    <section className="composition-overview-main">
      <div className="composition-overview-grid-host" inert={editing ? '' : undefined}>
        <CompositionOverviewGrid selection={selection} revealSelected={published} items={previews} selectedId={selected.id} hostRef={list}
          onDeleteDraft={onDeleteDraft && (item => run(() => onDeleteDraft(item)))} cardSize={cardSize} arranging={arranging} onFinishArrange={() => { setArranging(false); restoreFocus(() => menuButton.current); }} onReorder={ids => run(() => onReorder(ids))}
          memory={memory} removeAction={removeAction} onOpen={open} onEdit={onEdit ? edit : undefined} onManage={onSave ? manage : undefined} />
      </div>
      <div className="composition-overview-content">
        <header className="composition-overview-heading"><h1>{collectionManager ? 'Scapes' : 'Gallery'}</h1>
          <div><p>{onEdit ? 'Your compositions, all in one place.' : 'Published compositions.'}</p><span>{items.length} {items.length === 1 ? 'composition' : 'compositions'}</span></div>
        </header>
        {editing && <section className="composition-overview-detail" aria-label="Canvas settings">{settings}</section>}
      </div>
    </section>
    </div> : <CompositionIndex selection={selection} onDeleteDraft={onDeleteDraft} onRename={onRename} onReorder={onReorder} items={items} selected={selected} model={model} profile={profile} listRef={list} settings={settings} disabled={editing}
      memory={memory} visitorHeader={visitorHeader} publishedGallery={published} hiddenRails={hiddenRails} onToggleRail={published ? toggleRail : undefined} movingCanvasId={movingCanvasId}
      onSelect={preview} removeAction={removeAction} onEdit={onEdit ? edit : undefined} onOpenProfile={onOpenProfile}
      onGrid={() => onViewChange({ ...view, layout: 'grid' })}
      onDetails={onSave ? event => manage(selected.id, 'details', event.currentTarget) : undefined}
      />}
    {layoutFlight.journey && <div className="gallery-layout-flight" style={{ clipPath: `inset(${layoutFlight.journey.clipTop}px 0 0)` }}><CanvasJourney key={layoutFlight.journey.direction} journey={layoutFlight.journey}
      duration={340} hostRef={root} surface={layoutFlight.surface} resolveTarget={layoutFlight.resolveTarget} onComplete={layoutFlight.finish} /></div>}
    {error && <p role="alert" className="composition-overview-error">{error}</p>}
    {preferenceError && <p role="alert" className="composition-overview-error">{preferenceError} <button type="button" onClick={onRetryPreferences}>Retry saving</button></p>}
    {presentation && <Suspense fallback={<p role="status">Opening canvas…</p>}><CanvasPresentation key={selected.id} selected={selected} model={model}
      collection={published ? previews : undefined} publishedWorks={visitorHeader} origin={presentation.origin} onClose={closePresentation} onEdit={onEdit ? edit : undefined} /></Suspense>}
  </div>;
}
