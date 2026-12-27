const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
export const MIN_CROP_PROJECTION_ZOOM = 0.1;

function assertRectangle(rectangle) {
  if (!rectangle
    || !Number.isFinite(rectangle.left) || !Number.isFinite(rectangle.top)
    || !Number.isFinite(rectangle.width) || rectangle.width <= 0
    || !Number.isFinite(rectangle.height) || rectangle.height <= 0) {
    throw new TypeError('Crop projection requires a positive mask rectangle');
  }
  return rectangle;
}

function assertMedia(media) {
  if (!media
    || !Number.isFinite(media.width) || media.width <= 0
    || !Number.isFinite(media.height) || media.height <= 0) {
    throw new TypeError('Crop projection requires positive native media dimensions');
  }
  return media;
}

function assertCrop(crop) {
  if (!crop
    || !Number.isFinite(crop.x) || crop.x < 0 || crop.x > 1
    || !Number.isFinite(crop.y) || crop.y < 0 || crop.y > 1
    || !Number.isFinite(crop.zoom) || crop.zoom < MIN_CROP_PROJECTION_ZOOM || crop.zoom > 4) {
    throw new TypeError('Crop projection requires canonical focus and zoom');
  }
  return crop;
}

// An axis on which the media leaves room in its mask. One that only just covers
// it, give or take a rounding, leaves none.
export const leavesRoom = (length, room) => room - length > room * 1e-6;

// On an axis that overflows, the crop is the point of the media in the middle of
// the mask. On one that leaves room, it is the part of that room before the media.
const focusRange = (length, room) => {
  if (leavesRoom(length, room)) return { minimum: 0, maximum: 1 };
  const inset = Math.min(0.5, room / (2 * length));
  return { minimum: inset, maximum: 1 - inset };
};
const placedAt = (start, room, length, focus) =>
  start + (leavesRoom(length, room) ? (room - length) * focus : (room / 2) - (focus * length));

export function cropFocusBounds(maskRectangle, media, zoom) {
  const mask = assertRectangle(maskRectangle);
  const source = assertMedia(media);
  if (!Number.isFinite(zoom) || zoom < MIN_CROP_PROJECTION_ZOOM || zoom > 4) {
    throw new TypeError('Crop projection requires zoom from 0.1 through 4');
  }
  const scale = Math.max(mask.width / source.width, mask.height / source.height) * zoom;
  const width = source.width * scale;
  const height = source.height * scale;
  return {
    x: focusRange(width, mask.width),
    y: focusRange(height, mask.height),
    renderedSize: { width, height },
  };
}

export function normalizeCropForMask(crop, maskRectangle, media) {
  const value = assertCrop(crop);
  const bounds = cropFocusBounds(maskRectangle, media, value.zoom);
  return {
    x: clamp(value.x, bounds.x.minimum, bounds.x.maximum),
    y: clamp(value.y, bounds.y.minimum, bounds.y.maximum),
    zoom: value.zoom,
  };
}

export function projectCroppedMediaRectangle(maskRectangle, media, crop) {
  const mask = assertRectangle(maskRectangle);
  const normalized = normalizeCropForMask(crop, mask, media);
  const { renderedSize } = cropFocusBounds(mask, media, normalized.zoom);
  return {
    left: placedAt(mask.left, mask.width, renderedSize.width, normalized.x),
    top: placedAt(mask.top, mask.height, renderedSize.height, normalized.y),
    width: renderedSize.width,
    height: renderedSize.height,
  };
}
