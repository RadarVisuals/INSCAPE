import { validSlides, pruneSwipeLinks, slideCount } from './cellSlides.js';
import {
  compositionReadingOrder, progressiveCompositionFrames, COMPOSITION_READING_WIDTH,
  responsiveCellImage, responsiveCellImages, responsiveImageHeight, responsiveImageFrame,
  responsiveCellArtwork, responsiveArtworkHeight, responsiveArtworkFrames,
} from './compositionResponsiveImages.js';
import { MIN_COMPOSITION_CELL_SIZE, editorCellWindow, projectCompositionCellMembers, positionCompositionMembers, compositionMemberAnchor } from './editorCellGeometry.js';
import { validShapes, validShapeOutline, projectShapes, restoreShapes, isEmptyShape } from '../shape/shapes.js';
import { validImageModules, projectImageModules, restoreImageModules, imageSizeLimits } from '../image/imageModule.js';
import { validTextModules, projectTextModules, restoreTextModules, exact, ARTICLE_FONTS, safeArticleLink } from '../text/domain/article.js';
import { createDefaultCanvasLayout, isValidCanvasLayout, TEXT_WINDOW_LIMITS, CELL_TEXT_WINDOW_LIMITS, SHAPE_WINDOW_LIMITS } from '../../publication/domain/canvasLayout.js';
import { validScapeColor, validScapeView } from './scapeFraming.js';
import { cellScape, validCompositionLinks } from '../../publication/domain/compositionLinks.js';
import { artworkLayers, layerIds, validArtworkLayers, reconcileArtworkLayers } from '../saving/domain/artworkLayers.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { validCompositionArrangement, pruneCompositionArrangement } from './compositionArrangement.js';
import { MIN_CROP_PROJECTION_ZOOM } from '../../artwork/focus/focusCrop.js';
import { isValidProfileTileLayout, isValidProfilePicture, PROFILE_TILES } from './profileTileLayout.js';
import { validDetailsSource } from './nftDetails.js';
import { pageCount, validCompositionPages, reconcileCompositionPages } from './compositionPageRecords.js';

export const COMPOSITION_CELL_LIMIT = 16;
export { MIN_COMPOSITION_CELL_SIZE };
export function compositionModuleLimits(id, inCell = true) {
  if (id.startsWith('text:')) return inCell ? CELL_TEXT_WINDOW_LIMITS : TEXT_WINDOW_LIMITS;
  return id.startsWith('image:') ? imageSizeLimits(inCell) : SHAPE_WINDOW_LIMITS;
}
export function compositionModuleSizeReason(id, frame, inCell = true) {
  const limits = compositionModuleLimits(id, inCell);
  const name = id.startsWith('image:') ? 'Image' : id.startsWith('text:') ? 'Text' : 'Shape';
  return ['width', 'height'].some(axis => !Number.isFinite(frame[axis])
    || frame[axis] < limits[axis === 'width' ? 'minimumWidth' : 'minimumHeight']
    || frame[axis] > limits[axis === 'width' ? 'maximumWidth' : 'maximumHeight'])
    ? `${name} needs a frame between ${limits.minimumWidth} \u00d7 ${limits.minimumHeight} and ${limits.maximumWidth} \u00d7 ${limits.maximumHeight} px. Enlarge the cell or resize its contents first.` : null;
}

// A cell's own size limits. Its works shrink and grow along with it and stop
// at their own limits, so they never decide how small or large the cell gets.
export function compositionCellSizeLimits() {
  return { ...SHAPE_WINDOW_LIMITS,
    minimumWidth: MIN_COMPOSITION_CELL_SIZE.width, minimumHeight: MIN_COMPOSITION_CELL_SIZE.height };
}
export function compositionCellResizeReason(value, id, nextFrame) {
  const frame = compositionModuleWindow(value, id), cell = value.cells.find(cell => cell.id === id);
  const frames = Object.fromEntries((cell?.members || []).map(member => [member, compositionModuleWindow(value, member)]));
  const projected = projectCompositionCellMembers(frame, nextFrame, frames, cell || {});
  for (const [member, content] of Object.entries(projected)) {
    const reason = compositionModuleSizeReason(member, content);
    if (reason) return reason;
  }
  return compositionModuleSizeReason(id, nextFrame);
}
const keys = ['shapes', 'imageModules', 'texts'];
const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idsOf = value => keys.flatMap(key => value[key].map(item => item.id));
const validWindow = v => exact(v, ['left', 'top', 'width', 'height']) && number(v.left, -16384, 16384)
  && number(v.top, -16384, 16384) && number(v.width, 1, 16384) && number(v.height, 1, 16384);

export const validCompositionMemberAnchor = (anchor, members) => exact(anchor, ['members', 'alignX', 'alignY', 'paddingX', 'paddingY'])
  && Array.isArray(anchor.members) && anchor.members.length > 0 && new Set(anchor.members).size === anchor.members.length
  && anchor.members.every(id => members.includes(id)) && ['left', 'center', 'right'].includes(anchor.alignX)
  && ['top', 'center', 'bottom'].includes(anchor.alignY) && number(anchor.paddingX, 0, 512) && number(anchor.paddingY, 0, 512);

export function withCompositionMemberAnchors(cell, anchors) {
  const { memberAnchors: _previous, ...rest } = cell;
  return anchors.length ? { ...rest, memberAnchors: anchors } : rest;
}

// Native Image dimensions belong to the image record; Text/Shape dimensions
// belong to their existing Space presentation. There is no second cell rect.
export function compositionModuleWindow(value, id) {
  return editorCellWindow(value.canvas, id, value) ?? null;
}
export function withCompositionModuleWindow(value, id, window) {
  if (!validWindow(window)) throw new Error('Choose a valid layer position and size.');
  const reason = compositionModuleSizeReason(id, window, value.cells.some(cell => cell.members.includes(id)));
  if (reason) throw new Error(reason);
  const key = keys.find(key => value[key]?.some(item => item.id === id));
  if (!key) throw new Error('This layer is no longer available.');
  const image = key === 'imageModules';
  const entries = value.canvas[key] || [];
  const previous = entries.find(item => item.id === id);
  const base = previous || { id, open: true };
  const placement = image ? { ...base, position: { left: window.left, top: window.top } } : { ...base, frame: { ...window } };
  return { ...value, ...(image ? { imageModules: value.imageModules.map(item => item.id === id
    ? { ...item, width: Math.round(window.width), height: Math.round(window.height) } : item) } : {}),
  canvas: { ...value.canvas, [key]: previous ? entries.map(item => item === previous ? placement : item) : [...entries, placement] } };
}
export function validCompositionInnerLines(lines) {
  if (lines?.hidden !== true) return validShapeOutline(lines);
  const { hidden: _hidden, ...outline } = lines;
  return validShapeOutline(outline);
}

export const visibleCompositionInnerLines = lines => lines?.hidden ? null : lines;

// Cell layout is part of a Studio document, alongside the ordinary module
// records. The public composition envelope adds its own exact key/version
// boundary; authoring uses these same content rules inside the profile draft.
export const COMPOSITION_LAYOUT_KEYS = ['cells', 'font', 'texture', 'frameOpacity', 'frameColor', 'backgroundColor', 'bentoColor', 'frameRadius', 'links', 'arrangement', 'bento', 'showFrame', 'innerLines', 'stackOrder', 'pages'];
const COMPOSITION_RECORD_KEYS = ['canvas', 'imageModules', 'texts', 'shapes', 'artworkLayers'];
export function compositionDocumentFields(value) {
  return { version: 3, ...Object.fromEntries([...COMPOSITION_RECORD_KEYS, ...COMPOSITION_LAYOUT_KEYS]
    .filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])) };
}

export function validCompositionEditorDocument(value, published = false) {
  return exact(value, ['version', ...COMPOSITION_RECORD_KEYS, 'cells'], COMPOSITION_LAYOUT_KEYS.filter(key => key !== 'cells'))
    && value.version === 3 && !value.canvas?.companions?.length
    && validCompositionArtwork(value, published);
}

const CELLS_PER_PAGE = 32;
export function validCompositionArtwork(value, published = false) {
  const pages = pageCount(value);
  if (!value || Object.hasOwn(value, 'stackOrder') && value.stackOrder !== 'manual'
    || !Array.isArray(value.cells) || value.cells.length > CELLS_PER_PAGE * pages
    || !isValidCanvasLayout(value.canvas, value.cells, { published, pages })
    || !validShapes(value.shapes, published, pages) || !validImageModules(value.imageModules, published, { minimumCropZoom: MIN_CROP_PROJECTION_ZOOM, pages,
      isCellMember: id => value.cells.some(cell => Array.isArray(cell?.members) && cell.members.includes(id)) })
    || !validTextModules(value.texts, published, pages)
    || !validArtworkLayers(value.artworkLayers, value, published)
    || ['frameColor', 'backgroundColor', 'bentoColor'].some(key => Object.hasOwn(value, key) && value[key] !== null && (typeof value[key] !== 'string' || !/^#[0-9a-f]{6}$/iu.test(value[key])))
    || Object.hasOwn(value, 'links') && !validCompositionLinks(value.links)
    || Object.hasOwn(value, 'font') && value.font !== null && !ARTICLE_FONTS.some(font => font.id === value.font)
    || Object.hasOwn(value, 'texture') && value.texture !== null && !validPageTexture(value.texture)
    || Object.hasOwn(value, 'frameOpacity') && !number(value.frameOpacity, 0, 1)
    || Object.hasOwn(value, 'frameRadius') && !number(value.frameRadius, 0, 160)
    || Object.hasOwn(value, 'showFrame') && typeof value.showFrame !== 'boolean'
    || Object.hasOwn(value, 'innerLines') && value.innerLines !== null && !validCompositionInnerLines(value.innerLines)
    || Object.hasOwn(value, 'bento') && (!exact(value.bento, ['gap', 'padding']) || ![value.bento.gap, value.bento.padding].every(n => Number.isInteger(n) && number(n, 0, 256)))) return false;
  const all = new Set(idsOf(value)), cellIds = new Set(), members = new Set();
  for (const key of keys) {
    const placed = value.canvas[key] || [];
    if (placed.length !== value[key].length || placed.some(item => !value[key].some(record => record.id === item.id))) return false;
  }
  for (const cell of value.cells) {
    if (!exact(cell, ['id', 'members', 'mobile'], ['radius', 'content', 'contentLayout', 'lockedMembers', 'slides', 'swipeLink', 'swipeDirection', 'memberAnchors', 'clipContent', 'grainOverContent', 'fitText', 'singleLine', 'tile', 'profileLayout', 'picture', 'details', 'strips', 'href', 'captions', 'scapeView', 'scapeColor'])
      || cellIds.has(cell.id)
      || !value.shapes.some(item => item.id === cell.id && !item.kind) || !Array.isArray(cell.members)
      || Object.hasOwn(cell, 'radius') && !number(cell.radius, 0, 160)
      || Object.hasOwn(cell, 'singleLine') && typeof cell.singleLine !== 'boolean'
      || Object.hasOwn(cell, 'tile') && !PROFILE_TILES.includes(cell.tile)
      || Object.hasOwn(cell, 'profileLayout') && (cell.tile !== 'profile' || !isValidProfileTileLayout(cell.profileLayout))
      || Object.hasOwn(cell, 'picture') && (cell.tile !== 'picture' || !isValidProfilePicture(cell.picture))
      || Object.hasOwn(cell, 'details') && !validDetailsSource(cell)
      || Object.hasOwn(cell, 'strips') && (cell.strips !== true || cell.slides || cell.tile || cell.details)
      || Object.hasOwn(cell, 'href') && !safeArticleLink(cell.href)
      || Object.hasOwn(cell, 'captions') && !validCaptions(cell)
      || Object.hasOwn(cell, 'grainOverContent') && typeof cell.grainOverContent !== 'boolean'
    || Object.hasOwn(cell, 'clipContent') && typeof cell.clipContent !== 'boolean'
      || Object.hasOwn(cell, 'content') && cell.content !== null && !value.links?.some(link => link.id === cell.content)
      || !exact(cell.mobile, ['columns', 'height'], ['placements', 'referenceWidth', 'autoHeight']) || ![1, 2].includes(cell.mobile.columns)
      || Object.hasOwn(cell.mobile, 'autoHeight') && typeof cell.mobile.autoHeight !== 'boolean'
      || Object.hasOwn(cell.mobile, 'referenceWidth') && !number(cell.mobile.referenceWidth, 1, 16384)
      || !Number.isInteger(cell.mobile.height) || !number(cell.mobile.height, 80, 1200)) return false;
    if (!validSlides(cell)) return false;
    if (Object.hasOwn(cell, 'scapeView') && (!cellScape(value, cell) || !validScapeView(cell.scapeView))) return false;
    if (Object.hasOwn(cell, 'scapeColor') && (!cellScape(value, cell) || !validScapeColor(cell.scapeColor))) return false;
    if (cellScape(value, cell) && !cellIsFree({ ...cell, content: null })) return false;
    cellIds.add(cell.id);
    if (Object.hasOwn(cell, 'contentLayout') && (!exact(cell.contentLayout, ['padding', 'alignX', 'alignY'])
      || !number(cell.contentLayout.padding, 0, 128) || !['left', 'center', 'right'].includes(cell.contentLayout.alignX)
      || !['top', 'center', 'bottom'].includes(cell.contentLayout.alignY))) return false;
    for (const id of cell.members) {
      if (!all.has(id) || id === cell.id || members.has(id)) return false;
      members.add(id);
    }
    if (Object.hasOwn(cell, 'lockedMembers') && (!Array.isArray(cell.lockedMembers) || new Set(cell.lockedMembers).size !== cell.lockedMembers.length
      || cell.lockedMembers.some(id => !cell.members.includes(id)))) return false;
    if (Object.hasOwn(cell, 'fitText') && (!Array.isArray(cell.fitText) || new Set(cell.fitText).size !== cell.fitText.length
      || cell.fitText.some(id => !cell.members.includes(id) || !value.texts.some(text => text.id === id)))) return false;
    if (Object.hasOwn(cell, 'memberAnchors')) {
      if (!Array.isArray(cell.memberAnchors) || cell.memberAnchors.some(anchor => !validCompositionMemberAnchor(anchor, cell.members))) return false;
      const anchored = cell.memberAnchors.flatMap(anchor => anchor.members);
      if (new Set(anchored).size !== anchored.length) return false;
    }
    if (Object.hasOwn(cell.mobile, 'placements')) {
      const placed = new Set();
      if (!Array.isArray(cell.mobile.placements)) return false;
      for (const item of cell.mobile.placements) {
        if (!exact(item, ['id', 'frame']) || !cell.members.includes(item.id) || placed.has(item.id) || !validWindow(item.frame)) return false;
        placed.add(item.id);
      }
    }
  }
  const counts = new Map();
  for (const cell of value.cells.filter(cell => cell.swipeLink)) {
    if (counts.has(cell.swipeLink) && counts.get(cell.swipeLink) !== cell.slides.length) return false;
    counts.set(cell.swipeLink, cell.slides.length);
  }
  if ([...cellIds].some(id => members.has(id))) return false;
  if (Object.hasOwn(value, 'pages') && !validCompositionPages(value, CELLS_PER_PAGE)) return false;
  return !Object.hasOwn(value, 'arrangement') || validCompositionArrangement(value.arrangement, value.cells);
}
export function assertCompositionEditorDocument(value) {
  if (!validCompositionEditorDocument(value)) throw new Error('The Grid cells or artwork are invalid. Your saved work is unchanged.');
  return value;
}
const filterLayout = (canvas, allowed) => ({ ...canvas, ...Object.fromEntries(keys.map(key => [key, (canvas[key] || []).filter(item => allowed.has(item.id))])) });
const privateCells = value => value.cells.filter(cell => value.shapes.find(item => item.id === cell.id)?.visibility === 'PRIVATE');
export const pruneCellMembers = (cell, allowed) => {
  const members = cell.members.filter(id => allowed.has(id)), included = new Set(members);
  return { ...withCompositionMemberAnchors(cell, (cell.memberAnchors || []).map(anchor => ({ ...anchor,
    members: anchor.members.filter(id => included.has(id)) })).filter(anchor => anchor.members.length)), members,
  ...(cell.slides ? { slides: cell.slides.map(slide => slide.filter(id => included.has(id))) } : {}),
  ...(cell.lockedMembers ? { lockedMembers: cell.lockedMembers.filter(id => included.has(id)) } : {}),
  ...(cell.fitText ? { fitText: cell.fitText.filter(id => included.has(id)) } : {}),
  mobile: { ...cell.mobile, ...(cell.mobile.placements ? { placements: cell.mobile.placements.filter(item => included.has(item.id)) } : {}) } };
};
export function projectCompositionEditorDocument(value) {
  const hidden = new Set(privateCells(value).flatMap(cell => [cell.id, ...cell.members]));
  const project = (items, fn) => fn(items.filter(item => !hidden.has(item.id)).map(item => ({ ...item, visibility: item.visibility || 'PUBLIC' })));
  const records = { shapes: project(value.shapes, projectShapes), imageModules: project(value.imageModules, projectImageModules), texts: project(value.texts, projectTextModules) };
  const allowed = new Set(idsOf(records));
  const cells = pruneSwipeLinks(value.cells.filter(cell => allowed.has(cell.id)).map(cell => pruneCellMembers(cell, allowed)));
  const canvas = filterLayout(value.canvas, allowed);
  delete canvas.lockedLayerIds;
  delete canvas.companions;
  const projected = { ...compositionDocumentFields(value), ...records, cells, canvas: canvas,
    artworkLayers: layerIds(artworkLayers(value)).filter(id => allowed.has(id)),
    ...(value.arrangement ? { arrangement: pruneCompositionArrangement(value.arrangement, cells.map(cell => cell.id)) } : {}),
    ...(value.links ? { links: value.links.filter(link => cells.some(cell => cell.content === link.id)) } : {}) };
  return structuredClone(reconcileCompositionPages(projected));
}
export const restoreCompositionEditorDocument = value => ({ ...structuredClone(value),
  canvas: { ...createDefaultCanvasLayout(), ...structuredClone(value.canvas) }, shapes: restoreShapes(value.shapes),
  imageModules: restoreImageModules(value.imageModules), texts: restoreTextModules(value.texts) });

export function createCompositionEditorDocument() {
  const canvas = createDefaultCanvasLayout();
  canvas.area = { left: 0, top: 0, width: 1440, height: 900 };
  for (const key of keys) canvas[key] = [];
  return { version: 3, canvas: canvas, imageModules: [], texts: [], shapes: [], artworkLayers: [], cells: [] };
}

// A link goes with the last cell that shows it.
function pruneUnusedLinks(value) {
  if (!value.links) return value;
  const { links, ...rest } = value;
  const used = links.filter(link => value.cells.some(cell => cell.content === link.id));
  if (used.length === links.length) return value;
  return used.length ? { ...rest, links: used } : rest;
}

// Deleting content prunes membership; changing a cell rect carries untouched
// children once. Explicit child transforms from a group gesture win unchanged.
export function reconcileCompositionCells(previous, candidate, { resizeContents = true, preserveMemberAnchors = false, moveContents = false } = {}) {
  const backgrounds = new Set(candidate.shapes.map(shape => shape.id));
  const previousIds = new Set(idsOf(previous)), candidateIds = new Set(idsOf(candidate));
  if (candidate.cells.some(cell => !backgrounds.has(cell.id) && !previous.cells.some(old => old.id === cell.id)
    || cell.members.some(id => !candidateIds.has(id) && !previousIds.has(id))))
    throw new Error('The cell refers to unavailable artwork.');
  const retained = new Set(candidate.cells.filter(cell => backgrounds.has(cell.id)).flatMap(cell => cell.members));
  // Deleting a cell also deletes its native contents. Merges explicitly transfer
  // members to a surviving cell, so those records remain owned and intact.
  const removed = new Set(previous.cells.filter(cell => !backgrounds.has(cell.id))
    .flatMap(cell => cell.members).filter(id => !retained.has(id)));
  const records = removed.size ? Object.fromEntries(keys.map(key => [key, candidate[key].filter(item => !removed.has(item.id))])) : null;
  let next = records ? { ...candidate, ...records, canvas: filterLayout(candidate.canvas, new Set(idsOf(records))) } : candidate;
  next = reconcileArtworkLayers(previous, next);
  const available = new Set(idsOf(next));
  next = { ...next, cells: pruneSwipeLinks(next.cells.filter(cell => next.shapes.some(shape => shape.id === cell.id)).map(cell => pruneCellMembers(cell, available))) };
  const contained = new Set(next.cells.flatMap(cell => cell.members));
  // Explicitly released members must meet their native Canvas minima.
  for (const id of previous.cells.flatMap(cell => cell.members)) {
    if (contained.has(id) || !available.has(id)) continue;
    const limits = compositionModuleLimits(id, false), frame = compositionModuleWindow(next, id);
    if (frame && (frame.width < limits.minimumWidth || frame.height < limits.minimumHeight))
      next = withCompositionModuleWindow(next, id, { ...frame, width: Math.max(frame.width, limits.minimumWidth), height: Math.max(frame.height, limits.minimumHeight) });
  }
  if (previous.bento) next = closeDeletedCells(previous, next);
  if (next.arrangement) next.arrangement = pruneCompositionArrangement(next.arrangement, next.cells.map(cell => cell.id));
  next = pruneUnusedLinks(next);
  for (const cell of next.cells) {
    const before = compositionModuleWindow(previous, cell.id), after = compositionModuleWindow(next, cell.id);
    if (!before || !after) continue;
    const parentChanged = !same(before, after);
    if (!parentChanged && !cell.memberAnchors?.length) continue;
    const oldCell = previous.cells.find(item => item.id === cell.id);
    const oldFrames = Object.fromEntries(cell.members.map(id => [id, compositionModuleWindow(previous, id)]));
    const currentFrames = Object.fromEntries(cell.members.map(id => [id, compositionModuleWindow(next, id)]));
    const expected = projectCompositionCellMembers(before, after, oldFrames, cell, { moveContents });
    const near = (a, b) => a && b && Object.keys(a).every(key => Math.abs(a[key] - b[key]) < 0.001);
    // A native free move releases the affected anchor in the same operation.
    // Changing a member's size keeps its anchor and centres the new bounds.
    const anchors = (cell.memberAnchors || []).filter(anchor => preserveMemberAnchors
      || !oldCell?.memberAnchors?.some(old => same(old, anchor))
      || !anchor.members.some(id => {
        const old = oldFrames[id], current = currentFrames[id];
        if (!old || !current || near(old, current)) return false;
        if (parentChanged) return !near(current, expected[id]);
        return old.width === current.width && old.height === current.height && (old.left !== current.left || old.top !== current.top);
      }));
    if (anchors.length !== (cell.memberAnchors || []).length) next = { ...next,
      cells: next.cells.map(item => item.id === cell.id ? withCompositionMemberAnchors(item, anchors) : item) };
    const anchored = new Set(anchors.flatMap(anchor => anchor.members));
    for (const id of cell.members) {
      if (anchored.has(id) || !resizeContents || !parentChanged || !oldFrames[id] || !same(oldFrames[id], currentFrames[id])) continue;
      // Use the surviving constraints: a released member is free from now on.
      next = withCompositionModuleWindow(next, id, expected[id]);
    }
    for (const anchor of anchors) {
      const positioned = parentChanged && oldCell?.memberAnchors?.some(old => same(old, anchor))
        ? expected : positionCompositionMembers(after, currentFrames, anchor);
      for (const id of anchor.members) {
        const frame = positioned[id];
        if (frame && !near(frame, compositionModuleWindow(next, id))) next = withCompositionModuleWindow(next, id, frame);
      }
    }
  }
  next = reconcileCompositionPages(next);
  if (!validCompositionArtwork(next)) throw new Error('The cells or artwork are invalid. Your saved work is unchanged.');
  return next;
}

// A closed grid has no holes: the neighbours along one whole side of a hole
// grow into it. Returns their grown frames, or null when no side fits exactly.
export function fillCompositionHole(frames, hole, gap) {
  const near = (a, b) => Math.abs(a - b) <= 1;
  for (const side of ['right', 'left', 'below', 'above']) {
    const across = side === 'right' || side === 'left';
    const trailing = side === 'right' || side === 'below';
    const [start, size, crossStart, crossSize] = across
      ? ['top', 'height', 'left', 'width']
      : ['left', 'width', 'top', 'height'];
    const touching = frames
      .filter(frame => trailing
        ? near(frame[crossStart], hole[crossStart] + hole[crossSize] + gap)
        : near(frame[crossStart] + frame[crossSize] + gap, hole[crossStart]))
      .filter(frame => frame[start] >= hole[start] - 1
        && frame[start] + frame[size] <= hole[start] + hole[size] + 1)
      .sort((a, b) => a[start] - b[start]);
    const follows = (frame, index) => !index
      || near(touching[index - 1][start] + touching[index - 1][size] + gap, frame[start]);
    const spans = touching.length
      && near(touching[0][start], hole[start])
      && near(touching.at(-1)[start] + touching.at(-1)[size], hole[start] + hole[size])
      && touching.every(follows);
    if (!spans) continue;
    return touching.map(frame => trailing
      ? { ...frame, [crossStart]: hole[crossStart], [crossSize]: frame[crossSize] + hole[crossSize] + gap }
      : { ...frame, [crossSize]: frame[crossSize] + hole[crossSize] + gap });
  }
  return null;
}

// The cells around a deleted one: those of its own page.
function cellsOnPageOf(previous, next, id) {
  const page = previous.pages?.find(item => item.layers.includes(id));
  if (!page) return next.cells;
  const { layers } = next.pages?.find(item => item.id === page.id) || page;
  return next.cells.filter(cell => layers.includes(cell.id));
}

// Merges already cover the space of the cells they remove, so they are left alone.
function closeDeletedCells(previous, next) {
  const gap = previous.bento.gap;
  const around = id => cellsOnPageOf(previous, next, id).map(cell => ({ id: cell.id, ...compositionModuleWindow(next, cell.id) }));
  const overlaps = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width
    && a.top < b.top + b.height && b.top < a.top + a.height;
  for (const gone of previous.cells.filter(cell => !next.cells.some(item => item.id === cell.id))) {
    const hole = compositionModuleWindow(previous, gone.id);
    if (!hole || around(gone.id).some(frame => overlaps(frame, hole))) continue;
    for (const { id, ...frame } of fillCompositionHole(around(gone.id), hole, gap) || []) {
      next = withCompositionModuleWindow(next, id, frame);
    }
  }
  return next;
}

// A short line per slide, such as a place or a year. Missing lines are empty.
export const CAPTION_LIMIT = 80;
const validCaptions = cell => Array.isArray(cell.captions) && cell.captions.length > 0
  && cell.captions.length <= slideCount(cell) && cell.captions.some(Boolean)
  && cell.captions.every(text => typeof text === 'string' && text.length <= CAPTION_LIMIT && !/[\u0000-\u001f\u007f]/u.test(text));

// Grain over the whole page: fine film grain or coarse concrete.
export const PAGE_TEXTURES = ['film', 'concrete'];
export const validPageTexture = texture => exact(texture, ['kind', 'strength'])
  && PAGE_TEXTURES.includes(texture.kind) && number(texture.strength, 0.02, 1);

// Whether a cell shows nothing yet, so a scape can take the whole of it.
export function cellIsFree(cell) {
  return !cell.members.length && !cell.tile && !cell.details && !cell.strips && !cell.content && !cell.slides && !cell.href;
}

// A scape fills its cell alone; every other cell also takes a text.
export const cellTakesText = (value, cell) => !cellScape(value, cell);

export function isEmptySpace(value, cell) {
  const shape = value.shapes.find(item => item.id === cell.id);
  return Boolean(shape && isEmptyShape(shape) && !cell.members.length && !cell.tile && !cell.details && !cell.strips && !cell.content && !cell.href);
}
// Stacked on a phone the page opens with the maker: the profile text goes
// first, unless the maker set the order by hand.
function profileFirst(value, cells) {
  if (value.stackOrder === 'manual') return cells;
  const profile = cells.filter(cell => cell.tile === 'profile');
  const rest = cells.filter(cell => cell.tile !== 'profile');
  return [...profile, ...rest];
}

// A scape tile keeps its cell's proportions, but on a phone never a sliver
// and never taller than the screen shows.
const scapeTileHeight = (cell, width) => width * Math.min(1.5, Math.max(0.5, cell.height / cell.width));

// On a phone every profile card is the same square, whatever its shape on the
// wide page: room for the words, with the first work still in sight.
const profileTileHeight = width => Math.max(240, Math.min(440, width));

export function compositionResponsiveLayout(value, viewportWidth) {
  const area = canvasArea(value.canvas);
  const mobile = value.bento && value.cells.length > 1 ? viewportWidth < COMPOSITION_READING_WIDTH * 2 : viewportWidth <= 640;
  const width = Math.min(viewportWidth, area.width), scale = width / area.width;
  const open = id => keys.some(key => value.canvas[key]?.some(item => item.id === id && item.open));
  let visible = value.cells.filter(cell => open(cell.id));
  const hidden = new Set(value.cells.filter(cell => !open(cell.id)).flatMap(cell => [cell.id, ...cell.members]));
  const windows = Object.fromEntries(idsOf(value).filter(id => open(id) && !hidden.has(id)).map(id => {
    const r = compositionModuleWindow(value, id);
    return [id, { left: (r.left - area.left) * scale, top: (r.top - area.top) * scale, width: r.width * scale, height: r.height * scale }];
  }));
  const originalGap = value.bento?.gap ?? 0;
  const gap = Math.min(originalGap * scale, Math.max(0, width - 2));
  const height = area.height * scale;
  const progressive = !mobile && scale < 1 && visible.length > 1 && value.bento
    ? progressiveCompositionFrames(value, visible, scale, gap, (cell, cellWidth) => {
      const original = compositionModuleWindow(value, cell.id), image = responsiveCellImage(value, cell), artwork = responsiveCellArtwork(value, cell);
      return cell.mobile.autoHeight === false ? cell.mobile.height
        : image ? responsiveImageHeight(image, cellWidth) : artwork ? responsiveArtworkHeight(artwork, cellWidth)
        : Math.max(80, original.height * cellWidth / original.width);
    }) : null;
  const stacked = Boolean(progressive && visible.some(cell => compositionModuleWindow(value, cell.id).width * scale < COMPOSITION_READING_WIDTH));
  let bottom = 0, rowTop = 0, column = 0, rowHeight = 0;
  const reflowed = mobile || stacked;
  // Deliberate empty space shapes a wide page; stacked on a phone it is only a gap.
  if (reflowed) {
    const reading = compositionReadingOrder(value, visible).filter(cell => !isEmptySpace(value, cell));
    visible = mobile ? profileFirst(value, reading) : reading;
  }
  const cells = visible.map(cell => {
    const original = compositionModuleWindow(value, cell.id);
    const images = responsiveCellImages(value, cell);
    const image = images[0];
    const artwork = responsiveCellArtwork(value, cell);
    let window = windows[cell.id];
    if (progressive) {
      window = progressive[cell.id]; windows[cell.id] = window;
      bottom = Math.max(bottom, window.top + window.height);
    } else if (mobile) {
      const columns = cell.mobile.columns;
      if (column + columns > 2) { rowTop += rowHeight + gap; column = 0; rowHeight = 0; }
      const cellWidth = columns === 2 ? width : (width - gap) / 2;
      const baseHeight = cell.singleLine ? original.height : image && cell.mobile.autoHeight !== false ? responsiveImageHeight(image, cellWidth)
        : artwork && cell.mobile.autoHeight !== false ? responsiveArtworkHeight(artwork, cellWidth)
        : cellScape(value, cell) && cell.mobile.autoHeight !== false ? scapeTileHeight(original, cellWidth)
        : cell.tile === 'profile' && cell.mobile.autoHeight !== false ? profileTileHeight(cellWidth)
        : mobile || cell.mobile.autoHeight === false ? cell.mobile.height : Math.max(80, original.height * scale);
      window = { left: column * (width + gap) / 2, top: rowTop, width: cellWidth,
        height: baseHeight };
      column += columns; rowHeight = Math.max(rowHeight, window.height); bottom = Math.max(bottom, window.top + window.height);
      if (column === 2) { rowTop += rowHeight + gap; column = 0; rowHeight = 0; }
      windows[cell.id] = window;
    }
    if (mobile || scale !== 1) {
      const frames = Object.fromEntries(cell.members.map(id => [id, compositionModuleWindow(value, id)]));
      // Reflow fits content to a new cell shape; proportional views shrink the
      // authored group with its cell while preserving the chosen alignment.
      const projected = projectCompositionCellMembers(original, window, frames, cell,
        { responsive: true, anchorScale: reflowed || cell.singleLine ? 1 : undefined });
      const artworkFrames = reflowed && artwork ? responsiveArtworkFrames(artwork, frames, original, window) : {};
      for (const id of cell.members) {
        if (!windows[id]) continue;
        const override = mobile && cell.mobile.placements?.find(item => item.id === id)?.frame;
        const overrideScale = window.width / (cell.mobile.referenceWidth || (cell.mobile.columns === 2 ? 390 : 189));
        let frame = override ? { left: window.left + override.left * overrideScale, top: window.top + override.top * overrideScale,
          width: override.width * overrideScale, height: override.height * overrideScale } : projected[id];
        // A desktop crop covering its cell remains cell-filling after reflow.
        // Position anchors must not shrink that viewport; explicit phone edits win.
        const alone = images.find(item => item.id === id);
        if (!override && reflowed && alone && (alone.fillsCell || !compositionMemberAnchor(cell, [id])))
          frame = responsiveImageFrame(alone, original, window);
        if (!override && artworkFrames[id] && !compositionMemberAnchor(cell, [id])) frame = artworkFrames[id];
        if (!override && id.startsWith('text:') && !compositionMemberAnchor(cell, [id])) {
          const oldWidth = frame.width, source = frames[id], fitted = cell.fitText?.includes(id);
          frame = { ...frame, width: fitted ? Math.min(source.width, window.width) : source.width / original.width * window.width,
            height: source.height * (reflowed || cell.singleLine ? window.height / original.height : scale),
            top: window.top + (source.top - original.top) * window.height / original.height };
          if (fitted) frame.left += (oldWidth - frame.width) / 2;
        }
        if (!override && cell.singleLine && id.startsWith('text:')) {
          const source = frames[id], anchor = compositionMemberAnchor(cell, [id]);
          const padding = anchor?.members.length === 1 ? anchor.paddingX : 0;
          const room = Math.max(1, window.width - padding * 2), width = Math.min(source.width, room);
          const position = anchor?.members.length === 1 ? { left: 0, center: .5, right: 1 }[anchor.alignX]
            : Math.max(0, Math.min(1, (source.left - original.left) / Math.max(1, original.width - source.width)));
          frame = { ...frame, left: window.left + padding + (room - width) * position, width, height: source.height };
        }
        windows[id] = frame;
      }
    }
    return { ...cell, radius: (cell.radius || 0) * (mobile ? 1 : scale), frame: window };
  });
  const contained = new Set(value.cells.flatMap(cell => [cell.id, ...cell.members]));
  const freeBottom = Math.max(0, ...Object.entries(windows).map(([id, r]) => contained.has(id) ? 0 : r.top + r.height));
  // The canvas cuts off what hangs over its edge. Only cells stacked in a new
  // order make room for free content below the last one.
  return { viewportWidth, width, height: (mobile || progressive) && cells.length ? Math.max(bottom, freeBottom) : height, scale, gap, windows, cells, mobile, stacked };
}
