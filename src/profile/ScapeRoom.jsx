import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'motion/react';
import { LayoutGrid, List } from 'lucide-react';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { prepareArtworkImage } from '../studio/image/ImageArtwork.jsx';
import { compositionPages, compositionPageDocument, compositionRoom, compositionChapters, chapterOfPage, chapterTitle,
  withPages, morphKey, PAGE_SIZE }
  from '../studio/composition/compositionPages.js';
import { CompositionRoom, compositionMorph } from '../studio/composition/compositionMorph.js';
import { roomLayout, clampPage } from './scapeRoomGeometry.js';
import { frontWork, dominantColour } from './scapeRoomColour.js';
import ScapeRoomWalls from './ScapeRoomWalls.jsx';
import ScapeWork from './ScapeWork.jsx';
import ScapeRoomOverview from './ScapeRoomOverview.jsx';
import { chapterFromAddress, showChapterAddress } from './scapeRoomAddress.js';
import './scapeRoom.css';

const motionFeatures = () => import('./scapeRoomMotion.js').then(module => module.default);
// Seconds a morph takes; with reduced motion the page fades instead.
const MORPH_SECONDS = 0.8, REDUCED_SECONDS = 0.25;
// One wheel or trackpad gesture turns one page.
const WHEEL_LOCK = 700, WHEEL_GESTURE_GAP = 160;
const SWIPE_DISTANCE = 48;
// The first-visit hint: when it comes, how long it stays, and where a visit
// remembers that it was there.
const HINT_DELAY = 1500, HINT_STAY = 6000, HINT_SEEN = 'inscape.room.hint';
// How long the ladder names a chapter the visitor walks into.
const CHAPTER_NAMED = 2000;
// The line at the foot of the page fades in and out.
const FOOT_SECONDS = 0.6;

// Fields, cells with their own slides (for keys and swipes; the wheel still
// turns the page over them) and dialogs over the room keep their keys and
// gestures. The room's own overview is no such dialog.
const ignoredTarget = (target, room, wheel = false) => target instanceof Element
  && (Boolean(target.closest(wheel ? 'input, textarea, select, [contenteditable="true"]' : 'input, textarea, select, [contenteditable="true"], [data-swipe-key]'))
    || [...document.querySelectorAll('[role="dialog"], dialog[open]')].some(dialog => !dialog.contains(room) && !room?.contains(dialog)
      && (dialog.contains(target) || dialog.getAttribute('aria-modal') === 'true' || dialog.matches('dialog:modal'))));

// The whole page between pages, where the cells cannot morph: a fade.
const SHEET = {
  enter: { opacity: 0 },
  rest: ({ seconds }) => ({ opacity: 1, transition: { duration: seconds, ease: 'linear' } }),
  exit: ({ seconds }) => ({ opacity: 0, transition: { duration: seconds, ease: 'linear' } }),
};

const hintSeen = () => {
  try { return sessionStorage.getItem(HINT_SEEN) === '1'; } catch { return false; }
};
const rememberHint = () => {
  try { sessionStorage.setItem(HINT_SEEN, '1'); } catch { /* Shown again next time. */ }
};
const hintWords = () => globalThis.matchMedia?.('(pointer: coarse)').matches
  ? 'Swipe to walk through'
  : 'Scroll or use → to walk through';

// For a first-time visitor on the first page: how to walk on. It comes after
// a moment and goes with the first step or after a few seconds, for the
// whole visit.
function useWalkHint(walkable, index) {
  const [hint, setHint] = useState(() => hintSeen() ? 'seen' : 'waiting');
  useEffect(() => {
    if (!walkable || hint === 'seen') return undefined;
    const end = () => { rememberHint(); setHint('seen'); };
    if (index > 0) { end(); return undefined; }
    const wait = hint === 'waiting'
      ? setTimeout(() => setHint('shown'), HINT_DELAY)
      : setTimeout(end, HINT_STAY);
    return () => clearTimeout(wait);
  }, [walkable, index, hint]);
  return walkable && index === 0 && hint === 'shown';
}

// True for a moment after the visitor walks into another chapter.
function useChapterNamed(chapter) {
  const [settled, setSettled] = useState(chapter);
  useEffect(() => {
    if (settled === chapter) return undefined;
    const wait = setTimeout(() => setSettled(chapter), CHAPTER_NAMED);
    return () => clearTimeout(wait);
  }, [settled, chapter]);
  return settled !== chapter;
}

// One rung per page of the house, a little apart where a chapter starts; the
// current one is long and lit, its neighbours a little. Its label shows on
// hover, and for a moment when the visitor walks into another chapter.
function Ladder({ pages, chapters, index, short, onPick, style }) {
  const named = useChapterNamed(chapterOfPage(chapters, index));
  if (pages.length < 2) return null;
  return <nav className="scape-room-ladder" aria-label="Pages" data-short={short || undefined} style={style}>
    {pages.map((page, n) => {
      const number = chapterOfPage(chapters, n), chapter = chapters[number], offset = n - chapter.start;
      const label = `${chapterTitle(chapter, number)} · ${page.name || `Page ${offset + 1}`}`;
      return <button key={page.id} type="button" aria-label={label} aria-current={n === index ? 'page' : undefined}
        data-chapter-start={n > 0 && offset === 0 || undefined}
        data-named={n === index && named || undefined}
        data-distance={Math.min(2, Math.abs(n - index))} onClick={() => onPick({ to: n })}>
        <span className="scape-room-ladder-label" aria-hidden="true">{label}</span><span className="scape-room-rung" aria-hidden="true" />
      </button>;
    })}
  </nav>;
}

// The ways to jump between chapters, engraved into the wall beside the
// page: all of them at a glance, and their names as a list.
function ChapterControls({ chapters, onOverview, onIndex, indexOpen, style }) {
  if (chapters.length < 2) return null;
  return <nav className="scape-room-chapters" aria-label="Chapters" style={style}>
    <button type="button" aria-label="All chapters (G)" title="All chapters (G)" onClick={onOverview}><LayoutGrid aria-hidden="true" /></button>
    <button type="button" aria-label="Index" title="Index" aria-expanded={indexOpen} onClick={onIndex}><List aria-hidden="true" /></button>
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
// With `arrive`, the room opens on the page before that one and walks into
// it: the Studio's preview plays the way into the page being edited.
export default function ScapeRoom({ composition, linked = false, arrive = 0 }) {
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
  // `sheet` names the page element: a morph keeps it, every other way in replaces it.
  const [state, setState] = useState(() => {
    const first = arrive > 0 ? arrive - 1 : linked ? chapters[chapterFromAddress(chapters)]?.start ?? 0 : 0;
    return { index: first, from: first, sheet: 0, kind: 'morph', seconds: MORPH_SECONDS };
  });
  const [overlay, setOverlay] = useState(null);
  const [work, setWork] = useState(null);
  const busy = useRef({ until: 0, nav: 0, wheel: 0 });
  const index = clampPage(state.index, pages.length);

  // How the visitor arrives on a page: the cells morph there, or with reduced
  // motion the page fades in.
  const arrival = useCallback(() => reduced ? { kind: 'fade', seconds: REDUCED_SECONDS } : { kind: 'morph', seconds: MORPH_SECONDS }, [reduced]);

  // Go to a page, or by a number of pages from the current one.
  const shown = useRef(index);
  useEffect(() => { shown.current = index; }, [index]);
  // A wheel or swipe during a transition is let go; a click or key asked for
  // then waits for it to end. Nothing cuts a transition short.
  const go = useCallback(({ to, by }, { wait = true } = {}) => {
    const current = shown.current, next = clampPage(to ?? current + by, pages.length), now = performance.now();
    clearTimeout(busy.current.pending);
    if (now < busy.current.until) {
      if (wait) busy.current.pending = setTimeout(() => go({ to, by }), busy.current.until - now);
      return;
    }
    if (next === current) return;
    const { kind, seconds } = arrival();
    busy.current.until = now + seconds * 1000;
    // The cells clip their contents while they travel.
    if (kind === 'morph' && roomNode.current) {
      roomNode.current.dataset.morphing = '';
      clearTimeout(busy.current.morphing);
      busy.current.morphing = setTimeout(() => { if (roomNode.current) delete roomNode.current.dataset.morphing; }, seconds * 1000 * 1.3);
    }
    busy.current.nav = now; shown.current = next;
    // Focus on the page being left (a cell that opens a page) stays in the
    // room instead of falling out with that page.
    const room = roomNode.current;
    if (room?.querySelector('.scape-room-sheet')?.contains(document.activeElement)) room.focus({ preventScroll: true });
    setState(previous => ({ index: next, from: current, kind, seconds,
      sheet: previous.sheet + (kind === 'morph' ? 0 : 1) }));
  }, [pages.length, arrival]);
  useEffect(() => () => { clearTimeout(busy.current.pending); clearTimeout(busy.current.morphing); }, []);
  const chapter = chapterOfPage(chapters, index);
  // Every way forward walks to the next page, on into the next chapter; every
  // way back to the page before. The index and the overview jump.
  const turn = useCallback((by, gesture = false) => go({ by }, { wait: !gesture }), [go]);
  const toChapter = useCallback(number => {
    if (chapters[number]) go({ to: chapters[number].start });
  }, [chapters, go]);
  useEffect(() => { if (linked) showChapterAddress(chapters, chapter); }, [linked, chapters, chapter]);

  const paged = Boolean(geometry?.paged) && pages.length > 0;
  const hint = useWalkHint(paged && pages.length > 1 && !arrive, index);
  // No dead end: the last page offers the way back to the first.
  const last = pages.length > 1 && index === pages.length - 1;
  const toStart = useCallback(() => {
    roomNode.current?.focus({ preventScroll: true });
    go({ to: 0 });
  }, [go]);
  const walkedIn = useRef(false);
  useEffect(() => {
    if (!paged || walkedIn.current || !(arrive > 0 && arrive < pages.length)) return undefined;
    walkedIn.current = true;
    documentAt(arrive)?.imageModules.forEach(record => prepareArtworkImage(record.artwork));
    const wait = setTimeout(() => go({ to: arrive }), 700);
    return () => clearTimeout(wait);
  }, [paged, arrive, pages.length, documentAt, go]);
  // A page on its way out takes no more clicks, focus or reading.
  useEffect(() => {
    roomNode.current?.querySelectorAll('.scape-room-sheet').forEach(node => { node.inert = node.dataset.sheet !== String(state.sheet); });
  }, [state.sheet]);
  // Once a page has arrived, the pictures of the pages next to it, and of the
  // pages its cells open, decode while the visitor looks: they paint at once
  // when a transition brings them in.
  useEffect(() => {
    if (!paged) return undefined;
    // Also every chapter's first page: the index, the overview and the tiles
    // jump there from anywhere.
    const opened = (documentAt(index)?.cells || []).map(cell => pages.findIndex(page => page.id === cell.opens?.page));
    const ahead = [index - 1, index + 1, ...chapters.map(item => item.start), ...opened];
    const nearby = [...new Set(ahead.filter(n => n >= 0 && n < pages.length && n !== index))];
    // One page at a time between frames, so preparing never stalls the room.
    let wait = setTimeout(function next() {
      const n = nearby.shift();
      if (n == null) return;
      documentAt(n)?.imageModules.forEach(record => prepareArtworkImage(record.artwork));
      wait = setTimeout(next, 30);
    }, state.seconds * 1000 + 100);
    return () => clearTimeout(wait);
  }, [paged, index, documentAt, pages, chapters, state.seconds]);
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
      const step = { ArrowDown: 1, PageDown: 1, ArrowRight: 1, ArrowUp: -1, PageUp: -1, ArrowLeft: -1 }[event.key];
      const jump = { Home: 0, End: pages.length - 1 }[event.key];
      if (step == null && jump == null) return;
      event.preventDefault();
      if (step != null) turn(step); else go({ to: jump });
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [paged, go, turn, chapters, overlay, pages.length]);

  useEffect(() => {
    const node = roomNode.current;
    if (!paged || !node) return undefined;
    // A pinch or Ctrl + wheel zooms (a work being explored, or the browser);
    // over a work being explored the wheel still turns the page.
    const wheel = event => {
      if (event.ctrlKey || ignoredTarget(event.target, node, true) || overlay) return;
      const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX), delta = vertical ? event.deltaY : event.deltaX;
      if (Math.abs(delta) < 4) return;
      event.preventDefault();
      // Only a new gesture turns: a trackpad's long glide after a flick does not.
      const now = performance.now(), fresh = now - busy.current.wheel > WHEEL_GESTURE_GAP;
      busy.current.wheel = now;
      if (!fresh || now - busy.current.nav < WHEEL_LOCK) return;
      turn(Math.sign(delta), true);
    };
    let start = null;
    // One finger swipes; a work being explored moves under it instead, and a
    // second finger (a pinch) turns nothing.
    const down = event => {
      const exploring = event.target instanceof Element && event.target.closest('[data-explore]');
      start = start || event.pointerType === 'mouse' || overlay || exploring || ignoredTarget(event.target, node) ? null
        : { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const up = event => {
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y; start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
      turn(-Math.sign(Math.abs(dy) > Math.abs(dx) ? dy : dx), true);
    };
    const cancel = () => { start = null; };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', down); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', cancel);
    return () => {
      node.removeEventListener('wheel', wheel); node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', cancel);
    };
  }, [paged, turn, overlay]);

  const page = documentAt(index);
  const entering = useMemo(() => {
    const before = new Set(documentAt(clampPage(state.from, pages.length))?.cells.map(morphKey));
    return new Map((page?.cells || []).filter(cell => !before.has(morphKey(cell))).map((cell, order) => [cell.id, order]));
  }, [documentAt, page, state.from, pages.length]);
  const morphSeconds = state.kind === 'morph' ? state.seconds : MORPH_SECONDS;
  // A cell can take the visitor to another page, or show its work whole.
  // Where the pages stack, a cell or the index takes the visitor down to the page instead.
  const stack = useRef(null);
  // Stacked, a page is drawn once it comes within a screen of view, and the
  // topmost one in view is the visitor's page (and chapter, for the address).
  const [near, setNear] = useState(() => new Set([index]));
  const stackedNow = Boolean(geometry) && !geometry.paged;
  useEffect(() => {
    const node = stack.current;
    if (!stackedNow || !node) return undefined;
    const close = new IntersectionObserver(entries => setNear(previous => {
      const added = entries.filter(entry => entry.isIntersecting).map(entry => Number(entry.target.dataset.pageIndex)).filter(n => !previous.has(n));
      return added.length ? new Set([...previous, ...added]) : previous;
    }), { rootMargin: '100% 0px' });
    const seen = new Map();
    const reading = new IntersectionObserver(entries => {
      for (const entry of entries) seen.set(Number(entry.target.dataset.pageIndex), entry.isIntersecting);
      const top = [...seen].filter(([, visible]) => visible).map(([n]) => n).sort((a, b) => a - b)[0];
      if (top != null && top !== shown.current) { shown.current = top; setState(previous => ({ ...previous, index: top, from: top })); }
    }, { rootMargin: '-20% 0px -60% 0px' });
    node.querySelectorAll('[data-page-index]').forEach(page => { close.observe(page); reading.observe(page); });
    return () => { close.disconnect(); reading.disconnect(); };
  }, [stackedNow, pages.length]);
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
  // A chapter's link opens that chapter where the pages stack too.
  const arrived = useRef(false);
  useEffect(() => {
    if (!stackedNow || arrived.current) return;
    arrived.current = true;
    if (index > 0) {
      setNear(previous => new Set([...previous, index]));
      requestAnimationFrame(() => stack.current?.querySelector(`[data-page-index="${index}"]`)?.scrollIntoView({ block: 'start' }));
    }
  }, [stackedNow, index]);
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
    morph: paged ? compositionMorph({ m, AnimatePresence, key: `${state.sheet}:${index}`, duration: morphSeconds, entering }) : null }),
  [onCellOpen, describeOpen, nameOpen, chapters, chapter, paged, onChapter, previewChapter, state.sheet, index, morphSeconds, entering]);
  const glow = useGlow(options.glow && paged, page);
  // Closing the index or the overview puts focus back in the room.
  const closeOverlay = useCallback(() => { setOverlay(null); roomNode.current?.focus({ preventScroll: true }); }, []);

  const stacked = geometry && !geometry.paged && <div className="scape-room-stack" ref={stack}>
    <CompositionRoom.Provider value={room}>
      {pages.map((item, n) => {
        const number = chapterOfPage(chapters, n), starts = chapters.length > 1 && chapters[number].start === n;
        return <section key={item.id} className="scape-room-stack-page" data-page-index={n}
          aria-label={starts ? chapterTitle(chapters[number], number) : item.name || `Page ${n + 1}`}
          style={{ '--landing-aspect': PAGE_SIZE.width / PAGE_SIZE.height }}>
          {starts && n > 0 && <h2 className="scape-room-stack-chapter">{chapterTitle(chapters[number], number)}</h2>}
          {near.has(n) ? documentAt(n) && <NativeComposition composition={documentAt(n)} interactive fit />
            : <div className="scape-room-stack-placeholder" />}
        </section>;
      })}
    </CompositionRoom.Provider>
  </div>;
  const sheet = { seconds: state.seconds };
  // The line at the foot of the page: in the wall under it where that has
  // room, else low over its edge.
  const foot = paged && {
    className: 'scape-room-foot',
    style: { bottom: Math.max(8, geometry.page.top - 42) },
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: reduced ? REDUCED_SECONDS : FOOT_SECONDS },
  };
  const walk = paged && <LazyMotion features={motionFeatures} strict>
    <div className="scape-room" ref={roomNode} tabIndex={-1} role="region" data-overlay={overlay || undefined}
      aria-label={chapters.length > 1 ? `${chapterTitle(chapters[chapter], chapter)}, chapter ${chapter + 1} of ${chapters.length}` : `Scape of ${pages.length} pages`}
      style={{ '--room-glow-seconds': `${state.seconds}s` }}>
      <ScapeRoomWalls frame={geometry.frame} back={geometry.back} room={roomNode} parallax={options.parallax && !reduced} glow={glow} />
      <div className="scape-room-page" data-page-index={index} style={{ left: geometry.page.left, top: geometry.page.top, width: geometry.page.width, height: geometry.page.height }}>
        <CompositionRoom.Provider value={room}>
          <AnimatePresence initial={false} custom={sheet}>
            <m.div key={state.sheet} data-sheet={state.sheet} className="scape-room-sheet" variants={SHEET} custom={sheet} initial="enter" animate="rest" exit="exit">
              {page && <NativeComposition composition={page} interactive layoutWidth={PAGE_SIZE.width} paintScale={geometry.scale} />}
            </m.div>
          </AnimatePresence>
        </CompositionRoom.Provider>
        {/* A faint sheet of glass over the page. */}
        {options.glass && <div className="scape-room-glass" aria-hidden="true" style={{ borderRadius: (composition.frameRadius || 0) * geometry.scale }} />}
      </div>
      <Ladder pages={pages} chapters={chapters} index={index} short={geometry.shortRungs} onPick={go}
        style={{ right: geometry.frame.width - geometry.page.left + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      <ChapterControls chapters={chapters} indexOpen={overlay === 'index'}
        onOverview={() => setOverlay('overview')} onIndex={() => setOverlay(open => open === 'index' ? null : 'index')}
        style={{ left: geometry.page.left + geometry.page.width + 16, top: geometry.page.top + geometry.page.height / 2 }} />
      <AnimatePresence>
        {hint && <m.p key="hint" {...foot}>{hintWords()}</m.p>}
        {last && <m.button key="start" type="button" {...foot} onClick={toStart}>Back to the start</m.button>}
      </AnimatePresence>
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
