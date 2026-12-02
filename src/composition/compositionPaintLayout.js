import { cssPaintRectangle, workbenchPaintGeometry } from '../public/ownerSystemWorkflow/workbenchPaintGeometry.js';

// Fitting changes output geometry, not the reader's responsive choices or
// content metrics. The caller retains the original layout for local content.
export function projectCompositionLayout(layout, scale = 1) {
  if (!layout || scale === 1) return layout;
  const project = rect => ({ left: rect.left * scale, top: rect.top * scale,
    width: rect.width * scale, height: rect.height * scale });
  const windows = Object.fromEntries(Object.entries(layout.windows).map(([id, rect]) => [id, project(rect)]));
  return { ...layout, width: layout.width * scale, height: layout.height * scale,
    scale: layout.scale * scale, gap: layout.gap * scale, windows,
    cells: layout.cells.map(cell => ({ ...cell, radius: (cell.radius || 0) * scale, window: windows[cell.id] })) };
}

export function compositionPaintRectangle(rect, density = 1, origin = { left: 0, top: 0 }) {
  const screen = cssPaintRectangle(workbenchPaintGeometry({ ...rect,
    left: rect.left + origin.left, top: rect.top + origin.top }, density), density);
  return { ...screen, left: screen.left - origin.left, top: screen.top - origin.top };
}

// Zero-gap cells and their contents share one set of physical paint edges.
// Include the canvas origin: a vertically centred canvas can start on half a pixel.
// Positive authored gaps retain their fractional coverage. Saved geometry is untouched.
export function compositionPaintLayout(layout, density = 1, origin = { left: 0, top: 0 }) {
  if (!layout || layout.gap > 0) return layout;
  const snap = rect => compositionPaintRectangle(rect, density, origin);
  const windows = Object.fromEntries(Object.entries(layout.windows).map(([id, rect]) => [id, snap(rect)]));
  return { ...layout, windows, cells: layout.cells.map(cell => ({ ...cell, window: windows[cell.id] })) };
}
