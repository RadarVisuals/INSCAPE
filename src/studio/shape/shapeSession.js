import { canvasArea, canvasAreaBounds } from '../saving/domain/canvasArea.js';
import { artworkLayers } from '../saving/domain/artworkLayers.js';
import { gridShapeFrame } from './gridShapeGeometry.js';
import { MAX_SHAPES, validShapes, createShapePresentation } from './shapes.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';
import { clampSpacePosition } from '../editor/spaceGeometry.js';

function commit(store, profile, draft, label) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  if (!validShapes(draft.shapes)) throw new Error('The shape settings are invalid.');
  if (!store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration(), historyLabel: label }))
    throw new Error('The shape could not be saved. Your saved work is unchanged; try again.');
}
export function addShape(store, profile, placed, source = null) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft();
  if ((draft.shapes?.length || 0) >= MAX_SHAPES) throw new Error('At most 32 shapes are supported.');
  if (source && !draft.shapes?.some(item => JSON.stringify(item) === JSON.stringify(source))) throw new Error('This shape changed. Try again.');
  const kind = placed?.kind ?? 'rectangle';
  if (!source && !['rectangle', 'grid'].includes(kind)) throw new Error('Choose Rectangle or Grid.');
  const appearance = kind === 'grid' ? { kind, grid: { spacing: 24, lineWidth: 1 }, color: '#b8b8b8', opacity: .4 }
    : kind === 'texture' ? { kind, texture: { scale: 1 }, color: '#ffffff', opacity: .25 }
      : { color: '#808080', opacity: 1 };
  const name = kind === 'grid' ? 'Lines' : kind === 'texture' ? 'Texture' : 'Shape';
  const record = { ...(source || { name: `${name} ${(draft.shapes?.length || 0) + 1}`, ...appearance, visibility: 'PUBLIC' }), id: `shape:${crypto.randomUUID()}` };
  if (source) record.name = `${source.name.slice(0, 43)} copy`;
  const layout = placed?.canvas || draft.canvas || createDefaultCanvasLayout();
  const original = source && layout.shapes?.find(item => item.id === source.id);
  const presentation = original ? { ...structuredClone(original), id: record.id, open: true } : createShapePresentation(record.id);
  if (!original && placed?.size) {
    const { width, height } = placed.size;
    if (![width, height].every(value => Number.isFinite(value) && value >= 8 && value <= 3984))
      throw new Error('Choose a rectangle size inside the editing limits.');
    presentation.frame = { ...presentation.frame, width, height };
  }
  if (!original && record.kind === 'grid') presentation.frame = gridShapeFrame(presentation.frame, record.grid.spacing, { bounds: { right: presentation.frame.left + 3984, bottom: presentation.frame.top + 3984 } });
  const position = original ? { left: original.frame.left + 24, top: original.frame.top + 24 } : placed?.position || presentation.frame;
  presentation.frame = { ...presentation.frame, ...clampSpacePosition(position, presentation.frame, canvasAreaBounds(canvasArea(layout))) };
  // Without an order of its own a canvas paints shapes under works; a new shape is seen on top.
  const order = [...artworkLayers(draft), record.id];
  commit(store, profile, { ...draft, shapes: [...(draft.shapes || []), record], artworkLayers: order,
    canvas: { ...layout, shapes: [...(layout.shapes || []), presentation] } }, source ? 'Duplicate Shape' : 'Add Shape');
  return record.id;
}
export function editShape(store, profile, expected, changes, presentation) {
  const draft = store.getDraft();
  if (!draft.shapes?.some(item => JSON.stringify(item) === JSON.stringify(expected))) throw new Error('This shape changed. Try again.');
  const shapes = draft.shapes.map(item => item.id === expected.id ? { ...item, ...changes, id: item.id } : item);
  let canvas = draft.canvas;
  if (expected.kind === 'grid' && changes.grid && changes.grid.spacing !== expected.grid.spacing && validShapes(shapes)) {
    canvas = presentation || canvas;
    canvas = { ...canvas, shapes: canvas.shapes.map(item => item.id === expected.id
      ? { ...item, frame: gridShapeFrame(item.frame, changes.grid.spacing) } : item) };
  }
  commit(store, profile, { ...draft, shapes, ...(canvas ? { canvas: canvas } : {}) }, 'Edit Shape');
}
export function prepareShapeResize(draft, { expected, gridScale }) {
  if (!draft.shapes?.some(item => JSON.stringify(item) === JSON.stringify(expected))) throw new Error('This shape changed during resizing. Try again.');
  if (expected.kind === 'grid' && gridScale != null) {
    const spacing = expected.grid.spacing * gridScale;
    if (!Number.isFinite(spacing) || spacing < 8 || spacing > 512) throw new Error('Line spacing must stay between 8 and 512.');
    return { ...draft, shapes: draft.shapes.map(item => item.id === expected.id ? { ...item, grid: { ...item.grid, spacing } } : item) };
  }
  return draft;
}
