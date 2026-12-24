import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ScapePicture } from '../composition/ScapeTile.jsx';
import { asVisitorsSeeIt, placeableScapes, setCompositionCellScape } from '../composition/scapeTiles.js';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import { useCurrentChoice, useLibraryChoice } from './LibraryChoice.jsx';
import { doorNeeds } from '../composition/doorNeeds.js';
import DoorColumnQuestion from '../composition/DoorColumnQuestion.jsx';
import NewPage from './NewPage.jsx';
import './scapeShelf.css';

const DRAG_THRESHOLD = 6;

// Why this scape cannot fill that cell, or null when it can.
function refusal(composition, cellId, scape) {
  if (scape.reason) return scape.reason;
  try {
    setCompositionCellScape(composition, cellId, { compositionId: scape.id });
    return null;
  } catch (error) { return error.message; }
}

// The maker's own scapes, to put on the page being edited: drag one onto a
// cell, or select a cell and click one. A scape that is only published is shown
// too; placing it brings it onto this device. While the maker chooses a door,
// placing a scape makes the cell a door to it.
export default function ScapeShelf() {
  const { store, cells, published } = useEditorCells(), view = useSpaceView(), { canvasHost } = useCanvasArea();
  const [message, setMessage] = useState(null);
  const [drag, setDrag] = useState(null);
  const choice = useCurrentChoice(useLibraryChoice()), door = Boolean(choice?.door);
  const [asking, setAsking] = useState(null);
  const active = useRef(null), dragged = useRef(false);
  const { scapes, status } = useMemo(() => ({ status: published.status, scapes: placeableScapes(store).map(item => {
    const scape = store.readComposition(item.id);
    return { ...item, reason: item.reason || door && doorNeeds(scape).reason || null, draft: asVisitorsSeeIt(scape).draft };
  }) }), [store, published, door]);
  useEffect(() => () => active.current?.stop(), []);

  const place = (scape, cellId, addColumn = false) => {
    setAsking(null);
    try {
      if (scape.reason) throw new Error(scape.reason);
      if (!door) store.editBento('cellScape', [cellId, scape.id], store.getGeneration(), view.getPresentation());
      else {
        const { card, loses } = doorNeeds(store.readComposition(scape.id));
        if (card === 'column' && !addColumn) {
          setMessage(null);
          setAsking({ scape, cellId, loses });
          return;
        }
        store.placeDoor(cellId, scape.id, store.getGeneration(), view.getPresentation(), { addColumn });
      }
      view.selectArtwork(cellId);
      setMessage(null);
    } catch (error) { setMessage(error.message); }
  };
  const click = scape => {
    if (dragged.current) { dragged.current = false; return; }
    const selected = view.selection.length === 1 && store.getCells().find(cell => cell.id === view.selection[0]);
    if (selected) place(scape, selected.id);
    else setMessage('Drag a scape onto a cell, or select a cell first and then click a scape.');
  };
  const targetAt = (scape, event) => {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-editor-cell-surface]');
    if (!cell) return { scape, point: { left: event.clientX, top: event.clientY } };
    const cellId = cell.dataset.editorCellSurface;
    const { left, top, width, height } = cell.getBoundingClientRect();
    return { scape, cellId, reason: refusal(store.getComposition(), cellId, scape), rectangle: { left, top, width, height } };
  };
  const begin = (event, scape) => {
    if (event.button !== 0 || active.current) return;
    const { pointerId, clientX, clientY, currentTarget: source } = event;
    dragged.current = false;
    const stop = () => {
      active.current = null;
      setDrag(null);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', drop, true);
      window.removeEventListener('pointercancel', stop, true);
      window.removeEventListener('blur', stop);
      window.removeEventListener('keydown', escape, true);
    };
    const move = next => {
      if (next.pointerId !== pointerId) return;
      if (!dragged.current && Math.hypot(next.clientX - clientX, next.clientY - clientY) <= DRAG_THRESHOLD) return;
      if (!dragged.current) source.setPointerCapture(pointerId);
      dragged.current = true;
      setDrag(targetAt(scape, next));
    };
    const drop = next => {
      if (next.pointerId !== pointerId) return;
      const target = dragged.current && targetAt(scape, next);
      stop();
      if (target?.cellId) place(scape, target.cellId);
    };
    const escape = next => {
      if (next.key !== 'Escape') return;
      next.preventDefault();
      next.stopPropagation();
      stop();
    };
    active.current = { stop };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', drop, true);
    window.addEventListener('pointercancel', stop, true);
    window.addEventListener('blur', stop);
    window.addEventListener('keydown', escape, true);
  };

  return <>
    {door && <NewPage cellId={choice.cellId} names={scapes.map(scape => scape.name)} />}
    {message && <p className="library-browser-notice" data-error role="status">{message}</p>}
    {door && asking && <DoorColumnQuestion className="library-browser-notice" name={asking.scape.name} loses={asking.loses}
      onAdd={() => place(asking.scape, asking.cellId, true)} onCancel={() => setAsking(null)} />}
    {scapes.length > 0 && !cells.length && <p className="library-browser-status">
      A scape goes in a cell, and there are none here yet. Draw one with the Cell tool, or choose a template in the Inspector.</p>}
    {status === 'loading' && <p className="library-browser-status" role="status">Checking your published scapes…</p>}
    {status === 'failed' && <p className="library-browser-status" role="status">
      Your published scapes could not be checked, so some may be missing here.</p>}
    {!scapes.length && !door && status === 'ready' && <p className="library-browser-status">
      You have no other scapes yet. Make one in Studio, Scapes, and it shows up here.</p>}
    <div className="scape-shelf">
      {scapes.map(scape => <button key={scape.id} type="button" className="library-folder-tile scape-shelf-item"
        data-shelf-scape={scape.id} aria-label={scape.name} aria-disabled={Boolean(scape.reason) || undefined}
        title={scape.reason || 'Drag onto a cell, or select a cell and click'}
        onPointerDown={event => begin(event, scape)} onClick={() => click(scape)}>
        <span className="scape-shelf-thumbnail"><ScapePicture entry={scape} /></span>
        <strong>{scape.name}</strong>
      </button>)}
    </div>
    {drag && createPortal(<DragPreview drag={drag} />, canvasHost?.parentElement || document.body)}
  </>;
}

// Over a cell: the scape as it will fill it. Elsewhere: its name at the pointer.
function DragPreview({ drag }) {
  const { scape, point, rectangle, reason } = drag;
  if (point) return <div aria-hidden="true" className="studio__library-drag-ghost" style={point}>{scape.name}</div>;
  return <div aria-hidden="true" className="studio__placement-preview scape-shelf-drop" style={rectangle}>
    {!reason && <ScapePicture entry={scape} />}
    <span>{reason || 'Release to place this scape'}</span>
  </div>;
}
