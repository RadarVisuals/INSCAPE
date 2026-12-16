import { createImagePresentation } from '../../image/imageModule.js';
import { createTextPresentation } from '../../../publication/domain/canvasLayout.js';
import { createCompositionEditorDocument, reconcileCompositionCells } from '../../composition/compositionEditorDocument.js';
import { applyCompositionLayout, COMPOSITION_LAYOUT_DEFAULTS } from '../../composition/compositionLayoutGenerator.js';
import { COMPOSITION_STARTERS, applyCompositionStarter } from '../../composition/compositionStarters.js';
import { createShapePresentation } from '../../shape/shapes.js';
import { artworkLayers } from './artworkLayers.js';
import { assertValidStudioDraft, createBlankCompositionDraft } from './studioDraft.js';
import { CANVAS_START_SIZE, validCanvasArea } from './canvasArea.js';
import { PAGE_SIZE } from '../../composition/compositionPages.js';

// A scape starts empty, as a plain grid, or from one of the ready-made templates.
export function createStudioComposition(start = 'empty', size = CANVAS_START_SIZE) {
  const area = { left: 0, top: 0, width: size?.width, height: size?.height };
  if (!validCanvasArea(area)) throw new Error('Use a canvas size of whole pixels between 1 and 16384.');
  const blank = createCompositionEditorDocument();
  if (start === 'empty') return { ...blank, canvas: { ...blank.canvas, area } };
  // A grid is a page, and every page has the same fixed size.
  if (start === 'grid') return reconcileCompositionCells(blank, applyCompositionLayout(blank, { ...COMPOSITION_LAYOUT_DEFAULTS, ...PAGE_SIZE }, 1));
  if (!COMPOSITION_STARTERS.some(item => item.id === start)) throw new Error('Choose a template to start from.');
  return reconcileCompositionCells(blank, applyCompositionStarter(blank, start));
}

export function createStudioDraft(profileAddress, start = 'empty', size) {
  const { version, ...content } = createStudioComposition(start, size);
  return { ...createBlankCompositionDraft(profileAddress), ...content };
}

// Read boundary for saved drafts. A draft without cells gets the blank canvas
// layout filled in; every module keeps or receives its place on the canvas.
export function currentStudioDraft(input, livePresentation) {
  if (Array.isArray(input?.cells)) return assertValidStudioDraft(input);
  const outer = assertValidStudioDraft(input);
  const { version, ...blank } = createStudioComposition();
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
