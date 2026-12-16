import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useWriting } from '../../writing/writingStore.js';
import { articlesByRecentChange } from '../../writing/domain/writingCollection.js';
import { resolveImageLibraryArtwork } from '../image/imageLibraryArtwork.js';
import { interfaceTheme } from '../../app/theme/interfaceTheme.js';
import { compositionChapters, chapterTitle } from '../composition/compositionPages.js';
import { placeWork, placeArticle, swapCells, setCellOpens, describeCell } from './houseActions.js';
import './houseEditing.css';
import { libraryCategoryImage } from '../editor/EditorLibraryImages.jsx';
import { libraryPreviewUrl } from '../../library/data/libraryImagePreview.js';

const PAYLOAD = 'application/x-inscape-house';
const MOVED = 6;

// Where a pointer or a drop lands in the visitor's room: a cell on a page.
// A work is painted in its own layer above the cell, and the cell's buttons
// sit in its group: each names its cell.
function cellAt(element) {
  const hit = element?.closest?.('[data-cell-id], [data-cell-member], [data-cell-group]'), page = hit?.closest('[data-page-index]');
  if (!hit || !page) return null;
  const id = hit.dataset.cellId || hit.dataset.cellMember || hit.dataset.cellGroup;
  const cell = page.querySelector(`[data-cell-id="${CSS.escape(id)}"]`);
  return cell ? { element: cell, id, page: Number(page.dataset.pageIndex) } : null;
}
const sameCell = (a, b) => a && b && a.id === b.id && a.page === b.page;

function mark(element, kind) {
  for (const node of document.querySelectorAll(`[data-house-${kind}]`)) if (node !== element) delete node.dataset[`house${kind[0].toUpperCase()}${kind.slice(1)}`];
  if (element) element.dataset[`house${kind[0].toUpperCase()}${kind.slice(1)}`] = '';
}

// Editing the Profile page in the room visitors walk through: drag a work or
// an article from the drawer onto a cell to put it there, drag one cell onto
// another to swap what they hold, and click a cell for what it opens and the
// page's template. Everything goes through the Studio's own store.
export default function HouseEditing({ house, room }) {
  const { store } = house;
  const [error, setError] = useState(''), [selected, setSelected] = useState(null);
  const attempt = async action => { try { await action(); setError(''); return true; } catch (failure) { setError(failure.message); return false; } };
  const { writing } = useWriting(house.profileAddress);
  const articles = writing ? articlesByRecentChange(writing) : [];
  const latest = useRef(null);
  latest.current = { attempt, select: setSelected, articles, assets: house.assets };

  // Undo and redo work here as they do in the Studio.
  useEffect(() => {
    const keys = event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase(), redo = key === 'y' || (key === 'z' && event.shiftKey);
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (redo) store.redo?.(); else store.undo?.();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [store]);

  useEffect(() => {
    const node = room.current;
    if (!node) return undefined;
    let press = null;
    const moved = event => press && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= MOVED;
    const pointerDown = event => {
      const target = cellAt(event.target);
      if (!target || event.button !== 0) return;
      event.stopPropagation(); event.preventDefault();
      press = { ...target, x: event.clientX, y: event.clientY };
      mark(target.element, 'source');
    };
    const pointerMove = event => {
      if (!press) return;
      mark(moved(event) ? cellAt(document.elementFromPoint(event.clientX, event.clientY))?.element : null, 'target');
    };
    const pointerUp = event => {
      if (!press) return;
      const from = press, dragged = moved(event), over = cellAt(document.elementFromPoint(event.clientX, event.clientY));
      press = null; mark(null, 'source'); mark(null, 'target');
      if (!dragged) { latest.current.select(from); return; }
      if (over && !sameCell(over, from) && over.page === from.page)
        latest.current.attempt(() => swapCells(store, from.page, from.id, over.id));
    };
    // In editing, a cell is chosen, not opened.
    const click = event => { if (cellAt(event.target)) { event.preventDefault(); event.stopPropagation(); } };
    const dragOver = event => {
      const target = cellAt(event.target);
      if (!target || !event.dataTransfer.types.includes(PAYLOAD)) return;
      event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
      mark(target.element, 'target');
    };
    const dragLeave = event => { if (!node.contains(event.relatedTarget)) mark(null, 'target'); };
    const drop = event => {
      const target = cellAt(event.target), raw = event.dataTransfer.getData(PAYLOAD);
      mark(null, 'target');
      if (!target || !raw) return;
      event.preventDefault();
      const item = JSON.parse(raw);
      latest.current.attempt(async () => {
        if (item.kind === 'article') {
          const entry = latest.current.articles.find(article => article.id === item.id);
          if (!entry) throw new Error('This article is no longer in Writing.');
          return placeArticle(store, target.page, target.id, entry.article, interfaceTheme.getSnapshot().mode);
        }
        const asset = latest.current.assets.find(entry => (entry.stableAssetId || entry.id) === item.id);
        if (!asset) throw new Error('This work is no longer in your Library.');
        placeWork(store, target.page, target.id, await resolveImageLibraryArtwork(asset, null, true));
      });
    };
    node.addEventListener('pointerdown', pointerDown, true);
    window.addEventListener('pointermove', pointerMove);
    window.addEventListener('pointerup', pointerUp);
    node.addEventListener('click', click, true);
    node.addEventListener('dragover', dragOver);
    node.addEventListener('dragleave', dragLeave);
    node.addEventListener('drop', drop);
    return () => {
      node.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerup', pointerUp);
      node.removeEventListener('click', click, true);
      node.removeEventListener('dragover', dragOver);
      node.removeEventListener('dragleave', dragLeave);
      node.removeEventListener('drop', drop);
      mark(null, 'source'); mark(null, 'target');
    };
  }, [room, store]);

  return <>
    {selected && <CellPanel store={store} cell={selected} attempt={attempt} onClose={() => setSelected(null)} />}
    <Drawer house={house} articles={articles} error={error} onDismiss={() => setError('')} />
  </>;
}

function Drawer({ house, articles, error, onDismiss }) {
  const [tab, setTab] = useState('works');
  const works = house.assets.filter(asset => !asset.isCollection || asset.collectionRole === 'cover');
  const drag = (event, item) => { event.dataTransfer.setData(PAYLOAD, JSON.stringify(item)); event.dataTransfer.effectAllowed = 'copy'; };
  return <aside className="house-drawer" aria-label="Your works and writing">
    <div className="house-drawer-head">
      <div role="tablist" aria-label="Drawer">
        <button type="button" role="tab" aria-selected={tab === 'works'} onClick={() => setTab('works')}>Works</button>
        <button type="button" role="tab" aria-selected={tab === 'writing'} onClick={() => setTab('writing')}>Writing</button>
      </div>
      <p>Drag onto a cell to put it there. Drag a cell onto another to swap them. Click a cell for more.</p>
    </div>
    {error && <p className="house-drawer-error" role="alert">{error}<button type="button" aria-label="Dismiss" onClick={onDismiss}><X aria-hidden="true" /></button></p>}
    {tab === 'works' ? <ul className="house-drawer-works">
      {works.map(asset => <li key={asset.stableAssetId || asset.id} draggable title={asset.title || asset.name}
        onDragStart={event => drag(event, { kind: 'work', id: asset.stableAssetId || asset.id })}>
        <img src={libraryPreviewUrl(libraryCategoryImage(asset) || asset.thumbnailUrl || asset.imageUrl, 176)} alt={asset.title || asset.name || 'Work'} draggable={false} loading="lazy" /></li>)}
      {!works.length && <li className="house-drawer-empty">Curate works in your Library first.</li>}
    </ul> : <ul className="house-drawer-articles">
      {articles.map(entry => <li key={entry.id} draggable onDragStart={event => drag(event, { kind: 'article', id: entry.id })}>
        {entry.article.title || 'Untitled article'}</li>)}
      {!articles.length && <li className="house-drawer-empty">Write an article in Writing first.</li>}
    </ul>}
  </aside>;
}

// What the chosen cell opens.
function CellPanel({ store, cell, attempt, onClose }) {
  const [, refresh] = useState(0);
  const about = describeCell(store, cell.page, cell.id);
  useEffect(() => store.subscribe(() => refresh(value => value + 1)), [store]);
  useEffect(() => {
    const escape = event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [onClose]);
  if (!about) return null;
  const pages = store.getPages(), chapters = compositionChapters(pages);
  const opens = about.opens?.page || about.opens || '';
  const choose = value => attempt(() => setCellOpens(store, cell.page, cell.id,
    value === '' ? null : ['work', 'explore'].includes(value) ? value : { page: value }));
  return <section className="house-panel" aria-label={`Cell: ${about.name}`}>
    <header><strong>{about.name}</strong><button type="button" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button></header>
    <label>Opens
      <select value={opens} onChange={event => choose(event.target.value)}>
        <option value="">Nothing</option>
        <option value="explore">Zoom into the work here</option>
        <option value="work">The work, full screen</option>
        {chapters.map((chapter, number) => <option key={pages[chapter.start].id} value={pages[chapter.start].id}>
          {chapterTitle(chapter, number)}</option>)}
      </select>
    </label>
  </section>;
}
