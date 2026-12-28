import { imageDropGeometry } from './imageDropGeometry.js';

const GAP = 24;
// Without room beside the others, each work lies a step further than the last.
const STEP = 32;

const middleOf = area => ({
  left: area.left + area.width / 2,
  top: area.top + area.height / 2,
});

const within = (value, low, high) => Math.min(high, Math.max(low, value));

// The middle of the canvas while the maker sees it, else the middle of the part they do see.
function visibleMiddle({ viewport, scale, offset, area, bounds }) {
  const middle = middleOf(area);
  const x = middle.left * scale + offset.x;
  const y = middle.top * scale + offset.y;
  const seen = x >= viewport.left && x <= viewport.left + viewport.width
    && y >= viewport.top && y <= viewport.top + viewport.height;
  if (seen) return middle;
  const view = middleOf(viewport);
  return {
    left: within((view.left - offset.x) / scale, bounds.left, bounds.right),
    top: within((view.top - offset.y) / scale, bounds.top, bounds.bottom),
  };
}

const overlap = (one, other) => one.left < other.left + other.width && other.left < one.left + one.width
  && one.top < other.top + other.height && other.top < one.top + one.height;

const inside = (frame, room) => frame.left >= room.left && frame.top >= room.top
  && frame.left + frame.width <= room.right && frame.top + frame.height <= room.bottom;

// The frame itself, else the nearest place beside it, row by row from the middle.
function besideOthers(frame, taken, room) {
  const outward = [0, 1, -1, 2, -2, 3, -3];
  const places = outward.flatMap(row => outward.map(column => ({
    ...frame,
    left: frame.left + column * (frame.width + GAP),
    top: frame.top + row * (frame.height + GAP),
  })));
  return places.find((place, index) => (!index || inside(place, room)) && !taken.some(other => overlap(place, other)));
}

function onTop(frame, taken, bounds) {
  const place = { ...frame };
  const hides = () => taken.some(({ left, top }) =>
    Math.abs(left - place.left) < STEP / 2 && Math.abs(top - place.top) < STEP / 2);
  while (hides() && inside({ ...place, left: place.left + STEP, top: place.top + STEP }, bounds)) {
    place.left += STEP;
    place.top += STEP;
  }
  return place;
}

// Where a work lands that was clicked instead of dragged. The viewport is the part
// of the host between the side panels; taken holds the frames of what lies there.
export function clickedWorkPlacement(dimensions, { host, viewport, scale, offset, area, bounds, taken = [] }) {
  const spot = visibleMiddle({ viewport, scale, offset, area, bounds });
  const point = { x: spot.left * scale + offset.x, y: spot.top * scale + offset.y };
  const destination = imageDropGeometry(dimensions, point, { left: 0, top: 0, ...host }, scale, offset, 1, bounds)?.destination;
  if (!destination) return null;
  const { position, size } = destination;
  const middle = { left: Math.round(position.left), top: Math.round(position.top), ...size };
  const room = {
    left: Math.max(bounds.left, (viewport.left - offset.x) / scale),
    top: Math.max(bounds.top, (viewport.top - offset.y) / scale),
    right: Math.min(bounds.right, (viewport.left + viewport.width - offset.x) / scale),
    bottom: Math.min(bounds.bottom, (viewport.top + viewport.height - offset.y) / scale),
  };
  const { left, top } = besideOthers(middle, taken, room) || onTop(middle, taken, bounds);
  return { position: { left, top }, size };
}

const START_TEXT = { width: 720, height: 320 };

// The first text of an empty canvas, in its middle.
export function startTextFrame(area) {
  const middle = middleOf(area);
  const width = Math.max(180, Math.min(START_TEXT.width, area.width - 16));
  const height = Math.max(24, Math.min(START_TEXT.height, area.height - 16));
  return {
    left: Math.round(middle.left - width / 2),
    top: Math.round(middle.top - height / 2),
    width,
    height,
  };
}
