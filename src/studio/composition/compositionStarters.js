import { placeCompositionLayout } from './compositionLayoutGenerator.js';
import { editCellSlides, assignSlide, setCellCaption, slideCount, slideOf } from './cellSlides.js';
import { compositionModuleWindow, withCompositionModuleWindow, compositionModuleSizeReason, pruneCellMembers } from './compositionEditorDocument.js';
import { projectCompositionCellMembers } from './editorCellGeometry.js';
import { spaceSelectionBounds } from '../../canvas/spaceViewScale.js';
import { reconcileArtworkLayers } from '../saving/domain/artworkLayers.js';
import { backgroundsBehindContents } from './compositionLayerOrder.js';
import { fillExploredDetails } from './compositionExplore.js';

// Ready-made starts for a maker's page. Each cell sits on a 12 × 8 grid as
// [column, row, columns wide, rows high, role, name, colour]. Roles:
// card (the profile card), image (a place for a work), empty (deliberate
// space), swipe (pages that turn together), tile (a colour block for a link),
// explore (a work the visitor explores in place), detail (the same work
// closer: a click turns the explored work to it), details (the name, story
// and traits of the work the first swipe or work cell shows), text (a place
// for words) and index (the chapters of the Profile page by name).
//
// The chapter templates (`chapter: true`) lay out one page of a Profile
// page's chapter and keep the page's colour and font.
const COLUMNS = 12, ROWS = 8;
export const COMPOSITION_STARTERS = Object.freeze([
  {
    id: 'photographer', label: 'Photographer', description: 'One large work, a quiet card and open space.',
    width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    page: { backgroundColor: '#f2efe9', font: 'cormorant' },
    cells: [
      [0, 0, 8, 8, 'image', 'Main work', '#d9d4cb'],
      [8, 0, 4, 3, 'card', 'Profile card'],
      [8, 3, 4, 3, 'empty', 'Empty cell 1'],
      [8, 6, 2, 2, 'image', 'Detail', '#d9d4cb'],
      [10, 6, 2, 2, 'empty', 'Empty cell 2'],
    ],
  },
  {
    id: 'editorial', label: 'Editorial', description: 'One big image edge to edge, no cards, open space around the text.',
    width: 1600, height: 1000, gap: 0, padding: 0, radius: 0,
    page: { backgroundColor: '#ecebe6', font: 'cormorant' },
    cells: [
      [0, 0, 12, 5, 'image', 'Main work', '#d6d2c9'],
      [0, 5, 5, 3, 'card', 'Profile card'],
      [5, 5, 3, 3, 'empty', 'Empty cell'],
      [8, 5, 4, 3, 'image', 'Second work', '#d6d2c9'],
    ],
  },
  {
    id: 'musician', label: 'Musician', description: 'Releases that swipe together, in a dark room.',
    width: 1600, height: 1000, gap: 12, padding: 12, radius: 18,
    page: { backgroundColor: '#101014', font: 'plex' },
    cells: [
      [0, 0, 5, 4, 'card', 'Profile card'],
      [5, 0, 7, 5, 'swipe', 'Release cover', '#1d1d26'],
      [0, 4, 5, 4, 'swipe', 'Release notes', '#2a1f3d'],
      [5, 5, 4, 3, 'tile', 'Listen link', '#c8553d'],
      [9, 5, 3, 3, 'tile', 'Tour link', '#1d1d26'],
    ],
  },
  {
    id: 'shop', label: 'Shop', description: 'Works in a row, with tiles that lead to the shop.',
    width: 1600, height: 1000, gap: 10, padding: 10, radius: 8,
    page: { backgroundColor: '#f6f1ea', font: 'sora' },
    cells: [
      [0, 0, 6, 3, 'card', 'Profile card'],
      [6, 0, 6, 3, 'image', 'Banner', '#e3d5c3'],
      [0, 3, 4, 3, 'image', 'Work 1', '#ffffff'],
      [4, 3, 4, 3, 'image', 'Work 2', '#ffffff'],
      [8, 3, 4, 3, 'image', 'Work 3', '#ffffff'],
      [0, 6, 6, 2, 'tile', 'Shop link', '#1f1f1f'],
      [6, 6, 6, 2, 'tile', 'Contact link', '#c8553d'],
    ],
  },
]);
// The chapters of a Profile page: what a visitor finds behind a tile.
export const CHAPTER_TEMPLATES = Object.freeze([
  {
    id: 'landing', label: 'Landing', description: 'Your card, a few words on what this place is, and tiles that open your chapters.',
    chapter: true, width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    cells: [
      [0, 0, 5, 8, 'card', 'Profile card'],
      [5, 0, 7, 3, 'text', 'Introduction', '#1f1f24'],
      [5, 3, 4, 5, 'image', 'Chapter tile 1', '#2a2a31'],
      [9, 3, 3, 5, 'image', 'Chapter tile 2', '#2a2a31'],
    ],
  },
  {
    id: 'index', label: 'Index', description: 'Your chapters as a list of words, beside a work.',
    chapter: true, width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    cells: [
      [0, 0, 7, 8, 'index', 'Index'],
      [7, 0, 5, 8, 'image', 'Cover', '#2a2a31'],
    ],
  },
  {
    id: 'explorer', label: 'Work explorer', description: 'One large work to explore, its story, and details that turn the work to them.',
    chapter: true, width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    cells: [
      [0, 0, 8, 8, 'explore', 'The work', '#141417'],
      [8, 0, 4, 3, 'text', 'About the work', '#1f1f24'],
      [8, 3, 2, 3, 'detail', 'Detail 1', '#141417'],
      [10, 3, 2, 3, 'detail', 'Detail 2', '#141417'],
      [8, 6, 4, 2, 'detail', 'Detail 3', '#141417'],
    ],
  },
  {
    id: 'collection', label: 'Collection', description: 'Works that swipe in one large cell, with the name, story and traits of the one in view.',
    chapter: true, width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    cells: [
      [0, 0, 8, 8, 'swipe', 'Collection', '#141417'],
      [8, 0, 4, 6, 'details', 'Work details'],
      [8, 6, 4, 2, 'text', 'About the collection', '#1f1f24'],
    ],
  },
  {
    id: 'writing', label: 'Writing', description: 'A picture and the words beside it.',
    chapter: true, width: 1600, height: 1000, gap: 16, padding: 16, radius: 0,
    cells: [
      [0, 0, 5, 8, 'image', 'Picture', '#2a2a31'],
      [5, 0, 7, 8, 'text', 'Article', '#1f1f24'],
    ],
  },
]);
const TEMPLATES = [...COMPOSITION_STARTERS, ...CHAPTER_TEMPLATES];
const SWIPE_PAGES = 3;
const LINK_TILE_NAMES = new Set(TEMPLATES.flatMap(starter => starter.cells)
  .filter(cell => cell[4] === 'tile').map(cell => cell[5]));
// A template's colour tile is meant to lead somewhere, not to hold a work.
export const isStarterLinkTile = name => LINK_TILE_NAMES.has(name);
// A template's text cell is meant for words.
const TEXT_CELL_NAMES = new Set(TEMPLATES.flatMap(starter => starter.cells).filter(cell => cell[4] === 'text').map(cell => cell[5]));
export const isStarterTextCell = name => TEXT_CELL_NAMES.has(name);

// Grid lines are shared, so neighbouring cells always meet exactly at the gap.
export function starterLayout(starter) {
  const { width, height, gap, padding, radius } = starter;
  const line = (count, size) => index => Math.round(padding + index * (size - 2 * padding + gap) / count);
  const x = line(COLUMNS, width), y = line(ROWS, height);
  const rectangles = starter.cells.map(([column, row, columns, rows]) => ({
    left: x(column), top: y(row),
    width: x(column + columns) - gap - x(column), height: y(row + rows) - gap - y(row),
  }));
  return { width, height, radius, rectangles };
}

export function applyCompositionStarter(value, id) {
  const chosen = TEMPLATES.find(item => item.id === id);
  if (!chosen) throw new Error('Choose an available start.');
  // A chapter's page keeps the spacing of the Profile page: it is the same
  // for every page, and changing it would refit all of them.
  const spacing = chosen.chapter && value.bento ? { gap: value.bento.gap ?? chosen.gap, padding: value.bento.padding ?? chosen.padding } : {};
  const starter = { ...chosen, ...spacing };
  const { emptied, works } = takeWorks(value);
  let next = placeCompositionLayout(emptied, starterLayout(starter), starter);
  const roles = new Map(next.cells.map((cell, index) => [cell.id, starter.cells[index][4]]));
  next = styleStarterCells(next, starter, roles);
  next = linkSwipeCells(next, roles);
  next = linkWorkCells(next, roles);
  next = placeWorks(next, works, roles);
  // The explored work shows closer in the details no other work took.
  next = fillExploredDetails(next, next.cells.find(cell => cell.opens === 'explore')?.id);
  return worksInFront(value, next);
}

// New cells join the layer order behind the works they hold.
function worksInFront(previous, value) {
  const next = reconcileArtworkLayers(previous, value);
  if (!Array.isArray(next.artworkLayers)) return next;
  return { ...next, artworkLayers: backgroundsBehindContents(next.artworkLayers, next.cells) };
}

function styleStarterCells(value, starter, roles) {
  const names = new Map(value.cells.map((cell, index) => [cell.id, starter.cells[index]]));
  const cells = value.cells.map(cell => {
    const { tile: _tile, opens: _opens, details: _details, ...rest } = cell;
    const role = roles.get(cell.id);
    const tile = { card: 'profile', index: 'index' }[role];
    // A tile keeps the chapter it opens.
    const opens = role === 'explore' ? 'explore' : role === 'tile' && cell.opens?.page ? cell.opens : null;
    return { ...rest, radius: starter.radius, ...(tile && { tile }), ...(opens && { opens }) };
  });
  const shapes = value.shapes.map(shape => {
    const role = names.get(shape.id);
    if (!role) return shape;
    const [, , , , kind, name, color] = role;
    const hidden = ['card', 'empty', 'index', 'details'].includes(kind);
    const painted = hidden ? { opacity: 0, grain: 0 } : { color, opacity: 1 };
    return { ...shape, name, ...painted };
  });
  return { ...value, ...starter.page, ...(!starter.chapter && { showFrame: false }), cells, shapes };
}

function linkSwipeCells(value, roles) {
  const [first, ...others] = value.cells.filter(cell => roles.get(cell.id) === 'swipe');
  if (!first) return value;
  const pages = Array.from({ length: SWIPE_PAGES - 1 }, () => []);
  let next = { ...value, cells: value.cells.map(cell => cell === first ? { ...cell, slides: pages } : cell) };
  for (const other of others) next = editCellSlides(next, other.id, 'link', first.id);
  return next;
}

// A details cell describes the work the first swipe (or work) cell shows.
function linkWorkCells(value, roles) {
  const source = value.cells.find(cell => roles.get(cell.id) === 'swipe') || value.cells.find(cell => ['explore', 'image'].includes(roles.get(cell.id)));
  if (!source) return value;
  return { ...value, cells: value.cells.map(cell => roles.get(cell.id) === 'details' ? { ...cell, details: source.id } : cell) };
}

// Works already on the page move along with a new template: every page of a
// cell, and every loose image, becomes one work for a work cell.
function takeWorks(value) {
  const contained = new Set(value.cells.flatMap(cell => cell.members));
  const locked = new Set(value.canvas.lockedLayerIds || []);
  const fromCells = value.cells.flatMap(cell => cellWorks(value, cell));
  const loose = value.imageModules
    .filter(image => !contained.has(image.id) && !locked.has(image.id))
    .map(image => ({ members: [image.id], frames: { [image.id]: compositionModuleWindow(value, image.id) } }))
    .filter(work => work.frames[work.members[0]]);
  const cells = value.cells.map(emptyCell);
  return { emptied: { ...value, cells }, works: [...fromCells, ...loose] };
}

function cellWorks(value, cell) {
  const from = compositionModuleWindow(value, cell.id);
  const pages = Array.from({ length: slideCount(cell) }, (_, page) => page);
  return pages.map(page => {
    const members = cell.members.filter(id => slideOf(cell, id) === page);
    const inPage = list => (list || []).filter(id => members.includes(id));
    const frames = Object.fromEntries(members.map(id => [id, compositionModuleWindow(value, id)]));
    const anchors = (cell.memberAnchors || []).filter(anchor => anchor.members.every(id => members.includes(id)));
    return { members, frames, from, anchors, fitText: inPage(cell.fitText),
      lockedMembers: inPage(cell.lockedMembers), caption: cell.captions?.[page] || '' };
  }).filter(work => work.members.length);
}

function emptyCell(cell) {
  const { slides: _slides, captions: _captions, swipeLink: _link, swipeDirection: _direction, ...rest } = pruneCellMembers(cell, new Set());
  return rest;
}

// Words go to the template's text cells and works to its work cells: fill
// the first page of every such cell, then their other pages, and only then
// add pages to the first of them. Words with no text cell go with the works.
// The profile card never takes a work.
function placeWorks(value, works, roles) {
  const cellsFor = kinds => value.cells.filter(cell => kinds.includes(roles.get(cell.id)));
  const textual = work => work.members.some(id => id.startsWith('text:'));
  const visualTargets = cellsFor(['explore', 'image', 'swipe', 'detail']), textTargets = cellsFor(['text']);
  if (works.length && !visualTargets.length && !textTargets.length) throw new Error('This template has no place for your works.');
  const words = textTargets.length ? works.filter(textual) : [];
  const rest = works.filter(work => !words.includes(work));
  if (rest.length && !visualTargets.length) throw new Error('This template has no place for your works.');
  return fill(fill(value, words, textTargets), rest, visualTargets);
}

function fill(value, works, targets) {
  const slots = targets.flatMap((cell, order) => Array.from({ length: slideCount(cell) }, (_, page) => ({ id: cell.id, page, order })))
    .sort((a, b) => a.page - b.page || a.order - b.order);
  let next = value;
  works.forEach((work, index) => {
    let slot = slots[index];
    if (!slot) {
      next = editCellSlides(next, targets[0].id, 'add');
      slot = { id: targets[0].id, page: slideCount(next.cells.find(cell => cell.id === targets[0].id)) - 1 };
    }
    next = placeWork(next, slot, work);
  });
  return next;
}

function placeWork(value, { id, page }, work) {
  const join = (list, more) => more?.length ? { [list]: [...(cell[list] || []), ...more] } : {};
  const cell = value.cells.find(item => item.id === id);
  const joined = { ...cell, members: [...cell.members, ...work.members],
    ...join('memberAnchors', work.anchors), ...join('fitText', work.fitText), ...join('lockedMembers', work.lockedMembers) };
  let next = { ...value, cells: value.cells.map(item => item === cell ? assignSlide(joined, work.members, page) : item) };
  const frames = workFrames(compositionModuleWindow(next, id), work);
  for (const member of work.members) next = withCompositionModuleWindow(next, member, frames[member]);
  return work.caption ? setCellCaption(next, id, page, work.caption) : next;
}

// A work from a cell keeps its place within the cell; a loose work, or one
// that would become too small, fits whole in the middle of its new cell.
export function workFrames(frame, work) {
  if (work.from) {
    const cell = { fitText: work.fitText, memberAnchors: work.anchors };
    const projected = projectCompositionCellMembers(work.from, frame, work.frames, cell, { moveContents: true });
    if (Object.entries(projected).every(([id, content]) => !compositionModuleSizeReason(id, content))) return projected;
  }
  return fitInside(frame, work.frames);
}

function fitInside(frame, frames) {
  const bounds = spaceSelectionBounds(Object.values(frames));
  const scale = Math.min(frame.width / bounds.width, frame.height / bounds.height);
  const left = frame.left + (frame.width - bounds.width * scale) / 2;
  const top = frame.top + (frame.height - bounds.height * scale) / 2;
  return Object.fromEntries(Object.entries(frames).map(([id, item]) => [id, {
    left: left + (item.left - bounds.left) * scale, top: top + (item.top - bounds.top) * scale,
    width: item.width * scale, height: item.height * scale }]));
}
