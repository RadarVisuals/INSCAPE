import { artworkFittedRectangle } from '../image/artworkFit.js';
import { MAX_IMAGE_MODULES } from '../image/imageModule.js';
import { compositionModuleWindow, withCompositionModuleWindow } from './compositionEditorDocument.js';
import { morphKey } from './compositionPages.js';

// A cell that opens 'explore' lets the visitor walk through its work in
// place: drag it, zoom it, and turn to a detail. A camera is where the work
// stands in its cell: moved by x and y and enlarged by `scale` from the
// cell's top-left corner, in the cell's own pixels.
export const MAX_ZOOM = 12;
export const RESTING = Object.freeze({ scale: 1, x: 0, y: 0 });
// The Work explorer template names and numbers the cells that show its work closer.
const DETAIL_CELL = /^Detail ([1-9]\d*)$/u;
// Where a detail looks: the point of the work in the middle of its cell, at
// 2.5 times the size that fills the cell. Each detail looks somewhere else:
// the first top left, the second in the middle, the third bottom right.
const DETAIL_ZOOM = 2.5;
const DETAIL_FOCUS = Object.freeze([{ x: 0.25, y: 0.25 }, { x: 0.5, y: 0.5 }, { x: 0.75, y: 0.75 }]);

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

// The work a cell explores: its first one.
function exploredImage(value, cell) {
  const images = cell.members.map(id => value.imageModules.find(image => image.id === id));
  return images.find(image => image?.artwork);
}

// The number the template gave a detail cell, from 1; 0 for any other cell.
function detailNumber(value, cell) {
  const name = value.shapes.find(shape => shape.id === cell.id)?.name || '';
  return Number(DETAIL_CELL.exec(name)?.[1] || 0);
}

// The detail cells of a page that hold nothing yet and may be filled.
export function emptyDetailCells(value) {
  const locked = value.canvas.lockedLayerIds || [];
  const taken = cell => cell.members.length || cell.tile || cell.details || cell.content || cell.href || cell.opens;
  return value.cells.filter(cell => detailNumber(value, cell) && !taken(cell) && !locked.includes(cell.id));
}

// The explored work again, filling a detail cell closer on one point: a crop
// like any other, which the maker can change.
function withDetail(value, cell, image) {
  if (value.imageModules.length >= MAX_IMAGE_MODULES) return value;
  const id = `image:${crypto.randomUUID()}`;
  const focus = DETAIL_FOCUS[(detailNumber(value, cell) - 1) % DETAIL_FOCUS.length];
  const artwork = { ...structuredClone(image.artwork), id: `artwork:${crypto.randomUUID()}`,
    crop: { ...focus, zoom: DETAIL_ZOOM } };
  const next = { ...value, imageModules: [...value.imageModules, { ...image, id, artwork }],
    cells: value.cells.map(item => item.id === cell.id ? { ...item, members: [id] } : item) };
  return withCompositionModuleWindow(next, id, compositionModuleWindow(value, cell.id));
}

// A work that lands in an explored cell also fills the page's empty detail
// cells, each closer on another part of it. Details the maker filled stay.
export function fillExploredDetails(value, cellId) {
  const explored = value.cells.find(cell => cell.id === cellId);
  const image = explored && exploredImage(value, explored);
  if (!image) return value;
  return emptyDetailCells(value).reduce((next, cell) => withDetail(next, cell, image), value);
}

// The explored cells of a page that show another work than before.
export function newlyExploredCells(before, next) {
  const shown = (value, cell) => exploredImage(value, cell)?.artwork.asset.media.url;
  const previous = new Map(before.cells.map(cell => [morphKey(cell), shown(before, cell)]));
  return next.cells.filter(cell => cell.opens === 'explore' && shown(next, cell)
    && shown(next, cell) !== previous.get(morphKey(cell)));
}
