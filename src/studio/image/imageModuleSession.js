import { compositionModuleWindow } from '../composition/compositionEditorDocument.js';
import { canvasArea, canvasAreaBounds } from '../saving/domain/canvasArea.js';
import { MAX_IMAGE_MODULES, validImageModules, createImagePresentation, IMAGE_SIZE_LIMITS } from './imageModule.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';
import { clampSpacePosition } from '../editor/spaceGeometry.js';
import { MAX_CANVAS_GROUP_MEMBERS } from '../saving/domain/canvasGroups.js';

// A new Image joins its target cell in the same commit. Existing Images keep
// their own membership even when the user is editing a different cell.
function validEditingImages(store, images, addedId, targetCell = store?.getEditingCell?.()) {
  const cells = store?.getCells?.();
  return validImageModules(images, false, {
    isCellMember: id => cells?.some(cell => id === addedId ? cell.id === targetCell : cell.members.includes(id)),
  });
}

export function addImageModule(store, profile, placed = null) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft(), generation = store.getGeneration();
  if ((draft.imageModules?.length || 0) >= MAX_IMAGE_MODULES) throw new Error('At most sixteen Image elements are supported.');
  const record = { id: `image:${crypto.randomUUID()}`, name: 'Image',
    width: placed?.size.width ?? 360, height: placed?.size.height ?? 360,
    artwork: placed?.artwork ?? null, visibility: placed ? 'PUBLIC' : 'PRIVATE' };
  const next = { ...draft, imageModules: [...(draft.imageModules || []), record] };
  const canvas = placed?.canvas || draft.canvas || createDefaultCanvasLayout();
  const presentation = createImagePresentation(record.id, draft.imageModules?.length || 0);
  next.canvas = { ...canvas, imageModules: [...(canvas.imageModules || []),
    placed ? { ...presentation, position: placed.position } : presentation] };
  if (!validEditingImages(store, next.imageModules, record.id, placed?.cellId)) throw new Error('The Image could not be created from this artwork.');
  if (placed?.groupId) {
    const group = draft.canvasGroups?.find(item => item.id === placed.groupId);
    if (!group?.position || placed.cellId) throw new Error('This stack is no longer available.');
    if (group.memberIds.length >= MAX_CANVAS_GROUP_MEMBERS) throw new Error('This group is full.');
    next.canvasGroups = draft.canvasGroups.map(item => item === group
      ? { ...item, memberIds: [...item.memberIds, record.id] } : item);
  }
  const options = { expectedGeneration: generation, historyLabel: placed?.groupId ? 'Add Image to group' : 'Add Image', asLayer: placed?.asLayer === true };
  const saved = placed?.cellId ? store.commitInCell?.(placed.cellId, next, options) : store.commitCompletedOperation(next, options);
  if (!saved) {
    throw new Error('Image could not be saved. Try again when local storage is available.');
  }
  return record.id;
}
// A work takes the whole cell; the cell can also be framed later.
export function fillCellWithWork(store, profile, cellId, artwork) {
  const { left, top, width, height } = compositionModuleWindow(store.getComposition(), cellId);
  return addImageModule(store, profile, { cellId, artwork, position: { left, top },
    size: { width: Math.round(width), height: Math.round(height) } });
}
export function duplicateImageModule(store, profile, expected, { canvas: canvas, position } = {}) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft(), generation = store.getGeneration();
  const index = draft.imageModules?.findIndex(item => item.id === expected?.id) ?? -1;
  if (index < 0 || JSON.stringify(draft.imageModules[index]) !== JSON.stringify(expected))
    throw new Error('This Image changed. Try duplicating it again.');
  if (draft.imageModules.length >= MAX_IMAGE_MODULES) throw new Error('At most sixteen Image elements are supported.');
  // Copy the authored artwork directly: Library insertion and resize intentionally
  // choose new fitting defaults and must not run for an existing composition.
  const record = structuredClone(expected);
  if (!store.getEditingCell?.()) record.height = Math.max(record.height, IMAGE_SIZE_LIMITS.minimumHeight);
  record.id = `image:${crypto.randomUUID()}`;
  record.name = `${expected.name.slice(0, 43)} copy`;
  if (record.artwork) record.artwork.id = `artwork:${crypto.randomUUID()}`;
  const layout = canvas || draft.canvas || createDefaultCanvasLayout();
  const origin = position || layout.imageModules?.find(item => item.id === expected.id)?.position
    || createImagePresentation(expected.id, index).position;
  const presentation = { id: record.id, open: true,
    position: clampSpacePosition({ left: origin.left + 24, top: origin.top + 24 }, record, canvasAreaBounds(canvasArea(layout))) };
  const imageModules = [...draft.imageModules, record];
  if (!validEditingImages(store, imageModules, record.id)) throw new Error('The Image could not be duplicated.');
  const next = { ...draft, imageModules,
    canvas: { ...layout, imageModules: [...(layout.imageModules || []), presentation] } };
  if (!store.commitCompletedOperation(next, { expectedGeneration: generation, historyLabel: 'Duplicate Image' }))
    throw new Error('The Image copy could not be saved. Your saved work is unchanged; try again.');
  return record.id;
}
export function saveImageModule(store, profile, expected, next, canvas) {
  if (store.getProfileAddress() !== profile || !expected || !next) return false;
  const draft = store.getDraft(), generation = store.getGeneration();
  const current = draft.imageModules?.find(item => item.id === expected.id);
  if (!current || JSON.stringify(current) !== JSON.stringify(expected)) return false;
  const imageModules = draft.imageModules.map(item => item.id === expected.id ? { ...next, id: expected.id } : item);
  if (!validEditingImages(store, imageModules)) return false;
  return store.commitCompletedOperation({ ...draft, imageModules, ...(canvas ? { canvas: canvas } : {}) }, { expectedGeneration: generation, historyLabel: 'Edit Image' });
}

export function prepareImageResize(draft, { expected, width, height, store }) {
  if (JSON.stringify(draft.imageModules?.find(item => item.id === expected.id)) !== JSON.stringify(expected))
    throw new Error('An Image changed during resizing. Try the selection again.');
  const imageModules = draft.imageModules.map(item => item.id === expected.id ? { ...item, width, height } : item);
  if (!validEditingImages(store, imageModules)) throw new Error('Image dimensions are outside the supported range.');
  return { ...draft, imageModules };
}
