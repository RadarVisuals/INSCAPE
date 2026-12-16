import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'motion/react';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { prepareArtworkImage } from '../studio/image/ImageArtwork.jsx';
import { compositionPages, compositionPageDocument, compositionRoom, withPages, PAGE_SIZE } from '../studio/composition/compositionPages.js';
import { CompositionRoom, compositionMorph, MORPH_EASE, ROOM_DEPTH } from '../studio/composition/compositionMorph.js';
import { roomLayout, clampPage } from './scapeRoomGeometry.js';
import { frontWork, dominantColour } from './scapeRoomColour.js';
import ScapeRoomWalls from './ScapeRoomWalls.jsx';
import ScapeWork from './ScapeWork.jsx';
import './scapeRoom.css';

const motionFeatures = () => import('./scapeRoomMotion.js').then(module => module.default);
// Seconds each way into a page takes, unless the page sets its own.
const SECONDS = { morph: 0.8, box: 0.9, fade: 0.5 }, REDUCED_SECONDS = 0.25;
// One wheel or trackpad gesture turns one page.
const WHEEL_LOCK = 700, WHEEL_GESTURE_GAP = 160;
const SWIPE_DISTANCE = 48;
// A morph that runs below 30 frames a second for much of its time gives way to a fade.
const SLOW_FRAME = 34, SLOW_SHARE = 0.4;

// Fields, cells with their own slides and dialogs over the room keep their keys and gestures.
const ignoredTarget = (target, room) => target instanceof Element
  && (Boolean(target.closest('input, textarea, select, [contenteditable="true"], [data-swipe-key]'))
    || [...document.querySelectorAll('[role="dialog"], dialog[open]')].some(dialog => !dialog.contains(room)
      && (dialog.contains(target) || dialog.getAttribute('aria-modal') === 'true' || dialog.matches('dialog:modal'))));

// The whole page between pages: a fade, or in a box transition the page
// sinks to the back wall and the next one comes forward from it.
const SHEET = {
  enter: ({ kind }) => kind === 'box' ? { scale: ROOM_DEPTH, opacity: 0 } : { opacity: 0 },
  rest: ({ kind, seconds, rushed }) => ({ scale: 1, opacity: 1, transition: rushed ? { duration: 0 }
    : kind === 'box' ? { delay: seconds * 0.35, duration: seconds * 0.65, ease: MORPH_EASE } : { duration: seconds, ease: 'linear' } }),
  exit: ({ kind, seconds, rushed }) => rushed ? { opacity: 0, transition: { duration: 0 } }
    : kind === 'box' ? { scale: ROOM_DEPTH, opacity: 0, transition: { duration: seconds * 0.55, ease: 'easeIn' } }
      : { opacity: 0, transition: { duration: seconds, ease: 'linear' } },
};
const SHEET_SHADE = { enter: { opacity: 0 }, rest: { opacity: 0 }, exit: { opacity: 0.6, transition: { duration: 0.4, ease: 'easeIn' } } };

// One rung per page; the current one is long and lit, its neighbours a little.
function Ladder({ pages, index, onPick, style }) {
  if (pages.length < 2) return null;
  return <nav className="scape-room-ladder" aria-label="Pages" style={style}>
    {pages.map((page, n) => {
      const label = `${n + 1} · ${page.name || `Page ${n + 1}`}`;
      return <button key={page.id} type="button" aria-label={label} aria-current={n === index ? 'page' : undefined}
        data-distance={Math.min(2, Math.abs(n - index))} onClick={() => onPick({ to: n })}>
        <span className="scape-room-ladder-label" aria-hidden="true">{label}</span><span className="scape-room-rung" aria-hidden="true" />
      </button>;
    })}
  </nav>;
}

// The colour of the front work on this page, for the wall glow.
function useGlow(enabled, document) {
  const [glow, setGlow] = useState(null);
  useEffect(() => {
    if (!enabled || !document) return undefined;
    let current = true;
    const work = frontWork(document);
    dominantColour(work?.url).then(colour => { if (current) setGlow(colour || work?.fallback || null); });
    return () => { current = false; };
  }, [enabled, document]);
  return enabled ? glow : null;
}

// A bento scape as the visitor walks through it: one page at a time in a room,
// cells morphing to their place on the next page. Where a page would be too
// small to read, the pages stack and scroll instead.
// In the Gallery the left and right arrows step between scapes, so there the
// room turns its pages only up and down (`vertical`).
export default function ScapeRoom({ composition, vertical = false }) {
  const probe = useRef(null), roomNode = useRef(null), [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const node = probe.current, measure = () => setSize(previous => previous?.width === node.clientWidth
      && previous?.height === node.clientHeight ? previous : { width: node.clientWidth, height: node.clientHeight });
    measure(); const observer = new ResizeObserver(measure); observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Every page in the same frame; a page that cannot be read is left out, not the room.
  const { pages, documents } = useMemo(() => {
    let scape = composition;
    try { scape = withPages(composition); } catch { /* Shown as it was made. */ }
    const readable = compositionPages(scape).flatMap((page, n) => {
      try { return [{ page, document: compositionPageDocument(scape, n) }]; } catch { return []; }
    });
    return { pages: readable.map(item => item.page), documents: readable.map(item => item.document) };
  }, [composition]);
  const options = compositionRoom(composition), geometry = size && roomLayout(size);
  const reduced = useReducedMotion();
  const [slow, setSlow] = useState(false);
  // `sheet` names the page element: a morph keeps it, every other way in replaces it.
  const [state, setState] = useState({ index: 0, from: 0, sheet: 0, kind: 'morph', seconds: SECONDS.morph, rushed: false });
  const [morphing, setMorphing] = useState(false);
  const [work, setWork] = useState(null);
  const busy = useRef({ until: 0, nav: 0, wheel: 0 });
  const index = clampPage(state.index, pages.length);

  // How the visitor arrives on a page: its own transition, a fade with
  // reduced motion, and a fade where this screen could not hold a morph.
  const arrival = useCallback(target => {
    if (reduced) return { kind: 'fade', seconds: REDUCED_SECONDS };
    const page = pages[target], chosen = page.transition || 'morph', kind = chosen === 'morph' && slow ? 'fade' : chosen;
    return { kind, seconds: page.duration ? page.duration / 1000 : SECONDS[kind] };
  }, [pages, reduced, slow]);

  // Go to a page, or by a number of pages from the current one.
  const shown = useRef(index);
  useEffect(() => { shown.current = index; }, [index]);
  const go = useCallback(({ to, by }) => {
    const current = shown.current, next = clampPage(to ?? current + by, pages.length), now = performance.now();
    if (next === current) return;
    // A page asked for during a transition: finish at once, never queue.
    const rushed = now < busy.current.until, { kind, seconds } = arrival(next);
    busy.current.until = rushed ? 0 : now + seconds * 1000 * 1.6;
    busy.current.nav = now; shown.current = next;
    // Focus on the page being left (a cell that opens a page) stays in the
    // room instead of falling out with that page.
    const room = roomNode.current;
    if (room?.querySelector('.scape-room-sheet')?.contains(document.activeElement)) room.focus({ preventScroll: true });
    setState(previous => ({ index: next, from: current, kind, seconds, rushed,
      sheet: previous.sheet + (kind === 'morph' && !rushed ? 0 : 1) }));
  }, [pages.length, arrival]);

  // Watch the frame rate of each morph; a room that cannot hold it fades from then on.
  useEffect(() => {
    if (state.kind !== 'morph' || state.rushed || state.index === state.from) return undefined;
    let frame, last = performance.now(), count = 0, slowCount = 0;
    const end = last + state.seconds * 1000 * 1.4;
    setMorphing(true);
    const tick = now => {
      count += 1; if (now - last > SLOW_FRAME) slowCount += 1; last = now;
      if (now < end) { frame = requestAnimationFrame(tick); return; }
      setMorphing(false);
      if (import.meta.env.DEV) globalThis.__scapeRoomFrames = [...(globalThis.__scapeRoomFrames || []), { frames: count, slow: slowCount }];
      if (document.visibilityState === 'visible' && count > 10 && slowCount / count > SLOW_SHARE) setSlow(true);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); setMorphing(false); };
  }, [state]);

  const paged = Boolean(geometry?.paged) && documents.length > 0;
  // A page on its way out takes no more clicks, focus or reading.
  useEffect(() => {
    roomNode.current?.querySelectorAll('.scape-room-sheet').forEach(node => { node.inert = node.dataset.sheet !== String(state.sheet); });
  }, [state.sheet]);
  // Once a page has arrived, the pictures of the pages next to it, and of the
  // pages its cells open, decode while the visitor looks: they paint at once
  // when a transition brings them in.
  useEffect(() => {
    if (!paged) return undefined;
    const linked = documents[index].cells.map(cell => pages.findIndex(page => page.id === cell.opens?.page));
    const nearby = new Set([index - 1, index + 1, ...linked].filter(n => n >= 0 && n < documents.length && n !== index));
    const prepare = () => nearby.forEach(n => documents[n].imageModules.forEach(record => prepareArtworkImage(record.artwork)));
    const wait = setTimeout(prepare, state.seconds * 1000 + 100);
    return () => clearTimeout(wait);
  }, [paged, index, documents, pages, state.seconds]);
  useEffect(() => {
    if (!paged) return undefined;
    const keys = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || ignoredTarget(event.target, roomNode.current)) return;
      const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ...(vertical ? {} : { ArrowRight: 1, ArrowLeft: -1 }) }[event.key];
      const jump = { Home: 0, End: pages.length - 1 }[event.key];
      if (step == null && jump == null) return;
      event.preventDefault();
      go(jump == null ? { by: step } : { to: jump });
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [paged, go, pages.length, vertical]);

  useEffect(() => {
    const node = roomNode.current;
    if (!paged || !node) return undefined;
    const wheel = event => {
      if (ignoredTarget(event.target, node) || Math.abs(event.deltaY) < Math.abs(event.deltaX) || Math.abs(event.deltaY) < 4) return;
      event.preventDefault();
      const now = performance.now(), fresh = now - busy.current.wheel > WHEEL_GESTURE_GAP;
      busy.current.wheel = now;
      if (now - busy.current.nav < WHEEL_LOCK || !fresh && now - busy.current.nav < WHEEL_LOCK * 2) return;
      busy.current.nav = now;
      go({ by: Math.sign(event.deltaY) });
    };
    let start = null;
    const down = event => { start = event.pointerType === 'mouse' || ignoredTarget(event.target, node) ? null : { x: event.clientX, y: event.clientY }; };
    const up = event => {
      if (!start) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y; start = null;
      if (Math.abs(dy) > SWIPE_DISTANCE && Math.abs(dy) > Math.abs(dx)) go({ by: -Math.sign(dy) });
    };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', down); node.addEventListener('pointerup', up);
    return () => { node.removeEventListener('wheel', wheel); node.removeEventListener('pointerdown', down); node.removeEventListener('pointerup', up); };
  }, [paged, go]);

  const entering = useMemo(() => {
    const before = new Set(documents[clampPage(state.from, pages.length)]?.cells.map(cell => cell.id));
    return new Map((documents[index]?.cells || []).filter(cell => !before.has(cell.id)).map((cell, order) => [cell.id, order]));
  }, [documents, index, state.from, pages.length]);
  const morphSeconds = state.kind === 'morph' ? state.seconds : arrival(index).seconds;
  // A cell can take the visitor to another page, or show its work whole.
  const onCellOpen = useCallback((cell, trigger) => {
    if (cell.opens === 'work') {
      const record = documents[index].imageModules.find(item => cell.members.includes(item.id) && item.artwork);
      if (record) setWork({ record, trigger });
      return;
    }
    const target = pages.findIndex(page => page.id === cell.opens?.page);
    if (target >= 0) go({ to: target });
  }, [documents, index, pages, go]);
  const describeOpen = useCallback(cell => {
    if (cell.opens === 'work') return `Open ${documents[index].imageModules.find(item => cell.members.includes(item.id))?.artwork?.asset.name || 'the work'}`;
    const target = pages.findIndex(page => page.id === cell.opens?.page);
    return target < 0 ? 'Page unavailable' : `Go to page ${target + 1}${pages[target].name ? ` · ${pages[target].name}` : ''}`;
  }, [documents, index, pages]);
  const room = useMemo(() => ({ onCellOpen, describeOpen, morph: compositionMorph({ m, AnimatePresence, key: `${state.sheet}:${index}`,
    duration: state.rushed ? 0 : morphSeconds, entering }) }), [onCellOpen, describeOpen, state.sheet, state.rushed, index, morphSeconds, entering]);
  const glow = useGlow(options.glow && paged, documents[index]);

  const stacked = geometry && !geometry.paged && <div className="scape-room-stack">
    {documents.map((document, n) => <section key={pages[n].id} className="scape-room-stack-page" aria-label={pages[n].name || `Page ${n + 1}`}
      style={{ '--landing-aspect': PAGE_SIZE.width / PAGE_SIZE.height }}><NativeComposition composition={document} interactive fit /></section>)}
  </div>;
  const sheet = { kind: state.kind, seconds: state.seconds, rushed: state.rushed };
  const walk = paged && <LazyMotion features={motionFeatures} strict>
    <div className="scape-room" ref={roomNode} tabIndex={-1} role="region" aria-label={`Scape of ${pages.length} pages`} data-morphing={morphing || undefined}
      style={{ '--room-glow-seconds': `${state.seconds}s` }}>
      <ScapeRoomWalls frame={geometry.frame} back={geometry.back} room={roomNode} parallax={options.parallax && !reduced} glow={glow} />
      <div className="scape-room-page" style={{ left: geometry.page.left, top: geometry.page.top, width: geometry.page.width, height: geometry.page.height }}>
        <CompositionRoom.Provider value={room}>
          <AnimatePresence initial={false} custom={sheet}>
            <m.div key={state.sheet} data-sheet={state.sheet} className="scape-room-sheet" variants={SHEET} custom={sheet} initial="enter" animate="rest" exit="exit">
              <NativeComposition composition={documents[index]} interactive layoutWidth={PAGE_SIZE.width} paintScale={geometry.scale} />
              <m.div className="scape-room-sheet-shade" aria-hidden="true" variants={SHEET_SHADE} />
            </m.div>
          </AnimatePresence>
        </CompositionRoom.Provider>
        {/* A faint sheet of glass over the page. */}
        {options.glass && <div className="scape-room-glass" aria-hidden="true" style={{ borderRadius: (composition.frameRadius || 0) * geometry.scale }} />}
      </div>
      <Ladder pages={pages} index={index} onPick={go}
        style={{ right: geometry.frame.width - geometry.page.left + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      <p className="scape-room-status" aria-live="polite">Page {index + 1} of {pages.length}</p>
    </div>
    {work && <ScapeWork record={work.record} trigger={work.trigger} onClose={() => setWork(null)} />}
  </LazyMotion>;
  // The probe always measures the room the screen offers, whichever way the pages show.
  return <div className="scape-room-host"><div className="scape-room-probe" ref={probe} aria-hidden="true" />{walk || stacked}</div>;
}
