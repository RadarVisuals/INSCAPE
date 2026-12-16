import { canvasArea, validCanvasArea } from '../saving/domain/canvasArea.js';
import { ARTICLE_FONTS, safeArticleLink } from '../text/domain/article.js';
import { compositionModuleWindow, withCompositionModuleWindow, compositionCellResizeReason, compositionCellSizeLimits,
  validCompositionMemberAnchor, withCompositionMemberAnchors, validCompositionInnerLines, MIN_COMPOSITION_CELL_SIZE, validPageTexture } from './compositionEditorDocument.js';
import { positionCompositionMembers } from './editorCellGeometry.js';
import { isValidProfileTileLayout, profileTileLayout, PROFILE_TILES, isValidProfilePicture, profilePicture } from './profileTileLayout.js';
import { validateCompositionBentoGeometry, COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { inferredCellGap, partitionDividers } from './compositionPartition.js';
import { pushCompositionCellFrames, containCompositionFrames } from './compositionCellPush.js';
import { setCompositionCellStrips, setCompositionCellDetails } from './nftDetails.js';
import { isStarterLinkTile } from './compositionStarters.js';

export function compositionBentoSettings(value) {
  const area = canvasArea(value.canvas), frames = value.cells.map(cell => compositionModuleWindow(value, cell.id));
  const padding = Math.round(Math.max(0, Math.min(256, ...frames.flatMap(r => [r.left - area.left, r.top - area.top,
    area.left + area.width - r.left - r.width, area.top + area.height - r.top - r.height]))));
  const radii = new Set(value.cells.map(cell => cell.radius || 0));
  return { width: area.width, height: area.height, count: value.cells.length, radius: radii.size > 1 ? null : value.cells[0]?.radius || 0, showFrame: value.showFrame === true, innerLines: value.innerLines ?? null,
    frameOpacity: value.frameOpacity ?? 1, frameRadius: value.frameRadius ?? 0, frameColor: value.frameColor ?? null, backgroundColor: value.backgroundColor ?? null,
    font: value.font ?? null, texture: value.texture ?? null,
    gap: value.bento?.gap ?? (frames.length ? Math.round(inferredCellGap(frames)) : COMPOSITION_LAYOUT_DEFAULTS.gap),
    padding: value.bento?.padding ?? (frames.length ? padding : COMPOSITION_LAYOUT_DEFAULTS.padding) };
}
export const compositionBentoTiles = (value, gap) => value.cells.map(cell => {
  const frame = compositionModuleWindow(value, cell.id);
  return { id: cell.id, ...frame, width: frame.width + gap, height: frame.height + gap };
});
export const applyCompositionBentoFrames = (value, regions, gap = 0) => regions.reduce((next, r) => {
  const frame = { left: r.left, top: r.top, width: r.width - gap, height: r.height - gap };
  const reason = compositionModuleWindow(value, r.id) && compositionCellResizeReason(value, r.id, frame);
  if (reason) throw new Error(reason);
  return withCompositionModuleWindow(next, r.id, frame);
}, value);
const tiles = (value, gap) => compositionBentoTiles(value, gap).map(r => ({ id: r.id, x: r.left, y: r.top, width: r.width, height: r.height }));
const applyTiles = (value, regions, gap) => applyCompositionBentoFrames(value, regions.map(r => ({ ...r, left: r.x, top: r.y })), gap);
export function compositionBentoDividers(value) {
  const { gap } = compositionBentoSettings(value);
  return partitionDividers(tiles(value, gap), { x: MIN_COMPOSITION_CELL_SIZE.width + gap, y: MIN_COMPOSITION_CELL_SIZE.height + gap }).map(d => {
    const axis = d.axis === 'x' ? 'left' : 'top', size = d.axis === 'x' ? 'width' : 'height';
    const minKey = d.axis === 'x' ? 'minimumWidth' : 'minimumHeight', maxKey = d.axis === 'x' ? 'maximumWidth' : 'maximumHeight';
    let min = d.min, max = d.max;
    for (const id of d.before) {
      const frame = compositionModuleWindow(value, id), limits = compositionCellSizeLimits(value, id);
      min = Math.max(min, frame[axis] + limits[minKey] + gap);
      max = Math.min(max, frame[axis] + limits[maxKey] + gap);
    }
    for (const id of d.after) {
      const frame = compositionModuleWindow(value, id), limits = compositionCellSizeLimits(value, id);
      min = Math.max(min, frame[axis] + frame[size] - limits[maxKey]);
      max = Math.min(max, frame[axis] + frame[size] - limits[minKey]);
    }
    return { ...d, min: Math.ceil(min), max: Math.floor(max) };
  }).filter(d => d.min <= d.max);
}
// Explicit Merge may align neighbouring boundaries before joining them.
export function resizeCompositionBento(value, id, position) {
  const d = compositionBentoDividers(value).find(item => item.id === id);
  if (!d || !Number.isFinite(position)) throw new Error('This shared edge is no longer available.');
  const p = Math.round(Math.max(d.min, Math.min(d.max, position))), delta = p - d.position;
  const size = d.axis === 'x' ? 'width' : 'height', { gap } = compositionBentoSettings(value);
  return applyTiles(value, tiles(value, gap).map(r => d.before.includes(r.id) ? { ...r, [size]: r[size] + delta }
    : d.after.includes(r.id) ? { ...r, [d.axis]: p, [size]: r[size] - delta } : r), gap);
}
export const compositionCellFrames = value => value.cells.map(cell => ({ id: cell.id, ...compositionModuleWindow(value, cell.id) }));
export function pushCompositionBentoCell(value, id, frame, direction) {
  const { gap, padding } = compositionBentoSettings(value);
  const frames = pushCompositionCellFrames(compositionCellFrames(value), id, frame, direction, gap);
  const area = containCompositionFrames(canvasArea(value.canvas), frames, padding);
  return applyCompositionBentoFrames({ ...value, canvas: { ...value.canvas, area } }, frames);
}
// The space the cells share: the frame minus its margin, plus one trailing gap,
// so every cell with its own trailing gap tiles it exactly.
const room = (area, padding, gap) => ({ left: area.left + padding, top: area.top + padding,
  width: area.width - 2 * padding + gap, height: area.height - 2 * padding + gap });

// Fit the grid into a new frame, margin and gap. Every cell keeps its share of
// the room and shared edges stay shared, so the grid never opens or overlaps.
// A cell already at its smallest size stays there while the others shrink on.
export function scaleCompositionBento(value, area, padding, gap) {
  const old = compositionBentoSettings(value), from = room(canvasArea(value.canvas), old.padding, old.gap);
  if (!validCanvasArea(area)) throw new Error('This size extends beyond the canvas editing limits.');
  const to = room(area, padding, gap);
  if (to.width - gap <= 0 || to.height - gap <= 0) throw new Error('The outer margin leaves no room for the cells.');
  const cells = compositionCellFrames(value);
  const x = edgeMap(cells, from, to, 'left', 'width', MIN_COMPOSITION_CELL_SIZE.width, old.gap, gap);
  const y = edgeMap(cells, from, to, 'top', 'height', MIN_COMPOSITION_CELL_SIZE.height, old.gap, gap);
  const frames = cells.map(r => {
    const left = x(r.left), top = y(r.top);
    return { id: r.id, left, top, width: x(r.left + r.width + old.gap) - left - gap,
      height: y(r.top + r.height + old.gap) - top - gap };
  });
  if (frames.some(r => r.width <= 0 || r.height <= 0)) throw new Error('There is not enough room for every cell.');
  return applyCompositionBentoFrames({ ...value, bento: { gap, padding }, canvas: { ...value.canvas, area } }, frames);
}

// Map old edge positions on one axis to new ones. The cell edges cut the room
// into slices; every slice scales by the same factor, except that no slice
// gets thinner than its share of the smallest cell size. A cell already
// smaller than that keeps its own size as its floor.
function edgeMap(cells, from, to, position, length, minimum, oldGap, gap) {
  const start = from[position], end = start + from[length];
  const edges = [...new Set([start, end, ...cells.flatMap(r => [r[position], r[position] + r[length] + oldGap])])]
    .filter(edge => edge >= start && edge <= end).sort((a, b) => a - b);
  const slices = edges.slice(1).map((edge, index) => ({ from: edges[index], to: edge, floor: 0 }));
  for (const cell of cells) {
    const cellStart = cell[position], cellEnd = cell[position] + cell[length] + oldGap;
    const span = cellEnd - cellStart, floor = Math.min(cell[length], minimum) + gap;
    for (const slice of slices) {
      if (slice.from < cellStart || slice.to > cellEnd) continue;
      slice.floor = Math.max(slice.floor, floor * (slice.to - slice.from) / span);
    }
  }
  const target = to[length], linear = target / from[length];
  const sizeAt = factor => slices.reduce((sum, slice) => sum + Math.max(factor * (slice.to - slice.from), slice.floor), 0);
  if (slices.every(slice => linear * (slice.to - slice.from) >= slice.floor))
    return value => Math.round(to[position] + (value - start) * linear);
  if (sizeAt(0) > target) throw new Error('There is not enough room for every cell.');
  let factor = 0, high = linear;
  for (let step = 0; step < 50; step++) {
    const middle = (factor + high) / 2;
    if (sizeAt(middle) > target) high = middle; else factor = middle;
  }
  // New position of each slice edge; positions between edges stay linear.
  const mapped = [to[position]];
  for (const slice of slices) mapped.push(mapped.at(-1) + Math.max(factor * (slice.to - slice.from), slice.floor));
  mapped[mapped.length - 1] = to[position] + target;
  return value => {
    const index = edges.indexOf(value);
    const exact = index >= 0 ? mapped[index] : to[position] + (value - start) * factor;
    return Math.round(exact);
  };
}
export function setCompositionBentoSettings(value, settings) {
  const old = compositionBentoSettings(value), next = { ...old, ...settings }, area = canvasArea(value.canvas);
  const changeRadius = Object.hasOwn(settings, 'radius');
  validateCompositionBentoGeometry(next);
  if (changeRadius && (!Number.isFinite(next.radius) || next.radius < 0 || next.radius > 160))
    throw new Error('Corner radius must be between 0 and 160 px.');
  if (typeof next.showFrame !== 'boolean') throw new Error('Choose whether to show the outer frame.');
  if (next.innerLines !== null && !validCompositionInnerLines(next.innerLines)) throw new Error('Choose valid Stroke settings for the inner lines.');
  const appearance = { showFrame: next.showFrame, ...(Object.hasOwn(settings, 'innerLines') ? { innerLines: next.innerLines } : {}) };
  for (const key of ['frameColor', 'backgroundColor']) {
    if (next[key] !== null && (typeof next[key] !== 'string' || !/^#[0-9a-f]{6}$/iu.test(next[key]))) throw new Error('Choose a valid six-digit hex color.');
    if (Object.hasOwn(settings, key)) appearance[key] = next[key];
  }
  if (next.font !== null && !ARTICLE_FONTS.some(font => font.id === next.font)) throw new Error('Choose an available font.');
  if (Object.hasOwn(settings, 'font')) appearance.font = next.font;
  if (next.texture !== null && !validPageTexture(next.texture)) throw new Error('Choose film or concrete texture with a strength between 2 and 100%.');
  if (Object.hasOwn(settings, 'texture')) appearance.texture = next.texture;
  if (!Number.isFinite(next.frameRadius) || next.frameRadius < 0 || next.frameRadius > 160) throw new Error('Grid radius must be between 0 and 160 px.');
  if (Object.hasOwn(settings, 'frameRadius')) appearance.frameRadius = next.frameRadius;
  if (!Number.isFinite(next.frameOpacity) || next.frameOpacity < 0 || next.frameOpacity > 1) {
    throw new Error('Grid outline opacity must be between 0 and 100%.');
  }
  if (Object.hasOwn(settings, 'frameOpacity')) appearance.frameOpacity = next.frameOpacity;
  const targetArea = { ...area, width: next.width, height: next.height };
  if (!validCanvasArea(targetArea)) throw new Error('This size extends beyond the canvas editing limits.');
  // Appearance changes do not round or relayout authored rectangles.
  if (['width', 'height', 'gap', 'padding'].every(key => next[key] === old[key])) return { ...value, ...appearance,
    cells: changeRadius ? value.cells.map(cell => ({ ...cell, radius: next.radius })) : value.cells };
  // Size, margin and gap refit the closed grid, so a gap of 0 closes every seam.
  const fitted = scaleCompositionBento(value, targetArea, next.padding, next.gap);
  return { ...fitted, ...appearance, cells: changeRadius ? fitted.cells.map(cell => ({ ...cell, radius: next.radius })) : fitted.cells };
}

export function setCompositionCellRadius(value, id, radius) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (!Number.isFinite(radius) || radius < 0 || radius > 160) throw new Error('Choose a corner radius between 0 and 160 pixels.');
  return { ...value, cells: value.cells.map(cell => cell.id === id ? { ...cell, radius } : cell) };
}

export function setCompositionCellGrain(value, id, grainOverContent) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (typeof grainOverContent !== 'boolean') throw new Error('Choose where to apply cell grain.');
  return { ...value, cells: value.cells.map(cell => cell.id === id ? { ...cell, grainOverContent } : cell) };
}

export function setCompositionCellClip(value, id, clipContent) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (typeof clipContent !== 'boolean') throw new Error('Choose whether to clip cell contents.');
  return { ...value, cells: value.cells.map(cell => cell.id === id ? { ...cell, clipContent } : cell) };
}

// A cell can show one profile tile: the profile picture, the profile text or
// Elsewhere. Each tile shows in one cell at most. Its settings stay with it.
// A cell shows a profile tile or a work's details (nftDetails.js), not both.
const TILE_SETTINGS = ['tile', 'profileLayout', 'picture', 'details', 'strips'];
const without = (cell, keys) => Object.fromEntries(Object.entries(cell).filter(([key]) => !keys.includes(key)));

export function setCompositionCellTile(value, id, tile) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (tile !== null && !PROFILE_TILES.includes(tile)) throw new Error('Choose what this cell shows.');
  return { ...value, cells: value.cells.map(cell => {
    if (cell.id === id) return tile ? { ...without(cell, TILE_SETTINGS), tile } : without(cell, TILE_SETTINGS);
    return tile && cell.tile === tile ? without(cell, TILE_SETTINGS) : cell;
  }) };
}

// One change to how the profile picture sits in its tile; the rest stays.
export function setCompositionCellPicture(value, id, change) {
  const cell = value.cells.find(item => item.id === id);
  if (cell?.tile !== 'picture') throw new Error('Show the profile picture in this cell first.');
  const picture = { ...profilePicture(cell), ...change };
  if (!isValidProfilePicture(picture)) throw new Error('Check the profile picture settings.');
  return { ...value, cells: value.cells.map(item => item.id === id ? { ...item, picture } : item) };
}

// One change to the profile tile's layout; the rest stays as it was.
export function setCompositionCellProfileLayout(value, id, change) {
  const cell = value.cells.find(item => item.id === id);
  if (cell?.tile !== 'profile') throw new Error('Show the profile text in this cell first.');
  const profileLayout = { ...profileTileLayout(cell), ...change };
  if (!isValidProfileTileLayout(profileLayout)) throw new Error('Check the profile tile settings.');
  return { ...value, cells: value.cells.map(item => item.id === id ? { ...item, profileLayout } : item) };
}

// What a maker types without a scheme: a mail address or a site.
function completeLink(text) {
  if (!text || /^[a-z][a-z0-9+.-]*:/i.test(text) || /\s/.test(text)) return text;
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(text)) return `mailto:${text}`;
  if (/^[^@/]+\.[a-z]{2,}(?:[/?#]|$)/i.test(text)) return `https://${text}`;
  return text;
}

// A whole tile can open the maker's shop, site or mail. Empty text removes it.
export function setCompositionCellHref(value, id, href) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  const link = completeLink(href.trim());
  if (link && !safeArticleLink(link)) throw new Error('Use a web address such as https://your-site.com, or an email address.');
  return { ...value, cells: value.cells.map(cell => {
    if (cell.id !== id) return cell;
    const { href: _previous, ...rest } = cell;
    return link ? { ...rest, href: link } : rest;
  }) };
}

export function setCompositionCellSingleLine(value, id, singleLine) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (typeof singleLine !== 'boolean') throw new Error('Choose whether to keep text on one line.');
  return { ...value, cells: value.cells.map(cell => cell.id === id ? { ...cell, singleLine } : cell) };
}

export function setCompositionCellMemberAnchor(value, id, members, placement) {
  const cell = value.cells.find(item => item.id === id), frame = compositionModuleWindow(value, id);
  if (!cell || !frame || !Array.isArray(members) || !members.length || new Set(members).size !== members.length
    || members.some(id => !cell.members.includes(id))) throw new Error('Choose native contents in this cell.');
  const anchor = placement === null ? null : { ...placement, members: [...members] };
  if (anchor && !validCompositionMemberAnchor(anchor, cell.members)) throw new Error('Choose a cell position and horizontal/vertical padding between 0 and 512 pixels.');
  const intersecting = (cell.memberAnchors || []).filter(item => item.members.some(id => members.includes(id)));
  const affected = new Set([...members, ...intersecting.flatMap(item => item.members)]);
  if (cell.lockedMembers?.some(id => affected.has(id))) throw new Error('Unlock these contents before changing their position.');
  const retained = (cell.memberAnchors || []).filter(item => !intersecting.includes(item));
  let next = { ...value, cells: value.cells.map(item => item.id === id
    ? withCompositionMemberAnchors(item, anchor ? [...retained, anchor] : retained) : item) };
  if (anchor) {
    const frames = Object.fromEntries(members.map(id => [id, compositionModuleWindow(value, id)]));
    for (const [id, window] of Object.entries(positionCompositionMembers(frame, frames, anchor))) next = withCompositionModuleWindow(next, id, window);
  }
  return next;
}

// One action for a showcase: the cell shows its works as strips, and the
// nearest empty cell, if there is one, shows the details of the strip a
// visitor picks. A cell already following it is left as it is.
export function showCompositionCellStrips(value, id) {
  let next = setCompositionCellStrips(value, id, true);
  if (next.cells.some(cell => cell.details === id)) return next;
  const frame = compositionModuleWindow(next, id);
  const centre = r => [r.left + r.width / 2, r.top + r.height / 2];
  const [x, y] = centre(frame);
  // A details cell that follows no real showcase (a cell without strips, or
  // strips with a single work, set up before) moves over to these strips;
  // otherwise the nearest empty cell becomes one.
  const showcase = cell => cell?.strips && cell.members.filter(member => member.startsWith('image:')).length > 1;
  const stray = next.cells.filter(cell => cell.details && cell.id !== id
    && !showcase(next.cells.find(item => item.id === cell.details)));
  const empty = stray.length ? stray : next.cells.filter(cell => cell.id !== id && !cell.members.length && !cell.tile && !cell.details
    && !cell.strips && !cell.content && !cell.href
    // A starter's link tile waits for a link, not for details.
    && !isStarterLinkTile(next.shapes?.find(shape => shape.id === cell.id)?.name));
  const nearest = empty.map(cell => {
    const [cx, cy] = centre(compositionModuleWindow(next, cell.id));
    return { cell, distance: Math.hypot(cx - x, cy - y) };
  }).sort((a, b) => a.distance - b.distance)[0]?.cell;
  if (nearest) next = setCompositionCellDetails(next, nearest.id, id);
  return next;
}
