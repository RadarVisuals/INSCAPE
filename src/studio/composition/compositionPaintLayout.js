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

// Works less than one canvas pixel apart were meant to touch. Give the pair one
// edge, or rounding shows the hairline between them at some sizes.
function closeHairlines(windows, ids, scale) {
  const seams = {}, closed = { ...windows };
  for (const [side, size, across, depth] of [['left', 'width', 'top', 'height'], ['top', 'height', 'left', 'width']]) {
    for (const id of ids) {
      const rect = windows[id], end = rect[side] + rect[size];
      const next = ids.map(other => windows[other]).find(other => other !== rect && Math.abs(other[side] - end) <= scale * 1.001
        && other[side] > rect[side] && other[across] < rect[across] + rect[depth] && rect[across] < other[across] + other[depth]);
      if (!next) continue;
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
// Saved geometry is untouched.
export function compositionPaintLayout(layout, density = 1, origin = { left: 0, top: 0 }) {
  if (!layout) return layout;
  const inCells = new Set(layout.gap > 0 ? layout.cells.flatMap(cell => [cell.id, ...(cell.members || [])]) : []);
  const images = Object.keys(layout.windows).filter(id => id.startsWith('image:') && !inCells.has(id));
  const { closed, seams } = closeHairlines(layout.windows, images, layout.scale || 1);
  const windows = Object.fromEntries(Object.entries(closed)
    .map(([id, rect]) => [id, inCells.has(id) ? rect : compositionPaintRectangle(rect, density, origin)]));
  return { ...layout, windows, seams, cells: layout.cells.map(cell => ({ ...cell, frame: windows[cell.id] })) };
}
