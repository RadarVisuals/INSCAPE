import { MIN_COMPOSITION_CELL_SIZE, CELL_TEXT_WINDOW_LIMITS, SHAPE_WINDOW_LIMITS } from '../../studio/composition/editorCellGeometry.js';
import { validCanvasArea } from '../../studio/saving/domain/canvasArea.js';
import { MAX_TEXT_MODULES, TEXT_ID, exact } from '../../studio/text/domain/article.js';
import { MAX_IMAGE_MODULES, IMAGE_MODULE_ID } from '../../studio/image/imageModule.js';
import { MAX_SHAPES, SHAPE_ID } from '../../studio/shape/shapes.js';
import { MAX_KEEPER_DOCKS, KEEPER_ID } from '../../keeper/keeper.js';

const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const maximumWindowSize = 16384;
export const TEXT_WINDOW_LIMITS = Object.freeze({ minimumWidth: 180, minimumHeight: 24, maximumWidth: maximumWindowSize, maximumHeight: maximumWindowSize });
export { MIN_COMPOSITION_CELL_SIZE, CELL_TEXT_WINDOW_LIMITS, SHAPE_WINDOW_LIMITS };
const position = value => exact(value, ['left', 'top']) && number(value.left, -16384, 16384) && number(value.top, -16384, 16384);
const validFrame = (value, minimumWidth, minimumHeight) => exact(value, ['left', 'top', 'width', 'height'])
  && number(value.left, -16384, 16384) && number(value.top, -16384, 16384)
  && number(value.width, minimumWidth, maximumWindowSize) && number(value.height, minimumHeight, maximumWindowSize);

// Where every module sits on the canvas. The modules' content lives in their
// own lists (texts, imageModules, shapes, companions). The limits hold per page.
export function isValidCanvasLayout(value, cells = [], { published = false, pages = 1 } = {}) {
  if (!exact(value, [], ['area', ...(published ? [] : ['lockedLayerIds']), 'texts', 'imageModules', 'shapes', 'companions'])) return false;
  if (Object.hasOwn(value, 'lockedLayerIds') && (!Array.isArray(value.lockedLayerIds)
    || value.lockedLayerIds.length > (MAX_IMAGE_MODULES + MAX_SHAPES + MAX_TEXT_MODULES) * pages
    || new Set(value.lockedLayerIds).size !== value.lockedLayerIds.length
    || value.lockedLayerIds.some(id => typeof id !== 'string' || ![IMAGE_MODULE_ID, SHAPE_ID, TEXT_ID].some(pattern => pattern.test(id))))) return false;
  if (Object.hasOwn(value, 'area') && !validCanvasArea(value.area)) return false;
  if (Object.hasOwn(value, 'companions')) {
    if (!Array.isArray(value.companions) || value.companions.length > MAX_KEEPER_DOCKS) return false;
    const ids = new Set();
    for (const item of value.companions) {
      if (!exact(item, ['id', 'position']) || typeof item.id !== 'string' || !KEEPER_ID.test(item.id) || ids.has(item.id) || !position(item.position)) return false;
      ids.add(item.id);
    }
  }
  if (Object.hasOwn(value, 'shapes')) {
    if (!Array.isArray(value.shapes) || value.shapes.length > MAX_SHAPES * pages) return false;
    const ids = new Set();
    for (const item of value.shapes) {
      const frame = item?.frame;
      if (!exact(item, ['id', 'open', 'frame']) || !SHAPE_ID.test(item.id) || ids.has(item.id)
        || typeof item.open !== 'boolean' || !exact(frame, ['left', 'top', 'width', 'height'])
        || !position({ left: frame.left, top: frame.top })
        || !number(frame.width, SHAPE_WINDOW_LIMITS.minimumWidth, SHAPE_WINDOW_LIMITS.maximumWidth)
        || !number(frame.height, SHAPE_WINDOW_LIMITS.minimumHeight, SHAPE_WINDOW_LIMITS.maximumHeight)) return false;
      ids.add(item.id);
    }
  }
  if (Object.hasOwn(value, 'imageModules')) {
    if (!Array.isArray(value.imageModules) || value.imageModules.length > MAX_IMAGE_MODULES * pages) return false;
    const ids = new Set();
    for (const item of value.imageModules) {
      if (!exact(item, ['id', 'open', 'position']) || !IMAGE_MODULE_ID.test(item.id) || ids.has(item.id)
        || typeof item.open !== 'boolean' || !position(item.position)) return false;
      ids.add(item.id);
    }
  }
  if (Object.hasOwn(value, 'texts')) {
    if (!Array.isArray(value.texts) || value.texts.length > MAX_TEXT_MODULES * pages) return false;
    const ids = new Set();
    for (const item of value.texts) {
      const inCell = cells.some(cell => Array.isArray(cell?.members) && cell.members.includes(item?.id));
      const limits = inCell ? CELL_TEXT_WINDOW_LIMITS : TEXT_WINDOW_LIMITS;
      if (!exact(item, ['id', 'open', 'frame']) || !TEXT_ID.test(item.id) || ids.has(item.id)
        || typeof item.open !== 'boolean' || !validFrame(item.frame, limits.minimumWidth, limits.minimumHeight)) return false;
      ids.add(item.id);
    }
  }
  return true;
}

export function assertCanvasLayout(value) {
  if (!isValidCanvasLayout(value)) throw new TypeError('Invalid public canvas');
  return value;
}

export function createDefaultCanvasLayout() {
  return {};
}

export function createTextPresentation(id, index = 0) {
  return { id, open: true, frame: { left: 120 + index * 24, top: 80 + index * 24, width: 720, height: 680 } };
}
