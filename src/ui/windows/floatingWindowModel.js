export const LATTICE_FLOATING_WINDOW_RESIZE_STEP = 24;

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

function floatingWindowMargin() {
  return 10;
}

export function floatingWindowViewportBounds(viewport) {
  const width = Math.max(320, Number(viewport?.width) || 1280);
  const height = Math.max(320, Number(viewport?.height) || 720);
  const margin = floatingWindowMargin();
  return {
    maximumHeight: Math.max(300, height - (margin * 2)),
    maximumWidth: Math.max(300, width - (margin * 2)),
    minimumHeight: Math.min(440, Math.max(300, height - (margin * 2))),
    minimumWidth: Math.min(360, Math.max(300, width - (margin * 2))),
  };
}

export function initialFloatingWindowSize(viewport) {
  const bounds = floatingWindowViewportBounds(viewport);
  return {
    width: clamp(1040, bounds.minimumWidth, bounds.maximumWidth),
    height: clamp(680, bounds.minimumHeight, bounds.maximumHeight),
  };
}

export function clampFloatingWindowSize(size, viewport) {
  const bounds = floatingWindowViewportBounds(viewport);
  return {
    width: clamp(Number(size?.width) || bounds.minimumWidth, bounds.minimumWidth, bounds.maximumWidth),
    height: clamp(Number(size?.height) || bounds.minimumHeight, bounds.minimumHeight, bounds.maximumHeight),
  };
}

export function resizeFloatingWindowAroundCenter(size, delta, viewport) {
  return clampFloatingWindowSize({
    width: (Number(size?.width) || 0) + ((Number(delta?.x) || 0) * 2),
    height: (Number(size?.height) || 0) + ((Number(delta?.y) || 0) * 2),
  }, viewport);
}

export function resizeFloatingWindowByKey(
  size,
  key,
  viewport,
  step = LATTICE_FLOATING_WINDOW_RESIZE_STEP,
) {
  const delta = {
    ArrowDown: { x: 0, y: step / 2 },
    ArrowLeft: { x: -step / 2, y: 0 },
    ArrowRight: { x: step / 2, y: 0 },
    ArrowUp: { x: 0, y: -step / 2 },
  }[key];
  return delta ? resizeFloatingWindowAroundCenter(size, delta, viewport) : null;
}

export function resizeFloatingWindowRightEdge(size, deltaX, viewport) {
  return clampFloatingWindowSize({
    height: size?.height,
    width: (Number(size?.width) || 0) + (Number(deltaX) || 0),
  }, viewport);
}

export function clampFloatingWindowPosition(position, size, viewport) {
  const width = Math.max(320, Number(viewport?.width) || 1280);
  const height = Math.max(320, Number(viewport?.height) || 720);
  const margin = floatingWindowMargin();
  const windowWidth = Math.max(1, Number(size?.width) || 1);
  const windowHeight = Math.max(1, Number(size?.height) || 1);
  return {
    left: clamp(Number(position?.left) || margin, margin, Math.max(margin, width - windowWidth - margin)),
    top: clamp(Number(position?.top) || margin, margin, Math.max(margin, height - windowHeight - margin)),
  };
}

export function initialFloatingWindowPosition(size, viewport) {
  const width = Math.max(320, Number(viewport?.width) || 1280);
  const height = Math.max(320, Number(viewport?.height) || 720);
  return clampFloatingWindowPosition({
    left: (width - Number(size?.width || 0)) / 2,
    top: (height - Number(size?.height || 0)) / 2,
  }, size, { height, width });
}

export function moveFloatingWindow(position, delta, size, viewport) {
  return clampFloatingWindowPosition({
    left: (Number(position?.left) || 0) + (Number(delta?.x) || 0),
    top: (Number(position?.top) || 0) + (Number(delta?.y) || 0),
  }, size, viewport);
}

export function positionFloatingWindowAfterCenteredResize(
  position,
  previousSize,
  nextSize,
  viewport,
) {
  return clampFloatingWindowPosition({
    left: (Number(position?.left) || 0) - ((nextSize.width - previousSize.width) / 2),
    top: (Number(position?.top) || 0) - ((nextSize.height - previousSize.height) / 2),
  }, nextSize, viewport);
}
