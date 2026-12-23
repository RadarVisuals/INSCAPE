// The smoothest way to move and zoom at once (van Wijk and Nuij, "Smooth and
// efficient zooming and panning", 2003): far apart, the camera first backs off,
// and it zooms by the same factor in the same time, near or far.
const CURVE = 1.25;
// Milliseconds for one unit of the path; twelve times closer is two units.
const PACE = 850, SHORTEST = 360, LONGEST = 5000;

const viewOf = ({ scale, offset }, size) => ({ x: (size.width / 2 - offset.x) / scale, y: (size.height / 2 - offset.y) / scale, width: size.width / scale });
const cameraOf = ({ x, y, width }, size) => {
  const scale = size.width / width;
  return { scale, offset: { x: size.width / 2 - x * scale, y: size.height / 2 - y * scale } };
};

export function spaceFlight(start, end, size) {
  const from = viewOf(start, size), to = viewOf(end, size), dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy), zoom = Math.log(to.width / from.width), square = CURVE * CURVE;
  let length, view;
  if (distance < 1e-4 * Math.min(from.width, to.width)) {
    length = Math.abs(zoom) / CURVE;
    view = part => ({ x: from.x + dx * part, y: from.y + dy * part, width: from.width * Math.exp(zoom * part) });
  } else {
    const angle = (width, sign) => {
      const b = (to.width ** 2 - from.width ** 2 + sign * square ** 2 * distance ** 2) / (2 * width * square * distance);
      return -Math.asinh(b);
    };
    const first = angle(from.width, 1), last = angle(to.width, -1);
    length = (last - first) / CURVE;
    view = part => {
      const at = first + (last - first) * part;
      const along = from.width / square * (Math.cosh(first) * Math.tanh(at) - Math.sinh(first)) / distance;
      return { x: from.x + dx * along, y: from.y + dy * along, width: from.width * Math.cosh(first) / Math.cosh(at) };
    };
  }
  return { duration: Math.min(LONGEST, Math.max(SHORTEST, length * PACE)),
    at: part => part <= 0 ? start : part >= 1 ? end : cameraOf(view(part), size) };
}
