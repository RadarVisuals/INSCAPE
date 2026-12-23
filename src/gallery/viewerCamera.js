import { cameraPointCamera } from '../canvas/spaceNavigation.js';

// Where a work hangs when it opens: whole, with room around it, like on a
// wall; a phone has no room to spare. `fill` covers the frame instead, for a
// scape on an upright phone: a wide one is a panorama, read from its left edge.
// A square or upright one opens on its middle, where its subject is.
export function homeCamera(area, size, fill = false) {
  const smallest = Math.min(size.width, size.height);
  const room = fill ? 0 : smallest < 500 ? 8 : Math.max(40, smallest * .09);
  const across = (size.width - 2 * room) / area.width, upright = (size.height - 2 * room) / area.height;
  const scale = fill ? Math.max(size.width / area.width, size.height / area.height) : Math.min(across, upright);
  const home = cameraPointCamera(area, { ...size, left: 0, top: 0 }, scale, 0, scale);
  return fill && area.width > area.height ? { ...home, offset: { ...home.offset, x: -area.left * scale } } : home;
}

// A single work cannot get lost: enlarged, it always covers the place where it
// opened, which still lets any point of it stay under the pointer. At that size
// or smaller it stays in the middle.
export function keptAroundHome(camera, area, size) {
  const home = homeCamera(area, size).scale;
  const axis = (value, start, length, room) => {
    const centred = room / 2 - (start + length / 2) * camera.scale, spare = Math.max(0, length * (camera.scale - home) / 2);
    return Math.min(centred + spare, Math.max(centred - spare, value));
  };
  const x = axis(camera.offset.x, area.left, area.width, size.width), y = axis(camera.offset.y, area.top, area.height, size.height);
  return Math.abs(x - camera.offset.x) < 1e-6 && Math.abs(y - camera.offset.y) < 1e-6 ? camera : { ...camera, offset: { x, y } };
}
