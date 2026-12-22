// Fit authored bounds independently of the editor's zoom and minimum scale.
// `fill` covers the size instead and cuts off what sticks out.
export function fitCanvasRegion(area, region, size, padding = 16, fill = false) {
  const scale = Math[fill ? 'max' : 'min'](Math.max(0, size.width - padding * 2) / region.width,
    Math.max(0, size.height - padding * 2) / region.height);
  return { scale, left: (size.width - region.width * scale) / 2 + (area.left - region.left) * scale,
    top: (size.height - region.height * scale) / 2 + (area.top - region.top) * scale };
}
