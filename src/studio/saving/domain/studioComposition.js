import { createImagePresentation } from '../../image/imageModule.js';
import { createTextPresentation } from '../../../publication/domain/canvasLayout.js';
import { createCompositionEditorDocument, reconcileCompositionCells } from '../../composition/compositionEditorDocument.js';
import { applyCompositionLayout, COMPOSITION_LAYOUT_DEFAULTS } from '../../composition/compositionLayoutGenerator.js';
import { createShapePresentation } from '../../shape/shapes.js';
import { artworkLayers } from './artworkLayers.js';
import { assertValidStudioDraft, createBlankCompositionDraft } from './studioDraft.js';
import { CANVAS_START_SIZES, validCanvasArea } from './canvasArea.js';

export function createStudioComposition(layout, size = CANVAS_START_SIZES.landscape) {
  const area = { left: 0, top: 0, width: size?.width, height: size?.height };
  if (!validCanvasArea(area)) throw new Error('Use a canvas size of whole pixels between 1 and 16384.');
  const blank = createCompositionEditorDocument();
  if (layout === 'bento') return reconcileCompositionCells(blank, applyCompositionLayout(blank, { ...COMPOSITION_LAYOUT_DEFAULTS, width: area.width, height: area.height }, 1));
  if (layout !== 'canvas') throw new Error('Choose Canvas or Bento.');
  return { ...blank, canvas: { ...blank.canvas, area } };
}

export function createStudioDraft(profileAddress, layout = 'canvas', size) {
  const { version, ...content } = createStudioComposition(layout, size);
  return { ...createBlankCompositionDraft(profileAddress), ...content };
}

// Read boundary for saved drafts. A draft without cells gets the blank canvas
// layout filled in; every module keeps or receives its place on the canvas.
export function currentStudioDraft(input, livePresentation) {
  if (Array.isArray(input?.cells)) return assertValidStudioDraft(input);
  const outer = assertValidStudioDraft(input);
  const { version, ...blank } = createStudioComposition('canvas');
  const next = { ...blank, ...outer };
  const presentation = { ...blank.canvas, ...outer.canvas, ...livePresentation };
  const defaults = { shapes: createShapePresentation, texts: createTextPresentation, imageModules: createImagePresentation };
  for (const key of Object.keys(defaults)) {
    const items = outer[key] || [];
    next[key] = items;
    const positions = new Map(((livePresentation || outer.canvas)?.[key] || []).map(item => [item.id, item]));
    presentation[key] = items.map((item, index) => positions.get(item.id) || defaults[key](item.id, index));
  }
  next.canvas = presentation;
  next.artworkLayers = artworkLayers(outer);
  return assertValidStudioDraft(next);
}
