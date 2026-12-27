import { hasExactKeys as exact } from '../../app/recordValidation.js';
export const MAX_SHAPES = 32;
export const SHAPE_COMMAND_KINDS = Object.freeze({ shape: 'rectangle', 'shape-grid': 'grid' });
export const isShapeCommand = id => Object.hasOwn(SHAPE_COMMAND_KINDS, id);
export const SHAPE_ID = /^shape:[A-Za-z0-9_-]{1,80}$/u;

export const validShapeOutline = outline => Boolean(exact(outline, ['width', 'color', 'opacity'])
  && Number.isFinite(outline.width) && outline.width >= 0 && outline.width <= 64
  && /^#[0-9a-f]{6}$/iu.test(outline.color) && Number.isFinite(outline.opacity) && outline.opacity >= 0 && outline.opacity <= 1);

// Shape records own their appearance. Space artworkLayers owns their paint
// order alongside Images and Text, independently of tool focus.
export function validShapes(items, published = false) {
  if (!Array.isArray(items) || items.length > MAX_SHAPES) return false;
  const ids = new Set();
  return items.every(item => {
    const kind = item?.kind ?? 'rectangle';
    if (Object.hasOwn(item || {}, 'kind') && !['grid', 'texture'].includes(item.kind)) return false;
    if (kind === 'grid' && (!exact(item.grid, ['spacing', 'lineWidth', ...(Object.hasOwn(item.grid || {}, 'snap') ? ['snap'] : [])]) || Object.hasOwn(item.grid || {}, 'snap') && typeof item.grid.snap !== 'boolean'
      || !Number.isFinite(item.grid.spacing) || item.grid.spacing < 8 || item.grid.spacing > 512
      || !Number.isFinite(item.grid.lineWidth) || item.grid.lineWidth < .25 || item.grid.lineWidth > 4)) return false;
    if (kind === 'texture' && (!exact(item.texture, ['scale'])
      || !Number.isFinite(item.texture.scale) || item.texture.scale < .25 || item.texture.scale > 8)) return false;
    if (Object.hasOwn(item || {}, 'outline') && (kind !== 'rectangle' || !validShapeOutline(item.outline))) return false;
    const appearanceKeys = kind === 'rectangle' ? ['grain', 'outline'].filter(key => Object.hasOwn(item || {}, key)) : ['kind', kind];
    if (!exact(item, ['id', 'name', 'color', 'opacity', ...appearanceKeys, ...(Object.hasOwn(item || {}, 'blur') ? ['blur'] : []), ...(!published ? ['visibility'] : [])])
      || !SHAPE_ID.test(item.id) || ids.has(item.id)
      || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 48 || /[\u0000-\u001f\u007f]/u.test(item.name)
      || !/^#[0-9a-f]{6}$/iu.test(item.color) || !Number.isFinite(item.opacity) || item.opacity < 0 || item.opacity > 1
      || Object.hasOwn(item, 'grain') && (!Number.isFinite(item.grain) || item.grain < 0 || item.grain > 1)
      || Object.hasOwn(item, 'blur') && (!Number.isFinite(item.blur) || item.blur < 0 || item.blur > 12)
      || !published && !['PRIVATE', 'PUBLIC'].includes(item.visibility)) return false;
    ids.add(item.id); return true;
  });
}
export const createShapePresentation = (id, index = 0) => ({ id, open: true,
  frame: { left: 120 + index * 24, top: 120 + index * 24, width: 288, height: 288 } });
// A new cell starts as a faint grey that shows on light and dark pages alike.
export const STARTING_CELL_FILL = Object.freeze({ color: '#808080', opacity: 0.25 });
// The first colour chosen for a starting cell shows in full, and so does one
// chosen for a clear cell. Otherwise its opacity is the maker's own.
export function chosenCellFill(shape, patch) {
  const untouched = shape.color.toLowerCase() === STARTING_CELL_FILL.color && shape.opacity === STARTING_CELL_FILL.opacity;
  const unseen = shape.opacity === 0;
  return (untouched || unseen) && patch?.color && !('opacity' in patch) ? { ...patch, opacity: 1 } : patch;
}
// A rectangle that paints nothing: no fill, no grain and no outline.
export const isEmptyShape = shape => shape.opacity === 0 && !shape.grain && !(shape.outline?.width > 0);
export const projectShapes = items => structuredClone(items.filter(item => item.visibility === 'PUBLIC').map(({ visibility, ...item }) => item));
export { restoreModuleRecords as restoreShapes } from '../saving/domain/restoreModuleRecords.js';
