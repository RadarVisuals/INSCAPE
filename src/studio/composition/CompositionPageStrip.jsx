import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { compositionPages } from './compositionPages.js';
import { PAGE_LIMIT } from './compositionPageRecords.js';
import './compositionPageStrip.css';

const STRIP_WIDTH = 148; // Screen pixels the canvas leaves free for the strip.

// A small drawing of one page: its cells in their own colours, and where works sit.
function PageThumbnail({ page, scape }) {
  const area = canvasArea(scape.canvas), cells = scape.cells.filter(cell => page.layers.includes(cell.id));
  const line = Math.max(area.width, area.height) / 200;
  return <svg className="composition-page-thumbnail" viewBox={`${area.left} ${area.top} ${area.width} ${area.height}`}
    style={{ aspectRatio: `${area.width} / ${area.height}` }} aria-hidden="true">
    <rect x={area.left} y={area.top} width={area.width} height={area.height} fill={scape.bentoColor || scape.backgroundColor || '#171717'} />
    {cells.map(cell => {
      const frame = compositionModuleWindow(scape, cell.id), shape = scape.shapes.find(item => item.id === cell.id);
      const filled = cell.members.length > 0 || cell.tile || cell.strips || cell.details;
      return <g key={cell.id}>
        <rect x={frame.left} y={frame.top} width={frame.width} height={frame.height} rx={cell.radius || 0}
          fill={shape.color || '#808080'} fillOpacity={shape.opacity ?? 1} stroke="#808080" strokeWidth={line} />
        {filled && <circle cx={frame.left + frame.width / 2} cy={frame.top + frame.height / 2} r={line * 5} fill="#808080" />}
      </g>;
    })}
  </svg>;
}

// The scape's pages, like slides in a deck: click one to edit it, + adds a
// page after it, and dragging a page changes the order.
export default function CompositionPageStrip({ store, host, disabled, onShow, onEdit }) {
  useLayoutEffect(() => {
    const node = host.current;
    node?.style.setProperty('--space-page-strip-width', `${STRIP_WIDTH}px`);
    return () => node?.style.removeProperty('--space-page-strip-width');
  }, [host]);
  const [dragged, setDragged] = useState(null), [target, setTarget] = useState(null);
  const scape = store.getScape(), current = store.getPage(), strip = useRef(null);
  useEffect(() => { strip.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest' }); }, [current]);
  if (!scape) return null;
  const pages = compositionPages(scape), full = pages.length >= PAGE_LIMIT;
  const limit = full ? `A scape has at most ${PAGE_LIMIT} pages` : null;
  const endDrag = () => { setDragged(null); setTarget(null); };
  const drag = index => ({
    draggable: !disabled && pages.length > 1,
    onDragStart: event => {
      setDragged(index);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', `Page ${index + 1}`);
    },
    onDragOver: event => { if (dragged !== null) { event.preventDefault(); setTarget(index); } },
    onDrop: event => {
      event.preventDefault();
      if (dragged !== null && dragged !== index) onEdit('move', [dragged, index]);
      endDrag();
    },
    onDragEnd: endDrag,
  });
  const move = (event, index) => {
    const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[event.key] || 0);
    if (!event.altKey || to === index || !pages[to] || disabled) return;
    event.preventDefault();
    onEdit('move', [index, to]);
  };
  return <nav ref={strip} className="composition-page-strip" aria-label="Pages" data-space-selection-tools
    onPointerDown={event => event.stopPropagation()}>
    <ol>
      {pages.map((page, index) => <li key={page.id}
        data-drop-target={dragged !== null && target === index && dragged !== index ? dragged < index ? 'after' : 'before' : undefined}>
        <div className="composition-page" data-current={index === current || undefined} {...drag(index)}>
          <button type="button" className="composition-page-select" aria-current={index === current ? 'page' : undefined}
            aria-label={`Page ${index + 1}`} title={pages.length > 1 ? 'Drag to change the order, or press Alt with an arrow key' : undefined}
            disabled={disabled} onClick={() => onShow(index)} onKeyDown={event => move(event, index)}>
            <span className="composition-page-number">{index + 1}</span>
            <PageThumbnail page={page} scape={scape} />
          </button>
          <span className="composition-page-actions">
            <button type="button" disabled={disabled || full} aria-label={`Duplicate page ${index + 1}`}
              title={limit || 'Duplicate this page'} onClick={() => onEdit('duplicate', [index])}><Copy aria-hidden="true" /></button>
            {pages.length > 1 && <button type="button" disabled={disabled} aria-label={`Delete page ${index + 1}`}
              title="Delete this page and everything on it. Undo brings it back" onClick={() => onEdit('remove', [index])}><Trash2 aria-hidden="true" /></button>}
          </span>
        </div>
        <button type="button" className="composition-page-add" disabled={disabled || full}
          aria-label={`Add a page after page ${index + 1}`} title={limit || 'Add a page'} onClick={() => onEdit('add', [index])}>
          <Plus aria-hidden="true" /></button>
      </li>)}
    </ol>
  </nav>;
}
