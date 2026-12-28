import { cssPaintRectangle, spacePaintGeometry } from '../../canvas/spacePaintGeometry.js';

// Fitting changes output geometry, not the reader's responsive choices or
// content metrics. The caller retains the original layout for local content.
export function projectCompositionLayout(layout, scale = 1) {
  if (!layout || scale === 1) return layout;
  const project = rect => ({ left: rect.left * scale, top: rect.top * scale,
    width: rect.width * scale, height: rect.height * scale });
  const windows = Object.fromEntries(Object.entries(layout.windows).map(([id, rect]) => [id, project(rect)]));
  return { ...layout, width: layout.width * scale, height: layout.height * scale,
    scale: layout.scale * scale, gap: layout.gap * scale, windows,
    cells: layout.cells.map(cell => ({ ...cell, radius: (cell.radius || 0) * scale, frame: windows[cell.id] })) };
}

export function compositionPaintRectangle(rect, density = 1, origin = { left: 0, top: 0 }) {
  const screen = cssPaintRectangle(spacePaintGeometry({ ...rect,
    left: rect.left + origin.left, top: rect.top + origin.top }, density), density);
  return { ...screen, left: screen.left - origin.left, top: screen.top - origin.top };
}

// A plain, solid rectangle can touch an image like another image does. Where a
// translucent one overlapped its neighbour, a darker line would show.
export const solidShape = shape => (shape.kind || 'rectangle') === 'rectangle' && (shape.opacity ?? 1) === 1
  && !shape.blur && !shape.outline?.width;

// In pixels as painted.
const BARELY_OVER = 2;

// Works less than one canvas pixel apart were meant to touch, and so was a work
// that close to the edge of the canvas. Give them one edge, or rounding shows
// the hairline between them at some sizes.
function closeHairlines({ windows: authored, scale = 1, ...canvas }, ids) {
  const seams = {}, windows = { ...authored };
  for (const id of ids) for (const [side, size] of [['left', 'width'], ['top', 'height']]) {
    const rect = windows[id], meets = (a, b) => Math.abs(a - b) <= scale * 1.001;
    const start = meets(rect[side], 0) ? 0 : rect[side], end = rect[side] + rect[size];
    windows[id] = { ...rect, [side]: start, [size]: (meets(end, canvas[size]) ? canvas[size] : end) - start };
  }
  const closed = { ...windows };
  for (const [side, size, across, depth] of [['left', 'width', 'top', 'height'], ['top', 'height', 'left', 'width']]) {
    for (const id of ids) {
      const rect = windows[id], end = rect[side] + rect[size];
      const beyond = ids.map(other => windows[other]).filter(other => other !== rect
        && other[side] > rect[side] && other[across] < rect[across] + rect[depth] && rect[across] < other[across] + other[depth]);
      const next = beyond.find(other => Math.abs(other[side] - end) <= scale * 1.001);
      // Works laid slightly over each other keep their own edges, but shown this
      // small, too little of that overlap is left to hide the line.
      const barelyOver = beyond.some(other => end > other[side] && end - other[side] < BARELY_OVER);
      if (!next) {
        if (barelyOver) seams[id] = { ...seams[id], [size]: true };
        continue;
      }
      closed[id] = { ...closed[id], [size]: next[side] - rect[side] };
      seams[id] = { ...seams[id], [size]: true };
    }
  }
  return { closed, seams };
}

// Zero-gap cells and their contents share one set of physical paint edges.
// Include the canvas origin: a vertically centred canvas can start on half a pixel.
// Positive authored gaps retain their fractional coverage. Works outside the
// cells know no gap: two that touch always share their edge, as in the Studio.
// `shapes` are the ids that may do so besides the images. Saved geometry is untouched.
export function compositionPaintLayout(layout, density = 1, origin = { left: 0, top: 0 }, shapes = []) {
  if (!layout) return layout;
  const inCells = new Set(layout.gap > 0 ? layout.cells.flatMap(cell => [cell.id, ...(cell.members || [])]) : []);
  const touching = Object.keys(layout.windows).filter(id => (id.startsWith('image:') || shapes.includes(id)) && !inCells.has(id));
  const { closed, seams } = closeHairlines(layout, touching);
  const windows = Object.fromEntries(Object.entries(closed)
    .map(([id, rect]) => [id, inCells.has(id) ? rect : compositionPaintRectangle(rect, density, origin)]));
  // The canvas ends on the same edge as a work that reaches it.
  const canvas = layout.cells.length ? null : compositionPaintRectangle({ left: 0, top: 0, width: layout.width, height: layout.height }, density, origin);
  return { ...layout, ...(canvas && { width: canvas.width, height: canvas.height }), windows, seams, cells: layout.cells.map(cell => ({ ...cell, frame: windows[cell.id] })) };
}
