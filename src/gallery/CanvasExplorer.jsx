import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Minus, Plus, X, ChevronLeft, ChevronRight, Play, Pause, Info } from 'lucide-react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import useCanvasViewport from './useCanvasViewport.js';
import { canvasArtworkSources, canvasDestinations } from './canvasPresentationModel.js';
import { EditorMetadataContent } from '../artwork/EditorMetadataModule.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { MAX_CAMERA_POINTS, CAMERA_TOUR_LIMITS, DEFAULT_CAMERA_TOUR } from '../studio/saving/domain/cameraPoints.js';
import { compositionPageCount } from '../studio/composition/compositionPages.js';
import '../studio/text/fonts.css';

const ScapeRoom = lazy(() => import('../profile/ScapeRoom.jsx'));

// One published work. A scape of several pages is walked page by page in its
// room; any other is looked around in with the camera.
export default function CanvasExplorer(props) {
  const { draft } = props.selected;
  const paged = !props.framing && draft.cells?.length > 0 && compositionPageCount(draft) > 1;
  return paged ? <RoomExplorer {...props} /> : <CameraExplorer {...props} />;
}

// The pages turn up and down (arrows, wheel, swipe, the ladder); left and
// right stay the steps between scapes.
function RoomExplorer({ selected, step, position }) {
  const stage = useRef(null);
  usePointerActivity(stage);
  useGalleryKeys({ step, drawer: false, close: () => {}, toggle: () => {} });
  return <section className="composition-explorer" aria-label={`View ${selected.name}`}>
    <div ref={stage} className="composition-explorer-stage">
      {step && <StepButtons step={step} />}
      <div className="composition-explorer-room" data-canvas-id={selected.id}>
        <Suspense fallback={null}><ScapeRoom composition={selected.draft} vertical /></Suspense>
      </div>
      <WorkControls position={position} />
    </div>
  </section>;
}

function StepButtons({ step }) {
  return <>
    <button type="button" className="gallery-step" data-direction="previous" aria-label="Previous scape"
      onClick={() => step(-1)}><ChevronLeft size={22} /></button>
    <button type="button" className="gallery-step" data-direction="next" aria-label="Next scape"
      onClick={() => step(1)}><ChevronRight size={22} /></button>
  </>;
}

// One published work, to look around in: drag, zoom, camera points, and its
// information on a pane of glass.
function CameraExplorer({ selected, model, memory, artist, step, position, framing }) {
  const host = useRef(null);
  const destinations = useMemo(() => canvasDestinations(selected.draft).filter(item => item.view), [selected.draft]);
  const sources = useMemo(() => canvasArtworkSources(model), [model]);
  const cameraWatchers = useRef(new Set());
  const navigation = useCanvasViewport({
    hostRef: host,
    area: model.area,
    destinations,
    memory,
    smoothZoom: true,
    coverOnOpen: true,
    joystick: true,
    onCamera: camera => cameraWatchers.current.forEach(watch => watch(camera)),
  });
  const alone = useTapToShowAlone(host);
  const stage = useRef(null);
  usePointerActivity(stage);
  const [drawer, setDrawer] = useState(false), drawerId = useId();
  const [phone, setPhone] = useState(false);
  // Bring the whole work on screen first, then lay the glass over it.
  const showInformation = () => { setTimeout(() => setDrawer(true), navigation.reveal() ? 450 : 0); };
  const informationTrigger = useRef(null);
  // Closing with the keyboard inside the glass returns to the button that opens it.
  const closeInformation = useCallback(() => {
    const card = stage.current?.querySelector('.visitor-work-card');
    if (card?.contains(document.activeElement)) informationTrigger.current?.focus({ preventScroll: true });
    setDrawer(false);
  }, []);
  const toggleInformation = () => { if (drawer) closeInformation(); else showInformation(); };
  useGalleryKeys({ step, drawer, close: closeInformation, toggle: toggleInformation });
  useClickOnWork({ host, camera: navigation.camera, area: model.area, open: drawer, onClick: showInformation, enabled: !framing });
  const tour = useCameraTour({ host, navigation, destinations, tour: selected.draft.cameraPoints?.tour });
  // The way to ask for the information on every screen; on a phone the only one.
  const informationButton = <button ref={informationTrigger} type="button" className="visitor-work-information"
    aria-label={`About ${selected.name}`} title="About this work (I)"
    aria-expanded={drawer} aria-controls={drawer ? drawerId : undefined}
    onClick={toggleInformation}>
    <Info size={17} aria-hidden="true" />
  </button>;
  const zoomLabel = `${Math.round((navigation.camera?.scale || 0) * 100)}%`;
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
    <div ref={stage} className="composition-explorer-stage">
      {step && <StepButtons step={step} />}
      <div ref={host} className="composition-explorer-viewport" data-canvas-id={selected.id} tabIndex={0} role="group"
        aria-label={`${selected.name} canvas`} data-alone={alone || undefined} onKeyDown={navigation.onKeyDown}
        data-camera-scale={navigation.camera?.scale} data-camera-x={navigation.camera?.offset.x}
        data-camera-y={navigation.camera?.offset.y}>
        <CompositionOverviewPreview model={model} name={selected.name} camera={navigation.camera} emptyHint={null} presenting />
      </div>
      {drawer && <WorkCard id={drawerId} close={closeInformation} stage={stage} host={host} camera={navigation.camera}
        watchers={cameraWatchers.current} selected={selected} model={model} artist={artist} sources={sources} />}
      {framing && <span className="camera-framing-frame" data-phone={phone || undefined} aria-hidden="true" />}
      {framing
        ? <CameraFraming framing={framing} host={host} navigation={navigation} points={cameraPoints} zoom={zoomControls}
          phone={phone} setPhone={setPhone} />
        : <WorkControls information={informationButton} position={position}
          points={cameraPoints} zoom={zoomControls} />}
    </div>
  </section>;
}

// On a phone one tap on the published work shows it alone, on the whole
// screen; the next tap returns. A drag or pinch is never a tap, and neither is
// a press on one of the work's own links or buttons. Turned sideways, the work
// starts alone.
const SIDEWAYS = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';
function useTapToShowAlone(host) {
  const [alone, setAlone] = useState(() => matchMedia(SIDEWAYS).matches);
  useEffect(() => {
    const node = host.current;
    if (!node) return undefined;
    const phone = matchMedia('(max-width: 700px), ' + SIDEWAYS), sideways = matchMedia(SIDEWAYS);
    const touches = new Map();
    let tap = null;
    const down = event => {
      if (!node.contains(event.target) || event.target.closest('a[href], button, summary, input, select, textarea')) return;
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
    const turn = () => setAlone(sideways.matches);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('keydown', escape);
    phone.addEventListener('change', leave);
    sideways.addEventListener('change', turn);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('keydown', escape);
      phone.removeEventListener('change', leave);
      sideways.removeEventListener('change', turn);
    };
  }, [host]);
  // The header and tabs belong to the page around the Gallery.
  useEffect(() => {
    if (!alone) return undefined;
    document.documentElement.dataset.galleryAlone = '';
    return () => { delete document.documentElement.dataset.galleryAlone; };
  }, [alone]);
  return alone;
}

// Marks the stage while the pointer moves over it, and for a moment after.
function usePointerActivity(stage) {
  useEffect(() => {
    const node = stage.current;
    if (!node) return undefined;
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
  }, [stage]);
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
function useCameraTour({ host, navigation, destinations, tour }) {
  const [playing, setPlaying] = useState(false);
  const latest = useRef(null); latest.current = { navigation, destinations, tour: tour || DEFAULT_CAMERA_TOUR };
  const available = destinations.length > 1;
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

// The bottom of the frame: the information at the left, the camera points
// in the middle, zoom and position at the right.
function WorkControls({ information, position, points, zoom }) {
  return <div className="visitor-work-controls">
    <div className="visitor-work-controls-information">{information}</div>
    <div className="visitor-work-controls-points">{points}</div>
    <div className="visitor-work-controls-tools">
      {position && <span className="visitor-work-controls-position">{position}</span>}
      {zoom}
    </div>
  </div>;
}

// The work's information on a pane of glass laid exactly over the work, but
// never too small to read.
function WorkCard({ id, close, stage, host, camera, watchers, selected, model, artist, sources }) {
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
      const room = stage.current?.getBoundingClientRect(), wall = host.current?.getBoundingClientRect(), view = opened.current;
      if (!room || !wall || !view) return;
      const work = { left: wall.left + bounds.left * view.scale + view.offset.x, top: wall.top + bounds.top * view.scale + view.offset.y };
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

const CARD_SMALLEST = { width: 360, height: 320 };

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
function useGalleryKeys({ step, drawer, close, toggle }) {
  useEffect(() => {
    const key = event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      // An open work window owns the keyboard; the Gallery behind it waits.
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], dialog')
        || document.querySelector('dialog:modal')) return;
      if (event.key === 'Escape' && drawer) { event.preventDefault(); close(); return; }
      if (event.key === 'i' || event.key === 'I') { event.preventDefault(); toggle(); return; }
      if (!step || target?.closest?.('.composition-explorer-viewport')) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step, drawer, close, toggle]);
}
