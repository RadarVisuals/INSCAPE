// @ts-check
import {
  artworkLocked,
  artworkModuleId,
  artworkWindowIds,
  layerIds,
} from '../../systemWorkflow/domain/artworkLayers.js';
import { editorCellForModule } from '../../composition/editorCellGeometry.js';
import { workbenchModuleTransform } from './WorkbenchViewContext.js';
import {
  workbenchEventElement,
  registeredWorkbenchId,
  isArtworkLayerGroup,
  isWorkbenchArrowKey,
} from './workbenchInputTarget.js';
import { marqueeContains } from './workbenchGrid.js';

// Native event routing has one attachment owner. Current content and command
// readers prevent a long-lived listener from acting on an obsolete render.
// The returned release removes exactly this host's listeners.
/** @param {import('../../contracts/workbench.js').WorkbenchSelectionInput} input
 * @returns {() => void} */
export function attachWorkbenchSelectionInput({
  host,
  events = globalThis,
  readView,
  readCells,
  readCommands,
  gestures,
  locked,
  focusModules,
  inspectionTarget,
  clusterDrag,
}) {
  const document = host.ownerDocument;
  /** @param {KeyboardEvent} event */
  const key = event => {
    const eventTarget = workbenchEventElement(event.target);
    if (!eventTarget) return;
    const { navigation, moveByKey } = readCommands();
    if (
      eventTarget.closest?.(
        '[data-workbench-group-tools], [data-workbench-selection-tools], [data-workbench-layers], [data-system-workflow-panel], .workspace-header'
      )
    )
      return;
    const presentedId = registeredWorkbenchId(
      readView().entries,
      eventTarget.closest('[data-workbench-view-id]')?.getAttribute('data-workbench-view-id')
    );
    if (
      presentedId &&
      readView().presentationTransforms[presentedId] &&
      ((event.shiftKey && event.key === 'Enter') ||
        (event.key.startsWith('Arrow') && eventTarget.matches('[data-workbench-selectable]')))
    ) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const header = eventTarget.closest?.('header[data-workbench-selectable]');
    const selectable = eventTarget.closest?.('[data-workbench-selectable]');
    if (locked) {
      // Inspection locks editing, while titles retain menu and focus access.
      const accessKey =
        ['Tab', 'Escape', 'ContextMenu'].includes(event.key) || (event.shiftKey && event.key === 'F10');
      if (selectable === eventTarget && !accessKey) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.shiftKey && event.key === 'Enter' && selectable === eventTarget) {
      const id = registeredWorkbenchId(
        readView().entries,
        selectable.closest('[data-workbench-view-id]')?.getAttribute('data-workbench-view-id')
      );
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      // The first explicit selection keeps the artwork activated by focus.
      // Later presses toggle membership without focus replacing the group.
      const activated = readView().moduleSelectionBounds;
      readView().setSelection(values =>
        values.includes(id) ? (activated ? values : values.filter(value => value !== id)) : [...values, id]
      );
      return;
    }
    const cellContext = readCells();
    const editable = eventTarget.closest?.(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'
    );
    if (event.key === 'Escape' && !editable && cellContext?.editingCellId && !gestures.isActive()) {
      event.preventDefault();
      event.stopPropagation();
      cellContext.leaveCell();
      return;
    }
    if (
      event.key === 'Enter' &&
      !editable &&
      !event.defaultPrevented &&
      !event.shiftKey &&
      !gestures.isActive()
    ) {
      const current = readView(),
        ids =
          current.selectionMode === 'activation'
            ? []
            : current.selection.map(id => artworkModuleId(current.content, id));
      const selectedCell = cellContext?.cells.find(cell => ids.length === 1 && ids[0] === cell.id);
      if (cellContext && selectedCell && cellContext.editingCellId !== selectedCell.id) {
        event.preventDefault();
        event.stopPropagation();
        cellContext.enterCell(selectedCell.id);
        return;
      }
      const block = current.layers
        ?.filter(isArtworkLayerGroup)
        .find(layer => layer.children.every(id => ids.includes(id)));
      if (block && !current.editingBlockId) {
        event.preventDefault();
        event.stopPropagation();
        current.enterBlock(block.id);
        return;
      }
    }
    const shortcut = event.key.toLowerCase();
    if (
      (shortcut === 'f' || (shortcut === 'i' && !event.shiftKey)) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.isComposing &&
      !editable &&
      !event.defaultPrevented &&
      !eventTarget.closest?.('[data-immersive], [role="dialog"], [role="menu"]')
    ) {
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      if (gestures.isActive() || navigation.isPanning() || navigation.hasCapturedPointer()) return;
      const current = readView();
      const selected =
        current.selectionMode === 'activation' ||
        (shortcut === 'f' && current.moduleSelectionBounds && eventTarget === host && navigation.canGoBack)
          ? []
          : current.selection.filter(id => current.entries.has(id));
      const target = registeredWorkbenchId(
        current.entries,
        eventTarget
          .closest('[data-workbench-inspection-target]')
          ?.getAttribute('data-workbench-inspection-target')
      );
      let accepted;
      if (shortcut === 'f') {
        // Arrival activation yields to native focus; F also retains the host Back route.
        const focused = target || presentedId;
        const ids = selected.length ? selected : focused ? [focused] : [];
        accepted = ids.length ? focusModules(ids, true) : navigation.goBack();
      } else {
        // A retained arrival target must not override another native I target.
        if (selected.length > 1) return;
        const id = selected[0] || target || presentedId || inspectionTarget.current;
        if (!id) return;
        const node = current.entries.get(id);
        accepted =
          node &&
          !node.hasAttribute('data-workbench-group-hidden') &&
          current.inspections.get(id)?.current?.(/** @type {HTMLElement} */ (eventTarget));
      }
      if (accepted) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    const headerId = registeredWorkbenchId(
      readView().entries,
      header?.closest('[data-workbench-view-id]')?.getAttribute('data-workbench-view-id')
    );
    const current = readView(),
      transform = headerId && workbenchModuleTransform(current, headerId);
    if (
      header === eventTarget &&
      headerId &&
      (cellContext || (transform && (transform.scale !== 1 || transform.x || transform.y))) &&
      isWorkbenchArrowKey(event.key)
    ) {
      event.preventDefault();
      event.stopPropagation();
      moveByKey(event, [headerId], event.shiftKey ? 24 : 8);
      return;
    }
    if (
      event.key === 'Escape' &&
      (gestures.isActive() ||
        (!editable &&
          readView().selection.length &&
          !readView().editingBlockId &&
          (!readView().moduleSelectionBounds || !navigation.canGoBack)))
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (gestures.isActive()) gestures.cancel();
      else {
        readView().setSelection([]);
        host.focus({ preventScroll: true });
      }
      return;
    }
  };
  // Let module React handlers consume Escape before using it for Back. The
  // capture handler above still owns selection and active editing gestures.
  /** @param {KeyboardEvent} event */
  const backKey = event => {
    const eventTarget = workbenchEventElement(event.target);
    if (!eventTarget) return;
    const { navigation } = readCommands();
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      !host.contains(eventTarget) ||
      eventTarget.closest?.(
        'input, textarea, select, [contenteditable="true"], [data-workbench-selection-tools], [data-system-workflow-panel], .workspace-header'
      )
    )
      return;
    const current = readView();
    if (current.editingBlockId) {
      current.leaveBlock();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (navigation.goBack()) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  /** @param {PointerEvent} event */
  const pointer = event => {
    const eventTarget = workbenchEventElement(event.target);
    if (!eventTarget) return;
    const { beginMove, pick } = readCommands();
    if (
      locked ||
      readView().interactionTool !== 'select' ||
      (!(event.ctrlKey && eventTarget.matches?.('[data-editor-cell-surface]')) &&
        eventTarget.closest?.(
          '[data-workbench-selection-tools], [data-workbench-toolbar], [data-workbench-layers], [data-context-tools], [data-shared-text-tools], [data-shared-display-tools]'
        ))
    )
      return;
    if (event.button === 0 && gestures.ownsPointer(event.pointerId)) gestures.cancel();
    if (event.button !== 0 || gestures.isActive() || eventTarget.closest?.('[data-immersive]')) return;
    if (readCommands().beginDuplicate(event) || pick(event)) return;
    // Resolve Shift-click through the selection overlay to the module's own
    // selectable surface: a window header or Image's artwork surface.
    const target =
      event.shiftKey && eventTarget.matches?.('.workbench-selection')
        ? readView()
            .selection.map(id => readView().entries.get(id)?.querySelector('[data-workbench-selectable]'))
            .find(header => {
              if (!header) return false;
              const rect = header.getBoundingClientRect();
              return (
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom
              );
            }) || eventTarget
        : eventTarget;
    const module = target.closest?.('[data-workbench-view-id]');
    // Host controls keep their current
    // target. Only an artwork or the canvas background changes selection.
    const background = eventTarget === host || eventTarget.matches?.('.system-workflow__workbench');
    if (!module && !background) return;
    const viewId = registeredWorkbenchId(readView().entries, module?.getAttribute('data-workbench-view-id'));
    if ((module && !viewId) || (viewId && readView().presentationTransforms[viewId])) return;
    const current = readView(),
      moduleId = viewId && artworkModuleId(current.content, viewId);
    const cellContext = readCells();
    const cell = editorCellForModule(cellContext?.cells || [], moduleId);
    if (
      moduleId &&
      (!cell || cell.id === moduleId || cellContext?.editingCellId === cell.id) &&
      artworkLocked(current.content, moduleId, readCells()?.cells)
    ) {
      event.preventDefault();
      event.stopPropagation();
      current.selectArtwork(moduleId);
      return;
    }
    if (
      cellContext &&
      cell &&
      !target.closest('[role="separator"],button:not([data-workbench-selectable]),a')
    ) {
      if (cellContext.editingCellId === cell.id && moduleId === cell.id) {
        event.preventDefault();
        event.stopPropagation();
        readView().setSelection([]);
        host.focus({ preventScroll: true });
        return;
      }
      if (cellContext.editingCellId !== cell.id || moduleId === cell.id) {
        if (cellContext.editingCellId) cellContext.leaveCell(false);
        readView().setSelection(event.shiftKey ? values => [...new Set([...values, cell.id])] : [cell.id]);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    } else if (background && cellContext?.editingCellId) cellContext.leaveCell(false);
    const block =
      current.store &&
      current.layers?.filter(isArtworkLayerGroup).find(layer => layer.children.includes(moduleId));
    if (
      block &&
      current.editingBlockId !== block.id &&
      (!cell || cellContext?.editingCellId !== cell.id) &&
      !target.closest(
        'input,textarea,[contenteditable="true"],[role="separator"],button:not([data-workbench-selectable])'
      )
    ) {
      const ids = artworkWindowIds(current.content, block.children);
      const groupedCell = cellContext?.cells.find(item => ids.includes(item.id));
      if (groupedCell && !event.shiftKey) {
        clusterDrag.current?.(event, groupedCell.id);
        return;
      }
      if (current.editingBlockId) current.leaveBlock(false);
      readView().setSelection(event.shiftKey ? values => [...new Set([...values, ...ids])] : ids);
      beginMove(event, ids);
      return;
    }
    // In a Composition document placement is authored content, including a
    // single free shape or inner layer. Use the same atomic gesture as cells.
    if (
      cellContext &&
      viewId &&
      moduleId &&
      target.closest('[data-workbench-selectable]') &&
      !target.closest(
        'input,textarea,[contenteditable="true"],[role="separator"],button:not([data-workbench-selectable]),a'
      ) &&
      !event.shiftKey
    ) {
      const selectedLayer = current.selection.includes(viewId);
      const selectedCell =
        selectedLayer && cellContext.cells.find(item => current.selection.includes(item.id));
      if (selectedCell) {
        clusterDrag.current?.(event, selectedCell.id);
        return;
      }
      if (!selectedLayer) current.selectArtwork(moduleId);
      beginMove(event, selectedLayer ? current.selection : [moduleId]);
      return;
    }
    if (
      module &&
      event.shiftKey &&
      target.closest('[data-workbench-selectable]') &&
      !target.closest('[role="separator"], button:not([data-workbench-selectable]), a')
    ) {
      const id = viewId;
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      readView().setSelection(values =>
        values.includes(id) ? values.filter(value => value !== id) : [...values, id]
      );
      return;
    }
    if (
      !eventTarget.closest?.(
        '.workbench-selection, .workbench-view-controls, [data-workbench-group-tools], [data-workbench-toolbar]'
      ) &&
      !event.shiftKey
    )
      readView().setSelection([]);
    if (viewId && current.store && layerIds(current.layers || []).includes(moduleId) && !event.shiftKey)
      current.selectArtwork(viewId);
    else if (module && target.closest('[data-workbench-select-on-pointer]') && viewId)
      readView().setSelection([viewId]);
    if (
      module &&
      target.closest('header[data-workbench-selectable]') &&
      !target.closest('button, a') &&
      viewId
    ) {
      const id = viewId,
        transform = workbenchModuleTransform(readView(), id);
      if (transform.scale !== 1 || transform.x || transform.y) {
        beginMove(event, [id]);
        return;
      }
    }
    if (!background) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    gestures.beginMarquee(event, {
      beforeSelection: readView().captureSelection(),
      previousSelection:
        event.shiftKey && readView().selectionMode !== 'activation' ? readView().selection : [],
      hits: rectangle =>
        [...readView().entries]
          .filter(([id, node]) => {
            const owner = editorCellForModule(cellContext?.cells || [], artworkModuleId(current.content, id));
            if (owner && owner.id !== id) return false;
            if (
              node.matches(
                '[data-editor-hidden], [data-workbench-group-hidden], [data-workbench-canvas-hidden]'
              ) ||
              readView().presentationTransforms[id]
            )
              return false;
            return marqueeContains(rectangle, node.getBoundingClientRect());
          })
          .map(([id]) => id),
    });
  };
  /** @param {MouseEvent} event */
  const doubleClick = event => {
    const eventTarget = workbenchEventElement(event.target);
    if (!eventTarget) return;
    const current = readView(),
      context = readCells();
    if (locked || current.interactionTool !== 'select' || event.button !== 0) return;
    // Authored movement captures pointers on the host. The click sequence can
    // therefore end here even when it began on a cell or its selection frame.
    const target =
      eventTarget === host ? document.elementFromPoint(event.clientX, event.clientY) : eventTarget;
    if (
      !target ||
      target.closest(
        'input,textarea,select,button:not([data-workbench-selectable]),a,[contenteditable="true"],[role="separator"],[data-workbench-selection-tools],[data-workbench-toolbar]'
      )
    )
      return;
    const surface = target.matches('.workbench-selection')
      ? document
          .elementsFromPoint(event.clientX, event.clientY)
          .find(node => node.hasAttribute('data-workbench-view-id') && host.contains(node))
      : target;
    const id = registeredWorkbenchId(
      current.entries,
      surface?.closest('[data-editor-cell-surface]')?.getAttribute('data-editor-cell-surface') ||
        surface?.closest('[data-workbench-view-id]')?.getAttribute('data-workbench-view-id')
    );
    if (!id) return;
    const member = artworkModuleId(current.content, id);
    const group = current.layers?.filter(isArtworkLayerGroup).find(layer => layer.children.includes(member));
    if (group && current.editingBlockId !== group.id) {
      event.preventDefault();
      event.stopPropagation();
      current.selectLayers([member], false, group.id);
      return;
    }
    if (!context) return;
    const cell = editorCellForModule(context.cells, id);
    if (!cell) {
      // Authored movement captures on the host, so the native second click
      // cannot reach a free artwork's own Focus handler. Route only that
      // retargeted double-click; ordinary module input keeps its own handler.
      if (
        eventTarget === host &&
        target.closest('[data-workbench-selectable]') &&
        !current.presentationTransforms[id] &&
        !gestures.isActive() &&
        focusModules([id])
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (context.editingCellId === cell.id || current.presentationTransforms[id]) return;
    event.preventDefault();
    event.stopPropagation();
    context.enterCell(cell.id);
    host.focus({ preventScroll: true });
  };
  /** @param {Event} event */
  const activateInspection = event => {
    const eventTarget = workbenchEventElement(event.target);
    if (!eventTarget) return;
    const node = eventTarget.closest?.('[data-workbench-view-id], [data-workbench-inspection-target]');
    if (node) {
      const id = registeredWorkbenchId(
        readView().entries,
        node.getAttribute('data-workbench-inspection-target') || node.getAttribute('data-workbench-view-id')
      );
      inspectionTarget.current = id;
      const current = readView();
      // Ordinary keyboard entry activates artwork. Once Shift/marquee has
      // started an explicit selection, focus may visit its next candidate.
      if (
        event.type === 'focusin' &&
        current.store &&
        id &&
        layerIds(current.layers || []).includes(artworkModuleId(current.content, id))
      )
        current.focusModule(id);
    } else if (event.type === 'pointerdown' && eventTarget === host) inspectionTarget.current = null;
  };
  host.addEventListener('pointerdown', activateInspection, true);
  host.addEventListener('focusin', activateInspection);
  host.addEventListener('keydown', key, true);
  events.addEventListener('keydown', backKey);
  host.addEventListener('pointerdown', pointer, true);
  host.addEventListener('dblclick', doubleClick, true);
  return () => {
    host.removeEventListener('pointerdown', activateInspection, true);
    host.removeEventListener('focusin', activateInspection);
    host.removeEventListener('keydown', key, true);
    events.removeEventListener('keydown', backKey);
    host.removeEventListener('pointerdown', pointer, true);
    host.removeEventListener('dblclick', doubleClick, true);
  };
}
