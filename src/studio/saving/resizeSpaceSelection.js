// @ts-check
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';

// Modules prepare their own content; the shared draft store commits a selection
// once, so a mixed Image/Text operation cannot save only part of the group.
/**
 * @param {import('../../types/studio.js').SelectionResizeChange[]} changes
 * @returns {boolean}
 */
export function commitSpaceSelectionResize(changes) {
  const first = changes[0];
  if (!first) return false;
  try {
    const { store, profileAddress } = first;
    if (!store || store.getProfileAddress() !== profileAddress || changes.some(change =>
      change.store !== store || change.profileAddress !== profileAddress)) throw new Error('This scape is no longer active.');
    const generation = store.getGeneration();
    let draft = store.getDraft();
    for (const change of changes) draft = change.prepare(draft, change);
    /** @type {import('../../types/studio.js').CanvasLayout} */
    let canvas = first.getPresentation?.() || draft.canvas || createDefaultCanvasLayout();
    for (const change of changes) {
      const id = change.id, key = change.layoutKey;
      const window = { left: change.left, top: change.top, width: change.width, height: change.height };
      const items = canvas[key] || [];
      const previous = items.find(item => item.id === id) || { id, open: true };
      const next = key === 'imageModules' ? { ...previous, position: { left: change.left, top: change.top } } : { ...previous, frame: window };
      canvas = { ...canvas, [key]: [...items.filter(item => item.id !== id), next] };
    }
    draft = { ...draft, canvas: canvas };
    if (!store.commitCompletedOperation(draft, { expectedGeneration: generation, historyLabel: 'Resize selection' }))
      throw new Error('The selection could not be saved. Your saved work is unchanged; try again.');
    changes.forEach(change => change.reportError?.(''));
    return true;
  } catch (error) {
    changes.forEach(change => change.reportError?.(/** @type {Error} */ (error).message));
    return false;
  }
}
