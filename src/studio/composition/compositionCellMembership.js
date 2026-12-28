import { ARTWORK_KEYS, artworkLocked, layerIds, reorderArtwork } from '../saving/domain/artworkLayers.js';
import { compositionModuleWindow, withCompositionModuleWindow, pruneCellMembers, reconcileCompositionCells,
  withCompositionMemberAnchors } from './compositionEditorDocument.js';
import { editCellSlides, slideKey, slideOf } from './cellSlides.js';
import { backgroundsBehindContents } from './compositionLayerOrder.js';
import { positionCompositionMembers } from './editorCellGeometry.js';

// Explicit ownership changes keep native identities, sizes and relative offsets.
// Canvas drops preserve the drag offset. List drops centre the selection in the cell.
export function moveCompositionMembers(value, ids, targetId, placement, offsets) {
  const selected = new Set(ids), order = layerIds(value.artworkLayers);
  const target = targetId === null ? null : value.cells.find(cell => cell.id === targetId);
  if (!selected.size || selected.size !== ids.length || ids.some(id => !order.includes(id) || value.cells.some(cell => cell.id === id)))
    throw new Error('Select Image, Text or Shape layers, without cell backgrounds.');
  if (targetId !== null && !target) throw new Error('The destination cell is no longer available.');
  const owners = ids.map(id => value.cells.find(cell => cell.members.includes(id)));
  if (owners.every(owner => owner?.id === target?.id)) return value;
  const affected = new Set([...ids, ...value.cells.flatMap(cell => (cell.memberAnchors || [])
    .filter(anchor => anchor.members.some(id => selected.has(id))).flatMap(anchor => anchor.members))]);
  if (value.cells.some(cell => cell.lockedMembers?.some(id => affected.has(id))))
    throw new Error('Unlock these layers before moving them to another cell.');
  const moving = order.filter(id => selected.has(id)), remaining = new Set(order.filter(id => !selected.has(id)));
  const fitted = value.cells.flatMap(cell => cell.fitText || []).filter(id => selected.has(id));
  const cells = value.cells.map(cell => {
    // Release intersecting group anchors so the members left behind do not jump.
    const next = pruneCellMembers(withCompositionMemberAnchors(cell,
      (cell.memberAnchors || []).filter(anchor => !anchor.members.some(id => selected.has(id)))), remaining);
    return cell.id !== targetId ? next : { ...next, members: [...next.members, ...moving],
      ...(fitted.length ? { fitText: [...(next.fitText || []), ...fitted] } : {}) };
  });
  let next = { ...value, cells, artworkLayers: backgroundsBehindContents(value.artworkLayers, cells) };
  if (offsets) {
    for (const id of moving) {
      const frame = compositionModuleWindow(value, id), delta = offsets[id];
      if (!frame || !Number.isFinite(delta?.x) || !Number.isFinite(delta?.y)) throw Error('Invalid drop position.');
      next = withCompositionModuleWindow(next, id, { ...frame, left: frame.left + delta.x, top: frame.top + delta.y });
    }
  } else if (target) {
    const frames = Object.fromEntries(moving.map(id => [id, compositionModuleWindow(value, id)]));
    const placed = positionCompositionMembers(compositionModuleWindow(value, targetId), frames,
      { members: moving, alignX: 'center', alignY: 'center', paddingX: 0, paddingY: 0 });
    for (const [id, frame] of Object.entries(placed)) next = withCompositionModuleWindow(next, id, frame);
  }
  if (placement) next.artworkLayers = backgroundsBehindContents(
    reorderArtwork(next.artworkLayers, ids, placement.direction, placement.targetId, placement.edge), cells);
  return next;
}

// The works on one slide of a cell, and on the same slide of the cells that turn along.
export function worksOnSlide(cells, id, index) {
  const cell = cells.find(item => item.id === id);
  if (!cell) throw new Error('Choose an available cell.');
  const key = slideKey(cell);
  return cells.filter(item => slideKey(item) === key)
    .flatMap(item => item.members.filter(member => slideOf(item, member) === index).map(member => ({ id: member, cellId: item.id })));
}

// Takes a slide away with the works on it, as one change.
export function removeSlideWithWorks(value, id, index) {
  const works = new Set(worksOnSlide(value.cells, id, index).map(work => work.id));
  if ([...works].some(work => artworkLocked(value, work))) throw new Error('Unlock the works on this slide before you remove it.');
  if (!works.size) return editCellSlides(value, id, 'remove', index);
  const kept = list => list.filter(item => !works.has(item.id));
  const without = { ...value, canvas: { ...value.canvas } };
  for (const key of ARTWORK_KEYS) {
    without[key] = kept(value[key]);
    if (value.canvas[key]) without.canvas[key] = kept(value.canvas[key]);
  }
  return editCellSlides(reconcileCompositionCells(value, without), id, 'remove', index);
}
