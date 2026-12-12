const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export const SPACE_RESIZE_EDGES = [['nw', 'top left'], ['n', 'top'], ['ne', 'top right'], ['e', 'right'],
  ['se', ''], ['s', 'bottom'], ['sw', 'bottom left'], ['w', 'left']];

// Centre screen-sized targets on their visible marks. On tiny surfaces, leave
// the middle available for movement while keeping the entire mark clickable.
// Targets may move inward at a viewport boundary; offscreen edges stay offscreen.
export function spaceResizeControl(edge, screen, viewport, density = 1) {
  const x = edge.includes('w') ? 0 : edge.includes('e') ? screen.width : screen.width / 2;
  const y = edge.includes('n') ? 0 : edge.includes('s') ? screen.height : screen.height / 2;
  const inset = span => Math.min(14, Math.max(4, span / 4));
  const outsideX = edge.includes('w') ? 28 - inset(screen.width) : edge.includes('e') ? inset(screen.width) : 14;
  const outsideY = edge.includes('n') ? 28 - inset(screen.height) : edge.includes('s') ? inset(screen.height) : 14;
  const reachable = (point, outside, limit) => point < 0 || point > limit ? point - outside : Math.max(0, Math.min(limit - 28, point - outside));
  const left = reachable(screen.left + x, outsideX, viewport.width) - screen.left;
  const top = reachable(screen.top + y, outsideY, viewport.height) - screen.top;
  // Snap only the painted mark to physical pixels. Odd projected dimensions
  // put midpoint anchors on half pixels; moving the authored edge or the hit
  // target to compensate would alter geometry or pointer reachability.
  const mark = (origin, anchor, target) => {
    const offset = anchor - target - 4;
    let physical = Math.round((origin + anchor - 4) * density);
    // Tiny surfaces place the mark at the hit area's edge. Choose the nearest
    // pixel inside that area; retain existing partial clipping at the viewport.
    if (offset >= 0 && offset <= 20) physical = Math.max(Math.ceil((origin + target) * density),
      Math.min(Math.floor((origin + target + 20) * density), physical));
    return `${physical / density - origin - target}px`;
  };
  return { left, top,
    '--resize-mark-x': mark(screen.left, x, left), '--resize-mark-y': mark(screen.top, y, top) };
}

// Viewport controls follow the same camera projection as their clipped artwork.
export function paintSpaceResizeControls(root, screen, viewport) {
  for (const handle of root.querySelectorAll(':scope > [data-resize-edge]')) {
    const style = spaceResizeControl(handle.dataset.resizeEdge, screen, viewport, globalThis.devicePixelRatio || 1);
    handle.style.left = `${style.left}px`; handle.style.top = `${style.top}px`;
    handle.style.setProperty('--resize-mark-x', style['--resize-mark-x']);
    handle.style.setProperty('--resize-mark-y', style['--resize-mark-y']);
  }
}

export function resizeSpaceWindow(frame, edge, delta, minimum, bounds, snap) {
  const next = { ...frame };
  for (const [axis, key, start, end, before, after] of [
    ['x', 'width', 'left', 'right', 'w', 'e'], ['y', 'height', 'top', 'bottom', 'n', 's'],
  ]) {
    if (!delta[axis]) continue;
    const reverse = edge.includes(before);
    if (!reverse && !edge.includes(after)) continue;
    const direction = reverse ? -1 : 1;
    const anchor = frame[start] + (reverse ? frame[key] : 0);
    const moving = frame[start] + (reverse ? 0 : frame[key]) + delta[axis];
    const side = reverse ? start : end;
    const sizeAt = value => (value - anchor) * direction;
    let snapped = snap?.(axis, side, moving) ?? moving;
    if (snap && sizeAt(snapped) < minimum[key]) {
      snapped = snapOutside(value => snap(axis, side, value), anchor, direction, minimum[key]) ?? snapped;
    }
    const available = Math.max(1, reverse ? anchor - bounds[start] : bounds[end] - anchor);
    const smallest = Math.min(minimum[key], available);
    next[key] = Math.min(available, Math.max(smallest, sizeAt(snapped)));
    next[start] = reverse ? anchor - next[key] : anchor;
  }
  return next;
}

// Below the minimum size the nearest grid line is too close to the anchor.
// Find the first line beyond the minimum, so the edge still lands on the grid.
// Probing with growing distances works for any grid spacing and zoom.
function snapOutside(snap, anchor, direction, minimum) {
  for (let reach = 0; reach <= 4096; reach = reach ? reach * 2 : 1) {
    const value = snap(anchor + direction * (minimum + reach));
    if (value !== null && value !== undefined && (value - anchor) * direction >= minimum) return value;
  }
  return null;
}

export function clampEditorWindowPosition(position, size, viewport, margin = 8) {
  const safeMargin = Math.max(0, finite(margin, 8));
  const width = Math.max(1, finite(viewport?.width, 1));
  const height = Math.max(1, finite(viewport?.height, 1));
  const windowWidth = Math.max(1, finite(size?.width, 1));
  const windowHeight = Math.max(1, finite(size?.height, 1));
  const maximumX = Math.max(safeMargin, width - windowWidth - safeMargin);
  const maximumY = Math.max(safeMargin, height - windowHeight - safeMargin);
  return Object.freeze({
    x: Math.min(maximumX, Math.max(safeMargin, finite(position?.x, safeMargin))),
    y: Math.min(maximumY, Math.max(safeMargin, finite(position?.y, safeMargin))),
  });
}

export function clampEditorWindowHeight(candidate, top, viewportHeight, {
  margin = 8,
  minimum = 68,
} = {}) {
  const safeMargin = Math.max(0, finite(margin, 8));
  const minimumHeight = Math.max(68, finite(minimum, 68));
  const available = Math.max(68, finite(viewportHeight, 700) - finite(top, 0) - safeMargin);
  return Math.min(available, Math.max(Math.min(minimumHeight, available), finite(candidate, minimumHeight)));
}

export function presentationBoardAdjacentWindowGeometry(board, viewport, {
  chromeGutter = 6,
  margin = 8,
  width = 320,
} = {}) {
  const gutter = Math.max(0, finite(chromeGutter, 6));
  const height = Math.max(68, finite(board?.height, 68) + gutter);
  const position = clampEditorWindowPosition({
    x: finite(board?.right, margin) + (2 * gutter),
    y: finite(board?.top, margin),
  }, { height, width }, viewport, margin);
  return Object.freeze({ height, position });
}
