import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import RackMenu from '../../app/menus/RackMenu.jsx';
import { nextSpaceObject, spaceObjectsAtPoint } from './spaceObjectPicking.js';
import { artworkRecords } from '../saving/domain/artworkLayers.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { orderMatters } from '../composition/editorCellGeometry.js';
import { stripAt } from '../composition/CompositionStrips.jsx';

const controls = 'input,textarea,select,[contenteditable="true"],button:not([data-space-selectable]),a,[role="separator"],[data-space-toolbar],[data-space-selection-tools],[data-studio-panel],[role="menu"],[data-immersive]';

const noSubscription = () => () => {}, noSnapshot = () => 0;
const order = [['front', 'Bring to front'], ['forward', 'Move forward'], ['backward', 'Move backward'], ['back', 'Send to back']];

export default function useSpaceObjectPicker({ hostRef, view, disabled, locked, isBusy, historyBlocked }) {
  const cells = useEditorCells();
  useSyncExternalStore(view.subscribeTools || noSubscription, view.toolsSnapshot || noSnapshot);
  const current = useRef(null), [menu, setMenu] = useState(null), [preview, setPreview] = useState(null), [error, setError] = useState('');
  current.current = { view, cells, isBusy, historyBlocked, enabled: Boolean(view.store) && !disabled && !locked && view.interactionTool === 'select' };
  const close = useCallback(() => { setMenu(null); setPreview(null); }, []);
  const choose = useCallback(id => {
    const { view, enabled } = current.current, node = view.entries.get(id);
    if (!enabled || current.current.isBusy?.() || !node?.isConnected || node.hasAttribute('data-canvas-group-hidden') || view.presentationTransforms?.[id]) return;
    view.setSelection([id]);
    // Focus activates the module's own editing tools without lifting its paint.
    (node.querySelector('[data-space-selectable]') || hostRef.current)?.focus({ preventScroll: true });
    close();
  }, [hostRef, close]);
  const pick = useCallback(event => {
    if (!current.current.enabled || event.button !== 0 || !(event.ctrlKey || event.metaKey)
      || event.shiftKey || event.altKey || event.target.closest?.(controls)) return false;
    const { view } = current.current;
    const hits = spaceObjectsAtPoint(view, hostRef.current, { x: event.clientX, y: event.clientY });
    const id = nextSpaceObject(hits, view.selection);
    if (!id) return false;
    event.preventDefault(); event.stopPropagation(); choose(id); return true;
  }, [hostRef, choose]);
  const targetFor = id => {
    const { cells } = current.current;
    const cell = cells?.cells.find(cell => cell.id === id || cell.members.includes(id));
    return cell && cells.editingCellId !== cell.id ? cell.id : id;
  };
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const open = event => {
      if (!current.current.enabled || current.current.isBusy?.()
        || event.target.closest?.(controls) && !event.target.matches?.('[data-editor-cell-surface]')) return;
      const keyboard = event.type === 'keydown';
      const object = event.target.closest?.('[data-space-view-id],[data-editor-cell-surface]');
      const objectId = object?.dataset.editorCellSurface || object?.dataset.spaceViewId;
      // Object headers can live outside the artwork in the viewport overlay.
      // Keyboard actions use the registered artwork's bounds, not its toolbar.
      const focused = keyboard ? current.current.view.entries.get(objectId || current.current.view.selection[0]) || object
        : object || current.current.view.entries.get(current.current.view.selection[0]);
      const rect = focused?.getBoundingClientRect();
      const anchor = !keyboard ? { x: event.clientX, y: event.clientY }
        : { x: rect ? rect.left + rect.width / 2 : 0, y: rect ? rect.top + rect.height / 2 : 0 };
      const hits = spaceObjectsAtPoint(current.current.view, host, anchor);
      if (!hits.length) return;
      const { view } = current.current;
      const selected = view.selection.length === 1 ? view.selection[0] : null;
      const preferred = keyboard ? object?.dataset.editorCellSurface || object?.dataset.spaceViewId || selected
        : event.target.closest?.('.space-selection') ? selected : null;
      const target = targetFor(hits.find(item => item.id === preferred)?.id || hits[0].id);
      if (keyboard && !view.toolSources.get(target)?.current.actions) return;
      event.preventDefault(); event.stopPropagation();
      view.setSelection([target]);
      // Like a click, this picks the strip under the pointer.
      const strip = !keyboard && stripAt(anchor.x, anchor.y);
      if (strip) current.current.cells?.setStripPicks(picks => ({ ...picks, [target]: strip }));
      const trigger = document.activeElement, entry = view.entries.get(target);
      // Selecting an object can move its header into viewport controls and
      // replace the focused DOM node. Resolve that header within this host;
      // a removed/replaced artwork must never return focus into another scene.
      const returnFocus = { focus() {
        if (!host.isConnected || entry && (!entry.isConnected || view.entries.get(target) !== entry)) return;
        const live = trigger?.isConnected ? trigger : [...host.querySelectorAll('header[data-space-view-id]')]
          .find(node => node.dataset.spaceViewId === target);
        (live || host).focus({ preventScroll: true });
      } };
      setMenu({ anchor, hits, target, generation: view.store.getGeneration(), returnFocus }); setPreview(null); setError('');
    };
    const key = event => {
      if ((event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10')
        && event.target.closest?.('[data-space-view-id],.space-selection,[data-editor-cell-surface]')) open(event);
    };
    host.addEventListener('contextmenu', open, true);
    host.addEventListener('keydown', key, true);
    host.addEventListener('wheel', close, true);
    globalThis.addEventListener('resize', close); globalThis.addEventListener('blur', close);
    return () => { host.removeEventListener('contextmenu', open, true); host.removeEventListener('keydown', key, true); host.removeEventListener('wheel', close, true);
      globalThis.removeEventListener('resize', close); globalThis.removeEventListener('blur', close); };
  }, [hostRef, close]);
  useEffect(() => { close(); setError(''); }, [disabled, locked, view.store, view.profileAddress, view.interactionTool, close]);
  const target = menu && artworkRecords(view.content).find(item => item.id === menu.target);
  const actions = target && view.toolSources.get(target.id)?.current.actions;
  const owner = cells?.cells.find(cell => cell.members.includes(target?.id));
  const blocked = Boolean(historyBlocked || actions?.disabled || owner?.lockedMembers?.includes(target?.id));
  const candidates = menu?.hits.map(item => ({ id: `pick:${item.id}`, label: item.label, selected: view.selection.includes(item.id) })) || [];
  const commands = actions ? [
    { id: 'duplicate', label: 'Duplicate', disabled: blocked || actions.duplicate.disabled, reason: historyBlocked || actions.duplicate.reason },
    ...(orderMatters(view.layers || [], cells?.cells || [], target.id) ? [{ id: 'order', label: 'Layer order', disabled: blocked }] : []),
    { id: 'delete', label: 'Delete', disabled: blocked, reason: historyBlocked || undefined },
    ...(actions.items || []).map(item => ({ ...item, disabled: blocked || item.disabled })),
    ...(candidates.length > 1 ? [{ id: 'pick', label: 'Select object here' }] : []),
  ] : candidates;
  const command = id => {
    if (id.startsWith('pick:')) {
      const windowId = id.slice(5);
      if (!actions) { choose(windowId); return; }
      const target = targetFor(windowId);
      view.setSelection([target]); setPreview(null); setMenu(value => ({ ...value, target })); return;
    }
    try {
      const latest = current.current, source = latest.view.toolSources.get(menu.target)?.current.actions;
      if (!latest.enabled || latest.isBusy?.() || latest.historyBlocked || source?.disabled
        || latest.view.store.getGeneration() !== menu.generation) throw new Error('The artwork changed. Reopen its menu and try again.');
      if (blocked) return;
      // The same question as the Delete key: a cell takes its works along.
      if (id === 'delete') { close(); latest.view.deleteSelectionRef.current?.(); return; }
      if (id === 'duplicate') { if (source.duplicate.disabled) return; source.duplicate.run(); }
      else if (order.some(([direction]) => direction === id)) {
        editArtworkLayers(view.store, view.profileAddress, { type: 'order', ids: [menu.target], direction: id }, menu.generation, view.getPresentation());
      } else {
        const group = source.items?.find(item => item.children?.some(child => child.id === id));
        const action = group?.children?.find(item => item.id === id) || source.items?.find(item => item.id === id);
        if (group?.disabled || !action || action.disabled || !action.run) return;
        action.run();
      }
      close();
      requestAnimationFrame(() => {
        const selected = current.current.view.entries.get(current.current.view.selection[0]);
        (selected?.querySelector('[data-space-selectable]') || hostRef.current)?.focus({ preventScroll: true });
      });
    } catch (failure) { close(); setError(failure.message); }
  };
  const previewNode = preview && view.entries.get(preview);
  const frame = previewNode?.isConnected ? previewNode.getBoundingClientRect() : null;
  return { pick, element: hostRef.current && createPortal(<div data-space-selection-tools>
    {error && <p className="space-move-error" role="alert" onClick={() => setError('')}>{error}</p>}
    {frame && <div className="space-object-preview" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }} />}
    {menu && <RackMenu key={menu.target} palette="editor" anchor={menu.anchor} label={actions ? `${target.name} actions` : 'Select object here'} className={`space-object-menu${actions ? '' : ' space-object-menu--picker'}`}
      commands={commands} getSubmenuCommands={id => {
        if (id === 'order') return order.map(([id, label]) => ({ id, label, disabled: blocked }));
        if (id === 'pick') return candidates;
        const group = actions?.items?.find(item => item.id === id);
        return group?.children?.map(item => ({ ...item, disabled: blocked || group.disabled || item.disabled })) || [];
      }}
      returnFocus={menu.returnFocus} onPreviewCommand={id => setPreview(id?.startsWith('pick:') ? id.slice(5) : null)} onCommand={command} onClose={close} />}
  </div>, hostRef.current) };
}
