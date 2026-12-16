import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { prepareArtworkImage } from '../studio/image/ImageArtwork.jsx';
import { compositionPages, compositionPageDocument, compositionRoom, compositionChapters, chapterOfPage, chapterTitle,
  withPages, PAGE_SIZE }
  from '../studio/composition/compositionPages.js';
import { CompositionRoom, compositionMorph, MORPH_EASE, ROOM_DEPTH } from '../studio/composition/compositionMorph.js';
import { roomLayout, clampPage } from './scapeRoomGeometry.js';
import { frontWork, dominantColour } from './scapeRoomColour.js';
import ScapeRoomWalls from './ScapeRoomWalls.jsx';
import ScapeWork from './ScapeWork.jsx';
import ScapeRoomOverview from './ScapeRoomOverview.jsx';
import { chapterFromAddress, showChapterAddress } from './scapeRoomAddress.js';
import './scapeRoom.css';

const motionFeatures = () => import('./scapeRoomMotion.js').then(module => module.default);
// Seconds each way into a page takes, unless the page sets its own.
const SECONDS = { morph: 0.8, box: 0.9, fade: 0.5 }, REDUCED_SECONDS = 0.25;
// One wheel or trackpad gesture turns one page.
const WHEEL_LOCK = 700, WHEEL_GESTURE_GAP = 160;
const SWIPE_DISTANCE = 48;
// A morph that runs below 30 frames a second for much of its time gives way to a fade.
const SLOW_FRAME = 34, SLOW_SHARE = 0.4;

// Fields, cells with their own slides and dialogs over the room keep their
// keys and gestures. A work being explored keeps the keys it uses itself.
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

// One rung per page of this chapter; the current one is long and lit, its neighbours a little.
function Ladder({ pages, chapter, index, onPick, style }) {
  if (chapter.end === chapter.start) return null;
  return <nav className="scape-room-ladder" aria-label="Pages of this chapter" style={style}>
    {pages.slice(chapter.start, chapter.end + 1).map((page, offset) => {
      const n = chapter.start + offset, label = `${offset + 1} · ${page.name || `Page ${offset + 1}`}`;
      return <button key={page.id} type="button" aria-label={label} aria-current={n === index ? 'page' : undefined}
        data-distance={Math.min(2, Math.abs(n - index))} onClick={() => onPick({ to: n })}>
        <span className="scape-room-ladder-label" aria-hidden="true">{label}</span><span className="scape-room-rung" aria-hidden="true" />
      </button>;
    })}
  </nav>;
}

// The ways between chapters, engraved into the wall beside the page: all of
// them at a glance, their names as a list, and the one before and after.
function ChapterControls({ chapters, current, onChapter, onOverview, onIndex, indexOpen, style }) {
  if (chapters.length < 2) return null;
  return <nav className="scape-room-chapters" aria-label="Chapters" style={style}>
    <button type="button" aria-label="All chapters (G)" title="All chapters (G)" onClick={onOverview}><LayoutGrid aria-hidden="true" /></button>
    <button type="button" aria-label="Index" title="Index" aria-expanded={indexOpen} onClick={onIndex}><List aria-hidden="true" /></button>
    <button type="button" aria-label="Previous chapter" title={current > 0 ? chapterTitle(chapters[current - 1], current - 1) : undefined}
      disabled={current === 0} onClick={() => onChapter(current - 1)}><ChevronLeft aria-hidden="true" /></button>
    <button type="button" aria-label="Next chapter" title={current < chapters.length - 1 ? chapterTitle(chapters[current + 1], current + 1) : undefined}
      disabled={current === chapters.length - 1} onClick={() => onChapter(current + 1)}><ChevronRight aria-hidden="true" /></button>
  </nav>;
}

// The index: the chapters by name, as words.
function ChapterIndex({ chapters, current, onChapter, onClose, style }) {
  const list = useRef(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.focus({ preventScroll: true });
    const close = event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } };
    // A click anywhere else puts the index away; its own button toggles it.
    const away = event => { if (!list.current?.contains(event.target) && !event.target.closest?.('[aria-label="Index"]')) onClose(); };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', away); };
  }, [onClose]);
  return <nav className="scape-room-index" aria-label="Index" ref={list} style={style}>
    <ol>{chapters.map((chapter, number) => <li key={chapter.start}>
      <button type="button" aria-current={number === current ? 'true' : undefined} onClick={() => { onChapter(number); onClose(); }}>
        <span aria-hidden="true">{String(number + 1).padStart(2, '0')}</span>{chapterTitle(chapter, number)}</button>
    </li>)}</ol>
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
// With `linked`, each chapter has its own address: the page's link opens
// that chapter, and walking to another chapter changes it.
export default function ScapeRoom({ composition, linked = false }) {
  const probe = useRef(null), roomNode = useRef(null), [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const node = probe.current, measure = () => setSize(previous => previous?.width === node.clientWidth
      && previous?.height === node.clientHeight ? previous : { width: node.clientWidth, height: node.clientHeight });
    measure(); const observer = new ResizeObserver(measure); observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Every page in the same frame, each read when it is first needed; a page
  // that cannot be read stays empty, the room does not fail with it.
  const scape = useMemo(() => {
    try { return withPages(composition); } catch { return composition; }
  }, [composition]);
  const pages = useMemo(() => compositionPages(scape), [scape]);
  const chapters = useMemo(() => compositionChapters(pages), [pages]);
  const documentAt = useMemo(() => {
    const read = new Map();
    return n => {
      if (!read.has(n)) {
        let page = null;
        try { page = compositionPageDocument(scape, n); } catch { /* Left empty. */ }
        read.set(n, page);
      }
      return read.get(n);
    };
  }, [scape]);
  const options = compositionRoom(composition), geometry = size && roomLayout(size);
  const reduced = useReducedMotion();
  const [slow, setSlow] = useState(false);
  // `sheet` names the page element: a morph keeps it, every other way in replaces it.
  const [state, setState] = useState(() => {
    const first = linked ? chapters[chapterFromAddress(chapters)]?.start ?? 0 : 0;
    return { index: first, from: first, sheet: 0, kind: 'morph', seconds: SECONDS.morph, rushed: false };
  });
  const [overlay, setOverlay] = useState(null);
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
  const chapter = chapterOfPage(chapters, index);
  // Up and down turn the pages of a chapter; left and right go to the chapter before or after.
  const turn = useCallback(by => {
    const { start, end } = chapters[chapterOfPage(chapters, shown.current)];
    go({ to: Math.max(start, Math.min(end, shown.current + by)) });
  }, [chapters, go]);
  const toChapter = useCallback(number => {
    if (chapters[number]) go({ to: chapters[number].start });
  }, [chapters, go]);
  useEffect(() => { if (linked) showChapterAddress(chapters, chapter); }, [linked, chapters, chapter]);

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

  const paged = Boolean(geometry?.paged) && pages.length > 0;
  // A page on its way out takes no more clicks, focus or reading.
  useEffect(() => {
    roomNode.current?.querySelectorAll('.scape-room-sheet').forEach(node => { node.inert = node.dataset.sheet !== String(state.sheet); });
  }, [state.sheet]);
  // Once a page has arrived, the pictures of the pages next to it, and of the
  // pages its cells open, decode while the visitor looks: they paint at once
  // when a transition brings them in.
  useEffect(() => {
    if (!paged) return undefined;
    const opened = (documentAt(index)?.cells || []).map(cell => pages.findIndex(page => page.id === cell.opens?.page));
    const ahead = [index - 1, index + 1, chapters[chapter - 1]?.start, chapters[chapter + 1]?.start, ...opened];
    const nearby = new Set(ahead.filter(n => n >= 0 && n < pages.length && n !== index));
    const prepare = () => nearby.forEach(n => documentAt(n)?.imageModules.forEach(record => prepareArtworkImage(record.artwork)));
    const wait = setTimeout(prepare, state.seconds * 1000 + 100);
    return () => clearTimeout(wait);
  }, [paged, index, documentAt, pages, chapters, chapter, state.seconds]);
  useEffect(() => {
    if (!paged) return undefined;
    const keys = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || ignoredTarget(event.target, roomNode.current)) return;
      if (event.key === 'g' || event.key === 'G') {
        if (chapters.length < 2) return;
        event.preventDefault();
        setOverlay(open => open === 'overview' ? null : 'overview');
        return;
      }
      if (overlay) return;
      const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
      const across = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      const { start, end } = chapters[chapterOfPage(chapters, shown.current)];
      const jump = { Home: start, End: end }[event.key];
      if (step == null && across == null && jump == null) return;
      event.preventDefault();
      if (step != null) turn(step);
      else if (across != null) toChapter(chapterOfPage(chapters, shown.current) + across);
      else go({ to: jump });
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [paged, go, turn, toChapter, chapters, overlay]);

  useEffect(() => {
    const node = roomNode.current;
    if (!paged || !node) return undefined;
    // A pinch or Ctrl + wheel zooms (a work being explored, or the browser);
    // over a work being explored the wheel still turns the page.
    const wheel = event => {
      if (event.ctrlKey || ignoredTarget(event.target, node) || overlay) return;
      const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX), delta = vertical ? event.deltaY : event.deltaX;
      if (Math.abs(delta) < 4) return;
      event.preventDefault();
      const now = performance.now(), fresh = now - busy.current.wheel > WHEEL_GESTURE_GAP;
      busy.current.wheel = now;
      if (now - busy.current.nav < WHEEL_LOCK || !fresh && now - busy.current.nav < WHEEL_LOCK * 2) return;
      busy.current.nav = now;
      if (vertical) turn(Math.sign(delta));
      else toChapter(chapterOfPage(chapters, shown.current) + Math.sign(delta));
    };
    let start = null;
    // A finger on a work being explored moves the work, not the page.
    const down = event => {
      const exploring = event.target instanceof Element && event.target.closest('[data-explore]');
      start = event.pointerType === 'mouse' || overlay || exploring || ignoredTarget(event.target, node) ? null : { x: event.clientX, y: event.clientY };
    };
    const up = event => {
      if (!start) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y; start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
      if (Math.abs(dy) > Math.abs(dx)) turn(-Math.sign(dy));
      else toChapter(chapterOfPage(chapters, shown.current) - Math.sign(dx));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', down); node.addEventListener('pointerup', up);
    return () => { node.removeEventListener('wheel', wheel); node.removeEventListener('pointerdown', down); node.removeEventListener('pointerup', up); };
  }, [paged, turn, toChapter, chapters, overlay]);

  const page = documentAt(index);
  const entering = useMemo(() => {
    const before = new Set(documentAt(clampPage(state.from, pages.length))?.cells.map(cell => cell.id));
    return new Map((page?.cells || []).filter(cell => !before.has(cell.id)).map((cell, order) => [cell.id, order]));
  }, [documentAt, page, state.from, pages.length]);
  const morphSeconds = state.kind === 'morph' ? state.seconds : arrival(index).seconds;
  // A cell can take the visitor to another page, or show its work whole.
  // Where the pages stack, a cell or the index takes the visitor down to the page instead.
  const stack = useRef(null);
  const scrollTo = useCallback(n => stack.current?.querySelector(`[data-page-index="${n}"]`)
    ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }), [reduced]);
  const workOf = useCallback(cell => scape.imageModules?.find(item => cell.members.includes(item.id) && item.artwork), [scape]);
  const onCellOpen = useCallback((cell, trigger) => {
    if (cell.opens === 'work') {
      const record = workOf(cell);
      if (record) setWork({ record, trigger });
      return;
    }
    const target = pages.findIndex(item => item.id === cell.opens?.page);
    if (target < 0) return;
    if (paged) go({ to: target }); else scrollTo(target);
  }, [workOf, pages, paged, go, scrollTo]);
  const onChapter = useCallback(number => {
    if (paged) toChapter(number); else if (chapters[number]) scrollTo(chapters[number].start);
  }, [paged, toChapter, chapters, scrollTo]);
  // The name of the chapter a cell opens, for a tile without a work of its own.
  const nameOpen = useCallback(cell => {
    const target = pages.findIndex(item => item.id === cell.opens?.page);
    if (target < 0) return null;
    const number = chapterOfPage(chapters, target), opened = chapters[number];
    return opened.start === target ? chapterTitle(opened, number) : pages[target].name || `Page ${target - opened.start + 1}`;
  }, [pages, chapters]);
  const describeOpen = useCallback(cell => {
    if (cell.opens === 'work') return `Open ${workOf(cell)?.artwork.asset.name || 'the work'}`;
    const target = pages.findIndex(item => item.id === cell.opens?.page);
    if (target < 0) return 'Page unavailable';
    const number = chapterOfPage(chapters, target), opened = chapters[number];
    return opened.start === target && number !== chapter ? `Open ${chapterTitle(opened, number)}`
      : `Go to page ${target - opened.start + 1}${pages[target].name ? ` · ${pages[target].name}` : ''}`;
  }, [workOf, pages, chapters, chapter]);
  // A chapter's first page, small, for the index to show beside its name.
  const previewChapter = useCallback((number, width) => {
    const page = chapters[number] && documentAt(chapters[number].start);
    return page && <NativeComposition composition={page} interactive={false} layoutWidth={PAGE_SIZE.width} paintScale={width / PAGE_SIZE.width} />;
  }, [chapters, documentAt]);
  const room = useMemo(() => ({ onCellOpen, describeOpen, chapters, chapter: paged ? chapter : null, onChapter, previewChapter, nameOpen,
    morph: paged ? compositionMorph({ m, AnimatePresence, key: `${state.sheet}:${index}`, duration: state.rushed ? 0 : morphSeconds, entering }) : null }),
  [onCellOpen, describeOpen, nameOpen, chapters, chapter, paged, onChapter, previewChapter, state.sheet, state.rushed, index, morphSeconds, entering]);
  const glow = useGlow(options.glow && paged, page);
  // Closing the index or the overview puts focus back in the room.
  const closeOverlay = useCallback(() => { setOverlay(null); roomNode.current?.focus({ preventScroll: true }); }, []);

  const stacked = geometry && !geometry.paged && <div className="scape-room-stack" ref={stack}>
    <CompositionRoom.Provider value={room}>
      {pages.map((item, n) => documentAt(n) && <section key={item.id} className="scape-room-stack-page" data-page-index={n}
        aria-label={item.name || `Page ${n + 1}`} style={{ '--landing-aspect': PAGE_SIZE.width / PAGE_SIZE.height }}>
        <NativeComposition composition={documentAt(n)} interactive fit /></section>)}
    </CompositionRoom.Provider>
  </div>;
  const sheet = { kind: state.kind, seconds: state.seconds, rushed: state.rushed };
  const walk = paged && <LazyMotion features={motionFeatures} strict>
    <div className="scape-room" ref={roomNode} tabIndex={-1} role="region" data-morphing={morphing || undefined} data-overlay={overlay || undefined}
      aria-label={chapters.length > 1 ? `${chapterTitle(chapters[chapter], chapter)}, chapter ${chapter + 1} of ${chapters.length}` : `Scape of ${pages.length} pages`}
      style={{ '--room-glow-seconds': `${state.seconds}s` }}>
      <ScapeRoomWalls frame={geometry.frame} back={geometry.back} room={roomNode} parallax={options.parallax && !reduced} glow={glow} />
      <div className="scape-room-page" data-page-index={index} style={{ left: geometry.page.left, top: geometry.page.top, width: geometry.page.width, height: geometry.page.height }}>
        <CompositionRoom.Provider value={room}>
          <AnimatePresence initial={false} custom={sheet}>
            <m.div key={state.sheet} data-sheet={state.sheet} className="scape-room-sheet" variants={SHEET} custom={sheet} initial="enter" animate="rest" exit="exit">
              {page && <NativeComposition composition={page} interactive layoutWidth={PAGE_SIZE.width} paintScale={geometry.scale} />}
              <m.div className="scape-room-sheet-shade" aria-hidden="true" variants={SHEET_SHADE} />
            </m.div>
          </AnimatePresence>
        </CompositionRoom.Provider>
        {/* A faint sheet of glass over the page. */}
        {options.glass && <div className="scape-room-glass" aria-hidden="true" style={{ borderRadius: (composition.frameRadius || 0) * geometry.scale }} />}
      </div>
      <Ladder pages={pages} chapter={chapters[chapter]} index={index} onPick={go}
        style={{ right: geometry.frame.width - geometry.page.left + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      <ChapterControls chapters={chapters} current={chapter} onChapter={toChapter} indexOpen={overlay === 'index'}
        onOverview={() => setOverlay('overview')} onIndex={() => setOverlay(open => open === 'index' ? null : 'index')}
        style={{ left: geometry.page.left + geometry.page.width + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      {overlay === 'index' && <ChapterIndex chapters={chapters} current={chapter} onChapter={toChapter} onClose={closeOverlay}
        style={{ right: geometry.frame.width - geometry.page.left - geometry.page.width - 8, top: geometry.page.top + geometry.page.height / 2 }} />}
      <AnimatePresence>{overlay === 'overview' && <ScapeRoomOverview key="overview" chapters={chapters} current={chapter}
        documentAt={documentAt} onChapter={toChapter} onClose={closeOverlay} reduced={reduced} />}</AnimatePresence>
      <p className="scape-room-status" aria-live="polite">{chapters.length > 1 ? `${chapterTitle(chapters[chapter], chapter)}, page ${index - chapters[chapter].start + 1} of ${chapters[chapter].end - chapters[chapter].start + 1}`
        : `Page ${index + 1} of ${pages.length}`}</p>
    </div>
  </LazyMotion>;
  // The probe always measures the room the screen offers, whichever way the pages show.
  return <div className="scape-room-host"><div className="scape-room-probe" ref={probe} aria-hidden="true" />{walk || stacked}
    {work && <ScapeWork record={work.record} trigger={work.trigger} onClose={() => setWork(null)} />}</div>;
}
