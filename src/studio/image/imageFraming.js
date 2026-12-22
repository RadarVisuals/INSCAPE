import { cropFocusBounds, MIN_CROP_PROJECTION_ZOOM, normalizeCropForMask, projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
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

// The image follows the pointer; `move` is a part of the frame's size.
export function panImageCrop(image, crop, move) {
  const before = shown(image, crop), { mask, dimensions } = before;
  const { width, height } = cropFocusBounds(mask, dimensions, before.crop.zoom).renderedSize;
  const within = value => Math.min(1, Math.max(0, value));
  return result(image, before, crop, { ...before.crop, x: within(before.crop.x - move.x * mask.width / width),
    y: within(before.crop.y - move.y * mask.height / height) });
}

// Zooms around a point of the frame, its middle if none is given.
export function zoomImageCrop(image, crop, factor, point = { x: .5, y: .5 }) {
  const before = shown(image, crop), { mask, dimensions } = before;
  const zoom = Math.min(CLOSEST, Math.max(MIN_CROP_PROJECTION_ZOOM, before.crop.zoom * factor));
  const painted = alignContainedMediaRectangle(mask, projectCroppedMediaRectangle(mask, dimensions, before.crop), image.alignment);
  const { width, height } = cropFocusBounds(mask, dimensions, zoom).renderedSize;
  // The part of the image under the point stays there; the crop is what then
  // lies in the middle of the frame.
  const focus = (start, length, room, part, next) =>
    Math.min(1, Math.max(0, (part * room - start) / length + (.5 - part) * room / next));
  return result(image, before, crop, { zoom, x: focus(painted.left, painted.width, mask.width, point.x, width),
    y: focus(painted.top, painted.height, mask.height, point.y, height) });
}
