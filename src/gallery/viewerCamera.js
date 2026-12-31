import { cameraPointCamera } from '../canvas/spaceNavigation.js';

// The space between a work and the edge of the screen.
const roomAround = ({ width, height }) => { const smallest = Math.min(width, height); return smallest < 500 ? 8 : Math.max(40, smallest * .09); };

// Where a work hangs when it opens: whole, with room around it, like on a
// wall; a phone has no room to spare. `fill` covers the frame instead, for a
// scape on an upright phone: a wide one is a panorama, read from its left edge,
// or from its first work when nothing shows there. A square or upright one
// opens on its middle, where its subject is; an upright one steps aside a little
// for what would be cut off. `items` is what lies on the scape.
export function homeCamera(area, size, fill = false, items = []) {
  const room = fill ? 0 : roomAround(size);
  const across = (size.width - 2 * room) / area.width, upright = (size.height - 2 * room) / area.height;
  const scale = fill ? Math.max(size.width / area.width, size.height / area.height) : Math.min(across, upright);
  const home = cameraPointCamera(area, { ...size, left: 0, top: 0 }, scale, 0, scale);
  if (!fill || area.width === area.height) return home;
  const start = area.width > area.height ? panoramaStart : uprightStart;
  return { ...home, offset: { ...home.offset, x: -start(area, size.width / scale, items) * scale } };
}

// The same for an upright scape. From its middle it moves just far enough to
// show texts and works whole that the sides of the screen would cut. What
// reaches a side of the scape is scenery and may be cut. When it would take more
// than a quarter of the screen, or not everything fits, the middle stays.
function uprightStart(area, width, items) {
  const right = area.left + area.width, middle = area.left + (area.width - width) / 2;
  const frames = items.map(item => item.frame)
    .filter(frame => frame.left > area.left && frame.left + frame.width < right);
  if (!frames.length) return middle;
  const margin = width / 50;
  const from = Math.max(area.left, Math.min(...frames.map(frame => frame.left)) - margin);
  const to = Math.min(right, Math.max(...frames.map(frame => frame.left + frame.width)) + margin);
  if (to - from > width) return middle;
  const start = Math.min(from, Math.max(to - width, middle));
  return Math.abs(start - middle) <= width / 4 ? start : middle;
}

// Where the screen begins, `width` being how much of the scape it shows.
function panoramaStart(area, width, items) {
  const right = area.left + area.width, bottom = area.top + area.height;
  const frames = items.map(item => item.frame).filter(frame => frame.left < right && frame.left + frame.width > area.left
    && frame.top < bottom && frame.top + frame.height > area.top);
  // An edge that just comes into the screen is not yet something to see.
  const shows = frame => Math.min(frame.left + frame.width, area.left + width) - Math.max(frame.left, area.left)
    >= Math.min(frame.width / 2, width / 4);
  if (!frames.length || frames.some(shows)) return area.left;
  const first = frames.reduce((best, frame) => frame.left < best.left ? frame : best);
  const start = first.left - Math.max(0, width - first.width) / 2;
  return Math.max(area.left, Math.min(right - width, start));
}

// How far a visitor can zoom in, and how close a camera point can come: twelve
// times the whole work, so a detail of a small scape is as near as one of a large.
export const closestScale = (area, size) => Math.max(4, homeCamera(area, size).scale * 12);

// A single work can be dragged at any size, but never gets lost: its middle stays
// on the screen or, enlarged, it covers the place where it opened. Zooming brings
// it back around that place, unless the visitor dragged it further away: then it
// keeps that extra distance. `previous`: the camera this one follows from.
// `aside`: how far the work hangs from the middle of the screen.
export function keptAroundHome(camera, area, size, aside = { x: 0, y: 0 }, previous = camera) {
  const home = homeCamera(area, size).scale, zooming = previous.scale !== camera.scale;
  const axis = (value, before, start, length, room, moved) => {
    const centred = scale => moved + room / 2 - (start + length / 2) * scale;
    const covering = scale => Math.max(0, length * (scale - home) / 2);
    const dragged = Math.max(0, Math.abs(before - centred(previous.scale)) - covering(previous.scale));
    const spare = zooming ? covering(camera.scale) + dragged : Math.max(room / 2, covering(camera.scale));
    return Math.min(centred(camera.scale) + spare, Math.max(centred(camera.scale) - spare, value));
  };
  const x = axis(camera.offset.x, previous.offset.x, area.left, area.width, size.width, aside.x);
  const y = axis(camera.offset.y, previous.offset.y, area.top, area.height, size.height, aside.y);
  return Math.abs(x - camera.offset.x) < 1e-6 && Math.abs(y - camera.offset.y) < 1e-6 ? camera : { ...camera, offset: { x, y } };
}

// The information lies over the work, never resizing it: `covered` is how much
// of the frame it takes at the left or the bottom. How far a work that would
// disappear under it steps aside: to the middle of the rest, or, when it is too
// large for that, until its far edge has the usual space to the screen.
export function stepAside({ scale, offset }, area, size, covered) {
  const axis = (start, length, room, taken) => !taken || start >= taken ? 0
    : Math.max(0, Math.min(taken + (room - taken - length) / 2, room - roomAround(size) - length) - start);
  const left = offset.x + area.left * scale, height = area.height * scale, below = size.height - offset.y - area.top * scale - height;
  return { x: axis(left, area.width * scale, size.width, covered.left), y: 0 - axis(below, height, size.height, covered.bottom) };
}

export function coveredByInformation(host) {
  const panel = host.closest('.composition-explorer-stage')?.querySelector('.work-information:not([data-leaving])');
  if (!panel) return { left: 0, bottom: 0 };
  const box = host.getBoundingClientRect(), over = panel.getBoundingClientRect();
  return over.top <= box.top ? { left: Math.max(0, over.right - box.left), bottom: 0 } : { left: 0, bottom: Math.max(0, box.bottom - over.top) };
}

// A smaller window shows the same view of the work, only smaller, and going
// back to the first size gives the first camera again.
export function scaleWithScreen(camera, area, previous, next) {
  const scale = camera.scale * homeCamera(area, next).scale / homeCamera(area, previous).scale;
  const centre = { x: (previous.width / 2 - camera.offset.x) / camera.scale, y: (previous.height / 2 - camera.offset.y) / camera.scale };
  return { scale, offset: { x: next.width / 2 - centre.x * scale, y: next.height / 2 - centre.y * scale } };
}
