// @ts-check
import { artworkLocked } from '../saving/domain/artworkLayers.js';
import { editorCellForModule } from '../composition/editorCellGeometry.js';
import { spaceSelectionBounds } from '../../canvas/spaceViewScale.js';
import { spaceModuleTransform } from './SpaceViewContext.js';
import { createSpaceMoveOperation } from './spaceMoveOperation.js';
import { createSpaceResizeOperation } from './spaceResizeOperation.js';
import { pointInSpaceFrame } from './spaceObjectPicking.js';
import {
  spaceEventElement,
  registeredSpaceId,
  isArtworkLayerGroup,
  isSpaceArrowKey,
} from './spaceInputTarget.js';
import { isSpaceBackground } from '../../canvas/useSpacePan.js';

// An object's toolbar floats outside the object, so the pointer can be over a
// neighbouring cell while the object is still inside its own. A drag by that
// handle therefore drops at the centre of the object's visible part; a drag on
// the object itself drops at the pointer.
/**
 * @param {Element} target
 * @param {PointerEvent} event
 * @param {readonly Element[]} nodes
 * @param {Element | null | undefined} cell The cell that crops the object.
 * @returns {(pointer: PointerEvent) => {clientX: number, clientY: number}}
 */
function dropPointFor(target, event, nodes, cell) {
  const bounds = target.closest('header[data-space-selectable]')
    && spaceSelectionBounds(nodes.map(node => node.getBoundingClientRect()));
  if (!bounds) return pointer => pointer;
  let left = bounds.left;
  let top = bounds.top;
  let right = left + bounds.width;
  let bottom = top + bounds.height;
  const crop = cell?.getBoundingClientRect();
  if (crop && left < crop.right && right > crop.left && top < crop.bottom && bottom > crop.top) {
    left = Math.max(left, crop.left);
    top = Math.max(top, crop.top);
    right = Math.min(right, crop.right);
    bottom = Math.min(bottom, crop.bottom);
  }
  const x = (left + right) / 2 - event.clientX;
  const y = (top + bottom) / 2 - event.clientY;
  return pointer => ({ clientX: pointer.clientX + x, clientY: pointer.clientY + y });
}

// Translate a current canvas input into an existing move/resize transaction.
// This boundary owns neither React state nor persistence. The host supplies live
// reads, geometry and previews; gesture engines retain pointer and commit ownership.
/**
 * @param {import('../../types/studio.js').SpaceTransformCommandInput} input
 * @returns {import('../../types/studio.js').SpaceTransformCommands}
 */
export function createSpaceTransformCommands({
  readView,
  readCells,
  getHost,
  gestures,
  navigation,
  snap,
  workspaceBounds,
  areaBounds,
  canvasArea,
  selectionBounds,
  selectedIds,
  dropTarget,
  reportError,
  previewMarquee,
}) {
  /** @param {import('../../types/studio.js').TransformCommandView} current
   * @returns {import('../../types/studio.js').SpaceOperationOrigin} */
  const operationOrigin = current => {
    const isCurrent = () => readView().store === current.store && readView().entries === current.entries;
    return current.store
      ? {
          kind: 'owner',
          store: current.store,
          profileAddress: current.profileAddress,
          getPresentation: current.getPresentation,
          isCurrent,
        }
      : { kind: 'visitor', isCurrent };
  };
  /** @param {import('../../types/studio.js').TransformCommandView} current @param {import('../../types/studio.js').WindowId[]} ids */
  const lockedSelection = (current, ids) =>
    ids.some(id => artworkLocked(current.content, id, readCells()?.cells));
  /** @param {import('../../types/studio.js').TransformCommandView} current @param {import('../../types/studio.js').WindowId[]} ids */
  const moveOperation = (current, ids) => {
    if (lockedSelection(current, ids)) return null;
    const cells = readCells();
    if (cells?.cells.some(cell => ids.includes(cell.id))) return null;
    return createSpaceMoveOperation({
      origin: operationOrigin(current),
      selection: {
        ids,
        selectedIds: cells ? ids : current.selection,
        authoredPositions: Boolean(cells),
        content: current.content,
        layers: current.layers,
      },
      registry: current,
      geometry: {
        scale: current.scale,
        rectangle: snap.rectangle,
        snap: snap,
        bounds: workspaceBounds,
      },
      transforms: current.transforms,
      setTransforms: readView().setTransforms,
      reportError: reportError,
    });
  };
  /** @param {import('../../types/studio.js').TransformCommandView} current @param {import('../../types/studio.js').WindowId[]} ids */
  const cellNodeFor = (current, ids) => {
    const cell = editorCellForModule(readCells()?.cells || [], ids[0]);
    return cell && current.entries.get(cell.id);
  };
  /** @type {import('../../types/studio.js').SpaceTransformCommands['beginDuplicate']} */
  const beginDuplicate = event => {
    const context = readCells(),
      current = readView();
    if (!event.ctrlKey || !context?.store.duplicateLayers || !context.store.hasWriteAccess()) return false;
    const target = spaceEventElement(event.target),
      host = getHost();
    if (!target || !host) return false;
    const stack = target.closest('[data-space-stack]');
    if (stack && !target.closest('.canvas-group-stack__grip')) return false;
    if (
      !stack &&
      target.closest(
        'input,textarea,select,a,[contenteditable="true"],[role="separator"],button:not([data-space-selectable]):not([data-editor-cell-surface])'
      )
    )
      return false;
    const stackGroup =
      stack &&
      current.layers
        .filter(isArtworkLayerGroup)
        .find(layer => layer.id === stack.getAttribute('data-space-stack'));
    const module = target.closest('[data-space-view-id]');
    const raw = registeredSpaceId(
      current.entries,
      target.closest('[data-editor-cell-surface]')?.getAttribute('data-editor-cell-surface') ||
        module?.getAttribute('data-space-view-id')
    );
    // Stack grips and the selection overlay have their own authoritative
    // selection; neither is a registered module element.
    const selectionSurface = target.matches('.space-selection');
    if ((stack && !stackGroup) || (!raw && !stackGroup && !selectionSurface)) return false;
    const owner = editorCellForModule(context.cells, raw);
    const id = owner && owner.id !== context.editingCellId ? owner.id : raw;
    const group = current.layers
      .filter(isArtworkLayerGroup)
      .find(layer => id && layer.children.includes(id) && layer.id !== current.editingBlockId);
    const ids =
      stackGroup?.children ||
      (selectionSurface || (id && current.selection.includes(id))
        ? current.selection
        : group?.children || (id ? [id] : []));
    if (!ids.length) return false;
    event.preventDefault();
    event.stopPropagation();
    const store = context.store,
      generation = store.getGeneration();
    if (lockedSelection(current, ids)) return true;
    const nodes = stack
      ? [stack]
      : ids.flatMap(id => {
          const node = current.entries.get(id);
          return node ? [node] : [];
        });
    const bounds = spaceSelectionBounds(nodes.map(node => node.getBoundingClientRect()));
    if (!bounds) return true;
    const dropPoint = dropPointFor(target, event, nodes, cellNodeFor(current, ids));
    const camera = navigation.getCamera(),
      start = { x: event.clientX, y: event.clientY };
    /** @type {import('../../types/studio.js').Vector | null} */ let delta = null;
    gestures.beginResize(event, {
      beforeTransforms: current.transforms,
      valid: () =>
        readView().store === store &&
        getHost() === host &&
        store.isCurrent() &&
        store.hasWriteAccess() &&
        store.getGeneration() === generation,
      preview: movement => {
        delta = Math.hypot(movement.x, movement.y) >= 4 ? movement : null;
        previewMarquee(delta && { ...bounds, left: bounds.left + delta.x, top: bounds.top + delta.y });
      },
      commit: pointer => {
        if (!delta || Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 4) return true;
        try {
          const shift = {
            x: (pointer.clientX - start.x) / camera.scale,
            y: (pointer.clientY - start.y) / camera.scale,
          };
          const hostBounds = host.getBoundingClientRect();
          const drop = dropPoint(pointer);
          const point = {
            x: (drop.clientX - hostBounds.left - camera.offset.x) / camera.scale,
            y: (drop.clientY - hostBounds.top - camera.offset.y) / camera.scale,
          };
          const owners = new Set(ids.map(id => editorCellForModule(context.cells, id)?.id));
          // A mixed selection keeps its individual memberships. A selection from
          // one surface follows the drop into a cell or onto free canvas.
          const transfer =
            !stack && owners.size === 1 && !ids.some(id => context.cells.some(c => c.id === id));
          const destination = transfer
            ? [...context.cells].reverse().find(c => {
                const frame = current.frames.get(c.id)?.current;
                return (
                  frame &&
                  !current.hiddenModuleIds.includes(c.id) &&
                  !current.editorHiddenIds.includes(c.id) &&
                  pointInSpaceFrame(point, frame)
                );
              })?.id || null
            : undefined;
          const copies = store.duplicateLayers(
            ids,
            shift,
            destination,
            generation,
            current.getPresentation()
          );
          if (transfer) store.setEditingCell(destination ?? null);
          current.selectLayers(copies);
          reportError('');
        } catch (error) {
          reportError(error instanceof Error ? error.message : 'The canvas change could not be saved.');
          return false;
        }
        return true;
      },
    });
    return true;
  };
  /** @type {import('../../types/studio.js').SpaceTransformCommands['beginMove']} */
  const beginMove = (event, ids = readView().selection) => {
    if (event.button !== 0 || gestures.isActive()) return;
    const eventTarget = spaceEventElement(event.target),
      host = getHost();
    if (!eventTarget || !host) return;
    event.preventDefault();
    event.stopPropagation();
    const current = readView();
    const operation = moveOperation(current, ids);
    const single = operation?.ids.length === 1 ? operation.nodes[0] : null;
    // Modules establish native focus before the host captures their movement.
    // Preserve that owner only while its single live registration is authoritative.
    const moduleOwnsFocus =
      operation &&
      single &&
      single === host.ownerDocument.activeElement &&
      operation.valid() &&
      current.entries.get(operation.ids[0]) === single &&
      host.contains(single) &&
      single.contains(eventTarget);
    if (eventTarget.matches('.space-selection'))
      /** @type {HTMLElement} */ (eventTarget).focus({ preventScroll: true });
    else if (!moduleOwnsFocus) host.focus({ preventScroll: true });
    if (!operation) return;
    snap.begin(event, operation.nodes);
    const context = readCells();
    const generation = current.store?.getGeneration() ?? null;
    const valid = () => operation.valid() && (!current.store || current.store.getGeneration() === generation);
    /** @type {import('../../types/studio.js').WindowId[]} */
    const memberIds = operation.ids.map(id => id);
    const dropPoint = dropPointFor(eventTarget, event, operation.nodes, cellNodeFor(current, memberIds));
    /** @param {Element[]} hit */
    const targetAt = hit => {
      if (!context) return null;
      if (hit[0]?.closest('.workspace-header, [data-space-toolbar], .space-tool-dock')) return null;
      return (
        hit.find(
          node =>
            node.hasAttribute('data-editor-cell-surface') &&
            host.contains(node) &&
            context.cells.some(
              cell =>
                cell.id === node.getAttribute('data-editor-cell-surface') &&
                memberIds.some(id => !cell.members.some(member => member === id))
            )
        ) || null
      );
    };
    /** @type {import('../../types/studio.js').SpaceTransforms | null} */ let previewTransforms =
      null;
    gestures.beginMove(event, {
      ...operation,
      valid,
      focusTarget: moduleOwnsFocus ? single : undefined,
      captureTarget: eventTarget.matches('.space-selection')
        ? /** @type {HTMLElement} */ (eventTarget)
        : undefined,
      preview: (delta, bypass) => (previewTransforms = operation.preview(delta, bypass)),
      previewDrop: pointer => {
        if (!valid()) return;
        readView().groupDrop.current?.preview(pointer, operation.ids);
        if (!context) return;
        const drop = dropPoint(pointer);
        const target = targetAt(host.ownerDocument.elementsFromPoint(drop.clientX, drop.clientY));
        if (target !== dropTarget.current) {
          dropTarget.current?.removeAttribute('data-cell-drop');
          target?.setAttribute('data-cell-drop', '');
          dropTarget.current = /** @type {HTMLElement | null} */ (target);
        }
      },
      commitDrop: pointer => {
        if (!valid()) return false;
        if (readView().groupDrop.current?.commit(pointer, operation.ids)) return true;
        if (!context || generation === null) return false;
        if (!previewTransforms) return false;
        const drop = dropPoint(pointer);
        const hit = host.ownerDocument.elementsFromPoint(drop.clientX, drop.clientY);
        const targetId = targetAt(hit)?.getAttribute('data-editor-cell-surface');
        const target = context.cells.find(cell => cell.id === targetId)?.id ?? null;
        if (!target) {
          if (!context.cells.some(cell => cell.members.some(id => memberIds.includes(id)))) return false;
          const surface = hit.find(
            node =>
              !node.closest('.space-selection') &&
              !operation.ids.some(
                id => id === node.closest('[data-space-view-id]')?.getAttribute('data-space-view-id')
              )
          );
          if (!isSpaceBackground(surface, host)) return false;
          const rect = host.getBoundingClientRect(),
            camera = navigation.getCamera();
          const point = {
            x: (drop.clientX - rect.left - camera.offset.x) / camera.scale,
            y: (drop.clientY - rect.top - camera.offset.y) / camera.scale,
          };
          const editingFrame = context.editingCellId
            ? readView().frames.get(context.editingCellId)?.current
            : null;
          if (
            !pointInSpaceFrame(point, canvasArea()) ||
            (editingFrame && pointInSpaceFrame(point, editingFrame))
          )
            return false;
        }
        try {
          const committedTransforms = previewTransforms;
          const offsets = Object.fromEntries(
            operation.ids.map((id, index) => {
              const transform = committedTransforms[id];
              if (!transform) throw Error('The movement preview changed. Try the drag again.');
              return [
                memberIds[index],
                { x: transform.x / transform.scale, y: transform.y / transform.scale },
              ];
            })
          );
          context.moveLayers(memberIds, target, generation, readView().getPresentation(), { offsets });
          reportError('');
        } catch (error) {
          reportError(error instanceof Error ? error.message : 'The canvas change could not be saved.');
        }
        return true;
      },
    });
  };
  /** @type {import('../../types/studio.js').SpaceTransformCommands['moveByKey']} */
  const moveByKey = (event, current, ids, step) => {
    const operation = moveOperation(current, ids);
    if (!operation) return;
    // Arrow keys move exactly one step; snapping would pull them back.
    operation.preview(
      {
        x: event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0,
        y: event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0,
      },
      true
    );
    if (!operation.commit()) readView().setTransforms(operation.beforeTransforms);
  };
  /** @param {import('../../types/studio.js').TransformCommandView} current @param {import('../../types/studio.js').WindowId[]} ids @param {import('../../types/studio.js').ResizeCorner} corner */
  const resizeOperation = (current, ids, corner) =>
    lockedSelection(current, ids)
      ? null
      : createSpaceResizeOperation({
          origin: operationOrigin(current),
          ids,
          corner,
          registry: current,
          geometry: {
            scale: current.scale,
            cameraOffset: navigation.getCamera().offset,
            moduleScale: id => spaceModuleTransform(current, id).scale,
            rectangle: snap.rectangle,
            snapResize: snap.resize,
            bounds: workspaceBounds,
            areaBounds: () => areaBounds(),
          },
          transforms: current.transforms,
          setTransforms: readView().setTransforms,
        });
  /** @type {import('../../types/studio.js').SpaceTransformCommands['beginResize']} */
  const beginResize = (event, corner) => {
    if (event.button !== 0 || !selectionBounds() || gestures.isActive()) return;
    const operation = resizeOperation(readView(), [...selectedIds()], corner);
    if (!operation) return;
    event.preventDefault();
    event.stopPropagation();
    /** @type {HTMLElement | null} */ (event.currentTarget)?.focus({ preventScroll: true });
    snap.begin(event, operation.nodes);
    gestures.beginResize(event, operation);
  };
  /** @type {import('../../types/studio.js').SpaceTransformCommands['resizeByKey']} */
  const resizeByKey = (event, corner) => {
    if (gestures.isActive() || navigation.isPanning() || !isSpaceArrowKey(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const current = readView();
    const operation = resizeOperation(
      current,
      current.selection.filter(id => current.entries.has(id)),
      corner
    );
    if (!operation) return;
    if (operation.previewByKey(event.key, event.shiftKey, true) && !operation.commit())
      readView().setTransforms(operation.beforeTransforms);
  };
  return { beginDuplicate, beginMove, moveByKey, beginResize, resizeByKey };
}
