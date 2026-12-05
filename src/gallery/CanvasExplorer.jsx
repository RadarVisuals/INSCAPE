import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Scan, Minus, Plus, Maximize2, Minimize2, Info, Pencil, ChevronUp, ChevronLeft, ChevronRight, X } from 'lucide-react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import useCanvasViewport from './useCanvasViewport.js';
import { canvasArtworkSources, canvasDestinations } from './canvasPresentationModel.js';
import { EditorMetadataContent } from '../studio/editor/EditorMetadataModule.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import '../studio/text/fonts.css';

export default function CanvasExplorer({ selected, model, memory, disabled, expanded, onExpand, onEdit, onDetails, moving, visitorHeader, publishedGallery, artist, step, position }) {
  const host = useRef(null), helpId = useId();
  const [sourceId, setSourceId] = useState('');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const destinations = useMemo(() => canvasDestinations(selected.draft).filter(item => item.view), [selected.draft]);
  const sources = useMemo(() => canvasArtworkSources(model), [model]);
  const source = sources.find(item => item.id === sourceId);
  const navigation = useCanvasViewport({ hostRef: host, area: model.area, destinations, memory, disabled, smoothZoom: publishedGallery, coverOnOpen: publishedGallery, joystick: publishedGallery });
  const alone = useTapToShowAlone(host, publishedGallery && !disabled);
  const stage = useRef(null);
  usePointerActivity(stage, publishedGallery);
  const [drawer, setDrawer] = useState(false), drawerId = useId();
  const closeDrawer = useCallback(() => setDrawer(false), []);
  useGalleryKeys({ step, drawer, setDrawer, enabled: publishedGallery && !disabled });
  const zoomLabel = `${Math.round((navigation.camera?.scale || 0) * 100)}%`;
  const expandLabel = expanded ? 'Return to index' : 'Expand canvas';
  const expandButton = <button type="button" disabled={!onExpand} onClick={onExpand} aria-label={expandLabel} title={expandLabel} aria-pressed={expanded}>
    {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}{!visitorHeader && <span>{expanded ? 'Return to index' : 'Expand'}</span>}
  </button>;
  const help = <details className="composition-explorer-help"><summary aria-label="Viewing controls" title="Viewing controls"><Info size={15} />{!visitorHeader && 'Viewing controls'}</summary><p id={helpId}>Drag or Space + drag to move. Ctrl + scroll to zoom. Use the arrow keys to move, + / - to zoom, and Home to return to the whole canvas.</p></details>;
  const information = <div className="composition-explorer-information">
    {selected.introduction?.trim() && <p className="composition-overview-introduction">
      {visitorHeader && <small className="gallery-detail-label">Description</small>}{selected.introduction}
    </p>}
    <div className="composition-explorer-secondary"><span>{visitorHeader && <small className="gallery-detail-label">Dimensions</small>}{model.area.width} × {model.area.height}{visitorHeader && ' px'}</span>{onDetails && <button type="button" onClick={onDetails}>Edit details</button>}</div>
  </div>;
  // Commit the disclosure and its lazy controls together. Native toggle events
  // arrive later, which can leave an open disclosure without its next Tab stop.
  const artworkSources = sources.length > 0 && <details className="composition-explorer-sources" open={sourcesOpen}><summary onClick={event => {
    event.preventDefault(); setSourcesOpen(open => !open);
  }}>Artwork sources <span>{sources.length}</span></summary>
    <label>Artwork<select aria-label="Artwork source" value={sourceId} onChange={event => setSourceId(event.target.value)}>
      <option value="">Choose a piece</option>{sources.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    {sourcesOpen && source && <div className="composition-explorer-dossier">{source.dossier ? <EditorMetadataContent dossier={source.dossier} /> : <p>Source information is unavailable.</p>}</div>}
  </details>;
  return <section className="composition-explorer" aria-label={`View ${selected.name}`}>
    {!visitorHeader && <header className="composition-explorer-heading"><h1>{selected.name}</h1><div>
      {onEdit && <button type="button" onClick={() => onEdit(selected.id, host.current)} aria-label="Edit canvas"><Pencil size={15} /><span>Edit canvas</span></button>}
      {expandButton}</div></header>}
    <div ref={stage} className="composition-explorer-stage" data-drawer-open={(publishedGallery && drawer) || undefined}>
      {step && <><button type="button" className="gallery-step" data-direction="previous" aria-label="Previous scape" onClick={() => step(-1)}><ChevronLeft size={22} /></button>
        <button type="button" className="gallery-step" data-direction="next" aria-label="Next scape" onClick={() => step(1)}><ChevronRight size={22} /></button></>}
      <div ref={host} className="composition-explorer-viewport" data-canvas-id={selected.id} tabIndex={0} role="group" aria-label={`${selected.name} canvas`}
        data-canvas-journey-target={moving || undefined} data-alone={alone || undefined}
        aria-describedby={publishedGallery ? undefined : helpId} onKeyDown={navigation.onKeyDown}
        data-camera-scale={navigation.camera?.scale} data-camera-x={navigation.camera?.offset.x} data-camera-y={navigation.camera?.offset.y}>
        <CompositionOverviewPreview model={model} name={selected.name}
          camera={navigation.camera} highlights={source?.frames} emptyHint={visitorHeader ? null : undefined} presenting />
      </div>
      <div className="composition-explorer-controls">
        <div className="composition-explorer-zoom">
          <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => navigation.zoom(.8)}><Minus size={15} /></button>
          <button type="button" className="composition-fit-artwork" title="Fit artwork"
            aria-label={`Fit artwork, ${zoomLabel}`} onClick={() => navigation.choose(null)}>
            {zoomLabel}
          </button>
          <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => navigation.zoom(1.25)}><Plus size={15} /></button>
        </div>
        <nav className="composition-camera-points" aria-label="Camera points">
          <button type="button" title="Whole canvas" aria-label="Complete canvas" aria-pressed={navigation.fitted}
            onClick={() => navigation.choose(null)}><Scan size={15} /></button>
          {destinations.map(item => <button key={item.id} type="button" className="composition-camera-point" title={item.name} aria-label={item.name}
            aria-pressed={navigation.cameraPointId === item.id} onClick={() => navigation.choose(item.id)} />)}
        </nav>
        {publishedGallery ? <button type="button" className="gallery-work-trigger" aria-expanded={drawer} aria-controls={drawerId}
          onClick={() => setDrawer(open => !open)}><span>{selected.name}</span>{position && <small>{position}</small>}<ChevronUp size={14} aria-hidden="true" /></button>
          : visitorHeader && <div className="visitor-canvas-actions">{help}{expandButton}</div>}
      </div>
    </div>
    {publishedGallery ? <WorkDrawer id={drawerId} open={drawer} onClose={closeDrawer} selected={selected} model={model}
      artist={artist} sources={sources} stage={stage} onEdit={onEdit && (() => onEdit(selected.id, host.current))} />
    : visitorHeader ? <aside className="visitor-work-details" aria-label="Scape details">
      <h1>{selected.name}</h1>
      {onEdit && <button type="button" className="gallery-edit-work"
        aria-label={`Edit ${selected.name} in Studio`} onClick={() => onEdit(selected.id, host.current)}>Edit in Studio</button>}
      {information}{artworkSources}
    </aside> : <><div className="composition-explorer-bottom">{information}{help}</div>{artworkSources}</>}
  </section>;
}

// On a phone one tap on the published work shows it alone, on the whole
// screen; the next tap returns. A drag or pinch is never a tap.
function useTapToShowAlone(host, enabled) {
  const [alone, setAlone] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!enabled || !node) { setAlone(false); return undefined; }
    const phone = matchMedia('(max-width: 700px)');
    const touches = new Map();
    let tap = null;
    const down = event => {
      if (!node.contains(event.target)) return;
      touches.set(event.pointerId, true);
      tap = touches.size === 1 && phone.matches ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp } : null;
    };
    const up = event => {
      touches.delete(event.pointerId);
      if (tap?.id !== event.pointerId) return;
      const still = Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 8 && event.timeStamp - tap.time < 350;
      tap = null;
      if (still) setAlone(current => !current);
    };
    const cancel = event => { touches.delete(event.pointerId); tap = null; };
    const escape = event => { if (event.key === 'Escape') setAlone(false); };
    const leave = () => { if (!phone.matches) setAlone(false); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('keydown', escape);
    phone.addEventListener('change', leave);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('keydown', escape);
      phone.removeEventListener('change', leave);
    };
  }, [host, enabled]);
  // The header and tabs belong to the page around the Gallery.
  useEffect(() => {
    if (!alone) return undefined;
    document.documentElement.dataset.galleryAlone = '';
    return () => { delete document.documentElement.dataset.galleryAlone; };
  }, [alone]);
  return alone;
}

// Marks the stage while the pointer moves over it, and for a moment after.
function usePointerActivity(stage, enabled) {
  useEffect(() => {
    const node = stage.current;
    if (!enabled || !node) return undefined;
    let timer = 0;
    const rest = () => { delete node.dataset.pointerActive; };
    const move = event => {
      if (event.pointerType !== 'mouse') return;
      node.dataset.pointerActive = '';
      clearTimeout(timer); timer = setTimeout(rest, 1600);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerleave', rest);
    return () => { clearTimeout(timer); rest(); node.removeEventListener('pointermove', move); node.removeEventListener('pointerleave', rest); };
  }, [stage, enabled]);
}

// Everything about a published work, on a sheet that slides up from the
// bottom while the work rises and settles in the space above it.
function WorkDrawer({ id, open, onClose, selected, model, artist, sources, onEdit, stage }) {
  const sheet = useRef(null);
  const creators = new Set(sources.flatMap(source => source.dossier?.creators.map(creator => creator.address.toLowerCase()) || []));
  const facts = [['Layers', model.items.length], ['Artworks', sources.length], creators.size > 0 && ['Creators', creators.size],
    ['Size', `${model.area.width} × ${model.area.height} px`]].filter(Boolean);
  useEffect(() => {
    const work = stage.current?.querySelector('.composition-explorer-viewport'), panel = sheet.current;
    if (!work || !panel) return undefined;
    // The work makes room: it rises and shrinks into the space above the sheet.
    const place = () => {
      const box = work.getBoundingClientRect(), bottom = parseFloat(getComputedStyle(panel).bottom) || 0;
      const free = Math.max(80, innerHeight - bottom - panel.offsetHeight - 16 - box.top);
      const scale = open ? Math.min(1, free / box.height) : 1;
      work.style.setProperty('--drawer-scale', scale);
      work.style.setProperty('--drawer-lift', open ? `${(free - box.height) / 2}px` : '0px');
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel); observer.observe(work);
    // Touching the work while the sheet is open puts the sheet away.
    const away = () => { if (open) onClose(); };
    work.addEventListener('pointerdown', away, true);
    return () => { observer.disconnect(); work.removeEventListener('pointerdown', away, true); };
  }, [open, stage, onClose]);
  const drag = event => {
    if (event.button !== 0) return;
    const start = event.clientY, handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const release = up => { handle.removeEventListener('pointerup', release); if (up.clientY - start > 48) onClose(); };
    handle.addEventListener('pointerup', release);
  };
  return <aside ref={sheet} id={id} className="visitor-work-drawer" data-open={open || undefined} inert={open ? undefined : ''} aria-label={`About ${selected.name}`}>
    <div className="visitor-work-drawer-handle" onPointerDown={drag} aria-hidden="true"><span /></div>
    <button type="button" className="visitor-work-drawer-close" aria-label="Close details" onClick={onClose}><X size={16} /></button>
    <div className="visitor-work-drawer-body">
      <div className="visitor-work-drawer-main">
        <h1>{selected.name}</h1>
        {artist && <p className="visitor-work-drawer-artist">{artist}</p>}
        {selected.introduction?.trim() && <p className="visitor-work-drawer-description">{selected.introduction}</p>}
        {onEdit && <button type="button" className="gallery-edit-work" onClick={onEdit}>Edit in Studio</button>}
      </div>
      <dl className="visitor-work-drawer-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    {sources.length > 0 && <section className="visitor-work-drawer-sources" aria-label="Artworks">
      {sources.map(source => <details key={source.id}>
        <summary>
          {source.media && <img src={resolvePublishedAssetUrl(source.media)} alt="" loading="lazy" />}
          <span>{source.name}{source.dossier?.collection && <small>{source.dossier.collection}</small>}</span>
        </summary>
        {source.dossier ? <EditorMetadataContent dossier={source.dossier} /> : <p>Source information is unavailable.</p>}
      </details>)}
    </section>}
  </aside>;
}

const count = (amount, word) => `${amount} ${word}${amount === 1 ? '' : 's'}`;

// I opens and closes the drawer, Escape closes it, and the left and right
// arrows step between works unless the work itself has the keyboard (there
// the arrows move the camera).
function useGalleryKeys({ step, drawer, setDrawer, enabled }) {
  useEffect(() => {
    if (!enabled) return undefined;
    const key = event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      if (event.key === 'Escape' && drawer) { event.preventDefault(); setDrawer(false); return; }
      if (event.key === 'i' || event.key === 'I') { event.preventDefault(); setDrawer(open => !open); return; }
      if (!step || target?.closest?.('.composition-explorer-viewport')) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step, drawer, setDrawer, enabled]);
}
