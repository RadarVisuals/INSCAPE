export function clampMenuPosition(point, menuSize, viewport, margin = 8) {
  const width = Math.max(0, Number(menuSize?.width) || 0);
  const height = Math.max(0, Number(menuSize?.height) || 0);
  return {
    x: Math.max(margin, Math.min(Number(point?.x) || 0, Math.max(margin, viewport.width - width - margin))),
    y: Math.max(margin, Math.min(Number(point?.y) || 0, Math.max(margin, viewport.height - height - margin)))
  };
}
