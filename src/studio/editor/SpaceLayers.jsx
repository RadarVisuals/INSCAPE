import { useCanvasArea } from './CanvasAreaContext.jsx';
import { createPortal } from 'react-dom';
import { clampSpacePosition } from './spaceGeometry.js';
import { spaceSelectionBounds } from '../../canvas/spaceViewScale.js';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronDown, Lock, LockOpen, Eye, EyeOff, Trash2, X, Check, Group, Ungroup, Scan, Layers, Monitor } from 'lucide-react';
import { useSpaceView } from './SpaceViewContext.js';
import { artworkLocked, layerMembers } from '../saving/domain/artworkLayers.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { canvasGroupModules, CANVAS_GROUP_STACK_SIZE } from '../saving/domain/canvasGroups.js';
import { cellLayerOutline, spaceLayerOutline } from './spaceLayerOutline.js';
import './spaceLayers.css';
import ArtworkOrderControls from '../../ui/ArtworkOrderControls.jsx';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { orderMatters } from '../composition/editorCellGeometry.js';
import { slideOf } from '../composition/cellSlides.js';
import { deletionName, namedRecords } from '../composition/cellNames.js';
import { MENU_STAYS } from '../composition/doorNeeds.js';
import { pointedWork } from '../composition/nftDetails.js';
import LayerThumbnail, { CellThumbnail } from './LayerThumbnail.jsx';
import { SPACE_GRID_STEP } from './spaceGrid.js';

const CELL_STAYS_SINGLE = 'A cell has its own place in the grid, so it cannot be copied. Split it to get another one. Works inside a cell can be copied.';

export default function SpaceLayers({ open, hidden, historyBlocked, hostRef }) {
  const view = useSpaceView(), { store, profileAddress, layers, content } = view;
  const { bounds: areaBounds } = useCanvasArea();
  const cellContext = useEditorCells(), cells = cellContext?.cells || [];
  const cellsById = new Map(cells.map(cell => [cell.id, cell]));
  const cellOwners = new Map(cells.flatMap(cell => cell.members.map(id => [id, cell.id])));
  const groups = cellContext ? [] : content?.canvasGroups || [];
  const groupOwners = new Map(groups.flatMap(group => group.memberIds.map(id => [id, group])));
  const [expanded, setExpanded] = useState([]), [pending, setPending] = useState(null), [error, setError] = useState('');
  const [grouping, setGrouping] = useState(false), [groupName, setGroupName] = useState('Group');
  const [drop, setDrop] = useState(null);
  const root = useRef(null), drag = useRef(null), returnFocus = useRef(null);
  const records = namedRecords(content, cellContext?.scapeSnapshot.entries), byId = new Map(records.map(item => [item.id, item]));
  // Arrival retains module tools, not a layer selection or layer commands.
  const selected = view.selectionMode === 'activation' ? []
    : [...new Set(view.selection.map(id => id))].filter(id => byId.has(id));
  const { outline, blockOwners } = cellLayerOutline(layers, cellOwners);
  const revealIds = [...new Set([
    cellContext?.editingCellId,
    ...selected.flatMap(id => {
      const cell = cellOwners.get(id);
      return [cell, groupOwners.get(id)?.id, blockOwners.get(id), blockOwners.get(cell)];
    }),
  ].filter(Boolean))];
  const revealKey = JSON.stringify(revealIds), selectionKey = JSON.stringify(selected);
  useEffect(() => { setExpanded([]); setPending(null); setGrouping(false); setError(''); }, [store]);
  useEffect(() => {
    const ids = JSON.parse(revealKey);
    if (ids.length) setExpanded(current => ids.every(id => current.includes(id)) ? current : [...new Set([...current, ...ids])]);
  }, [revealKey, selectionKey, store]);
  const orderable = selected.every(id => orderMatters(layers, cells, id));
  const block = layers.find(layer => typeof layer !== 'string' && layer.children.length === selected.length && layer.children.every(id => selected.includes(id)));
  const transferBlocked = Boolean(historyBlocked) || Object.keys(view.transforms).length > 0;
  const partBlock = layers.find(layer => layer.id === view.editingBlockId);
  const run = (action, generation = store.getGeneration()) => {
    if (historyBlocked) { setError(historyBlocked); return false; }
    try { editArtworkLayers(store, profileAddress, action, generation, view.getPresentation()); setError(''); return true; }
    catch (failure) { setError(failure.message); return false; }
  };
  const focusAfterTransfer = useRef(null);
  useLayoutEffect(() => {
    const rowKey = focusAfterTransfer.current;
    if (!rowKey) return;
    const button = root.current?.querySelector(`[data-layer-key="${CSS.escape(rowKey)}"] > .space-layer-name`);
    if (button) { button.focus({ preventScroll: true }); focusAfterTransfer.current = null; }
  });
  const transfer = (ids, target, generation, placement) => {
    if (transferBlocked || !cellContext) return;
    try {
      cellContext.moveLayers(ids, target, generation, view.getPresentation(), { placement });
      focusAfterTransfer.current = `${target || ''}/${ids[0]}`;
      setError('');
    } catch (failure) { setError(failure.message); }
  };
  const endDrag = () => { drag.current = null; setDrop(null); };
  const canTransfer = (ids, target) => !transferBlocked && ids.length > 0 &&
    ids.every(id => byId.has(id) && !artworkLocked(content, id, cells) && !cellsById.has(id)) &&
    ids.some(id => (cellOwners.get(id) ?? null) !== target);
  const canTransferDrag = target => cellContext && drag.current?.store === store && canTransfer(drag.current.ids, target);
  const cancel = () => {
    const rowId = pending?.rowId; setPending(null);
    queueMicrotask(() => {
      const row = [...(root.current?.querySelectorAll('[data-layer-key]') || [])].find(node => node.dataset.layerKey === rowId);
      (row?.querySelector('button[aria-label^="Delete "]') || (returnFocus.current?.isConnected ? returnFocus.current : root.current))?.focus();
    });
  };
  const refuse = (title, text) => setPending({ floating: true, refusal: { title, text } });
  // From the panel the question stands in the row. From the canvas, with the
  // panel closed, it floats above the page, so the grid stays in view.
  const requestDelete = (ids, id, cellId = cellOwners.get(ids[0]), floating = false, workId = null) => {
    returnFocus.current = document.activeElement;
    if (cellContext?.doors && ids.some(item => cellsById.get(item)?.tile === 'profile')) return refuse('This cannot be deleted', MENU_STAYS);
    const parents = layers.filter(layer => layer.children?.includes(id) || layer.children?.includes(cellId)).map(layer => layer.id);
    const folderId = groupOwners.get(ids[0])?.id;
    setExpanded(current => [...new Set([...current, ...parents, ...[cellId, folderId].filter(Boolean)])]);
    const takesWorks = !workId && ids.some(item => cellsById.get(item)?.members.length);
    setPending({ ids, rowId: `${cellId || ''}/${id}`, generation: store.getGeneration(), floating, workId, takesWorks });
    setError('');
  };
  const pendingName = ids => deletionName(ids, cells, new Map(records.map(item => [item.id, item.name])));
  const confirmDelete = (ids = pending.ids) => {
    if (!run({ type: 'delete', ids }, pending.generation)) return;
    const focus = pending.floating ? hostRef.current : root.current;
    setPending(null);
    if (ids === pending.ids) view.clearSelection();
    focus?.focus({ preventScroll: true });
  };
  // A click on a picture selects its cell, so the maker may mean either one.
  const workInCell = id => {
    const cell = cellsById.get(id);
    const work = cell && pointedWork(content, cell, cellContext.slidePositions, cellContext.stripPicks);
    return work && !artworkLocked(content, work.id, cells) ? work.id : null;
  };
  // The host listener is installed for its lifetime, but Delete uses the current
  // composition and row action even when grouping did not change selected ids.
  const deletion = useRef(null);
  deletion.current = () => {
    if (!selected.length || selected.some(id => artworkLocked(content, id, cells))) return false;
    const owner = cellOwners.get(selected[0]);
    const wholeRow = block?.children.every(id => groupOwners.get(id) === groupOwners.get(selected[0]));
    const cellId = wholeRow && !outline.get(owner)?.includes(block) ? null : owner;
    const workId = selected.length === 1 ? workInCell(selected[0]) : null;
    requestDelete(selected, wholeRow ? block.id : selected[0], cellId, !open || Boolean(workId), workId);
    return true;
  };
  useImperativeHandle(view.deleteSelectionRef, () => () => deletion.current(), []);
  // Ctrl + D copies the selected works just beside themselves, in the same cell.
  const duplication = useRef(null);
  duplication.current = () => {
    if (transferBlocked || !selected.length || !store.duplicateLayers) return;
    returnFocus.current = document.activeElement;
    if (selected.some(id => cellsById.has(id))) return refuse('This cannot be duplicated', CELL_STAYS_SINGLE);
    try {
      const step = { x: SPACE_GRID_STEP, y: SPACE_GRID_STEP };
      view.selectLayers(store.duplicateLayers(selected, step, undefined, store.getGeneration(), view.getPresentation()));
      setError('');
    } catch (failure) {
      refuse('This cannot be duplicated', failure.message);
    }
  };
  const select = (ids, additive = false, part = null, cellId = null) => {
    if (view.hiddenModuleIds.includes(ids[0])) {
      const workspaceGroup = groupOwners.get(ids[0]);
      const stack = workspaceGroup?.position ? workspaceGroup : layers.find(layer => layer.stackPosition && layer.children.includes(ids[0]));
      if (stack) view.groupScene.current?.open(stack);
    }
    const owner = cellsById.get(cellId);
    if (owner?.slides && owner.members.includes(ids[0])) cellContext.store.showSlide(owner.id, slideOf(owner, ids[0]));
    cellContext?.store.setEditingCell(cellId);
    view.selectLayers(ids, additive, part);
  };
  const toggleVisible = ids => {
    const hidden = ids.every(id => view.editorHiddenIds.includes(id));
    view.setEditorHiddenIds(current => hidden ? current.filter(id => !ids.includes(id)) : [...new Set([...current, ...ids])]);
  };
  useEffect(() => { if (!open || hidden) { setPending(null); setGrouping(false); } }, [open, hidden]);
  useLayoutEffect(() => {
    if (!pending) return;
    // Enter deletes and Escape cancels, but Enter never takes a cell with works
    // in it: a second Delete and Enter would then remove the rest of a series.
    const button = pending.takesWorks ? 'Cancel layer deletion' : 'Confirm layer deletion';
    const frame = requestAnimationFrame(() => document.querySelector(`[aria-label="${button}"]`)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [pending]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || hidden) return;
    const key = event => {
      if (event.defaultPrevented || event.isComposing || event.target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="dialog"],[role="menu"]')) return;
      if (event.key.toLowerCase() === 'd' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
        // The browser would bookmark the page.
        event.preventDefault();
        if (!event.repeat) duplication.current();
        return;
      }
      if (['Delete', 'Backspace'].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey && deletion.current()) event.preventDefault();
    };
    host.addEventListener('keydown', key);
    return () => host.removeEventListener('keydown', key);
  }, [hostRef, hidden]);
  if (hidden) return null;
  const floatingConfirm = pending?.refusal ? <FloatingRefusal {...pending.refusal} onClose={cancel} /> : pending?.floating && <FloatingDeleteConfirm name={pendingName(pending.ids)} work={byId.get(pending.workId)?.name}
    onCancel={cancel} onConfirm={() => confirmDelete()} onConfirmWork={() => confirmDelete([pending.workId])} />;
  if (!open) return floatingConfirm || null;
  const toggleExpanded = id => setExpanded(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const disclosure = (id, name) => <button type="button" aria-label={`${expanded.includes(id) ? 'Collapse' : 'Expand'} ${name}`} aria-expanded={expanded.includes(id)} onClick={() => toggleExpanded(id)}>{expanded.includes(id) ? <ChevronDown /> : <ChevronRight />}</button>;
  const toggleStack = layer => {
    if (layer.stackPosition) return run({ type: 'unstack', id: layer.id });
    const frames = layer.children.map(id => view.frames.get(id)?.current).filter(Boolean);
    const origin = spaceSelectionBounds(frames) || areaBounds;
    const position = clampSpacePosition(origin, CANVAS_GROUP_STACK_SIZE, areaBounds);
    return run({ type: 'stack', id: layer.id, position });
  };
  const row = (layer, parent = null, cellParent = null) => {
    const isBlock = typeof layer !== 'string', id = isBlock ? layer.id : layer;
    const cell = cellsById.get(id), children = cell ? outline.get(id) || [] : isBlock ? layer.children : null;
    const owningCell = isBlock ? cellParent : cellOwners.get(id);
    const rowKey = `${cellParent || ''}/${id}`;
    const ids = layerMembers(layer), item = byId.get(id), name = isBlock ? layer.name : item?.name || 'Unavailable artwork';
    const childCount = children ? cell ? cell.members.length : ids.length : null;
    const description = childCount === null ? undefined : `${childCount} ${childCount === 1 ? 'layer' : 'layers'} inside`;
    const visibilityIds = cell ? [id, ...cell.members] : ids;
    const samples = (isBlock ? ids : [id]).slice(0, 4);
    const locked = ids.every(id => artworkLocked(content, id, cells));
    const protectedRow = ids.some(id => artworkLocked(content, id, cells));
    const chosen = ids.every(id => selected.includes(id)), invisible = visibilityIds.every(id => view.editorHiddenIds.includes(id));
    const closed = ids.some(id => view.getPresentation()?.[byId.get(id)?.key]?.find(item => item.id === id)?.open === false);
    const deleting = !pending?.floating && pending?.rowId === rowKey;
    const acceptsDrop = () => {
      const moving = drag.current?.ids;
      if (!moving?.length) return false;
      if (moving.some(member => groupOwners.get(member) !== groupOwners.get(ids[0]))) return false;
      const owner = cellOwners.get(moving[0]);
      if (moving.some(id => cellOwners.get(id) !== owner)) return false;
      return owner ? owningCell === owner || id === owner : !owningCell;
    };
    const dropEdge = event => {
      const rect = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientY - rect.top) / rect.height;
      if (cell && fraction >= .2 && fraction <= .8 && canTransferDrag(id)) return 'inside';
      if (!cellParent && !parent && canTransferDrag(null) && !drag.current.ids.includes(id))
        return fraction < .5 ? 'after' : 'before';
      return acceptsDrop() ? (fraction < .5 ? 'after' : 'before') : null;
    };
    return <div key={id}>
      <div className="space-layer-row" data-layer-id={id} data-layer-key={rowKey} data-selected={chosen || undefined} data-part={Boolean(parent || cellParent) || undefined}
        data-drop={drop?.rowKey === rowKey ? drop.edge : undefined} draggable={!deleting && !protectedRow}
        onDragStart={event => {
          const moving = chosen ? selected : ids;
          drag.current = { ids: moving, store, generation: store.getGeneration() };
          event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', id);
        }}
        onDragEnd={endDrag}
        onDragOver={event => {
          const edge = dropEdge(event);
          if (edge) event.preventDefault();
          setDrop(edge ? { rowKey, edge } : null);
        }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDrop(null); }}
        onDrop={event => {
          event.preventDefault();
          const edge = dropEdge(event), moving = drag.current;
          if (edge === 'inside') transfer(moving.ids, id, moving.generation);
          else if (edge && !cellParent && !parent && canTransferDrag(null))
            transfer(moving.ids, null, moving.generation, { direction: 'drop', targetId: id, edge });
          else if (edge && moving?.store === store) run({ type: 'order', direction: 'drop', ids: moving.ids, targetId: id, edge }, moving.generation);
          endDrag();
        }}>
        {deleting ? <><span className="space-layer-confirm">Delete {pendingName(pending.ids)}?</span>
          <button type="button" aria-label="Cancel layer deletion" onClick={cancel}><X /></button>
          <button type="button" aria-label="Confirm layer deletion" onClick={() => confirmDelete()}><Check /></button></>
          : <>
            {children ? disclosure(id, name) : <span className="space-layer-indent" />}
            <button type="button" className="space-layer-name" aria-label={`Select ${name}`} aria-description={description} title={description ? `${name} · ${description}` : name} aria-pressed={chosen} onClick={event => select(ids, event.shiftKey || event.ctrlKey || event.metaKey, parent || blockOwners.get(id), owningCell)}
              onDoubleClick={() => view.focusModulesRef.current?.(ids)}>{cell
              ? <CellThumbnail cell={cell} context={cellContext} byId={byId} profileAddress={profileAddress} />
              : <LayerThumbnail items={samples.map(sample => byId.get(sample))} />}<span>{name}</span></button>
            <button type="button" className="space-layer-lock" aria-label={`${locked ? 'Unlock' : 'Lock'} ${name}`} aria-pressed={locked} disabled={transferBlocked} title={locked ? 'Unlock layer' : 'Lock layer'} onClick={() => run({ type: 'lock', ids, lock: !locked })}>{locked ? <Lock /> : <LockOpen />}</button>
            <button type="button" className="space-layer-visibility" aria-label={`${invisible ? 'Show' : 'Hide'} ${name} in editor`} aria-pressed={invisible} title="Show or hide while editing; publication stays unchanged." onClick={() => toggleVisible(visibilityIds)}>{invisible ? <EyeOff /> : <Eye />}</button>
            {isBlock && <button type="button" className="space-layer-stack" disabled={transferBlocked} aria-label={`${layer.stackPosition ? 'Unstack' : 'Stack'} ${name}`}
              title={layer.stackPosition ? 'Unstack group' : 'Stack group'} onClick={() => toggleStack(layer)}>{layer.stackPosition ? 'Unstack' : 'Stack'}</button>}
            <button type="button" className="space-layer-delete" disabled={protectedRow} aria-label={`Delete ${name}`} title={`Delete ${name}`} onClick={() => requestDelete(chosen ? selected : ids, id, cellParent)}><Trash2 /></button>
          </>}
      </div>
      {closed && !deleting && <button type="button" className="space-layer-reopen" onClick={() => ids.forEach(view.openArtwork)}>Reopen {name}</button>}
      {children && expanded.includes(id) && <div className="space-layer-children">
        {[...children].reverse().map(child => row(child, isBlock ? id : null, cell ? id : cellParent))}
        {cell && !children.length && <p className="space-layer-empty">No layers in this cell.</p>}
      </div>}
    </div>;
  };
  const groupNames = groups.length ? canvasGroupModules(content) : null;
  const folderRow = ({ group, children }) => <div key={group.id}>
    <div className="space-layer-row" data-layer-folder={group.id}>
      <button className="space-layer-name" type="button" aria-expanded={expanded.includes(group.id)} onClick={() => toggleExpanded(group.id)}>
        {expanded.includes(group.id) ? <ChevronDown /> : <ChevronRight />}<Layers /><span>{group.name}</span>
        <small className="space-layer-count">{group.memberIds.length}</small>
      </button>
    </div>
    {expanded.includes(group.id) && <div className="space-layer-children">
      {children.map(({ layer, parent }) => row(layer, parent))}
      {group.memberIds.filter(id => !byId.has(id)).map(id => <div className="space-layer-row" key={id}>
        <span className="space-layer-indent" /><button type="button" className="space-layer-name" onClick={() => select([id])}><Monitor /><span>{groupNames.get(id)}</span></button>
      </div>)}
      {!group.memberIds.length && <p className="space-layer-empty">No layers in this group.</p>}
    </div>}
  </div>;
  return (
      <div ref={root} tabIndex={-1} className="space-layers" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor"
        onKeyDown={event => {
          if (event.key === 'Escape' && pending) { event.preventDefault(); event.stopPropagation(); cancel(); }
          if (event.key === 'Escape' && grouping) { event.preventDefault(); event.stopPropagation(); setGrouping(false); }
          if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key) && selected.length && !event.target.matches('input,select')) {
            event.preventDefault(); event.stopPropagation(); if (orderable) run({ type: 'order', ids: selected, direction: event.key === 'ArrowUp' ? 'forward' : 'backward' });
          }
        }}>
        {partBlock && <div className="space-layers-context"><span>{partBlock.name}{selected.length === 1 ? ` › ${byId.get(selected[0])?.name}` : ' › Edit group contents'}</span><button type="button" onClick={() => select(partBlock.children)}>Done</button></div>}
        <nav className="space-layers-actions" aria-label="Layer actions">
          <ArtworkOrderControls disabled={!selected.length || !orderable || Boolean(historyBlocked)} onOrder={direction => run({ type: 'order', ids: selected, direction })} />
          <button type="button" aria-label="Group selected layers" title="Group selected layers" disabled={selected.length < 2 || selected.some(id => layers.some(layer => layer.children?.includes(id)))} onClick={() => setGrouping(true)}><Group /></button>
          <button type="button" aria-label="Ungroup selected group" title="Ungroup; keep all artwork" disabled={!block} onClick={() => run({ type: 'ungroup', id: block.id })}><Ungroup /></button>
          <button type="button" aria-label="Focus selected layers" title="Focus selected layers" disabled={!selected.length} onClick={() => view.focusModulesRef.current?.(selected)}><Scan /></button>
        </nav>
        <div className="space-layers-list" aria-label="Artwork layers" data-cell-list={cells.length > 0 || undefined}
          onDragOver={event => {
            if (event.target !== event.currentTarget || !canTransferDrag(null)) return;
            event.preventDefault(); setDrop({ edge: 'end' });
          }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDrop(null); }}
          onDrop={event => {
            if (event.target !== event.currentTarget || !canTransferDrag(null)) return;
            event.preventDefault();
            transfer(drag.current.ids, null, drag.current.generation, { direction: 'back' });
            endDrag();
          }}>
          {groups.length ? spaceLayerOutline(layers, groups, groupOwners).map(entry => entry.group ? folderRow(entry) : row(entry.layer, entry.parent))
            : layers.length ? [...(outline.get(undefined) || [])].reverse().map(layer => row(layer)) : <p>No artwork yet. Add an Image, Text or Shape to this scape.</p>}
          {drop?.edge === 'end' && <div className="space-list-insertion" aria-hidden="true" />}
        </div>
        {cells.length > 0 && selected.length > 0 && !selected.some(id => cellsById.has(id)) &&
          <select aria-label="Move selected layers" value="" disabled={transferBlocked}
            onChange={event => transfer(selected, event.target.value === 'free' ? null : event.target.value, store.getGeneration())}>
            <option value="" disabled>Move selected layers...</option>
            <option value="free" disabled={!canTransfer(selected, null)}>Move out of cell</option>
            {cells.map(cell => <option key={cell.id} value={cell.id} disabled={!canTransfer(selected, cell.id)}>
              {byId.get(cell.id)?.name || 'Cell'}
            </option>)}
          </select>}
        {partBlock && selected.length === 1 && <button type="button" title="Keep this layer on the canvas" onClick={() => { if (run({ type: 'leave', id: selected[0] })) view.leaveBlock(false); }}>Move out of group</button>}
        {grouping && <form onSubmit={event => { event.preventDefault(); if (run({ type: 'group', ids: selected, id: `composition:${crypto.randomUUID()}`, name: groupName.trim() })) setGrouping(false); }}><label>Group name<input autoFocus value={groupName} maxLength={48} onChange={event => setGroupName(event.target.value)} /></label><button type="submit">Create group</button><button type="button" onClick={() => setGrouping(false)}>Cancel</button></form>}
        {error && <p role="alert">{error}</p>}
        {floatingConfirm}
      </div>
  );
}

// Rendered on the page itself: the closed Layers panel hides its own content.
function FloatingQuestion({ label, onCancel, children }) {
  return createPortal(<div className="space-layer-floating-confirm" role="alertdialog" aria-label={label}
    data-space-selection-tools data-workflow-material="tactile" data-workflow-palette="editor"
    onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }}>{children}</div>, document.body);
}
const FloatingRefusal = ({ title, text, onClose }) => <FloatingQuestion label={title} onCancel={onClose}>
  <span>{text}</span><button type="button" autoFocus onClick={onClose}>OK</button>
</FloatingQuestion>;
// With a work in view in the cell, Enter deletes that work and leaves the cell.
function FloatingDeleteConfirm({ name, work, onCancel, onConfirm, onConfirmWork }) {
  return <FloatingQuestion label={`Delete ${name}`} onCancel={onCancel}>
    <span>{work ? `Delete “${work}”, or the whole cell and everything in it?` : `Delete ${name}?`}</span>
    <button type="button" aria-label="Cancel layer deletion" onClick={onCancel}>Cancel</button>
    {work ? <>
      <button type="button" onClick={onConfirm}>The whole cell</button>
      <button type="button" aria-label="Confirm layer deletion" onClick={onConfirmWork}>Only this work</button>
    </> : <button type="button" aria-label="Confirm layer deletion" onClick={onConfirm}>Delete</button>}
  </FloatingQuestion>;
}
