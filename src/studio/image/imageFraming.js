import { cropFocusBounds, leavesRoom, MIN_CROP_PROJECTION_ZOOM, normalizeCropForMask, projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
import { alignContainedMediaRectangle } from '../../artwork/mediaRectangle.js';
import { projectStudioTransform, unprojectStudioCrop } from '../saving/studioTransform.js';
import { IMAGE_FILL_CROP } from './imageModule.js';

const CLOSEST = 4;
export const isImageFill = crop => Boolean(crop) && Object.keys(IMAGE_FILL_CROP).every(key => crop[key] === IMAGE_FILL_CROP[key]);

// The crop as it shows: turned and mirrored like the artwork. Without a crop
// the whole image fits inside its frame.
function shown({ transform, media, size }, crop) {
  const mask = { left: 0, top: 0, width: size.width, height: size.height };
  const { dimensions, crop: turned } = projectStudioTransform(transform, media, crop);
  const x = mask.width / dimensions.width, y = mask.height / dimensions.height;
  const fit = { x: .5, y: .5, zoom: Math.max(MIN_CROP_PROJECTION_ZOOM, Math.min(x, y) / Math.max(x, y)) };
  return { mask, dimensions, crop: normalizeCropForMask(turned || fit, mask, dimensions) };
}
// The crop to save. One that shows the same picture stays the crop it was, so
// a drag with nothing to move does not turn Fit or Fill into something else.
function result(image, before, crop, next) {
  const after = normalizeCropForMask(next, before.mask, before.dimensions);
  const same = Object.keys(after).every(key => Math.abs(after[key] - before.crop[key]) < 1e-9);
  return same ? crop : unprojectStudioCrop(image.transform, after);
}

const within = value => Math.min(1, Math.max(0, value));
const AT_REST = { left: 0, top: 0, right: 1, bottom: 1 };
const SNAP = .01; // Part of the room around a small image.

// The part of the room before a small image. Close to its place of rest it snaps
// back there: the middle, or where its cell aligns it. The crop writes that as
// .5, so the middle of an aligned cell is a hair beside it.
function placeInRoom(place, alignment) {
  const rest = AT_REST[alignment] ?? .5;
  if (Math.abs(place - rest) < SNAP) return .5;
  return Math.abs(place - .5) < SNAP ? .500001 : within(place);
}

// The image follows the pointer; `move` is a part of the frame's size. One that
// is smaller than its frame moves anywhere inside it, one that is larger always
// covers it.
export function panImageCrop(image, crop, move) {
  const before = shown(image, crop), { mask, dimensions } = before;
  const painted = alignContainedMediaRectangle(mask, projectCroppedMediaRectangle(mask, dimensions, before.crop), image.alignment);
  const focus = (start, length, room, moved, current, alignment) => leavesRoom(length, room)
    ? placeInRoom((start + moved * room) / (room - length), alignment) : within(current - moved * room / length);
  return result(image, before, crop, { ...before.crop,
    x: focus(painted.left, painted.width, mask.width, move.x, before.crop.x, image.alignment?.alignX),
    y: focus(painted.top, painted.height, mask.height, move.y, before.crop.y, image.alignment?.alignY) });
}

// Zooms around a point of the frame, its middle if none is given.
export function zoomImageCrop(image, crop, factor, point = { x: .5, y: .5 }) {
  const before = shown(image, crop), { mask, dimensions } = before;
  const zoom = Math.min(CLOSEST, Math.max(MIN_CROP_PROJECTION_ZOOM, before.crop.zoom * factor));
  const painted = alignContainedMediaRectangle(mask, projectCroppedMediaRectangle(mask, dimensions, before.crop), image.alignment);
  const { width, height } = cropFocusBounds(mask, dimensions, zoom).renderedSize;
  // The part of the image under the point stays there; the crop is what then
  // lies in the middle of the frame. An image smaller than its frame keeps its
  // place in the room around it instead, and comes to rest there first.
  const focus = (start, length, room, part, next, current) => {
    if (leavesRoom(next, room)) return leavesRoom(length, room) ? current : .5;
    return within((part * room - start) / length + (.5 - part) * room / next);
  };
  return result(image, before, crop, { zoom, x: focus(painted.left, painted.width, mask.width, point.x, width, before.crop.x),
    y: focus(painted.top, painted.height, mask.height, point.y, height, before.crop.y) });
}

// The crop without the place its maker gave a small image, for a new alignment.
export function restingImageCrop(image, crop) {
  const before = shown(image, crop);
  const { width, height } = cropFocusBounds(before.mask, before.dimensions, before.crop.zoom).renderedSize;
  return result(image, before, crop, { ...before.crop, ...(leavesRoom(width, before.mask.width) && { x: .5 }),
    ...(leavesRoom(height, before.mask.height) && { y: .5 }) });
}
