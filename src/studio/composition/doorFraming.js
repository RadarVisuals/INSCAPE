import { IMAGE_FILL_CROP, validImageCrop } from '../image/imageModule.js';
import { MIN_CROP_PROJECTION_ZOOM } from '../../artwork/focus/focusCrop.js';

// A folder with more works shows the edges of at most two behind the one on its
// tile, each this much of its name's size above the one before it.
export const DOOR_PEEK = .5;
export const doorEdges = count => Math.min(2, Math.max(0, count - 1));

// Which part of its work the tile of a folder shows. Nothing chosen covers the
// tile with it, Fit shows the whole work, and anything else is a crop like that
// of an image. The work inside the folder keeps its own.
export const DOOR_FIT = 'fit';
export const validDoorView = view => view === DOOR_FIT
  || Boolean(view) && validImageCrop(view, MIN_CROP_PROJECTION_ZOOM);

// The crop to paint, or null for the whole work. A scape framed before it became
// a folder may still hold a region of itself, which says nothing about the work.
export function doorCrop({ artwork }, view) {
  if (view === DOOR_FIT) return null;
  if (validDoorView(view)) return view;
  const crop = artwork.crop || IMAGE_FILL_CROP;
  return { ...crop, zoom: Math.max(1, crop.zoom) };
}
