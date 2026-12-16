import { artworkFittedRectangle } from '../image/artworkFit.js';

// A cell that opens 'explore' lets the visitor walk through its work in
// place: drag it, zoom it, and turn to a detail. A camera is where the work
// stands in its cell: moved by x and y and enlarged by `scale` from the
// cell's top-left corner, in the cell's own pixels.
export const MAX_ZOOM = 12;
export const RESTING = Object.freeze({ scale: 1, x: 0, y: 0 });

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// The whole work as it lies on the page, beyond the crop of its window: as
// ImageArtwork lays it out.
function wholeWork(artwork, window, alignment) {
  const fitted = artworkFittedRectangle(artwork, { left: 0, top: 0, width: window.width, height: window.height }, alignment);
  return { left: window.left + fitted.left, top: window.top + fitted.top, width: fitted.width, height: fitted.height };
}

// A camera never shows less of the work than the cell holds at rest.
export function clampCamera(camera, size) {
  const scale = clamp(camera.scale, 1, MAX_ZOOM);
  return { scale, x: clamp(camera.x, size.width * (1 - scale), 0), y: clamp(camera.y, size.height * (1 - scale), 0) };
}

// Zoom by a factor about a point of the cell, which stays where it is.
export function zoomCamera(camera, factor, point, size) {
  const scale = clamp(camera.scale * factor, 1, MAX_ZOOM), ratio = scale / camera.scale;
  return clampCamera({ scale, x: point.x - (point.x - camera.x) * ratio, y: point.y - (point.y - camera.y) * ratio }, size);
}

// The part of its work a cell shows, as fractions of the whole work.
export function shownPart({ artwork, window, alignment }, frame) {
  const work = wholeWork(artwork, window, alignment);
  const left = Math.max(frame.left, work.left), top = Math.max(frame.top, work.top);
  const right = Math.min(frame.left + frame.width, work.left + work.width), bottom = Math.min(frame.top + frame.height, work.top + work.height);
  if (right <= left || bottom <= top) return null;
  return { left: (left - work.left) / work.width, top: (top - work.top) / work.height,
    width: (right - left) / work.width, height: (bottom - top) / work.height };
}

// The camera that shows that part of the work whole, in the middle of the cell that explores it.
export function cameraOnPart(part, { artwork, window, alignment }, frame) {
  const work = wholeWork(artwork, window, alignment);
  const region = { left: work.left - frame.left + part.left * work.width, top: work.top - frame.top + part.top * work.height,
    width: part.width * work.width, height: part.height * work.height };
  const scale = clamp(Math.min(frame.width / region.width, frame.height / region.height), 1, MAX_ZOOM);
  return clampCamera({ scale, x: frame.width / 2 - scale * (region.left + region.width / 2),
    y: frame.height / 2 - scale * (region.top + region.height / 2) }, frame);
}

// Which cells on a page are details of a work explored there: a cell that
// shows the same work as an exploring cell and opens nothing itself. Each
// detail gets the camera that turns the exploring cell to it.
// `works` gives each cell its first work with its window and alignment.
export function compositionDetails(cells, works) {
  const explorers = cells.filter(cell => cell.opens === 'explore' && works.get(cell.id));
  const details = new Map();
  for (const cell of cells) {
    const work = works.get(cell.id);
    if (!work || cell.opens) continue;
    const target = explorers.find(explorer => works.get(explorer.id).artwork.asset.media.url === work.artwork.asset.media.url);
    const part = target && shownPart(work, cell.frame);
    if (part) details.set(cell.id, { explorer: target.id, camera: cameraOnPart(part, works.get(target.id), target.frame) });
  }
  return details;
}
