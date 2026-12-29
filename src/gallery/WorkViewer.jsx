import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import CanvasExplorer, { ownsKeys } from './CanvasExplorer.jsx';
import CanvasJourney from './CanvasJourney.jsx';
import { captureOverviewCanvas, samePlace } from './workPlaces.js';
import { canvasArtworkSources } from './canvasPresentationModel.js';
import { readTokenMetadata } from '../library/TokenMetadataDetails.jsx';
import './compositionOverview.css';
import CompositionCellGrain from '../studio/composition/CompositionCellGrain.jsx';
import usePreparedNeighbours from './usePreparedNeighbours.js';
import useBackButton from '../ui/useBackButton.js';
import './workViewer.css';

const FADE_MS = 200;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Where a scape's camera is remembered while the Gallery is open.
export const cameraMemoryKey = entry => `${entry.id}:${JSON.stringify(entry.model.area)}`;

// The one viewer, for a photo, a living SVG or a scape, from a page or from the
// Gallery. The work travels out of the place it was opened from (`origin`) and
// back into it, over that page, softened (`over`).
//
// origin(id) gives { node, capture } of the work's place on the page now: null
// while that place is not on screen yet, false when it is gone.
export default function WorkViewer({ entry, items = [entry], onSelect, artist, cameras, framing, origin, over = false, grain, back, onLeave, onClose }) {
  const root = useRef(null);
  const [localCameras] = useState(() => new Map());
  const memories = cameras || localCameras, key = cameraMemoryKey(entry);
  if (!memories.has(key)) memories.set(key, { current: null });
  const [panel, setPanel] = useState(null);
  const liveReady = useRef(false);
  // The detail the visitor looks at, and the way out of it (StillWork).
  const [detail, setDetail] = useState(null);
  const viewport = useCallback(() => root.current?.querySelector('.composition-explorer-viewport'), []);
  // While it opens or closes, `flight` holds what travels.
  const [flight, setFlight] = useState(() => {
    const place = over && !reducedMotion() && origin?.(entry.id), source = place && (entry.live ? {} : place.capture(entry.model));
    return source ? { source } : null;
  });
  const [phase, setPhase] = useState(flight ? 'opening' : 'open');
  const [away, setAway] = useState(flight ? 0 : 1), travelled = useRef(Boolean(flight));
  const latest = useRef(null); latest.current = { entry, origin, onLeave, onClose, phase, panel, detail };

  // The work is never seen twice: its place on the page is empty meanwhile.
  // Counted, since a place can come back on the page while the work is away.
  useLayoutEffect(() => {
    const place = away && origin?.(entry.id);
    if (!place) return undefined;
    place.node.setAttribute('data-work-away', '');
    // Its share of the tile's grain leaves with it.
    const grain = place.node.closest('.composition-cell-group')?.querySelector(':scope > .composition-cell-grain');
    const frame = grain && place.capture(entry.model)?.frame;
    if (frame) grain.style.clipPath = cutOut(grain.getBoundingClientRect(), frame);
    return () => { place.node.removeAttribute('data-work-away'); grain?.style.removeProperty('clip-path'); };
  }, [away, origin, entry.id, entry.model]);

  // A place is final only when two frames in a row measure the same: on phones
  // the viewer still changes size while the page settles (Safari's toolbars),
  // and the Gallery grid may only just have come back.
  const previous = useRef(null);
  const settled = place => {
    const still = samePlace(previous.current, place);
    previous.current = place;
    return still;
  };
  const opening = () => {
    if (entry.live && !liveReady.current) return null;
    const node = viewport(), to = captureOverviewCanvas(node, entry.model, entry.name);
    if (!settled(to)) return null;
    const from = entry.live ? origin(entry.id)?.capture(entry.model, livingArea(node)) : flight.source;
    return from ? { from, to } : false;
  };
  const closing = () => {
    const place = origin(entry.id);
    if (!place) return place;
    const to = place.capture(entry.model, entry.live ? livingArea(viewport()) : null);
    return settled(to) ? { from: flight.source, to } : null;
  };

  const finish = useCallback(() => latest.current.onClose(), []);
  const close = useCallback(() => {
    const { entry: work, origin: from, phase: now, onLeave: leave } = latest.current;
    if (now === 'closing' || now === 'fading') return;
    leave?.();
    if (reducedMotion()) { finish(); return; }
    const source = from && from(work.id) !== false && captureOverviewCanvas(viewport(), work.model, work.name);
    setFlight(source ? { source } : null);
    setPhase(source ? 'closing' : 'fading');
  }, [finish, viewport]);
  useEffect(() => {
    if (phase !== 'fading') return undefined;
    const timer = setTimeout(finish, FADE_MS);
    return () => clearTimeout(timer);
  }, [phase, finish]);
  const land = arrived => {
    if (phase === 'opening') { setFlight(null); setAway(1); setPhase('open'); }
    else if (arrived) finish();
    else { setFlight(null); setPhase('fading'); }
  };
  // Read ahead, so that the information opens with its final text.
  useEffect(() => { for (const { dossier } of canvasArtworkSources(entry.model)) readTokenMetadata(dossier); }, [entry.model]);
  // One step back: first the information, then the detail, then the work.
  const stepBack = useCallback(() => {
    if (latest.current.panel === 'open') setPanel('leaving');
    else if (latest.current.detail) latest.current.detail.leave();
    else close();
  }, [close]);
  // The browser's back button takes the same steps. A work the visitor arrived
  // at directly has nothing to go back to.
  useBackButton(Boolean(back || over && onClose) && phase !== 'closing' && phase !== 'fading', close);
  useBackButton(Boolean(detail), () => detail.leave());
  useBackButton(panel === 'open', () => setPanel('leaving'));
  useEffect(() => {
    const escape = event => {
      if (event.key !== 'Escape' || event.repeat || !onClose || !ownsKeys(root.current, event)) return;
      event.preventDefault();
      stepBack();
    };
    // The visitor does not have to wait for the work to arrive.
    const arrive = () => { if (latest.current.phase === 'opening' && !latest.current.entry.live) { setFlight(null); setAway(1); setPhase('open'); } };
    // The back gesture of a phone closes the window in front, and Escape in a
    // field only leaves that field.
    const node = root.current, dialog = node.closest('dialog');
    const cancel = event => {
      if (event.target !== dialog) return;
      event.preventDefault();
      if (document.activeElement?.matches('input, textarea')) document.activeElement.blur(); else stepBack();
    };
    // Safari on a phone would zoom the whole page with a pinch.
    const keepPage = event => event.preventDefault();
    for (const type of ['gesturestart', 'gesturechange']) node.addEventListener(type, keepPage);
    dialog?.addEventListener('cancel', cancel);
    window.addEventListener('keydown', escape);
    window.addEventListener('pointerdown', arrive, true);
    window.addEventListener('wheel', arrive, { capture: true, passive: true });
    return () => {
      dialog?.removeEventListener('cancel', cancel);
      for (const type of ['gesturestart', 'gesturechange']) node.removeEventListener(type, keepPage);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('pointerdown', arrive, true);
      window.removeEventListener('wheel', arrive, { capture: true });
    };
  }, [onClose, stepBack]);
  // In a window of its own the work has the keyboard; in the Gallery the page keeps it.
  const windowed = Boolean(back);
  useEffect(() => {
    if (windowed) viewport()?.focus({ preventScroll: true });
  }, [windowed, viewport]);
  useEffect(() => {
    const retained = new Set(items.map(cameraMemoryKey));
    for (const id of memories.keys()) if (!retained.has(id)) memories.delete(id);
  }, [items, memories]);

  usePreparedNeighbours(items, entry.id);

  const current = Math.max(0, items.findIndex(item => item.id === entry.id));
  const step = items.length > 1 ? offset => onSelect(items[(current + offset + items.length) % items.length].id) : undefined;
  // The one way back, at the left with an arrow: out of a detail first, then out
  // of the work. Setting camera points ends at the right.
  const toWhole = Boolean(detail?.toWhole), label = toWhole ? 'Whole work' : back || 'All scapes';
  const labelled = label !== 'Back', Icon = framing ? Check : ArrowLeft;
  return <div ref={root} className="work-viewer studio__token-scope" data-workflow-material="tactile" data-workflow-finish="flat"
    data-over={over || undefined} data-work-grain={grain > 0 || undefined} data-phase={phase} data-arrived={travelled.current || undefined} data-travels={flight ? entry.live ? 'itself' : 'copy' : undefined} data-waiting={flight && phase === 'opening' && !away || undefined}>
    {over && <div className="work-viewer-ground" />}
    <CanvasExplorer key={key} entry={entry} artist={artist} step={step} position={items.length > 1 ? `${current + 1} / ${items.length}` : ''}
      memory={memories.get(key)} framing={framing} setDetail={setDetail} panel={panel} setPanel={setPanel} onReady={() => { liveReady.current = true; }}
      onBeside={over && !framing ? stepBack : undefined} />
    {onClose && <button type="button" className="work-button work-viewer-back" data-finish={Boolean(framing) || undefined} data-labelled={labelled || undefined}
      aria-label={label} title={label} onClick={toWhole ? detail.leave : close}><Icon aria-hidden="true" />{labelled && <span>{label}</span>}</button>}
    {flight && <CanvasJourney key={phase} source={flight.source} live={entry.live ? viewport : undefined}
      resolve={phase === 'opening' ? opening : closing} onDepart={() => setAway(count => count + 1)} onLand={land}
      homeward={phase === 'closing'} grains={() => root.current.querySelectorAll(':scope > .composition-cell-grain')} />}
    {flight && <CompositionCellGrain cell={entry} grain={grain} />}
    <CompositionCellGrain key="around" cell={entry} grain={grain} />
  </div>;
}

// Everything of a box but the part a frame takes.
function cutOut(box, frame) {
  const left = frame.left - box.left, top = frame.top - box.top, right = left + frame.width, bottom = top + frame.height;
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px)`;
}

// The room a living work fills when it takes the shape of its window.
function livingArea(host) {
  return host?.querySelector('[data-follows]') ? { width: host.clientWidth, height: host.clientHeight } : null;
}
