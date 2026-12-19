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

// Zero-gap cells and their contents share one set of physical paint edges.
// Include the canvas origin: a vertically centred canvas can start on half a pixel.
// Positive authored gaps retain their fractional coverage. Works outside the
// cells know no gap: two that touch always share their edge, as in the Studio.
// Saved geometry is untouched.
export function compositionPaintLayout(layout, density = 1, origin = { left: 0, top: 0 }) {
  if (!layout) return layout;
  const inCells = new Set(layout.gap > 0 ? layout.cells.flatMap(cell => [cell.id, ...(cell.members || [])]) : []);
  const windows = Object.fromEntries(Object.entries(layout.windows)
    .map(([id, rect]) => [id, inCells.has(id) ? rect : compositionPaintRectangle(rect, density, origin)]));
  return { ...layout, windows, cells: layout.cells.map(cell => ({ ...cell, frame: windows[cell.id] })) };
}
