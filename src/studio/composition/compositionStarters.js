import { cellScape } from '../../publication/domain/compositionLinks.js';
import { placeCompositionLayout } from './compositionLayoutGenerator.js';
import { editCellSlides, assignSlide, setCellCaption, slideCount, slideOf } from './cellSlides.js';
import { compositionModuleWindow, withCompositionModuleWindow, compositionModuleSizeReason } from './compositionEditorDocument.js';
import { folderRectangles, MAX_FOLDER_WORKS } from './folderWorks.js';
import { projectCompositionCellMembers } from './editorCellGeometry.js';
import { spaceSelectionBounds } from '../../canvas/spaceViewScale.js';
import { reconcileArtworkLayers } from '../saving/domain/artworkLayers.js';
import { backgroundsBehindContents } from './compositionLayerOrder.js';
import { STARTING_CELL_FILL } from '../shape/shapes.js';

// Ready-made layouts. Each cell sits on a 12 × 8 grid as
// [column, row, columns wide, rows high, role, name, slides turn together].
// The name says what belongs there, so a maker reads it in the empty cell.
// Roles: card (the profile card), image, text, link, scape, strips (a series
// side by side), details (of the first cell's work) and open (deliberate space).
// `live` marks what moves or opens for a visitor; without it the page stands still.
// A template only sets the layout: colours and font stay the maker's own.
const COLUMNS = 12, ROWS = 8;
const LANDSCAPE = { width: 1920, height: 1080 }, PORTRAIT = { width: 1080, height: 1920 };
const SPACED = { gap: 16, padding: 16, radius: 0 }, EDGE_TO_EDGE = { gap: 0, padding: 0, radius: 0 };
export const COMPOSITION_STARTERS = Object.freeze([
  {
    id: 'big-work', place: 'profile', label: 'One big work',
    description: 'One work gets the attention, with your card and smaller works beside it.',
    ...LANDSCAPE, ...SPACED,
    cells: [
      [0, 0, 8, 8, 'image', 'Main work'],
      [8, 0, 4, 3, 'card', 'Profile card'],
      [8, 3, 4, 3, 'image', 'Second work'],
      [8, 6, 2, 2, 'image', 'Third work'],
      [10, 6, 2, 2, 'link', 'Link'],
    ],
  },
  {
    id: 'wide-cover', place: 'profile', label: 'Wide cover',
    description: 'One wide image from edge to edge, with who you are below it.',
    ...LANDSCAPE, ...EDGE_TO_EDGE,
    cells: [
      [0, 0, 12, 5, 'image', 'Main work'],
      [0, 5, 5, 3, 'card', 'Profile card'],
      [5, 5, 4, 3, 'text', 'About you'],
      [9, 5, 3, 3, 'image', 'Second work'],
    ],
  },
  {
    id: 'row-of-works', place: 'profile', label: 'Row of works',
    description: 'Four works side by side, with one clear link below them.',
    ...LANDSCAPE, ...SPACED,
    cells: [
      [0, 0, 5, 3, 'card', 'Profile card'],
      [5, 0, 7, 3, 'text', 'About you'],
      [0, 3, 3, 4, 'image', 'Work 1'],
      [3, 3, 3, 4, 'image', 'Work 2'],
      [6, 3, 3, 4, 'image', 'Work 3'],
      [9, 3, 3, 4, 'image', 'Work 4'],
      [0, 7, 12, 1, 'link', 'Link'],
    ],
  },
  {
    id: 'contents', place: 'profile', label: 'Contents', live: 'Visitors open scapes',
    description: 'Your page as a table of contents. Visitors click a tile and that scape opens.',
    ...LANDSCAPE, ...SPACED,
    cells: [
      [0, 0, 4, 8, 'card', 'Profile card'],
      [4, 0, 5, 4, 'scape', 'Scape 1'],
      [9, 0, 3, 4, 'scape', 'Scape 2'],
      [4, 4, 3, 4, 'scape', 'Scape 3'],
      [7, 4, 5, 4, 'scape', 'Scape 4'],
    ],
  },
  {
    id: 'open-spread', place: 'scape', label: 'Open spread',
    description: 'An open book: an image fills the left page, your text sits on the right with space around it.',
    ...LANDSCAPE, ...EDGE_TO_EDGE,
    cells: [
      [0, 0, 6, 8, 'image', 'Left page'],
      [6, 0, 6, 3, 'open', 'Open space'],
      [6, 3, 4, 5, 'text', 'Your text'],
      [10, 3, 2, 5, 'image', 'Small image'],
    ],
  },
  {
    id: 'work-and-close-ups', place: 'scape', label: 'Work and close-ups',
    description: 'One large work with three smaller images beside it that you crop yourself.',
    ...LANDSCAPE, ...SPACED,
    cells: [
      [0, 0, 8, 8, 'image', 'Main work'],
      [8, 0, 4, 2, 'image', 'Detail 1'],
      [8, 2, 4, 2, 'image', 'Detail 2'],
      [8, 4, 4, 2, 'image', 'Detail 3'],
      [8, 6, 4, 2, 'details', 'Work details'],
    ],
  },
  {
    id: 'story-in-slides', place: 'scape', label: 'Story in slides', live: 'Visitors swipe',
    description: 'Three pictures, each with its own words. Visitors swipe, and picture and words change together.',
    ...LANDSCAPE, ...EDGE_TO_EDGE,
    cells: [
      [0, 0, 7, 8, 'image', 'Picture', true],
      [7, 0, 5, 8, 'text', 'Words', true],
    ],
  },
  {
    id: 'whole-series', place: 'scape', label: 'Whole series', live: 'Visitors open works',
    description: 'All your works as thin strips. Visitors point at one to open it, and click it for its details.',
    ...LANDSCAPE, ...EDGE_TO_EDGE,
    cells: [
      [0, 0, 9, 8, 'strips', 'Your series'],
      [9, 0, 3, 8, 'details', 'Work details'],
    ],
  },
  {
    id: 'poster', place: 'scape', label: 'Poster',
    description: 'Upright, made for a phone: one work, a title and its details.',
    ...PORTRAIT, ...EDGE_TO_EDGE,
    cells: [
      [0, 0, 12, 6, 'image', 'Main work'],
      [0, 6, 7, 2, 'text', 'Title'],
      [7, 6, 5, 2, 'details', 'Work details'],
    ],
  },
]);
const SLIDES = 3;
// The templates of the Profile page have a place for the profile card.
export const startersFor = profilePage =>
  COMPOSITION_STARTERS.filter(starter => (starter.place === 'profile') === profilePage);
const ROLES = new Map(COMPOSITION_STARTERS.flatMap(starter => starter.cells).map(cell => [cell[5], cell[4]]));
// What a template meant a cell for, as long as it still has the template's name.
export const starterCellRole = name => ROLES.get(name) || null;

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
  const starter = COMPOSITION_STARTERS.find(item => item.id === id);
  if (!starter) throw new Error('Choose an available start.');
  return moveInto(value, starter, starterLayout(starter));
}

// What a template would do with the page, to say before it is used: why it does
// not fit, or how many works and texts end up behind another one in the same cell.
export function starterOutcome(value, id) {
  try {
    const { cells } = applyCompositionStarter(value, id);
    const behind = cells.flatMap(cell => cell.slides || []).filter(slide => slide.length).length;
    return { behind, reason: null };
  } catch (failure) { return { behind: 0, reason: failure.message }; }
}

// Lays a folder out again, as when it was new: the card, a large first work and
// the others beside it. Everything in the folder moves along.
export function applyFolderLayout(value) {
  const { works, links, scapes } = takeContents(value), count = works.length + links.length + scapes.length;
  if (count > MAX_FOLDER_WORKS) throw new Error(`A folder holds ${MAX_FOLDER_WORKS} works at most. Take some out first.`);
  const radius = value.cells.find(item => item.tile === 'profile')?.radius || 0, cell = (role, name) => [0, 0, 0, 0, role, name];
  const cells = [cell('card', 'Profile card'), ...Array.from({ length: Math.max(1, count) }, (_, index) => cell('image', `Cell ${index + 1}`))];
  return moveInto(value, { place: 'scape', ...SPACED, radius, cells }, { ...LANDSCAPE, radius, rectangles: folderRectangles(count) });
}

function moveInto(value, starter, layout) {
  const { emptied, works, links, scapes, profileLayout } = takeContents(value);
  const withoutCard = starter.place === 'profile' && value.cells.length > 0 && !value.cells.some(cell => cell.tile === 'profile');
  let next = placeCompositionLayout(emptied, layout, starter);
  // A maker who took their card off the page keeps it off: a work can go there.
  const roleOf = role => (withoutCard && role === 'card' ? 'image' : role);
  const roles = new Map(next.cells.map((cell, index) => [cell.id, roleOf(starter.cells[index][4])]));
  next = prepareCells(next, starter, profileLayout, withoutCard);
  const free = new Set(next.cells.map(cell => cell.id));
  next = placeScapes(next, scapes, roles, free);
  next = placeLinks(next, links, roles, free);
  next = placeWorks(next, works, roles, free);
  return worksInFront(value, next);
}

const cellsFor = (value, roles, free, role) => value.cells.filter(cell => free.has(cell.id) && roles.get(cell.id) === role);

// A scape takes a cell made for one, or a whole work cell, from the last one
// back, so the works on the page keep the main place.
function placeScapes(value, scapes, roles, free) {
  const room = [...cellsFor(value, roles, free, 'scape'),
    ...cellsFor(value, roles, free, 'image').filter(cell => !cell.slides).reverse()];
  if (scapes.length > room.length) throw new Error('This template has no room for your scapes. Take some off the page first.');
  const placed = new Map(scapes.map((scape, index) => [room[index].id, scape]));
  placed.forEach((_scape, id) => free.delete(id));
  return { ...value, cells: value.cells.map(cell => placed.has(cell.id) ? { ...cell, ...placed.get(cell.id) } : cell) };
}

// A link keeps its own tile and the words on it. Without a link tile it takes
// a text cell or the last work cell; it never lands on another work.
function placeLinks(value, links, roles, free) {
  const room = [...cellsFor(value, roles, free, 'link'), ...cellsFor(value, roles, free, 'text'),
    ...cellsFor(value, roles, free, 'image').reverse()].filter(cell => !cell.slides);
  if (links.length > room.length) throw new Error('This template has no room for your links. Remove some first.');
  return links.reduce((next, { href, work }, index) => {
    const { id } = room[index];
    free.delete(id);
    const linked = { ...next, cells: next.cells.map(cell => cell.id === id ? { ...cell, href } : cell) };
    return work ? placeWork(linked, { id, page: 0 }, work) : linked;
  }, value);
}

// New cells join the layer order behind the works they hold.
function worksInFront(previous, value) {
  const next = reconcileArtworkLayers(previous, value);
  if (!Array.isArray(next.artworkLayers)) return next;
  return { ...next, artworkLayers: backgroundsBehindContents(next.artworkLayers, next.cells) };
}

// Every cell starts in the plain grid's grey, which shows on light and dark
// alike. Only deliberate space stays clear.
function prepareCells(value, starter, profileLayout, withoutCard) {
  const swipeLink = `swipe:${crypto.randomUUID()}`;
  const described = value.cells[starter.cells.findIndex(cell => cell[4] === 'strips' || cell[4] === 'image')]?.id;
  const cells = value.cells.map((cell, index) => {
    const [, , , , role, , turnsTogether] = starter.cells[index];
    return { ...cell, radius: starter.radius,
      ...(role === 'card' && !withoutCard && { tile: 'profile', ...(profileLayout && { profileLayout }) }),
      ...(role === 'strips' && { strips: true }),
      ...(role === 'details' && { details: described }),
      ...(turnsTogether && { swipeLink, slides: Array.from({ length: SLIDES - 1 }, () => []) }) };
  });
  const order = new Map(value.cells.map((cell, index) => [cell.id, index]));
  const shapes = value.shapes.map(shape => {
    if (!order.has(shape.id)) return shape;
    const [, , , , role, name] = starter.cells[order.get(shape.id)];
    return { id: shape.id, name: withoutCard && role === 'card' ? 'Work' : name, ...STARTING_CELL_FILL, ...(role === 'open' && { opacity: 0 }), visibility: shape.visibility };
  });
  return { ...value, showFrame: false, cells, shapes };
}

// What is on the page moves along with a new template: every page of a cell
// and every loose image becomes one work, every link tile a link, and every
// placed scape a scape. The profile card keeps its design; the other cells start
// afresh.
function takeContents(value) {
  const contained = new Set(value.cells.flatMap(cell => cell.members));
  const locked = new Set(value.canvas.lockedLayerIds || []);
  const loose = value.imageModules
    .filter(image => !contained.has(image.id) && !locked.has(image.id))
    .map(image => ({ members: [image.id], frames: { [image.id]: compositionModuleWindow(value, image.id) } }))
    .filter(work => work.frames[work.members[0]]);
  const { profileLayout } = value.cells.find(cell => cell.tile === 'profile') || {};
  const works = [], links = [], scapes = [];
  for (const cell of value.cells) {
    const { content, scapeView, scapeColor, scapeWork, href } = cell;
    const own = cellWorks(value, cell);
    if (cellScape(value, cell)) {
      scapes.push({ content, ...(scapeView && { scapeView }), ...(scapeColor && { scapeColor }), ...(scapeWork && { scapeWork }) });
    }
    if (href) links.push({ href, work: own.shift() });
    works.push(...own);
  }
  const cells = value.cells.map(({ id }) => ({ id, members: [], mobile: { columns: 2, height: 240 } }));
  return { emptied: { ...value, cells }, works: [...works, ...loose], links, scapes, profileLayout };
}

function cellWorks(value, cell) {
  const from = compositionModuleWindow(value, cell.id);
  // Each strip is a work of its own.
  const pages = cell.strips ? cell.members.map(id => [id])
    : Array.from({ length: slideCount(cell) }, (_, page) => cell.members.filter(id => slideOf(cell, id) === page));
  return pages.map((members, page) => {
    const inPage = list => (list || []).filter(id => members.includes(id));
    const frames = Object.fromEntries(members.map(id => [id, compositionModuleWindow(value, id)]));
    const anchors = (cell.memberAnchors || []).filter(anchor => anchor.members.every(id => members.includes(id)));
    return { members, frames, from, anchors, fitText: inPage(cell.fitText),
      lockedMembers: inPage(cell.lockedMembers), caption: !cell.strips && cell.captions?.[page] || '' };
  }).filter(work => work.members.length);
}

// Pictures fill the work cells and words the text cells: first the page each
// shows first, then their other pages. What is left goes to a cell of the
// other kind, and only then to an extra page. The profile card takes no work.
function placeWorks(value, works, roles, free) {
  const words = work => work.members.every(id => value.texts.some(text => text.id === id));
  const pagesOf = (...wanted) => wanted.flatMap(role => cellsFor(value, roles, free, role))
    .flatMap((cell, order) => Array.from({ length: slideCount(cell) }, (_, page) => ({ id: cell.id, page, order })))
    .sort((a, b) => a.page - b.page || a.order - b.order);
  const pictures = pagesOf('image', 'scape'), texts = pagesOf('text');
  const [strips] = cellsFor(value, roles, free, 'strips');
  let next = value;
  const place = (work, slot) => { next = placeWork(next, slot, work); };
  const extraPage = id => {
    next = editCellSlides(next, id, 'add');
    return { id, page: slideCount(next.cells.find(cell => cell.id === id)) - 1 };
  };
  const left = works.filter(work => {
    const slot = words(work) ? texts.shift() : strips ? { id: strips.id, page: 0 } : pictures.shift();
    if (slot) place(work, slot);
    return !slot;
  });
  const [firstPicture] = pagesOf('image', 'scape'), [firstText] = pagesOf('text');
  for (const work of left) {
    const own = words(work) ? firstText || firstPicture : firstPicture;
    if (!own) throw new Error(`This template has no place for your ${words(work) ? 'texts' : 'works'}.`);
    place(work, words(work) && pictures.shift() || extraPage(own.id));
  }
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
function workFrames(frame, work) {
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
