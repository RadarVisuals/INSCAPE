import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'motion/react';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { compositionPages, compositionPageDocument, compositionRoom, PAGE_SIZE } from '../studio/composition/compositionPages.js';
import { CompositionMorph, compositionMorph } from '../studio/composition/compositionMorph.js';
import { roomLayout, roomWalls, clampPage } from './scapeRoomGeometry.js';
import './scapeRoom.css';

const motionFeatures = () => import('./scapeRoomMotion.js').then(module => module.default);
const MORPH_SECONDS = 0.8, FADE_SECONDS = 0.25;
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

function RoomWalls({ frame, back }) {
  const corners = [[frame.left, frame.top, back.left, back.top], [frame.left + frame.width, frame.top, back.left + back.width, back.top],
    [frame.left + frame.width, frame.top + frame.height, back.left + back.width, back.top + back.height], [frame.left, frame.top + frame.height, back.left, back.top + back.height]];
  return <svg className="scape-room-walls" aria-hidden="true" viewBox={`0 0 ${frame.width} ${frame.height}`} preserveAspectRatio="none">
    <defs>{roomWalls(frame, back).map(wall => <linearGradient key={wall.id} id={`scape-room-${wall.id}`} gradientUnits="userSpaceOnUse"
      x1={wall.from[0]} y1={wall.from[1]} x2={wall.to[0]} y2={wall.to[1]}>
      <stop offset="0" stopColor="#1c1c22" /><stop offset="1" stopColor="#020203" /></linearGradient>)}</defs>
    <rect width={frame.width} height={frame.height} fill="#020203" />
    {roomWalls(frame, back).map(wall => <polygon key={wall.id} points={wall.points.map(point => point.join(',')).join(' ')} fill={`url(#scape-room-${wall.id})`} />)}
    <g className="scape-room-lines">
      {corners.map(([x1, y1, x2, y2], index) => <line key={index} {...{ x1, y1, x2, y2 }} />)}
      <rect x={back.left} y={back.top} width={back.width} height={back.height} fill="none" />
    </g>
  </svg>;
}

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

// A bento scape as the visitor walks through it: one page at a time in a room,
// cells morphing to their place on the next page. Where a page would be too
// small to read, the pages stack and scroll instead.
export default function ScapeRoom({ composition }) {
  const probe = useRef(null), roomNode = useRef(null), [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const node = probe.current, measure = () => setSize(previous => previous?.width === node.clientWidth
      && previous?.height === node.clientHeight ? previous : { width: node.clientWidth, height: node.clientHeight });
    measure(); const observer = new ResizeObserver(measure); observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const pages = useMemo(() => compositionPages(composition), [composition]);
  const documents = useMemo(() => pages.map((_, n) => compositionPageDocument(composition, n)), [composition, pages]);
  const options = compositionRoom(composition), geometry = size && roomLayout(size);
  const reduced = useReducedMotion();
  const [state, setState] = useState({ index: 0, from: 0, generation: 0 });
  const [slow, setSlow] = useState(false);
  const [morphing, setMorphing] = useState(false);
  const busy = useRef({ until: 0, nav: 0, wheel: 0 });
  const fade = reduced || slow;
  const seconds = fade ? FADE_SECONDS : MORPH_SECONDS;
  const index = clampPage(state.index, pages.length);

  // Go to a page, or by a number of pages from the current one.
  const shown = useRef(index);
  useEffect(() => { shown.current = index; }, [index]);
  const go = useCallback(({ to, by }) => {
    const current = shown.current, next = clampPage(to ?? current + by, pages.length), now = performance.now();
    if (next === current) return;
    // A page asked for during a transition: finish at once, never queue.
    const rushed = now < busy.current.until;
    busy.current.until = rushed ? 0 : now + seconds * 1000 * 1.6;
    busy.current.nav = now; shown.current = next;
    setState(previous => ({ index: next, from: current, generation: previous.generation + (rushed ? 1 : 0), rushed }));
  }, [pages.length, seconds]);

  // Watch the frame rate of each morph; a page that cannot hold it fades from then on.
  useEffect(() => {
    if (fade || state.rushed || state.index === state.from) return undefined;
    let frame, last = performance.now(), count = 0, slowCount = 0;
    const end = last + MORPH_SECONDS * 1000 * 1.4;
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
  }, [state, fade]);

  const paged = Boolean(geometry?.paged);
  useEffect(() => {
    if (!paged) return undefined;
    const keys = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || ignoredTarget(event.target, roomNode.current)) return;
      const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[event.key];
      const jump = { Home: 0, End: pages.length - 1 }[event.key];
      if (step == null && jump == null) return;
      event.preventDefault();
      go(jump == null ? { by: step } : { to: jump });
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [paged, go, pages.length]);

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
    return new Map(documents[index].cells.filter(cell => !before.has(cell.id)).map((cell, order) => [cell.id, order]));
  }, [documents, index, state.from, pages.length]);
  const morph = useMemo(() => compositionMorph({ m, AnimatePresence, key: `${state.generation}:${index}`, duration: MORPH_SECONDS, entering }),
    [state.generation, index, entering]);

  const stacked = geometry && !geometry.paged && <div className="scape-room-stack">
    {documents.map((document, n) => <section key={pages[n].id} className="scape-room-stack-page" aria-label={pages[n].name || `Page ${n + 1}`}
      style={{ '--landing-aspect': PAGE_SIZE.width / PAGE_SIZE.height }}><NativeComposition composition={document} interactive fit /></section>)}
  </div>;
  const canvas = document => <NativeComposition composition={document} interactive layoutWidth={PAGE_SIZE.width} paintScale={geometry.scale} />;
  const room = paged && <LazyMotion features={motionFeatures} strict>
    <div className="scape-room" ref={roomNode} data-morphing={morphing || undefined}>
      <RoomWalls frame={geometry.frame} back={geometry.back} />
      <div className="scape-room-page" style={{ left: geometry.page.left, top: geometry.page.top, width: geometry.page.width, height: geometry.page.height }}>
        {fade ? <AnimatePresence initial={false}>
          <m.div key={`${state.generation}:${index}`} className="scape-room-sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            exit={{ opacity: 0 }} transition={{ duration: state.rushed ? 0 : seconds, ease: 'linear' }}>{canvas(documents[index])}</m.div>
        </AnimatePresence> : <CompositionMorph.Provider value={morph}>
          <div key={state.generation} className="scape-room-sheet">{canvas(documents[index])}</div>
        </CompositionMorph.Provider>}
        {/* A faint sheet of glass over the page. */}
        {options.glass && <div className="scape-room-glass" aria-hidden="true" style={{ borderRadius: (composition.frameRadius || 0) * geometry.scale }} />}
      </div>
      <Ladder pages={pages} index={index} onPick={go}
        style={{ right: geometry.frame.width - geometry.page.left + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      <p className="scape-room-status" aria-live="polite">Page {index + 1} of {pages.length}</p>
    </div>
  </LazyMotion>;
  // The probe always measures the room the screen offers, whichever way the pages show.
  return <div className="scape-room-host"><div className="scape-room-probe" ref={probe} aria-hidden="true" />{room || stacked}</div>;
}
