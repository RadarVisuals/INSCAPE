// Where a work is painted on the screen, for its travel (CanvasJourney).

export const CANVAS_GROUND = '.composition-document-canvas';

export function captureOverviewCanvas(node, model, name) {
  const canvas = node?.querySelector('.composition-overview-canvas');
  if (!canvas || !node.isConnected) return null;
  const frame = node.getBoundingClientRect(), content = canvas.getBoundingClientRect();
  if (!frame.width || !content.width) return null;
  // The viewer has no ground of its own; the page shows behind it.
  const viewer = node.matches('.composition-explorer-viewport');
  const style = getComputedStyle(node), mat = getComputedStyle(canvas.parentElement);
  // A mat and its inset belong to the displayed frame, outside the authored canvas.
  const mount = canvas.parentElement === node ? undefined
    : { backgroundColor: mat.backgroundColor, clipPath: mat.clipPath === 'none' ? 'inset(0px round 0px)' : mat.clipPath };
  // The colour of the scape's own canvas: a tile may show it in another one.
  const ground = canvas.querySelector(CANVAS_GROUND);
  return { name, model, ground: ground ? getComputedStyle(ground).backgroundColor : null, frame: { left: frame.left, top: frame.top, width: frame.width, height: frame.height },
    radius: parseFloat(style.borderTopLeftRadius) || 0, background: viewer ? 'transparent' : style.backgroundColor, mount,
    paint: { left: content.left - frame.left, top: content.top - frame.top, scale: content.width / (Number(canvas.dataset.worldWidth) || model.area.width) } };
}

// A work in a cell: `media` is the whole work on the screen, `frame` the part
// the cell shows. A living work that takes the shape of its frame has no fixed
// media; its viewer `area` then covers the frame.
export function artworkPlace({ frame, media, radius }, model, name, area = null) {
  const whole = area || model.area;
  const scale = area ? Math.max(frame.width / area.width, frame.height / area.height) : media.width / whole.width;
  const left = area ? (frame.width - area.width * scale) / 2 : media.left - frame.left;
  const top = area ? (frame.height - area.height * scale) / 2 : media.top - frame.top;
  return { name, model, frame, radius, background: 'transparent', paint: { left, top, scale } };
}

export function overlap(a, b) {
  const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top);
  return { left, top, width: Math.max(0, Math.min(a.left + a.width, b.left + b.width) - left),
    height: Math.max(0, Math.min(a.top + a.height, b.top + b.height) - top) };
}

// Two measurements of a place that did not move in between.
export const samePlace = (a, b) => Boolean(a && b) && ['frame', 'paint'].every(part =>
  Object.keys(a[part]).every(key => Math.abs(a[part][key] - b[part][key]) <= .01));
