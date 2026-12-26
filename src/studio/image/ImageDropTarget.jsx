import { useCanvasArea } from '../editor/CanvasAreaContext.jsx';
import { useLayoutEffect, useRef } from 'react';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { useSpaceCamera } from '../editor/SpaceCamera.jsx';
import { isSpaceBackground } from '../../canvas/useSpacePan.js';
import { imageDropGeometry } from './imageDropGeometry.js';
import { resolveImageLibraryArtwork } from './imageLibraryArtwork.js';
import { addImageModule } from './imageModuleSession.js';
import { assertCellTakesWorks } from '../composition/scapeTiles.js';
import { folderDropTarget } from '../composition/folderChoice.js';
import { cellAt, useEditorCells } from '../composition/EditorCellsContext.jsx';
import { showingPageHolds } from '../composition/cellSlides.js';

// On a cell whose page already holds work, a drop opens a new page; the strip
// along the bottom (or Alt) adds the work as a layer instead.
const layerStrip = rectangle => Math.min(rectangle.height / 2, Math.max(44, rectangle.height * 0.22));

// Work already on the canvas, or the selection frame lying over it. A drop there
// adds a new layer on top, also when one Image covers the whole canvas.
const onLayer = (hit, host) => host.contains(hit)
  && !hit.closest('[data-space-selection-tools], [data-space-module="keeper"]')
  && Boolean(hit.closest('[data-space-view-id], .space-selection'));

// A scoped fallback destination. Existing module targets keep priority; the
// Space supplies camera/layout inputs while Image owns creation and media.
export default function ImageDropTarget({ targetRef, hostRef, suspended, onCreated, onError }) {
  const { bounds: areaBounds, editingBounds } = useCanvasArea();
  const view = useSpaceView(), camera = useSpaceCamera();
  const cells = useEditorCells();
  const latest = useRef(null);
  latest.current = { view, camera, suspended, onCreated, onError, areaBounds, editingBounds, cells };
  useLayoutEffect(() => {
    let live = true, request = 0, alt = false;
    const key = event => { alt = event.altKey; };
    window.addEventListener('keydown', key); window.addEventListener('keyup', key);
    const target = {
      targetAt(point) {
        const { camera, suspended, cells, view } = latest.current;
        const host = hostRef.current;
        const hit = document.elementFromPoint(point.x, point.y);
        const cellId = cellAt(hit, cells), editingCell = cells?.editingCellId;
        if (!live || suspended || camera.locked || !host) return null;
        const folder = !editingCell && cells?.folderAt(hit?.closest('[data-folder-cell]')?.dataset.folderCell || cellId);
        if (folder) return folderDropTarget(hit.closest('[data-folder-cell]') || hit.closest('[data-editor-cell-surface]') || hit, `Release to add to “${folder.name}”`,
          () => live && !latest.current.suspended && Boolean(latest.current.cells.folderAt(folder.cellId)),
          async (input, dimensions) => {
            const artwork = await resolveImageLibraryArtwork(input, dimensions);
            if (!live) return false;
            view.store.folders.add(folder.cellId, [artwork]);
            return true;
          });
        const stack = !cells && host.contains(hit) && hit?.closest('[data-space-stack][data-canvas-group-drop]');
        const group = stack && view.content?.canvasGroups?.find(item => item.position && item.id === stack.dataset.spaceStack);
        const onCanvas = group || cellId || isSpaceBackground(hit, host) || onLayer(hit, host);
        // While a cell is being edited, another cell still takes the work; the empty page does not.
        const insideCell = Boolean(cellId && cellId === editingCell);
        if (editingCell ? !cellId : !onCanvas) return null;
        const generation = view.store.getGeneration();
        const current = () => live && !latest.current.suspended && !latest.current.camera.locked
          && view.store.getGeneration() === generation && editingCell === latest.current.cells?.editingCellId
          && (!cellId || latest.current.cells?.cells.some(cell => cell.id === cellId))
          && (!group || stack.isConnected && stack.dataset.spaceStack === group.id);
        const destinationTarget = {
          // At cell level an artwork-covered cell still receives a new layer.
          // Elsewhere, empty Images and Text being written keep their own actions.
          acceptsModuleSurface: Boolean(group || cellId && !insideCell),
          isCurrent: current,
          previewAt(point, dimensions) {
            if (!current()) return null;
            const { view, camera } = latest.current;
            const frame = cellId && !insideCell ? view.getPresentation().shapes.find(item => item.id === cellId)?.frame : null;
            const preview = imageDropGeometry(dimensions, point, host.getBoundingClientRect(), view.scale, camera.offset,
              devicePixelRatio || 1, group ? latest.current.editingBounds : latest.current.areaBounds, frame);
            if (group && preview) {
              const { left, top, width, height } = stack.getBoundingClientRect();
              return { ...preview, kind: 'stack', label: `Add to ${group.name}`, rectangle: { left, top, width, height } };
            }
            const cell = cellId && !insideCell && latest.current.cells?.cells.find(item => item.id === cellId);
            if (preview && cell && showingPageHolds(cell, latest.current.cells.slidePositions)) {
              const strip = layerStrip(preview.rectangle), asLayer = alt || point.y > preview.rectangle.top + preview.rectangle.height - strip;
              return { ...preview, kind: 'space-image', target: destinationTarget, destination: { ...preview.destination, asLayer },
                split: { height: strip, asLayer }, label: asLayer ? 'Release to add as a layer' : 'Release for a new page' };
            }
            return preview && { ...preview, kind: 'space-image', target: destinationTarget };
          },
          async placeAsset(input, dimensions, destination, isCurrent) {
            const token = ++request;
            const active = () => request === token && current() && isCurrent();
            if (!destination || !active()) return false;
            try {
              if (cellId) assertCellTakesWorks(view.content, cellId);
              const artwork = await resolveImageLibraryArtwork(input, dimensions, Boolean(cellId));
              if (!active()) return false;
              const id = addImageModule(view.store, view.profileAddress, { ...destination, cellId, groupId: group?.id, artwork, canvas: view.getPresentation() });
              if (cellId && !insideCell) {
                // Dropped from outside: the cell stays selected, ready for the next one.
                latest.current.cells.leaveCell(false);
                latest.current.view.selectArtwork(cellId);
              } else if (!group) latest.current.onCreated(id);
              // The next key is for the page, not for the Library the work came from.
              host.focus({ preventScroll: true });
              return true;
            } catch (error) { if (active()) latest.current.onError(error.message); return false; }
          },
        };
        return destinationTarget;
      },
    };
    targetRef.current = target;
    return () => { live = false; request++; window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      if (targetRef.current === target) targetRef.current = null; };
  }, [targetRef, hostRef, view.store, view.profileAddress]);
  return null;
}
