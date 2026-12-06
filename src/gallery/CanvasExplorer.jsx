import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Maximize2, Minimize2, Info, Pencil, X, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import useCanvasViewport from './useCanvasViewport.js';
import { canvasArtworkSources, canvasDestinations } from './canvasPresentationModel.js';
import { EditorMetadataContent } from '../studio/editor/EditorMetadataModule.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { MAX_CAMERA_POINTS, CAMERA_TOUR_LIMITS, DEFAULT_CAMERA_TOUR } from '../studio/saving/domain/cameraPoints.js';
import '../studio/text/fonts.css';

export default function CanvasExplorer({ selected, model, memory, disabled, expanded, onExpand, onEdit, onDetails, moving, visitorHeader, publishedGallery, artist, step, position, framing }) {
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
  const [phone, setPhone] = useState(false);
  // Bring the whole work on screen first, then lay the glass over it.
  const showInformation = () => { setTimeout(() => setDrawer(true), navigation.reveal() ? 450 : 0); };
  const closeInformation = useCallback(() => setDrawer(false), []);
  const toggleInformation = () => { if (drawer) closeInformation(); else showInformation(); };
  useGalleryKeys({ step, drawer, close: closeInformation, toggle: toggleInformation, enabled: publishedGallery && !disabled });
  useClickOnWork({ host, camera: navigation.camera, area: model.area, open: drawer, onClick: showInformation, enabled: publishedGallery && !disabled && !framing });
  const tour = useCameraTour({ host, navigation, destinations, tour: selected.draft.cameraPoints?.tour, enabled: !disabled });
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
  // The whole work is the first point, drawn as a ring like the others.
  const ring = <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="5" /></svg>;
  const cameraPoints = <nav className="composition-camera-points" aria-label="Camera points">
    {tour.available && <button type="button" className="composition-camera-tour" aria-pressed={tour.playing}
      aria-label={tour.playing ? 'Stop the tour' : 'Play the camera points'} title={tour.playing ? 'Stop the tour' : 'Play the camera points'}
      onClick={tour.toggle}>{tour.playing ? <Pause size={13} /> : <Play size={13} />}</button>}
    <button type="button" className="composition-camera-point" title="Whole work" aria-label="Whole work" aria-pressed={navigation.fitted}
      onClick={() => navigation.choose(null)}>{ring}</button>
    {destinations.map(item => <button key={item.id} type="button" className="composition-camera-point" title={item.name} aria-label={item.name}
      aria-pressed={navigation.cameraPointId === item.id} onClick={() => navigation.choose(item.id)}>{ring}</button>)}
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
      {publishedGallery && drawer && <WorkCard id={drawerId} close={closeInformation} stage={stage} host={host} camera={navigation.camera} watchers={cameraWatchers.current} selected={selected} model={model}
        artist={artist} sources={sources} onEdit={onEdit && (() => onEdit(selected.id, host.current))} />}
      {publishedGallery && <span className="visitor-work-frame" aria-hidden="true" />}
      {framing && <span className="camera-framing-frame" data-phone={phone || undefined} aria-hidden="true" />}
      {framing ? <CameraFraming framing={framing} host={host} navigation={navigation} points={cameraPoints} zoom={zoomControls} phone={phone} setPhone={setPhone} />
      : publishedGallery ? <WorkControls position={position} points={cameraPoints} zoom={zoomControls} />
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

// Setting camera points while looking at the scape as visitors see it. What
// is inside the frame is what a point keeps in view on every screen: wider
// screens show more around it, narrower ones more above and below.
function CameraFraming({ framing, host, navigation, points, zoom, phone, setPhone }) {
  const current = framing.value || { points: [], startId: null };
  // The point last gone to stays chosen while you adjust the view, so you can
  // update it to what you see now.
  const [chosenId, setChosenId] = useState(null);
  useEffect(() => { if (navigation.cameraPointId) setChosenId(navigation.cameraPointId); }, [navigation.cameraPointId]);
  const chosen = current.points.find(item => item.id === chosenId);
  const order = chosen ? current.points.indexOf(chosen) : -1;
  const tour = current.tour || DEFAULT_CAMERA_TOUR;
  const [error, setError] = useState('');
  // What the frame holds, in the scape's own coordinates. For a phone the
  // frame is upright, so the point shows the same on a phone held upright.
  const view = () => {
    const camera = navigation.camera, node = host.current;
    if (!camera || !node) return null;
    const height = node.clientHeight - FRAMING_INSET * 2;
    const width = phone ? Math.min(node.clientWidth - FRAMING_INSET * 2, height * PHONE_RATIO) : node.clientWidth - FRAMING_INSET * 2;
    const left = (node.clientWidth - width) / 2;
    return { left: (left - camera.offset.x) / camera.scale, top: (FRAMING_INSET - camera.offset.y) / camera.scale,
      width: width / camera.scale, height: height / camera.scale };
  };
  const save = (next, done) => {
    try { framing.onSave(next); setError(''); done?.(); }
    catch (failure) { setError(failure.message); }
  };
  const change = (id, edit) => save({ ...current, points: current.points.map(item => item.id === id ? edit(item) : item) });
  const add = () => {
    const region = view();
    if (!region) return;
    let number = current.points.length + 1;
    while (current.points.some(item => item.name === `Point ${number}`)) number++;
    const id = `camera-point:${crypto.randomUUID()}`;
    save({ ...current, points: [...current.points, { id, name: `Point ${number}`, view: region, visibility: 'PUBLIC' }] }, () => setChosenId(id));
  };
  // An updated point keeps exactly this view, so it no longer follows a group.
  const update = () => {
    const region = view();
    if (region && chosen) change(chosen.id, ({ follow: _follow, ...item }) => ({ ...item, view: region }));
  };
  const rename = name => {
    const clean = name.trim();
    if (chosen && clean && clean !== chosen.name) change(chosen.id, item => ({ ...item, name: clean }));
  };
  const move = step => {
    const to = order + step;
    if (order < 0 || to < 0 || to >= current.points.length) return;
    const ordered = [...current.points];
    ordered.splice(to, 0, ...ordered.splice(order, 1));
    save({ ...current, points: ordered });
  };
  const remove = () => {
    if (!chosen) return;
    save({ ...current, points: current.points.filter(item => item.id !== chosen.id), startId: current.startId === chosen.id ? null : current.startId },
      () => { setChosenId(null); navigation.choose(null); });
  };
  const setTour = (key, value) => {
    const { min, max } = CAMERA_TOUR_LIMITS[key];
    if (Number.isFinite(value)) save({ ...current, tour: { ...tour, [key]: Math.min(max, Math.max(min, value)) } });
  };
  return <div className="visitor-work-controls camera-framing">
    <div className="camera-framing-actions">
      <button type="button" onClick={add} disabled={current.points.length >= MAX_CAMERA_POINTS}>Add point</button>
      {chosen && <>
        <input key={chosen.id} aria-label="Name of this camera point" defaultValue={chosen.name} maxLength={48}
          onBlur={event => rename(event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <button type="button" onClick={update}>Update to this view</button>
        <button type="button" aria-label="Move earlier" title="Move earlier" disabled={order === 0} onClick={() => move(-1)}><ChevronLeft size={14} /></button>
        <button type="button" aria-label="Move later" title="Move later" disabled={order === current.points.length - 1} onClick={() => move(1)}><ChevronRight size={14} /></button>
        <button type="button" aria-pressed={current.startId === chosen.id}
          onClick={() => save({ ...current, startId: current.startId === chosen.id ? null : chosen.id })}>Start here</button>
        <button type="button" data-danger onClick={remove}>Remove</button>
      </>}
      {error && <span role="alert">{error}</span>}
    </div>
    <div className="visitor-work-controls-points">{points}</div>
    <div className="visitor-work-controls-tools camera-framing-settings">
      <label>Travel <input type="number" min={CAMERA_TOUR_LIMITS.travel.min} max={CAMERA_TOUR_LIMITS.travel.max} step=".5" defaultValue={tour.travel}
        key={`travel-${tour.travel}`} onBlur={event => setTour('travel', event.currentTarget.valueAsNumber)} /> s</label>
      <label>Pause <input type="number" min={CAMERA_TOUR_LIMITS.pause.min} max={CAMERA_TOUR_LIMITS.pause.max} step=".5" defaultValue={tour.pause}
        key={`pause-${tour.pause}`} onBlur={event => setTour('pause', event.currentTarget.valueAsNumber)} /> s</label>
      <button type="button" aria-pressed={phone} title="Frame for a phone held upright" onClick={() => setPhone(value => !value)}>Phone</button>
      {zoom}
    </div>
  </div>;
}

const FRAMING_INSET = 24, PHONE_RATIO = 9 / 19.5;

// Plays the camera points one after the other and starts over after the last:
// `travel` seconds to move, `pause` seconds at each point. Any touch, drag,
// scroll or key of the visitor's own stops it.
function useCameraTour({ host, navigation, destinations, tour, enabled }) {
  const [playing, setPlaying] = useState(false);
  const latest = useRef(null); latest.current = { navigation, destinations, tour: tour || DEFAULT_CAMERA_TOUR };
  const available = enabled && destinations.length > 1;
  useEffect(() => {
    if (!playing || !available) return undefined;
    const node = host.current;
    let timer, index = latest.current.destinations.findIndex(item => item.id === latest.current.navigation.cameraPointId);
    const next = () => {
      const { navigation, destinations, tour } = latest.current;
      index = (index + 1) % destinations.length;
      navigation.choose(destinations[index].id, tour.travel * 1000);
      timer = setTimeout(next, (tour.travel + tour.pause) * 1000);
    };
    next();
    const stop = event => { if (!event.target.closest?.('.composition-camera-tour')) setPlaying(false); };
    node?.addEventListener('pointerdown', stop, true);
    node?.addEventListener('wheel', stop, { capture: true, passive: true });
    window.addEventListener('keydown', stop, true);
    return () => {
      clearTimeout(timer);
      node?.removeEventListener('pointerdown', stop, true);
      node?.removeEventListener('wheel', stop, { capture: true });
      window.removeEventListener('keydown', stop, true);
    };
  }, [playing, available, host]);
  return { available, playing: playing && available, toggle: () => setPlaying(value => !value) };
}

// The bottom of the frame: the camera points in the middle, zoom and position at the right.
function WorkControls({ position, points, zoom }) {
  return <div className="visitor-work-controls">
    <div className="visitor-work-controls-points">{points}</div>
    <div className="visitor-work-controls-tools">{position && <span className="visitor-work-controls-position">{position}</span>}{zoom}</div>
  </div>;
}

// The work's information on a pane of glass laid exactly over the work, but
// never too small to read.
function WorkCard({ id, close, stage, host, camera, watchers, selected, model, artist, sources, onEdit }) {
  const place = useCardPlace(stage, host, camera, model.area);
  const card = useRef(null);
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, []);
  // A click beside the glass (but not on the controls under the work) puts it away,
  // and so does moving the work out from under it.
  useEffect(() => {
    const click = event => { if (!card.current?.contains(event.target) && !event.target.closest?.('.visitor-work-controls')) close(); };
    window.addEventListener('click', click, true);
    watchers.add(close);
    return () => { window.removeEventListener('click', click, true); watchers.delete(close); };
  }, [close, watchers]);
  // A click on the glass itself puts it away too, unless it opens or follows
  // something on it, or selects text.
  const clickGlass = event => {
    if (event.target.closest('a, button, summary, details > :not(summary), input') || getSelection()?.toString()) return;
    close();
  };
  return <section ref={card} id={id} className="visitor-work-card" style={place} tabIndex={-1} aria-label={`About ${selected.name}`} onClick={clickGlass}>
    <header>
      <div><h2>{selected.name}</h2>{artist && <p>{artist}</p>}</div>
      <button type="button" className="visitor-work-card-close" aria-label="Close information" onClick={close}><X size={16} /></button>
    </header>
    <ScapeInformation selected={selected} model={model} sources={sources} />
    {onEdit && <button type="button" className="gallery-edit-work" onClick={onEdit}>Edit in Studio</button>}
  </section>;
}

function ScapeInformation({ selected, model, sources }) {
  const creators = new Set(sources.flatMap(source => source.dossier?.creators.map(creator => creator.address.toLowerCase()) || []));
  const facts = [['Layers', model.items.length], ['Artworks', sources.length], creators.size > 0 && ['Creators', creators.size],
    ['Size', `${model.area.width} × ${model.area.height} px`]].filter(Boolean);
  return <>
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
  </>;
}

// The part of the work that is on screen, and at least a readable size.
function useCardPlace(stage, host, camera, bounds) {
  const [place, setPlace] = useState(null);
  const opened = useRef(camera); // measured where the work was when it opened
  useEffect(() => {
    const measure = () => {
      const room = stage.current?.getBoundingClientRect(), box = host.current?.getBoundingClientRect(), view = opened.current;
      if (!room || !box || !view) return;
      // Inside the passe-partout around the work: its sides are thin.
      const wall = { left: box.left + WORK_FRAME, top: box.top, right: box.right - WORK_FRAME, bottom: box.bottom,
        width: box.width - WORK_FRAME * 2, height: box.height };
      const work = { left: box.left + bounds.left * view.scale + view.offset.x, top: box.top + bounds.top * view.scale + view.offset.y };
      work.right = work.left + bounds.width * view.scale; work.bottom = work.top + bounds.height * view.scale;
      const left = Math.max(wall.left, work.left), right = Math.min(wall.right, work.right);
      const top = Math.max(wall.top, work.top), bottom = Math.min(wall.bottom, work.bottom);
      const width = Math.min(wall.width, Math.max(CARD_SMALLEST.width, right - left));
      const height = Math.min(wall.height, Math.max(CARD_SMALLEST.height, bottom - top));
      const middleX = Math.min(wall.right - width / 2, Math.max(wall.left + width / 2, (left + right) / 2));
      const middleY = Math.min(wall.bottom - height / 2, Math.max(wall.top + height / 2, (top + bottom) / 2));
      // Whole pixels, reaching out over every pixel the work touches: a half
      // pixel left uncovered shows as a light line along the edge.
      const x = Math.floor(middleX - width / 2 - room.left), y = Math.floor(middleY - height / 2 - room.top);
      setPlace({ left: x, top: y, width: Math.ceil(middleX + width / 2 - room.left) - x, height: Math.ceil(middleY + height / 2 - room.top) - y });
    };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [stage, host, bounds]);
  return place || { visibility: 'hidden' };
}

const CARD_SMALLEST = { width: 360, height: 320 }, WORK_FRAME = 6;

// A click on the work shows its information. The camera's drag already tells
// a click from a drag: a press that moves becomes a drag and its click never
// arrives. Taps on a phone keep their own meaning.
function useClickOnWork({ host, camera, area, open, onClick, enabled }) {
  const latest = useRef(null); latest.current = { camera, area, open, onClick };
  useEffect(() => {
    const node = host.current;
    if (!enabled || !node) return undefined;
    const inside = (frame, x, y) => x >= frame.left && x <= frame.left + frame.width && y >= frame.top && y <= frame.top + frame.height;
    const click = event => {
      const { camera: view, area: work, open: showing } = latest.current;
      if (showing || !view || event.pointerType === 'touch' || event.target.closest?.('a, button')) return;
      const box = node.getBoundingClientRect();
      const x = (event.clientX - box.left - view.offset.x) / view.scale, y = (event.clientY - box.top - view.offset.y) / view.scale;
      if (inside(work, x, y)) latest.current.onClick();
    };
    // Listen on the way down: a composition's own cells may keep their clicks.
    node.addEventListener('click', click, true);
    return () => node.removeEventListener('click', click, true);
  }, [host, enabled]);
}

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
