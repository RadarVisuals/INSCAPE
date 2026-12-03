import { validCanvasArea, canvasArea } from './domain/canvasArea.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';

export function resizeSpaceCanvas(store, profile, expectedGeneration, area, presentation) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  if (store.getGeneration() !== expectedGeneration) throw new Error('The scape changed. Try resizing again.');
  if (!validCanvasArea(area)) throw new Error('Canvas dimensions must be whole pixels between 1 and 16384, within the editing limits.');
  const draft = store.getDraft(), previous = canvasArea(draft.canvas);
  const next = canvasArea({ area });
  if (['left', 'top', 'width', 'height'].every(key => previous[key] === next[key])) return false;
  const layout = presentation || draft.canvas || createDefaultCanvasLayout();
  if (!store.commitCompletedOperation({ ...draft, canvas: { ...layout, area: { ...area } } }, {
    expectedGeneration, historyLabel: 'Resize canvas',
  })) throw new Error('The canvas size could not be saved. Your saved work is unchanged.');
  return true;
}
