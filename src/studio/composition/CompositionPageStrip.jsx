import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BookPlus, Copy, Plus, Trash2, X } from 'lucide-react';
import { compositionPages, compositionChapters, chapterOfPage, PAGE_LIMIT, CHAPTER_PAGE_LIMIT, PAGE_SIZE, PAGE_NAME_LIMIT,
  PAGE_DURATION } from './compositionPages.js';
import { CHAPTER_TEMPLATES } from './compositionStarters.js';
import './compositionPageStrip.css';

// A small drawing of one page: where its cells sit, in their own colours.
function PageThumbnail({ page, composition }) {
  const shape = id => composition.shapes.find(item => item.id === id);
  return <svg className="composition-page-thumbnail" viewBox={`0 0 ${PAGE_SIZE.width} ${PAGE_SIZE.height}`} aria-hidden="true">
    <rect width={PAGE_SIZE.width} height={PAGE_SIZE.height} fill={composition.backgroundColor || '#171717'} />
    {page.placements.map(({ cellId, frame, radius }) => {
      const record = shape(cellId);
      const empty = !record || record.opacity === 0;
      return <rect key={cellId} x={frame.left} y={frame.top} width={frame.width} height={frame.height} rx={radius || 0}
        fill={empty ? 'none' : record.color || '#808080'} fillOpacity={empty ? 0 : Math.max(0.35, record.opacity ?? 1)}
        stroke="currentColor" strokeOpacity={0.35} strokeWidth={8} />;
    })}
  </svg>;
}

// The page being edited: its name, and how the visitor arrives on it.
function PageSettings({ page, index, chapterCount, disabled, run }) {
  const commit = (key, input) => {
    const value = key === 'duration' ? (input.value === '' ? null : input.valueAsNumber) : input.value;
    if ((value ?? '') === (page[key] ?? '')) return;
    if (!run('settings', [index, { [key]: value }])) input.value = page[key] ?? '';
  };
  const blurOnEnter = event => { if (event.key === 'Enter') event.currentTarget.blur(); };
  return <fieldset className="composition-page-settings" disabled={disabled} aria-label={`Page ${index + 1} settings`}>
    <input key={`name:${page.name}`} aria-label="Page name" placeholder={`Page ${index + 1}`} maxLength={PAGE_NAME_LIMIT}
      defaultValue={page.name || ''} onBlur={event => commit('name', event.currentTarget)} onKeyDown={blurOnEnter} />
    <select aria-label="Transition into this page" title="How the visitor arrives on this page" value={page.transition || 'morph'}
      onChange={event => run('settings', [index, { transition: event.target.value }])}>
      <option value="morph">Morph</option><option value="box">Box</option><option value="fade">Fade</option>
    </select>
    <label title="Length of the transition in milliseconds; empty uses the default"><input key={`duration:${page.duration}`} type="number"
      aria-label="Transition duration (ms)" placeholder="Auto" min={PAGE_DURATION.min} max={PAGE_DURATION.max} step={50}
      defaultValue={page.duration ?? ''} onBlur={event => commit('duration', event.currentTarget)} onKeyDown={blurOnEnter} />ms</label>
    {index > 0 && !page.chapter && <button type="button" className="composition-page-chapter" title="This page and the ones after it become a chapter of their own"
      onClick={() => run('settings', [index, { chapter: `Chapter ${chapterCount + 1}` }])}>Start a chapter here</button>}
  </fieldset>;
}

// The name of a chapter above its first page. The first chapter opens the
// scape; a later chapter can be folded back into the one before it.
function ChapterHeading({ page, index, first, disabled, run }) {
  const commit = input => {
    const value = input.value.trim();
    if (value === (page.chapter || '')) return;
    if (first && !value) { run('settings', [index, { chapter: null }]); return; }
    if (!value || !run('settings', [index, { chapter: value }])) input.value = page.chapter || '';
  };
  return <div className="composition-chapter">
    <input key={`chapter:${page.chapter}`} aria-label={first ? 'Name of the opening chapter' : 'Chapter name'}
      placeholder={first ? 'Landing' : 'Chapter'} maxLength={PAGE_NAME_LIMIT} defaultValue={page.chapter || ''} disabled={disabled}
      onBlur={event => commit(event.currentTarget)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
    {!first && <button type="button" disabled={disabled} aria-label={`Join chapter ${page.chapter} to the one before`}
      title="Join this chapter to the one before it" onClick={() => run('settings', [index, { chapter: null }])}><X aria-hidden="true" /></button>}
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
      <button type="button" role="menuitem" title="One empty cell, to divide as you like" onClick={() => choose(null)}>Empty</button>
    </div>}
  </div>;
}

// The scape's pages, like slides, in chapters: click one to edit it, + adds a
// page to its chapter, and dragging a page changes the order. A cell on two
// pages travels between them, so duplicating a page and moving its cells
// makes the transition. A chapter is what a tile on the landing opens.
const STRIP_WIDTH = 148; // Screen pixels the canvas leaves free for the strip.

export default function CompositionPageStrip({ store, host, disabled, onError }) {
  useLayoutEffect(() => {
    const node = host.current;
    node?.style.setProperty('--space-page-strip-width', `${STRIP_WIDTH}px`);
    return () => node?.style.removeProperty('--space-page-strip-width');
  }, [host]);
  useSyncExternalStore(store.subscribe, store.getGeneration);
  const current = useSyncExternalStore(store.subscribe, store.getPage);
  const [dragged, setDragged] = useState(null), [target, setTarget] = useState(null);
  const full = store.getScape();
  if (!full) return null;
  const pages = compositionPages(full), chapters = compositionChapters(pages);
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
    aria-label={`Add a page after page ${index + 1}`} title={roomIn(index) || 'Add a page to this chapter'}
    onClick={() => run('add', [index])}><Plus aria-hidden="true" /></button>;
  return <nav className="composition-page-strip" aria-label="Pages" data-space-selection-tools
    onPointerDown={event => event.stopPropagation()}>
    <ol>
      {pages.map((page, index) => <li key={page.id} data-drop-target={target === index && dragged !== null && dragged !== index || undefined}>
        {(index === 0 || page.chapter) && <ChapterHeading page={page} index={index} first={index === 0} disabled={disabled} run={run} />}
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
            <PageThumbnail page={page} composition={full} />
          </button>
          <span className="composition-page-actions">
            <button type="button" disabled={disabled || Boolean(roomIn(index))} aria-label={`Duplicate page ${index + 1}`}
              title="Duplicate this page: move cells on the copy to make the transition" onClick={() => run('duplicate', [index])}><Copy aria-hidden="true" /></button>
            <button type="button" disabled={disabled || pages.length < 2} aria-label={`Delete page ${index + 1}`}
              title="Delete this page. Cells that are on no other page go with it" onClick={() => run('remove', [index])}><Trash2 aria-hidden="true" /></button>
          </span>
        </div>
        {index === current && <PageSettings page={page} index={index} chapterCount={chapters.length} disabled={disabled} run={run} />}
        {add(index)}
      </li>)}
    </ol>
    <NewChapter disabled={disabled || pages.length >= PAGE_LIMIT} onAdd={template => {
      const name = CHAPTER_TEMPLATES.find(item => item.id === template)?.label;
      if (!run('chapter', [current, name])) return;
      if (!template) return;
      try { store.applyStarter(template, store.getGeneration()); } catch (failure) { onError(failure.message); }
    }} />
  </nav>;
}
