import { cameraPointCamera } from '../canvas/spaceNavigation.js';
import { closestScale } from './viewerCamera.js';

// Two dots closer together than this, in screen pixels, would lie on each other.
const DOT_SPACING = 26;
// How far the camera may be from a point and still be looking at it: in zoom,
// and in distance from the middle, as part of the screen. Zooming in on a dot
// keeps it under the pointer, so it may lie well to the side.
const NEAR_ZOOM = 1.9, NEAR_DISTANCE = .4;
// The whole work in view is not yet a closer look at anything.
const WHOLE = 1.08;

// The camera that shows a region as large as the viewer does.
export const regionCamera = (region, size, area) => size
  ? cameraPointCamera(region, { ...size, left: 0, top: 0 }, .001, 24, closestScale(area, size)) : null;

const middleOf = ({ left, top, width, height }) => ({ left: left + width / 2, top: top + height / 2 });
export const onScreen = ({ left, top }, { scale, offset }) => ({ x: left * scale + offset.x, y: top * scale + offset.y });
export const onWork = ({ x, y }, { scale, offset }) => ({ left: (x - offset.x) / scale, top: (y - offset.y) / scale });
// Where the dot of a point lies: where its maker put it, or in the middle.
export const spotOf = point => point.spot || middleOf(point.view);

export const centredOn = ({ left, top }, view) => ({ ...view, left: left - view.width / 2, top: top - view.height / 2 });
export const seesWhole = (camera, size, area) => camera.scale <= regionCamera(area, size, area).scale * WHOLE;

function awayFrom(place, camera, size) {
  const at = onScreen(place, camera);
  return Math.max(Math.abs(at.x / size.width - .5), Math.abs(at.y / size.height - .5));
}

// How far the camera is from what a point shows; null when it looks elsewhere.
// Closer than its maker was still counts, as long as its spot is in the middle.
function distanceTo(point, camera, size, area) {
  const zoom = Math.log(camera.scale / regionCamera(point.view, size, area).scale);
  const away = Math.min(awayFrom(middleOf(point.view), camera, size), awayFrom(spotOf(point), camera, size));
  if (zoom < -Math.log(NEAR_ZOOM) || away > NEAR_DISTANCE) return null;
  // Of two notes seen from the same place, the one in the middle speaks.
  return Math.abs(zoom) + away + awayFrom(spotOf(point), camera, size) / 2;
}

// What the notes of a work do at this camera: `here` is the point the visitor
// looks at, found by themselves or by going there (`chosenId`), and `dots` the
// others, by id, with their place on the screen. A detail inside another detail
// gets its own dot only once the two lie apart.
export function notesInView(points, camera, size, { chosenId = null, area }) {
  const dots = new Map(), noted = points.filter(point => point.note);
  if (!camera || !size) return { here: null, dots };
  const chosen = points.find(point => point.id === chosenId);
  let here = null;
  if (chosen) here = chosen.note && distanceTo(chosen, camera, size, area) !== null ? chosen.id : null;
  else if (!seesWhole(camera, size, area)) {
    let nearest = Infinity;
    for (const point of noted) {
      const distance = distanceTo(point, camera, size, area);
      if (distance !== null && distance < nearest) { nearest = distance; here = point.id; }
    }
  }
  const surface = ({ view }) => view.width * view.height;
  for (const point of [...noted].sort((a, b) => surface(b) - surface(a))) {
    if (point.id === here || point.id === chosenId) continue;
    const at = onScreen(spotOf(point), camera);
    if (at.x < 0 || at.y < 0 || at.x > size.width || at.y > size.height) continue;
    if ([...dots.values()].some(other => Math.hypot(other.x - at.x, other.y - at.y) < DOT_SPACING)) continue;
    dots.set(point.id, at);
  }
  return { here, dots };
}

const BALLOON_GAP = 12, BALLOON_EDGE = 8, TAIL_EDGE = 18;
// The back button of the viewer lies above this line.
const BALLOON_TOP = 58;
// A balloon stands above its spot, or below it where there is no room, and
// moves sideways to stay in the part of the screen that is `free`; `tail` is
// where it points from. Null when its spot itself is covered.
export function balloonPlace(at, balloon, free) {
  if (at.x < free.left || at.y > free.bottom) return null;
  const above = at.y - BALLOON_GAP - balloon.height >= BALLOON_TOP || at.y > free.bottom / 2;
  const x = Math.max(free.left + BALLOON_EDGE, Math.min(free.right - balloon.width - BALLOON_EDGE, at.x - balloon.width / 2));
  return { x, y: above ? at.y - BALLOON_GAP - balloon.height : at.y + BALLOON_GAP, above,
    tail: Math.max(TAIL_EDGE, Math.min(balloon.width - TAIL_EDGE, at.x - x)) };
}

// Time to read a note at a calm pace, in seconds.
export const readingTime = note => note ? 1.5 + note.trim().split(/\s+/u).length * .3 : 0;
