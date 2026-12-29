import { useMemo, useRef } from 'react';
import { useCanvasArea } from '../editor/CanvasAreaContext.jsx';
import { useSpaceCamera } from '../editor/SpaceCamera.jsx';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { isProfilePage } from '../composition/profilePage.js';
import { addImageModule, fillCellWithWork } from './imageModuleSession.js';
import { clickedWorkPlacement } from './canvasPlacement.js';
import { resolveImageLibraryArtwork } from './imageLibraryArtwork.js';

const CELLS_CHOOSE = 'Select an empty cell first, or drag the work to its place.';

// The one cell the maker selected, as long as nothing stands in it.
function selectedEmptyCell({ selection, store }) {
  const cell = selection.length === 1 && store.getCells().find(({ id }) => id === selection[0]);
  return cell && !cell.tile && !cell.content && !cell.members.length ? cell.id : null;
}

// A scape without cells: works, texts and shapes lie freely on its canvas.
export function useFreeCanvas() {
  const cells = useEditorCells();
  return Boolean(cells) && !cells.cells.length && !isProfilePage(cells.store.getCompositionId());
}

function visiblePart(host) {
  const style = getComputedStyle(host);
  const size = name => parseFloat(style.getPropertyValue(name)) || 0;
  const left = size('--space-left-dock-width');
  const top = size('--workspace-navigation-top');
  return {
    left,
    top,
    width: host.clientWidth - left - size('--space-right-dock-width'),
    height: host.clientHeight - top,
  };
}

// The frames of the works and texts on the canvas now.
function placedFrames({ imageModules = [] }, canvas) {
  const images = (canvas.imageModules || []).flatMap(({ id, position }) => {
    const image = imageModules.find(item => item.id === id);
    return image ? [{ ...position, width: image.width, height: image.height }] : [];
  });
  return [...images, ...(canvas.texts || []).map(text => text.frame)];
}

// Takes a work that is clicked in the Library while no cell or image asked for
// one. On a free canvas it lands in the middle; in a grid it fills the cell that is selected.
export default function useClickedWork({ hostRef, onPlacing, onPlaced }) {
  const view = useSpaceView();
  const camera = useSpaceCamera();
  const { area, bounds } = useCanvasArea();
  const free = useFreeCanvas();
  const latest = useRef(null);
  latest.current = { view, camera, area, bounds, free, onPlacing, onPlaced };
  return useMemo(() => ({
    captureTarget() {
      const { store } = latest.current.view, cellId = selectedEmptyCell(latest.current.view);
      const scape = store.getCompositionId();
      return {
        async placeAsset(input, dimensions) {
          if (cellId) {
            const artwork = await resolveImageLibraryArtwork(input, dimensions, true);
            const { view } = latest.current;
            if (view.store !== store || store.getCompositionId() !== scape || selectedEmptyCell(view) !== cellId || !store.hasWriteAccess()) return false;
            fillCellWithWork(store, view.profileAddress, cellId, artwork);
            return true;
          }
          if (!latest.current.free) throw new Error(CELLS_CHOOSE);
          // An empty text goes first, as a step of its own, and the canvas is drawn without it.
          latest.current.onPlacing();
          await new Promise(resolve => setTimeout(resolve));
          const artwork = await resolveImageLibraryArtwork(input, dimensions);
          const { view, camera, area, bounds, free, onPlaced } = latest.current;
          const host = hostRef.current;
          if (!host || !free || view.store !== store || store.getCompositionId() !== scape || !store.hasWriteAccess()) return false;
          const canvas = view.getPresentation();
          const placement = clickedWorkPlacement(dimensions, {
            ...camera.getCamera(),
            host: { width: host.clientWidth, height: host.clientHeight },
            viewport: visiblePart(host),
            area,
            bounds,
            taken: placedFrames(store.getDraft(), canvas),
          });
          if (!placement) return false;
          onPlaced(addImageModule(store, view.profileAddress, { ...placement, artwork, canvas }));
          // The next key is for the page, not for the Library the work came from.
          host.focus({ preventScroll: true });
          return true;
        },
      };
    },
  }), [hostRef]);
}
