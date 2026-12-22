// Which part of a scape a tile shows: a region in the scape's own coordinates,
// like a camera point's view. The whole region always stays in the tile, so it
// holds when the cell gets another shape.
const CLOSEST = 4; // Scape pixels across a tile; close enough for one detail.
const FURTHEST = 3; // Times the size at which the whole canvas shows.

// Everything on the scape together, without the empty canvas around it.
export function contentRegion({ area, items }) {
  const right = area.left + area.width, bottom = area.top + area.height;
  const boxes = items.map(({ frame }) => ({
    left: Math.max(area.left, frame.left), top: Math.max(area.top, frame.top),
    right: Math.min(right, frame.left + frame.width), bottom: Math.min(bottom, frame.top + frame.height),
  })).filter(box => box.right > box.left && box.bottom > box.top);
  if (!boxes.length) return area;
  const left = Math.min(...boxes.map(box => box.left)), top = Math.min(...boxes.map(box => box.top));
  return { left, top, width: Math.max(...boxes.map(box => box.right)) - left,
    height: Math.max(...boxes.map(box => box.bottom)) - top };
}

// What a tile of this size really shows of a region: the region itself and,
// where the shapes differ, the scape on either side of it.
export function shownRegion(region, size) {
  const scale = Math.min(size.width / region.width, size.height / region.height);
  const width = size.width / scale, height = size.height / scale;
  return { left: region.left + (region.width - width) / 2, top: region.top + (region.height - height) / 2, width, height };
}

// Keeps some of the canvas in the tile, so a scape cannot be lost off its edge.
function heldOnCanvas(region, area) {
  const hold = (start, length, from, size) => Math.min(from + size, Math.max(from, start + length / 2)) - length / 2;
  return { ...region, left: hold(region.left, region.width, area.left, area.width),
    top: hold(region.top, region.height, area.top, area.height) };
}

// The scape follows the pointer: `move` is in the tile's own pixels.
export function panRegion(region, size, move, area) {
  const shown = shownRegion(region, size), scale = size.width / shown.width;
  return heldOnCanvas({ ...shown, left: shown.left - move.x / scale, top: shown.top - move.y / scale }, area);
}

// Zooms around a point of the tile, its middle if none is given.
export function zoomRegion(region, size, factor, area, point = { x: size.width / 2, y: size.height / 2 }) {
  const shown = shownRegion(region, size);
  const widest = shownRegion(area, size).width * FURTHEST;
  const width = Math.min(widest, Math.max(CLOSEST, shown.width / factor)), ratio = width / shown.width;
  const at = { x: point.x / size.width, y: point.y / size.height };
  return heldOnCanvas({ left: shown.left + shown.width * at.x * (1 - ratio), top: shown.top + shown.height * at.y * (1 - ratio),
    width, height: shown.height * ratio }, area);
}
