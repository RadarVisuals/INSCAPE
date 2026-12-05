import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Scan, Minus, Plus, Maximize2, Minimize2, Info, Pencil, X, ChevronLeft, ChevronRight } from 'lucide-react';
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
  const cameraWatchers = useRef(new Set());
  const navigation = useCanvasViewport({ hostRef: host, area: model.area, destinations, memory, disabled, smoothZoom: publishedGallery, coverOnOpen: publishedGallery, joystick: publishedGallery,
    onCamera: publishedGallery ? camera => cameraWatchers.current.forEach(watch => watch(camera)) : undefined });
  const alone = useTapToShowAlone(host, publishedGallery && !disabled);
  const stage = useRef(null);
  usePointerActivity(stage, publishedGallery);
  const [drawer, setDrawer] = useState(false), drawerId = useId();
  // Bring the whole work on screen first, then lay the glass over it.
  const showInformation = () => { setTimeout(() => setDrawer(true), navigation.reveal() ? 450 : 0); };
  const toggleInformation = () => { if (drawer) setDrawer(false); else showInformation(); };
  useGalleryKeys({ step, drawer, close: () => setDrawer(false), toggle: toggleInformation, enabled: publishedGallery && !disabled });
  useClickOnWork({ host, camera: navigation.camera, area: model.area, open: drawer, onClick: showInformation, enabled: publishedGallery && !disabled });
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
  const zoomControls = <div className="composition-explorer-zoom">
    <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => navigation.zoom(.8)}><Minus size={15} /></button>
    <button type="button" className="composition-fit-artwork" title="Fit artwork"
      aria-label={`Fit artwork, ${zoomLabel}`} onClick={() => navigation.choose(null)}>
      {zoomLabel}
    </button>
    <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => navigation.zoom(1.25)}><Plus size={15} /></button>
  </div>;
  const cameraPoints = <nav className="composition-camera-points" aria-label="Camera points">
    <button type="button" title="Whole canvas" aria-label="Complete canvas" aria-pressed={navigation.fitted}
      onClick={() => navigation.choose(null)}><Scan size={15} /></button>
    {destinations.map(item => <button key={item.id} type="button" className="composition-camera-point" title={item.name} aria-label={item.name}
      aria-pressed={navigation.cameraPointId === item.id} onClick={() => navigation.choose(item.id)} />)}
  </nav>;
  return <section className="composition-explorer" aria-label={`View ${selected.name}`}>
    {!visitorHeader && <header className="composition-explorer-heading"><h1>{selected.name}</h1><div>
      {onEdit && <button type="button" onClick={() => onEdit(selected.id, host.current)} aria-label="Edit canvas"><Pencil size={15} /><span>Edit canvas</span></button>}
      {expandButton}</div></header>}
    <div ref={stage} className="composition-explorer-stage">
      {step && <><button type="button" className="gallery-step" data-direction="previous" aria-label="Previous scape" onClick={() => step(-1)}><ChevronLeft size={22} /></button>
        <button type="button" className="gallery-step" data-direction="next" aria-label="Next scape" onClick={() => step(1)}><ChevronRight size={22} /></button></>}
      <div ref={host} className="composition-explorer-viewport" data-canvas-id={selected.id} tabIndex={0} role="group" aria-label={`${selected.name} canvas`}
        data-canvas-journey-target={moving || undefined} data-alone={alone || undefined}
        aria-describedby={publishedGallery ? undefined : helpId} onKeyDown={navigation.onKeyDown}
        data-camera-scale={navigation.camera?.scale} data-camera-x={navigation.camera?.offset.x} data-camera-y={navigation.camera?.offset.y}>
        <CompositionOverviewPreview model={model} name={selected.name}
          camera={navigation.camera} highlights={source?.frames} emptyHint={visitorHeader ? null : undefined} presenting />
      </div>
      {publishedGallery && drawer && <WorkCard id={drawerId} close={() => setDrawer(false)} stage={stage} host={host} camera={navigation.camera} selected={selected} model={model}
        artist={artist} sources={sources} onEdit={onEdit && (() => onEdit(selected.id, host.current))} />}
      {publishedGallery ? <WorkFloor position={position} points={cameraPoints} zoom={zoomControls} watchers={cameraWatchers.current} camera={navigation.camera} host={host} area={model.area} />
      : <div className="composition-explorer-controls">
        {zoomControls}{cameraPoints}
        {visitorHeader && <div className="visitor-canvas-actions">{help}{expandButton}</div>}
      </div>}
    </div>
    {publishedGallery ? null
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

// The floor of the room the work hangs in: a strip of concrete under the wall
// with two seams and a fine grain that slide along as you move the work. It
// carries the camera points and a bar showing where along the wall you are.
function WorkFloor({ position, points, zoom, watchers, camera, host, area }) {
  const floor = useFloorMotion({ watchers, camera, host, area });
  return <div ref={floor} className="visitor-work-floor">
    <svg className="visitor-work-floor-seams" aria-hidden="true" preserveAspectRatio="none" />
    <div className="visitor-work-floor-bar">
      <div className="visitor-work-floor-points">{points}</div>
      <div className="visitor-work-floor-tools">{position && <span className="visitor-work-floor-position">{position}</span>}{zoom}
        <span className="visitor-work-floor-progress" aria-hidden="true"><span /></span>
      </div>
    </div>
  </div>;
}

// Moves the floor with the camera: the seams and grain slide with the wall,
// and the progress bar shows which stretch of the wall is in view. Everything
// is written straight to the DOM so it keeps pace with the camera.
function useFloorMotion({ watchers, camera, host, area }) {
  const floor = useRef(null);
  useEffect(() => {
    const node = floor.current, viewport = host.current;
    if (!node || !viewport) return undefined;
    const seams = node.querySelector('.visitor-work-floor-seams'), progress = node.querySelector('.visitor-work-floor-progress > span');
    let last = camera;
    const draw = view => {
      last = view;
      const width = node.clientWidth, height = node.clientHeight;
      if (!width || !height || !view) return;
      const shift = view.offset.x;
      node.style.setProperty('--floor-shift', `${shift.toFixed(1)}px`);
      const middle = width / 2, apart = width * FLOOR_SEAM_APART;
      const phase = ((shift % apart) + apart) % apart;
      let path = '';
      for (let index = -2; index <= 2; index++) {
        const x = middle - apart / 2 + index * apart + phase;
        path += `M${x.toFixed(1)} 0L${(x + (x - middle) / width * height * FLOOR_SEAM_LEAN).toFixed(1)} ${height}`;
      }
      seams.setAttribute('viewBox', `0 0 ${width} ${height}`);
      if (!seams.firstChild) seams.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      seams.firstChild.setAttribute('d', path);
      const wall = area.width * view.scale, seen = viewport.clientWidth;
      const start = wall > seen ? Math.min(1, Math.max(0, -(area.left * view.scale + view.offset.x) / wall)) : 0;
      const length = Math.min(1, seen / wall);
      progress.style.left = `${(Math.min(start, 1 - length) * 100).toFixed(2)}%`;
      progress.style.width = `${(length * 100).toFixed(2)}%`;
    };
    draw(camera);
    watchers.add(draw);
    const observer = new ResizeObserver(() => draw(last));
    observer.observe(node);
    return () => { watchers.delete(draw); observer.disconnect(); };
  }, [watchers, camera, host, area]);
  return floor;
}

const FLOOR_SEAM_APART = .42, FLOOR_SEAM_LEAN = 3.4;

// The work's information on a pane of glass laid over the work. The pane
// starts at the size of the work and grows a little past it, but never gets
// too small to read.
function WorkCard({ id, close, stage, host, camera, selected, model, artist, sources, onEdit }) {
  const creators = new Set(sources.flatMap(source => source.dossier?.creators.map(creator => creator.address.toLowerCase()) || []));
  const facts = [['Layers', model.items.length], ['Artworks', sources.length], creators.size > 0 && ['Creators', creators.size],
    ['Size', `${model.area.width} × ${model.area.height} px`]].filter(Boolean);
  const place = useCardPlace(stage, host, camera, model.area);
  const card = useRef(null);
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, []);
  // A press anywhere beside the glass (but not on the floor's controls) puts
  // it away.
  useEffect(() => {
    const press = event => { if (!card.current?.contains(event.target) && !event.target.closest?.('.visitor-work-floor')) close(); };
    window.addEventListener('pointerdown', press, true);
    return () => window.removeEventListener('pointerdown', press, true);
  }, [close]);
  return <section ref={card} id={id} className="visitor-work-card" style={place} tabIndex={-1} aria-label={`About ${selected.name}`}>
      <header>
        <div><h2>{selected.name}</h2>{artist && <p>{artist}</p>}</div>
        <button type="button" className="visitor-work-card-close" aria-label="Close information" onClick={close}><X size={16} /></button>
      </header>
      {selected.introduction?.trim() && <p className="visitor-work-card-description">{selected.introduction}</p>}
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {sources.length > 0 && <section className="visitor-work-card-sources"><h3>Artworks</h3>
        {sources.map(source => <details key={source.id}>
          <summary>
            {source.media && <img src={resolvePublishedAssetUrl(source.media)} alt="" loading="lazy" />}
            <span>{source.name}{source.dossier?.collection && <small>{source.dossier.collection}</small>}</span>
          </summary>
          {source.dossier ? <EditorMetadataContent dossier={source.dossier} /> : <p>Source information is unavailable.</p>}
        </details>)}
      </section>}
      {onEdit && <button type="button" className="gallery-edit-work" onClick={onEdit}>Edit in Studio</button>}
    </section>
}

// Where the work is on screen, kept inside the wall and at least a readable
// size.
function useCardPlace(stage, host, camera, area) {
  const [place, setPlace] = useState(null);
  const opened = useRef(camera); // measured where the work was when it opened
  useEffect(() => {
    const measure = () => {
      const room = stage.current?.getBoundingClientRect(), wall = host.current?.getBoundingClientRect(), view = opened.current;
      if (!room || !wall || !view) return;
      const work = { left: wall.left + area.left * view.scale + view.offset.x, top: wall.top + area.top * view.scale + view.offset.y };
      work.right = work.left + area.width * view.scale; work.bottom = work.top + area.height * view.scale;
      const margin = 16, grow = CARD_GROWTH;
      const seen = { left: Math.max(wall.left, work.left), right: Math.min(wall.right, work.right), top: Math.max(wall.top, work.top), bottom: Math.min(wall.bottom, work.bottom) };
      const left = Math.max(wall.left + margin, seen.left - grow), right = Math.min(wall.right - margin, seen.right + grow);
      const top = Math.max(wall.top + margin, seen.top - grow), bottom = Math.min(wall.bottom - margin, seen.bottom + grow);
      const width = Math.min(wall.width - margin * 2, Math.max(CARD_SMALLEST.width, right - left));
      const height = Math.min(wall.height - margin * 2, Math.max(CARD_SMALLEST.height, bottom - top));
      const middleX = Math.min(wall.right - margin - width / 2, Math.max(wall.left + margin + width / 2, (left + right) / 2));
      const middleY = Math.min(wall.bottom - margin - height / 2, Math.max(wall.top + margin + height / 2, (top + bottom) / 2));
      setPlace({ left: middleX - width / 2 - room.left, top: middleY - height / 2 - room.top, width, height,
        '--card-from-x': Math.min(1, (seen.right - seen.left) / width).toFixed(3), '--card-from-y': Math.min(1, (seen.bottom - seen.top) / height).toFixed(3),
        transformOrigin: `${(seen.left + seen.right) / 2 - (middleX - width / 2)}px ${(seen.top + seen.bottom) / 2 - (middleY - height / 2)}px` });
    };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [stage, host, area]);
  return place || { visibility: 'hidden' };
}

const CARD_SMALLEST = { width: 360, height: 320 }, CARD_GROWTH = 18;

// A click on the work (a press that does not move) shows its information.
// Once the pointer moves a few pixels it is a drag and nothing opens. A press
// while the information is open only puts it away.
function useClickOnWork({ host, camera, area, open, onClick, enabled }) {
  const latest = useRef(null); latest.current = { camera, area, open, onClick };
  useEffect(() => {
    const node = host.current;
    if (!enabled || !node) return undefined;
    let press = null;
    const down = event => {
      press = event.button === 0 && event.pointerType !== 'touch' && node.contains(event.target) && !latest.current.open
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };
    const move = event => { if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_SLOP) press = null; };
    const up = event => {
      const start = press; press = null;
      if (start?.id !== event.pointerId) return;
      const { camera: view, area: work } = latest.current, wall = node.getBoundingClientRect();
      if (!view) return;
      const x = (event.clientX - wall.left - view.offset.x) / view.scale, y = (event.clientY - wall.top - view.offset.y) / view.scale;
      if (x >= work.left && x <= work.left + work.width && y >= work.top && y <= work.top + work.height) latest.current.onClick();
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
    };
  }, [host, enabled]);
}

const CLICK_SLOP = 4;

// I opens and closes the drawer, Escape closes it, and the left and right
// arrows step between works unless the work itself has the keyboard (there
// the arrows move the camera).
function useGalleryKeys({ step, drawer, close, toggle, enabled }) {
  useEffect(() => {
    if (!enabled) return undefined;
    const key = event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      if (event.key === 'Escape' && drawer) { event.preventDefault(); close(); return; }
      if (event.key === 'i' || event.key === 'I') { event.preventDefault(); toggle(); return; }
      if (!step || target?.closest?.('.composition-explorer-viewport')) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step, drawer, close, toggle, enabled]);
}
