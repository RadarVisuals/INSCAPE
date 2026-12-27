import { keptMedia } from '../../publication/domain/livePicture.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { createImagePresentation, MAX_IMAGE_MODULES } from '../image/imageModule.js';
import { splitCompositionBentoCell } from './compositionBentoGrid.js';
import { editCellSlides, slideOf, withCaptions } from './cellSlides.js';
import { placeCompositionLayout } from './compositionLayoutGenerator.js';
import { compositionReadingOrder } from './compositionResponsiveImages.js';
import { MENU_CELL } from './doorNeeds.js';
import { cellIsFree, compositionModuleWindow, isEmptySpace, reconcileCompositionCells, withCompositionModuleWindow } from './compositionEditorDocument.js';

// The bento inside a folder of the Profile page, changed from outside it: the
// works in it, one more, one less, another order. A folder keeps its own layout
// (the card, a large first work, the rest in rows) until the maker moves a line
// in it. From then on their layout stays, and only the cells involved change.

// One cell of the sixteen is for the profile card, the way back.
export const MAX_FOLDER_WORKS = 15;
const PAGE = { width: 1920, height: 1080 }, SPACING = { gap: 16, padding: 16 };
const CARD_SHARE = .2, ROW_UP_TO = 3;

// Splits a length into equal parts with the gap between them, on whole pixels.
function parts(count, start, length) {
  const line = index => Math.round(start + index * (length + SPACING.gap) / count);
  return Array.from({ length: count }, (_, index) => ({ start: line(index), size: line(index + 1) - SPACING.gap - line(index) }));
}
const rowOf = (count, { left, top, width, height }) =>
  parts(count, left, width).map(part => ({ left: part.start, top, width: part.size, height }));

// The card on the left, and beside it up to three works in one row, or a large
// first work with the others in rows. Without works there is one cell for them.
export function folderRectangles(count) {
  const { gap, padding } = SPACING, height = PAGE.height - 2 * padding;
  const card = { left: padding, top: padding, width: Math.round((PAGE.width - 2 * padding) * CARD_SHARE), height };
  const left = card.left + card.width + gap, width = PAGE.width - padding - left;
  if (count <= ROW_UP_TO) return [card, ...rowOf(Math.max(1, count), { left, top: padding, width, height })];
  const large = { left, top: padding, width: Math.round(width * (count > 9 ? .36 : .44)), height };
  const beside = { left: left + large.width + gap, width: width - large.width - gap };
  const others = count - 1, rows = parts(others < 10 ? 2 : 3, padding, height);
  let placed = 0;
  return [card, large, ...rows.flatMap((row, index) => {
    const share = Math.ceil((others - placed) / (rows.length - index));
    placed += share;
    return rowOf(share, { ...beside, top: row.start, height: row.size });
  })];
}

const near = (a, b) => ['left', 'top', 'width', 'height'].every(key => Math.abs(a[key] - b[key]) <= 1);
const arrange = (value, works, radius = value.cells.find(cell => cell.tile === 'profile')?.radius || 0) =>
  placeCompositionLayout(value, { ...PAGE, radius, rectangles: folderRectangles(works) }, SPACING);

// The cells in the order of the folder's own layout, or null once the maker
// arranged them differently.
function ownLayout(value) {
  const { left, top } = canvasArea(value.canvas);
  const frames = value.cells.map(cell => ({ cell, frame: compositionModuleWindow(value, cell.id) }));
  const cells = folderRectangles(value.cells.length - 1)
    .map(rectangle => frames.find(({ frame }) => near(frame, { ...rectangle, left: left + rectangle.left, top: top + rectangle.top }))?.cell);
  return cells.length === value.cells.length && cells.every(Boolean) && cells[0].tile === 'profile' ? cells : null;
}

const step = (before, after) => reconcileCompositionCells(before, after, { resizeContents: true, moveContents: true });

// Every work in the folder, in the order its page reads.
export function folderWorks(value) {
  const works = new Map(value.imageModules.filter(image => image.artwork?.asset).map(image => [image.id, image]));
  const inCells = compositionReadingOrder(value, value.cells)
    .flatMap(cell => cell.members.filter(id => works.has(id)).sort((a, b) => slideOf(cell, a) - slideOf(cell, b)));
  return [...inCells, ...[...works.keys()].filter(id => !inCells.includes(id))].map(id => works.get(id));
}

// Whether this image is in the folder already.
export const holdsWork = (value, { asset }) => folderWorks(value).some(({ artwork }) =>
  artwork.asset.stableAssetId === asset.stableAssetId && keptMedia(artwork.asset).url === keptMedia(asset).url);

function putWork(value, cellId, artwork) {
  const id = `image:${crypto.randomUUID()}`, frame = compositionModuleWindow(value, cellId);
  const record = { id, name: 'Image', width: 1, height: 1, artwork, visibility: 'PUBLIC' };
  const placed = { ...value, imageModules: [...value.imageModules, record],
    cells: value.cells.map(cell => cell.id === cellId ? { ...cell, members: [...cell.members, id] } : cell),
    canvas: { ...value.canvas, imageModules: [...value.canvas.imageModules, createImagePresentation(id)] } };
  return withCompositionModuleWindow(placed, id, frame);
}

const size = (value, id) => {
  const { width, height } = compositionModuleWindow(value, id);
  return width * height;
};

// Halves the largest cell with a work, across its longer side.
function splitLargest(value) {
  const [largest] = value.cells.filter(cell => cell.members.length).sort((a, b) => size(value, b.id) - size(value, a.id));
  if (!largest) throw new Error('This folder has no room for another work. Open it to make some.');
  const { width, height } = compositionModuleWindow(value, largest.id), id = `shape:${crypto.randomUUID()}`;
  return { value: splitCompositionBentoCell(value, largest.id, width >= height ? 'x' : 'y', id), cellId: id };
}

// A row of strips takes every work. Otherwise it goes in the first empty cell,
// or in a new one.
function withRoom(value) {
  const strips = value.cells.find(cell => cell.strips);
  const taking = strips || compositionReadingOrder(value, value.cells).find(cell => cellIsFree(cell) && !isEmptySpace(value, cell));
  if (taking) return { value, cellId: taking.id };
  const own = ownLayout(value);
  if (!own) return splitLargest(value);
  const arranged = arrange({ ...value, cells: own }, own.length);
  return { value: arranged, cellId: arranged.cells.at(-1).id };
}

function addWork(value, artwork) {
  if (folderWorks(value).length >= MAX_FOLDER_WORKS || value.imageModules.length >= MAX_IMAGE_MODULES)
    throw new Error(`A folder holds ${MAX_FOLDER_WORKS} works at most.`);
  const room = withRoom(value);
  return step(value, putWork(step(value, room.value), room.cellId, artwork));
}
export const addFolderWorks = (value, artworks) => artworks.reduce(addWork, value);

// The bento of a new folder on an empty draft: the profile card with these works,
// in cells as round as the tile of the folder.
export function newFolder(draft, artworks, radius = 0) {
  const { shapes, cells, ...page } = arrange(draft, 0, radius);
  const [card] = cells;
  const named = shapes.map(shape => shape.id === card.id ? { ...shape, name: MENU_CELL } : shape);
  const empty = { ...page, showFrame: false, shapes: named, cells: cells.map(cell => cell === card ? { ...cell, tile: 'profile' } : cell) };
  return addFolderWorks(step(draft, empty), artworks);
}

function withoutCell(value, id) {
  const own = ownLayout(value);
  const keep = item => item.id !== id;
  const rest = { ...value, cells: (own || value.cells).filter(keep), shapes: value.shapes.filter(keep),
    canvas: { ...value.canvas, shapes: value.canvas.shapes.filter(keep) } };
  return own ? arrange(rest, rest.cells.length - 1) : rest;
}

// Takes a work out. Its cell goes with it when that held nothing else, except
// the last one: a folder keeps a place for works.
export function removeFolderWork(value, id) {
  const cell = value.cells.find(item => item.members.includes(id));
  const without = step(value, { ...value, imageModules: value.imageModules.filter(image => image.id !== id),
    canvas: { ...value.canvas, imageModules: value.canvas.imageModules.filter(image => image.id !== id) } });
  if (!cell || cell.strips) return without;
  if (cell.slides) return withoutEmptySlide(without, cell, slideOf(cell, id));
  if (cell.members.length > 1 || cell.href || value.cells.filter(item => item.tile !== 'profile').length === 1) return without;
  return step(without, withoutCell(without, cell.id));
}

function withoutEmptySlide(value, { id, swipeLink, members }, page) {
  const cell = value.cells.find(item => item.id === id);
  const holds = members.some(member => cell.members.includes(member) && slideOf(cell, member) === page);
  return holds || swipeLink ? value : editCellSlides(value, id, 'remove', page);
}

// Puts a work at another place in the order. The places stay as they are; the
// works move through them, each with its own caption.
export function moveFolderWork(value, id, to) {
  const places = folderWorks(value).map(work => work.id), order = places.filter(item => item !== id);
  order.splice(to, 0, id);
  const comes = new Map(places.map((place, index) => [place, order[index]]));
  const cells = JSON.parse(JSON.stringify(value.cells), (_key, entry) => comes.get(entry) || entry)
    .map(cell => movedCaptions(value, cell));
  return places.reduce((next, place) => withCompositionModuleWindow(next, comes.get(place), compositionModuleWindow(value, place)),
    { ...value, cells });
}

function movedCaptions(value, cell) {
  const from = value.cells.find(item => item.id === cell.id);
  if (cell.strips || !value.cells.some(item => item.captions)) return cell;
  const pages = Array.from({ length: 1 + (cell.slides?.length || 0) }, (_, page) => {
    const images = cell.members.filter(id => id.startsWith('image:') && slideOf(cell, id) === page);
    return images.length === 1 ? captionOf(value, images[0]) : from.captions?.[page] || '';
  });
  return withCaptions(cell, pages);
}
function captionOf(value, id) {
  const cell = value.cells.find(item => item.members.includes(id));
  return cell?.captions?.[slideOf(cell, id)] || '';
}
