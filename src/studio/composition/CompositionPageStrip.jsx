import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { compositionPages, PAGE_LIMIT, PAGE_SIZE, PAGE_NAME_LIMIT, PAGE_DURATION } from './compositionPages.js';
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
function PageSettings({ page, index, disabled, run }) {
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
  </fieldset>;
}

// The scape's pages, like slides: click one to edit it, + adds a page between
// two, and dragging a page changes the order. A cell on two pages travels
// between them, so duplicating a page and moving its cells makes the transition.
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
  const pages = compositionPages(full), full12 = pages.length >= PAGE_LIMIT;
  const run = (action, args) => {
    try { store.editPages(action, args, store.getGeneration()); onError(''); return true; }
    catch (failure) { onError(failure.message); return false; }
  };
  const add = index => <button type="button" className="composition-page-add" disabled={disabled || full12}
    aria-label={`Add a page after page ${index + 1}`} title={full12 ? `A scape has at most ${PAGE_LIMIT} pages` : 'Add a page'}
    onClick={() => run('add', [index])}><Plus aria-hidden="true" /></button>;
  return <nav className="composition-page-strip" aria-label="Pages" data-space-selection-tools
    onPointerDown={event => event.stopPropagation()}>
    <ol>
      {pages.map((page, index) => <li key={page.id} data-drop-target={target === index && dragged !== null && dragged !== index || undefined}>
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
            <button type="button" disabled={disabled || full12} aria-label={`Duplicate page ${index + 1}`}
              title="Duplicate this page: move cells on the copy to make the transition" onClick={() => run('duplicate', [index])}><Copy aria-hidden="true" /></button>
            <button type="button" disabled={disabled || pages.length < 2} aria-label={`Delete page ${index + 1}`}
              title="Delete this page. Cells that are on no other page go with it" onClick={() => run('remove', [index])}><Trash2 aria-hidden="true" /></button>
          </span>
        </div>
        {index === current && <PageSettings page={page} index={index} disabled={disabled} run={run} />}
        {add(index)}
      </li>)}
    </ol>
  </nav>;
}
