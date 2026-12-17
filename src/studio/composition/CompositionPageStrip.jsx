import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BookPlus, Plus, Trash2 } from 'lucide-react';
import { compositionPages, compositionChapters, chapterOfPage, pageTransition,
  PAGE_LIMIT, CHAPTER_PAGE_LIMIT, PAGE_SIZE, PAGE_NAME_LIMIT } from './compositionPages.js';
import { CHAPTER_TEMPLATES } from './compositionStarters.js';
import './compositionPageStrip.css';

const WAY_IN_MS = 600;
const easeInOut = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

// Plays the way into a page once: from 0, the page before, to 1, this page.
function useWayIn() {
  const [progress, setProgress] = useState(1), request = useRef(0);
  useEffect(() => () => cancelAnimationFrame(request.current), []);
  const play = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cancelAnimationFrame(request.current);
    const start = performance.now();
    const step = now => {
      const elapsed = Math.min(1, Math.max(0, now - start) / WAY_IN_MS);
      setProgress(easeInOut(elapsed));
      if (elapsed < 1) request.current = requestAnimationFrame(step);
    };
    request.current = requestAnimationFrame(step);
  };
  return [progress, play];
}

const frameBetween = (from, to, progress) => Object.fromEntries(
  Object.keys(to).map(key => [key, from[key] + (to[key] - from[key]) * progress]));

// How a cell is drawn on the way in: a gliding cell between the frame it
// comes from and its own, a new cell rising once the glide is half done.
function arrivingCell({ cellId, frame }, transition, progress) {
  const from = transition?.glides.get(cellId);
  if (from) return { arrives: 'glide', frame: frameBetween(from, frame, progress) };
  if (transition?.enters.has(cellId)) return { arrives: 'new', frame, opacity: Math.max(0, progress * 2 - 1) };
  return { frame };
}

// A small drawing of one page: where its cells sit, in their own colours.
// With the way in from the page before, cells that glide there are outlined
// and new cells dashed; a pointer over the drawing plays the way in.
function PageThumbnail({ page, composition, transition }) {
  const [progress, play] = useWayIn();
  const shape = id => composition.shapes.find(item => item.id === id);
  return <svg className="composition-page-thumbnail" viewBox={`0 0 ${PAGE_SIZE.width} ${PAGE_SIZE.height}`}
    aria-hidden="true" onPointerEnter={transition ? play : undefined}>
    <rect width={PAGE_SIZE.width} height={PAGE_SIZE.height} fill={composition.backgroundColor || '#171717'} />
    {page.placements.map(placement => {
      const record = shape(placement.cellId);
      const empty = !record || record.opacity === 0;
      const { arrives, frame, opacity } = arrivingCell(placement, transition, progress);
      return <rect key={placement.cellId} data-arrives={arrives} opacity={opacity}
        x={frame.left} y={frame.top} width={frame.width} height={frame.height} rx={placement.radius || 0}
        fill={empty ? 'none' : record.color || '#808080'} fillOpacity={empty ? 0 : Math.max(0.35, record.opacity ?? 1)}
        stroke="currentColor" strokeOpacity={0.35} strokeWidth={8} />;
    })}
  </svg>;
}

// The way into a page in a few words, between it and the page before. A copy
// that still looks the same says, while it is edited, how to change that.
function TransitionNote({ transition, current }) {
  const counts = [[transition.glides.size, 'glide'], [transition.enters.size, 'new'], [transition.leaves.size, 'gone']];
  const words = counts.filter(([count]) => count).map(([count, word]) => `${count} ${word}`);
  if (!words.length && !current) return null;
  if (!words.length) return <p className="composition-page-transition">Move a cell to make it glide</p>;
  return <p className="composition-page-transition"
    title="What visitors see on the way into this page. Hover over the page to watch">{words.join(' · ')}</p>;
}

// The name of a chapter above its first page, which visitors read. A new
// chapter's name is selected, ready to type over.
function ChapterHeading({ page, index, first, fresh, disabled, run }) {
  const input = useRef(null);
  useEffect(() => { if (fresh) { input.current?.focus(); input.current?.select(); } }, [fresh]);
  const commit = input => {
    const value = input.value.trim();
    if (value === (page.chapter || '')) return;
    if (first && !value) { run('settings', [index, { chapter: null }]); return; }
    if (!value || !run('settings', [index, { chapter: value }])) input.value = page.chapter || '';
  };
  return <div className="composition-chapter">
    <input ref={input} key={`chapter:${page.chapter}`} title="The chapter's name, as visitors see it" aria-label={first ? 'Name of the opening chapter' : 'Chapter name'}
      placeholder={first ? 'Landing' : 'Chapter'} maxLength={PAGE_NAME_LIMIT} defaultValue={page.chapter || ''} disabled={disabled}
      onBlur={event => commit(event.currentTarget)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
  </div>;
}

// A new chapter starts from a template: what a visitor finds behind its tile.
function NewChapter({ disabled, onAdd }) {
  const [open, setOpen] = useState(false), root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  const choose = template => { setOpen(false); onAdd(template); };
  return <div className="composition-chapter-new" ref={root}>
    <button type="button" className="composition-chapter-add" disabled={disabled} aria-expanded={open} aria-haspopup="menu"
      title="Add a chapter after the chapter you are editing: a tile on the landing can open it"
      onClick={() => setOpen(value => !value)}><BookPlus aria-hidden="true" />Chapter</button>
    {open && <div className="composition-chapter-templates" role="menu" aria-label="Start the chapter from">
      {CHAPTER_TEMPLATES.filter(template => template.id !== 'landing').map(template => <button key={template.id} type="button" role="menuitem"
        title={template.description} onClick={() => choose(template.id)}>{template.label}</button>)}
    </div>}
  </div>;
}

// The scape's pages, like slides, in chapters: click one to edit it, + adds
// the next page as a copy, and dragging a page changes the order. A cell on
// two pages travels between them, so moving the cells of the copy makes the
// transition. A chapter is what a tile on the landing opens.
const STRIP_WIDTH = 148; // Screen pixels the canvas leaves free for the strip.

export default function CompositionPageStrip({ store, host, disabled, onError }) {
  useLayoutEffect(() => {
    const node = host.current;
    node?.style.setProperty('--space-page-strip-width', `${STRIP_WIDTH}px`);
    return () => node?.style.removeProperty('--space-page-strip-width');
  }, [host]);
  useSyncExternalStore(store.subscribe, store.getGeneration);
  const current = useSyncExternalStore(store.subscribe, store.getPage);
  const [dragged, setDragged] = useState(null), [target, setTarget] = useState(null), [fresh, setFresh] = useState(null);
  const full = store.getScape();
  if (!full) return null;
  const pages = compositionPages(full), chapters = compositionChapters(pages);
  // A page that continues its chapter shows the way in from the page before.
  const transitions = pages.map((page, index) => index > 0 && !page.chapter ? pageTransition(full, index) : null);
  const roomIn = index => {
    if (pages.length >= PAGE_LIMIT) return `A scape has at most ${PAGE_LIMIT} pages`;
    const chapter = chapters[chapterOfPage(chapters, index)];
    return chapter.end - chapter.start + 1 >= CHAPTER_PAGE_LIMIT ? `A chapter holds at most ${CHAPTER_PAGE_LIMIT} pages` : '';
  };
  const run = (action, args) => {
    try { store.editPages(action, args, store.getGeneration()); onError(''); return true; }
    catch (failure) { onError(failure.message); return false; }
  };
  const add = index => <button type="button" className="composition-page-add" disabled={disabled || Boolean(roomIn(index))}
    aria-label={`Next page after page ${index + 1}`}
    title={roomIn(index) || 'Add the next page as a copy of this one. Move, resize or swap its cells: visitors see them glide there'}
    onClick={() => run('duplicate', [index])}><Plus aria-hidden="true" /><span>Next page</span></button>;
  return <nav className="composition-page-strip" aria-label="Pages" data-space-selection-tools
    onPointerDown={event => event.stopPropagation()}>
    <ol>
      {pages.map((page, index) => <li key={page.id} data-drop-target={target === index && dragged !== null && dragged !== index || undefined}>
        {(index === 0 || page.chapter) && <ChapterHeading page={page} index={index} first={index === 0} fresh={page.id === fresh}
          disabled={disabled} run={run} />}
        {transitions[index] && <TransitionNote transition={transitions[index]} current={index === current} />}
        <div className="composition-page" data-current={index === current || undefined}
          draggable={!disabled && pages.length > 1}
          onDragStart={event => { setDragged(index); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }}
          onDragOver={event => { if (dragged === null) return; event.preventDefault(); setTarget(index); }}
          onDragLeave={() => setTarget(previous => previous === index ? null : previous)}
          onDrop={event => { event.preventDefault(); if (dragged !== null && dragged !== index) run('move', [dragged, index]); setDragged(null); setTarget(null); }}
          onDragEnd={() => { setDragged(null); setTarget(null); }}>
          <button type="button" className="composition-page-select" aria-current={index === current ? 'page' : undefined}
            aria-label={`Page ${index + 1}`} onClick={() => store.showPage(index)}>
            <span className="composition-page-number">{index + 1}</span>
            <PageThumbnail page={page} composition={full} transition={transitions[index]} />
          </button>
          <span className="composition-page-actions">
            <button type="button" disabled={disabled || pages.length < 2} aria-label={`Delete page ${index + 1}`}
              title="Delete this page. Cells that are on no other page go with it" onClick={() => run('remove', [index])}><Trash2 aria-hidden="true" /></button>
          </span>
        </div>
        {index === current && add(index)}
      </li>)}
    </ol>
    <NewChapter disabled={disabled || pages.length >= PAGE_LIMIT} onAdd={template => {
      const name = CHAPTER_TEMPLATES.find(item => item.id === template)?.label;
      if (!run('chapter', [current, name])) return;
      setFresh(compositionPages(store.getScape())[store.getPage()]?.id);
      try { store.applyStarter(template, store.getGeneration()); } catch (failure) { onError(failure.message); }
    }} />
    <details className="composition-page-help">
      <summary>How pages work</summary>
      <p>Visitors walk from page to page, top to bottom.</p>
      <p><b>Next page</b> copies this one. Move, resize or swap cells on it: visitors see them glide there.</p>
      <p>Here an outlined cell glides and a dashed cell is new. Hover over a page to watch.</p>
      <p><b>Preview</b> plays the way into the page you are on.</p>
      <p>A <b>chapter</b> is a named part. Tiles and the index open it.</p>
    </details>
  </nav>;
}
