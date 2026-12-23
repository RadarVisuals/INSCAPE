import { cameraPointCamera } from '../canvas/spaceNavigation.js';
import { closestScale } from './viewerCamera.js';

// Two dots closer together than this, in screen pixels, would lie on each other.
const DOT_SPACING = 26;
// How far the camera may be from a point and still be looking at it: in zoom,
// and in distance as part of the smallest side of the screen.
const NEAR_ZOOM = 1.9, NEAR_DISTANCE = .3;
// The whole work in view is not yet a closer look at anything.
const WHOLE = 1.08;

// The camera that shows a region as large as the viewer does.
export const regionCamera = (region, size, area) => size ? cameraPointCamera(region, { ...size, left: 0, top: 0 }, .001, 24, closestScale(area, size)) : null;

const middleOf = ({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 });
const onScreen = ({ x, y }, { scale, offset }) => ({ x: x * scale + offset.x, y: y * scale + offset.y });

// Zero at the point itself, null when the camera looks elsewhere.
function distanceTo({ view }, camera, size, area) {
  const zoom = Math.abs(Math.log(camera.scale / regionCamera(view, size, area).scale));
  const at = onScreen(middleOf(view), camera);
  const away = Math.hypot(at.x - size.width / 2, at.y - size.height / 2) / Math.min(size.width, size.height);
  return zoom > Math.log(NEAR_ZOOM) || away > NEAR_DISTANCE ? null : zoom + away;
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
  else if (camera.scale > regionCamera(area, size, area).scale * WHOLE) {
    let nearest = Infinity;
    for (const point of noted) {
      const distance = distanceTo(point, camera, size, area);
      if (distance !== null && distance < nearest) { nearest = distance; here = point.id; }
    }
  }
  const surface = ({ view }) => view.width * view.height;
  for (const point of [...noted].sort((a, b) => surface(b) - surface(a))) {
    if (point.id === here || point.id === chosenId) continue;
    const at = onScreen(middleOf(point.view), camera);
    if (at.x < 0 || at.y < 0 || at.x > size.width || at.y > size.height) continue;
    // Far inside a large detail its own dot has nothing more to show.
    if (camera.scale > regionCamera(point.view, size, area).scale * NEAR_ZOOM) continue;
    if ([...dots.values()].some(other => Math.hypot(other.x - at.x, other.y - at.y) < DOT_SPACING)) continue;
    dots.set(point.id, at);
  }
  return { here, dots };
}

// Time to read a note at a calm pace, in seconds.
export const readingTime = note => note ? 1.5 + note.trim().split(/\s+/u).length * .3 : 0;
