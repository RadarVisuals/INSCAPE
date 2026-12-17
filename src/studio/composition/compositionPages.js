import { compositionModuleWindow, withCompositionModuleWindow, reconcileCompositionCells } from './compositionEditorDocument.js';
import { artworkLayers, layerMembers } from '../saving/domain/artworkLayers.js';
import { pruneCompositionArrangement } from './compositionArrangement.js';
import { exact } from '../text/domain/article.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, scaleCompositionBento } from './compositionBento.js';

// A bento scape is a set of cells with content, shown one page at a time.
// Every page is the same fixed frame; a page places some of the scape's cells
// on it. A cell placed on two pages is the same cell: between those pages it
// travels to its new place instead of being replaced.
//
// The cells' own records keep the geometry of the page they were last edited
// on (their "home"); a page stores where each of its cells sits. A scape
// without `pages` is one page: the cells exactly as the canvas has them.
export const PAGE_SIZE = Object.freeze({ width: 1600, height: 1000 });
export const PAGE_AREA = Object.freeze({ left: 0, top: 0, ...PAGE_SIZE });
// A scape is read in chapters: a page that names a chapter starts it, and the
// pages after it belong to it until the next one. The first page opens the
// scape (on a Profile page, the landing). A chapter holds at most
// CHAPTER_PAGE_LIMIT pages; the number of chapters is bounded only by the
// size a document may have, and PAGE_LIMIT as a last guard.
export const CHAPTER_PAGE_LIMIT = 12;
export const PAGE_LIMIT = 144;
export const PAGE_CELL_LIMIT = 16;
export const PAGE_NAME_LIMIT = 40;

const RECORD_KEYS = ['shapes', 'imageModules', 'texts'];
const PAGE_ID = /^page:[A-Za-z0-9_-]{1,80}$/u;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const validFrame = frame => exact(frame, ['left', 'top', 'width', 'height'])
  && number(frame.left, -16384, 16384) && number(frame.top, -16384, 16384)
  && number(frame.width, 1, 16384) && number(frame.height, 1, 16384);
const recordIds = value => RECORD_KEYS.flatMap(key => (value[key] || []).map(item => item.id));
const groupOf = cell => [cell.id, ...cell.members];

// How the visitor's room looks. Only choices that differ from the defaults are stored.
export const ROOM_DEFAULTS = Object.freeze({ glass: true, parallax: false, glow: false });
export const compositionRoom = value => ({ ...ROOM_DEFAULTS, ...value.room });
export const validCompositionRoom = room => room !== null && typeof room === 'object' && !Array.isArray(room)
  && Object.entries(room).every(([key, flag]) => Object.hasOwn(ROOM_DEFAULTS, key) && typeof flag === 'boolean');

// A cell can take the visitor to another page, open its work whole, or let
// the visitor explore its work in place: drag and zoom it, and cells showing
// the same work on that page turn its camera to the detail they show.
export const CELL_OPENS = Object.freeze(['work', 'explore']);
export const validCellOpens = opens => CELL_OPENS.includes(opens) || exact(opens, ['page']) && typeof opens.page === 'string' && PAGE_ID.test(opens.page);

export const newPageId = () => 'page:' + globalThis.crypto.randomUUID();

// What a cell may have differently on each page, besides its frame. Each is
// kept on the cell while a page is edited and on the page's placement in the
// scape. The tile on the landing that opens a chapter can be the work that
// chapter explores: the same cell, opening something else on each page.
// `follows`: the cell this page's cell was made from (see ownPageCell).
export const PLACED_KEYS = Object.freeze({ radius: value => number(value, 0, 160), depth: value => number(value, 0, 1), opens: validCellOpens,
  follows: value => typeof value === 'string' && /^shape:[A-Za-z0-9_-]{1,80}$/u.test(value) });
// Between pages a cell travels to its new place; so does a cell that follows it.
export const morphKey = cell => cell.follows || cell.id;
const placedOf = cell => Object.fromEntries(Object.keys(PLACED_KEYS).filter(key => cell[key]).map(key => [key, cell[key]]));
const withPlaced = (cell, source) => ({ ...Object.fromEntries(Object.entries(cell).filter(([key]) => !Object.hasOwn(PLACED_KEYS, key))), ...placedOf(source) });
// Drafts made before every page arrived the same way may still name a
// transition and its length; nothing reads them any more.
const PAGE_TRANSITIONS = Object.freeze(['morph', 'box', 'fade']);
const PAGE_DURATION = Object.freeze({ min: 200, max: 3000 });

function placementOf(value, cell) {
  const frame = compositionModuleWindow(value, cell.id);
  return { cellId: cell.id, frame: { ...frame }, ...placedOf(cell) };
}

// The pages of a scape. Without saved pages, the scape is its first page.
export function compositionPages(value) {
  if (Array.isArray(value?.pages)) return value.pages;
  return [{ id: 'page:1', placements: (value?.cells || []).filter(cell => compositionModuleWindow(value, cell.id))
    .map(cell => placementOf(value, cell)) }];
}

export const compositionPageCount = value => compositionPages(value).length;

// The chapters of a list of pages: where each starts and ends, and its name.
// The first chapter always starts on the first page, named or not.
export function compositionChapters(pages) {
  const chapters = [];
  pages.forEach((page, index) => {
    if (index === 0 || page.chapter) chapters.push({ start: index, end: index, name: page.chapter || '' });
    else chapters.at(-1).end = index;
  });
  return chapters;
}

// The name a chapter goes by when it has none of its own.
export const chapterTitle = (chapter, number) => chapter.name || (number === 0 ? 'Landing' : `Chapter ${number + 1}`);

// The chapter a page belongs to, by its position in the list of chapters.
export const chapterOfPage = (chapters, index) => Math.max(0, chapters.findLastIndex(chapter => chapter.start <= index));

const placedKey = item => morphKey({ ...item, id: item.cellId });
const samePlace = (a, b) => ['left', 'top', 'width', 'height'].every(key => Math.abs(a[key] - b[key]) < 1);

// What a visitor sees on the way from the page before into this one: cells
// that glide to another place (each with the frame it comes from), cells
// that stay where they stood, cells that are new here and cells that left.
export function pageTransition(value, index) {
  const pages = compositionPages(value);
  const before = new Map((pages[index - 1]?.placements || []).map(item => [placedKey(item), item]));
  const glides = new Map(), stays = new Set(), enters = new Set();
  for (const item of pages[index]?.placements || []) {
    const was = before.get(placedKey(item));
    before.delete(placedKey(item));
    if (!was) enters.add(item.cellId);
    else if (samePlace(was.frame, item.frame)) stays.add(item.cellId);
    else glides.set(item.cellId, was.frame);
  }
  const leaves = new Set([...before.values()].map(item => item.cellId));
  return { glides, stays, enters, leaves };
}

const validName = name => typeof name === 'string' && name.trim() && name.length <= PAGE_NAME_LIMIT && !/[\u0000-\u001f\u007f]/u.test(name);

export function validCompositionPages(pages, cells) {
  if (!Array.isArray(pages) || pages.length < 1 || pages.length > PAGE_LIMIT) return false;
  const cellIds = new Set(cells.map(cell => cell.id)), pageIds = new Set();
  const chapters = pages.every(page => page && typeof page === 'object') && compositionChapters(pages);
  if (!chapters || chapters.some(chapter => chapter.end - chapter.start >= CHAPTER_PAGE_LIMIT)) return false;
  return pages.every(page => {
    if (!exact(page, ['id', 'placements'], ['name', 'chapter', 'transition', 'duration']) || typeof page.id !== 'string' || !PAGE_ID.test(page.id)
      || Object.hasOwn(page, 'transition') && !PAGE_TRANSITIONS.includes(page.transition)
      || Object.hasOwn(page, 'duration') && !(Number.isInteger(page.duration) && number(page.duration, PAGE_DURATION.min, PAGE_DURATION.max))
      || pageIds.has(page.id) || !Array.isArray(page.placements) || page.placements.length > PAGE_CELL_LIMIT) return false;
    if (['name', 'chapter'].some(key => Object.hasOwn(page, key) && !validName(page[key]))) return false;
    pageIds.add(page.id);
    const placed = new Set();
    return page.placements.every(item => {
      if (!exact(item, ['cellId', 'frame'], Object.keys(PLACED_KEYS)) || !cellIds.has(item.cellId) || placed.has(item.cellId)
        || !validFrame(item.frame) || Object.entries(PLACED_KEYS).some(([key, valid]) => Object.hasOwn(item, key) && !valid(item[key]))) return false;
      placed.add(item.cellId);
      return true;
    });
  });
}

// Keep only placements of cells that still exist; a page may become empty.
export function prunePagePlacements(pages, cellIds) {
  const ids = new Set(cellIds);
  return pages.map(page => ({ ...page, placements: page.placements.filter(item => ids.has(item.cellId)) }));
}

function withoutIds(value, hidden) {
  const records = Object.fromEntries(RECORD_KEYS.map(key => [key, (value[key] || []).filter(item => !hidden.has(item.id))]));
  const canvas = { ...value.canvas };
  for (const key of RECORD_KEYS) if (canvas[key]) canvas[key] = canvas[key].filter(item => !hidden.has(item.id));
  if (canvas.lockedLayerIds) {
    canvas.lockedLayerIds = canvas.lockedLayerIds.filter(id => !hidden.has(id));
    if (!canvas.lockedLayerIds.length) delete canvas.lockedLayerIds;
  }
  const layers = Array.isArray(value.artworkLayers) ? value.artworkLayers.flatMap(layer => {
    if (typeof layer === 'string') return hidden.has(layer) ? [] : [layer];
    const children = layer.children.filter(id => !hidden.has(id));
    return children.length ? [{ ...layer, children }] : [];
  }) : value.artworkLayers;
  return { ...value, ...records, canvas, ...(layers ? { artworkLayers: layers } : {}) };
}

// One page as an ordinary single-page scape: only its cells, at their places
// on this page, with their contents carried along. The editor and the
// visitor's page both read this.
export function compositionPageDocument(value, index) {
  if (!Array.isArray(value?.pages)) return value;
  const page = value.pages[Math.max(0, Math.min(index, value.pages.length - 1))];
  const placed = new Map(page.placements.map(item => [item.cellId, item]));
  const hiddenCells = value.cells.filter(cell => !placed.has(cell.id));
  const hidden = new Set(hiddenCells.flatMap(groupOf));
  const { pages: _pages, ...rest } = value;
  const cells = value.cells.filter(cell => placed.has(cell.id));
  let pruned = { ...withoutIds(rest, hidden), cells };
  if (value.arrangement) pruned.arrangement = pruneCompositionArrangement(value.arrangement, cells.map(cell => cell.id));
  if (value.links) pruned.links = value.links.filter(link => cells.some(cell => cell.content === link.id));
  pruned.canvas = { ...pruned.canvas, area: { ...PAGE_AREA } };
  let next = pruned;
  for (const cell of cells) {
    const { frame } = placed.get(cell.id);
    if (!same(compositionModuleWindow(next, cell.id), frame)) next = withCompositionModuleWindow(next, cell.id, frame);
  }
  next = { ...next, cells: next.cells.map(cell => {
    return withPlaced(cell, placed.get(cell.id));
  }) };
  // The contents follow their cell to its place on this page.
  // A published document (a visitor's page) is checked by the published rules.
  return next === pruned ? next : reconcileCompositionCells(pruned, next, { resizeContents: true, moveContents: true, published: Boolean(value.documentType) });
}

// A cell that other pages also show becomes this page's own before an edit
// that should change this page only: a copy under new ids, with copies of
// its works and words, in the same place. It follows the cell it was made
// from, so between the pages the frame still travels while what it holds may
// change. The other pages keep the original.
export function ownPageCopy(view, cellId, newId) {
  const cell = view.cells.find(item => item.id === cellId);
  if (!cell) throw new Error('This Grid cell is no longer available.');
  const ids = new Map([[cellId, newId], ...cell.members.map(id => [id, `${id.split(':')[0]}:${globalThis.crypto.randomUUID()}`])]);
  const swap = id => ids.get(id) || id;
  // The cell names only itself and its members, as values and as keys.
  let text = JSON.stringify(cell);
  for (const [from, to] of ids) text = text.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const own = { ...JSON.parse(text), follows: morphKey(cell) };
  const rename = item => ({ ...item, id: swap(item.id) });
  const records = Object.fromEntries(RECORD_KEYS.map(key => [key, view[key].map(rename)]));
  const canvas = { ...view.canvas };
  for (const key of RECORD_KEYS) if (canvas[key]) canvas[key] = canvas[key].map(rename);
  if (canvas.lockedLayerIds) canvas.lockedLayerIds = canvas.lockedLayerIds.map(swap);
  const layers = Array.isArray(view.artworkLayers) ? view.artworkLayers.map(layer => typeof layer === 'string'
    ? swap(layer) : { ...layer, children: layer.children.map(swap) }) : view.artworkLayers;
  const cells = view.cells.map(item => item.id === cellId ? own : item.details === cellId ? { ...item, details: newId } : item);
  const next = { ...view, ...records, canvas, cells, ...(layers ? { artworkLayers: layers } : {}) };
  if (view.arrangement) next.arrangement = { ...view.arrangement,
    groups: view.arrangement.groups.map(group => ({ ...group, members: group.members.map(swap) })) };
  return next;
}
// The same, emptied, ready for a work that replaces what it showed.
const OWN_CONTENT = ['memberAnchors', 'contentLayout', 'slides', 'swipeLink', 'swipeDirection', 'captions', 'lockedMembers', 'fitText', 'content'];
export function ownPageCell(view, cellId, newId) {
  const copy = ownPageCopy(view, cellId, newId), cell = copy.cells.find(item => item.id === newId);
  const emptied = withoutIds(copy, new Set(cell.members));
  const own = { ...Object.fromEntries(Object.entries(cell).filter(([key]) => !OWN_CONTENT.includes(key))), members: [] };
  return { ...emptied, cells: emptied.cells.map(item => item.id === newId ? own : item) };
}
// Whether a page's cell also stands on another page.
export const sharedWithOtherPages = (full, index, cellId) => Array.isArray(full?.pages)
  && full.pages.some((page, i) => i !== index && page.placements.some(item => item.cellId === cellId));

// Ids of the cell groups that changed between two versions of a page.
function changedGroups(before, after) {
  const signature = (value, cell) => JSON.stringify([
    { ...cell, ...Object.fromEntries(Object.keys(PLACED_KEYS).map(key => [key, undefined])) },
    ...groupOf(cell).flatMap(id => RECORD_KEYS.map(key => [
      value[key]?.find(item => item.id === id),
      value.canvas[key]?.find(item => item.id === id),
    ])),
  ]);
  const previous = new Map(before.cells.map(cell => [cell.id, cell]));
  return new Set(after.cells.filter(cell => !previous.has(cell.id)
    || signature(before, previous.get(cell.id)) !== signature(after, cell)).flatMap(groupOf));
}

function mergeLayers(full, viewIds, after) {
  const own = layer => layerMembers(layer).some(id => viewIds.has(id));
  const next = [], afterLayers = artworkLayers(after);
  let inserted = false;
  for (const layer of artworkLayers(full)) {
    if (!own(layer)) { next.push(layer); continue; }
    if (!inserted) { next.push(...afterLayers); inserted = true; }
    // A block shared with other pages keeps its other members in place.
    if (typeof layer !== 'string') next.push(...layer.children.filter(id => !viewIds.has(id)));
  }
  if (!inserted) next.push(...afterLayers);
  return next;
}

// Write an edited page back into the whole scape. `before` is the page as the
// editor received it, `after` the page after the edit. Cells that changed
// take this page's geometry as their home; cells removed from this page stay
// in the scape while another page still shows them.
export function mergeCompositionPage(full, index, before, after) {
  if (!Array.isArray(full?.pages)) return after;
  const page = full.pages[index];
  if (!page) throw new Error('This page is no longer available.');
  const elsewhere = new Set(full.pages.filter((_, i) => i !== index).flatMap(item => item.placements.map(p => p.cellId)));
  const afterCells = new Map(after.cells.map(cell => [cell.id, cell]));
  const beforeCells = new Set(before.cells.map(cell => cell.id));
  const beforeIds = new Set(recordIds(before)), afterIds = new Set(recordIds(after));
  const write = changedGroups(before, after);
  const owned = new Set(after.cells.flatMap(groupOf));
  // Loose layers (not in a cell) belong to every page.
  for (const id of afterIds) {
    if (owned.has(id) || write.has(id)) continue;
    const key = RECORD_KEYS.find(name => after[name]?.some(item => item.id === id));
    const record = value => value[key]?.find(item => item.id === id), placed = value => value.canvas[key]?.find(item => item.id === id);
    if (!beforeIds.has(id) || !same(record(before), record(after)) || !same(placed(before), placed(after))) write.add(id);
  }
  // What a cell kept on another page still holds stays, even when this page let go of it.
  // A cell on this page that took over part of it (a merge) owns that part from now on.
  const kept = new Set(full.cells.filter(cell => !afterCells.has(cell.id) && elsewhere.has(cell.id)).flatMap(groupOf)
    .filter(id => !owned.has(id)));
  const removed = new Set([...beforeIds].filter(id => !afterIds.has(id) && !kept.has(id)));
  const mergeList = (fullList = [], afterList = []) => {
    const present = new Set(fullList.map(item => item.id));
    return [...fullList.filter(item => !removed.has(item.id))
      .map(item => write.has(item.id) ? afterList.find(other => other.id === item.id) || item : item),
    ...afterList.filter(item => write.has(item.id) && !present.has(item.id))];
  };
  const records = Object.fromEntries(RECORD_KEYS.map(key => [key, mergeList(full[key], after[key])]));
  const canvas = { ...full.canvas, ...after.canvas, area: full.canvas.area ?? after.canvas.area };
  for (const key of RECORD_KEYS) {
    const list = mergeList(full.canvas[key], after.canvas[key]);
    if (list.length || full.canvas[key] || after.canvas[key]) canvas[key] = list;
  }
  const lockedHidden = (full.canvas.lockedLayerIds || []).filter(id => !beforeIds.has(id) && !removed.has(id));
  const locked = [...new Set([...lockedHidden, ...(after.canvas.lockedLayerIds || [])])];
  if (locked.length) canvas.lockedLayerIds = locked; else delete canvas.lockedLayerIds;
  const fullCells = new Map(full.cells.map(cell => [cell.id, cell]));
  const cells = [...full.cells.flatMap(cell => {
    if (afterCells.has(cell.id)) {
      return [withPlaced(afterCells.get(cell.id), cell)];
    }
    if (beforeCells.has(cell.id) && !elsewhere.has(cell.id)) return [];
    return [cell.members.some(id => owned.has(id)) ? { ...cell, members: cell.members.filter(id => !owned.has(id)) } : cell];
  }), ...after.cells.filter(cell => !fullCells.has(cell.id))];
  const cellIds = cells.map(cell => cell.id);
  const placements = after.cells.map(cell => ({ cellId: cell.id, frame: { ...compositionModuleWindow(after, cell.id) },
    ...placedOf(cell) }));
  const pages = prunePagePlacements(full.pages.map((item, i) => i === index ? { ...item, placements } : item), cellIds);
  // Layers this page now owns, or let go of for good, take the page's order.
  const viewIds = new Set([...afterIds, ...removed]);
  const { pages: _pages, ...base } = after;
  const merged = { ...full, ...base, ...records, canvas, cells, pages,
    artworkLayers: mergeLayers(full, viewIds, after).flatMap(layer => typeof layer === 'string'
      ? removed.has(layer) ? [] : [layer]
      : (children => children.length ? [{ ...layer, children }] : [])(layer.children.filter(id => !removed.has(id)))) };
  const pageCells = new Set(after.cells.map(cell => cell.id));
  const groups = [...(full.arrangement?.groups || []).filter(group => group.members.every(id => !pageCells.has(id) && !beforeCells.has(id))),
    ...(after.arrangement?.groups || [])];
  if (full.arrangement || after.arrangement) merged.arrangement = pruneCompositionArrangement({ groups }, cellIds);
  const links = [...(after.links || []), ...(full.links || []).filter(link => !after.links?.some(item => item.id === link.id))]
    .filter(link => cells.some(cell => cell.content === link.id));
  if (links.length) merged.links = links; else delete merged.links;
  return merged;
}

// Gap and margin belong to the whole scape: every page refits to them.
export function setCompositionPagesBento(value, edit) {
  if (!Array.isArray(value?.pages)) return edit(value);
  // Every page refits from the gap it was made with, so each reads the scape as it was.
  return value.pages.reduce((full, _, index) => {
    const before = compositionPageDocument(value, index);
    const after = reconcileCompositionCells(before, edit(before), { resizeContents: true, moveContents: true });
    return mergeCompositionPage(full, index, before, after);
  }, value);
}

// The scape's first page, saved: every later page starts from it. A scape
// made at another size first scales into the page frame.
export function withPages(value) {
  if (Array.isArray(value.pages)) return value;
  const area = canvasArea(value.canvas);
  let sized = value;
  if (!same(area, PAGE_AREA)) {
    const { gap, padding } = compositionBentoSettings(value);
    sized = value.cells.length ? scaleCompositionBento(value, { ...PAGE_AREA }, padding, gap)
      : { ...value, canvas: { ...value.canvas, area: { ...PAGE_AREA } } };
  }
  return { ...sized, pages: compositionPages(sized).map(page => ({ ...page, id: newPageId() })) };
}

const fitsChapters = pages => compositionChapters(pages).every(chapter => chapter.end - chapter.start < CHAPTER_PAGE_LIMIT);

// A page added after `index` joins that page's chapter, which must have room
// for it, unless it starts a chapter of its own.
function roomForPage(pages, index, startsChapter = false) {
  if (pages.length >= PAGE_LIMIT) throw new Error(`A scape has at most ${PAGE_LIMIT} pages.`);
  if (startsChapter) return;
  const chapter = compositionChapters(pages)[chapterOfPage(compositionChapters(pages), index)];
  if (chapter.end - chapter.start + 1 >= CHAPTER_PAGE_LIMIT) throw new Error(`A chapter holds at most ${CHAPTER_PAGE_LIMIT} pages. Start a new chapter for more.`);
}

export function duplicateCompositionPage(value, index, id = newPageId()) {
  const paged = withPages(value), pages = paged.pages;
  roomForPage(pages, index);
  const source = pages[index];
  if (!source) throw new Error('This page is no longer available.');
  const copy = { id, placements: structuredClone(source.placements) };
  return { ...paged, pages: [...pages.slice(0, index + 1), copy, ...pages.slice(index + 1)] };
}

// A new page holds one empty cell over the whole frame, ready to split. With
// a chapter name it starts that chapter.
export function addCompositionPage(value, index, { pageId = newPageId(), cellId = 'shape:' + globalThis.crypto.randomUUID(), chapter = null } = {}) {
  const paged = withPages(value), pages = paged.pages;
  roomForPage(pages, index, Boolean(chapter));
  const padding = value.bento?.padding ?? 0;
  const frame = { left: padding, top: padding, width: PAGE_SIZE.width - padding * 2, height: PAGE_SIZE.height - padding * 2 };
  const source = value.cells[0], appearance = value.shapes.find(shape => shape.id === source?.id);
  const shape = { ...(appearance || { color: '#808080', opacity: 0.25, visibility: 'PUBLIC' }), id: cellId,
    name: 'Cell ' + (value.cells.length + 1) };
  delete shape.grain;
  const cell = { id: cellId, members: [], mobile: { columns: 2, height: Math.max(80, Math.min(1200, Math.round(frame.height))) } };
  const page = { id: pageId, ...(chapter && { chapter: String(chapter).trim() }),
    placements: [{ cellId, frame, ...(source?.radius ? { radius: source.radius } : {}) }] };
  return { ...paged, shapes: [...paged.shapes, shape], cells: [...paged.cells, cell],
    canvas: { ...paged.canvas, shapes: [...(paged.canvas.shapes || []), { id: cellId, open: true, frame }] },
    ...(Array.isArray(paged.artworkLayers) ? { artworkLayers: [...paged.artworkLayers, cellId] } : {}),
    pages: [...pages.slice(0, index + 1), page, ...pages.slice(index + 1)] };
}

// A new chapter: its first page comes after the last page of the chapter `index` is in.
// The landing's first chapter tile that opens nothing yet opens it.
export function addCompositionChapter(value, index, name, ids = {}) {
  const pages = compositionPages(value), chapters = compositionChapters(pages);
  const end = chapters[chapterOfPage(chapters, index)].end, pageId = ids.pageId || newPageId();
  const next = addCompositionPage(value, end, { ...ids, pageId, chapter: name?.trim() || `Chapter ${chapters.length + 1}` });
  return linkChapterTile(next, pageId);
}

const CHAPTER_TILE = /^Chapter tile \d+$/;
function linkChapterTile(value, pageId) {
  const names = new Map(value.shapes.map(shape => [shape.id, shape.name]));
  const [landing, ...rest] = value.pages;
  const free = landing.placements.find(item => !item.opens && CHAPTER_TILE.test(names.get(item.cellId) || ''));
  if (!free) return value;
  const placements = landing.placements.map(item => item === free ? { ...item, opens: { page: pageId } } : item);
  return { ...value, pages: [{ ...landing, placements }, ...rest] };
}

// Removing a page removes the cells only it showed, with their contents.
// Removing the first page of a chapter keeps the chapter: the next page starts it.
export function deleteCompositionPage(value, index) {
  const pages = compositionPages(value);
  if (pages.length <= 1) throw new Error('A scape keeps at least one page.');
  if (!pages[index]) throw new Error('This page is no longer available.');
  const heir = pages[index + 1];
  const rest = pages.flatMap((page, i) => i === index ? []
    : i === index + 1 && pages[index].chapter && !heir.chapter ? [{ ...page, chapter: pages[index].chapter }] : [page]);
  const shown = new Set(rest.flatMap(page => page.placements.map(item => item.cellId)));
  const gone = value.cells.filter(cell => !shown.has(cell.id));
  const hidden = new Set(gone.flatMap(groupOf));
  const pruned = withoutIds(value, hidden);
  const cells = value.cells.filter(cell => shown.has(cell.id));
  // What opened the removed page opens the page that now starts its chapter,
  // or nothing.
  const removedPage = pages[index].id, inherits = pages[index].chapter && heir && !heir.chapter;
  const opened = item => item.opens?.page !== removedPage ? item : inherits ? { ...item, opens: { page: heir.id } } : withoutOpens(item);
  const next = { ...pruned, cells: cells.map(opened),
    pages: rest.map(page => ({ ...page, placements: page.placements.map(opened) })) };
  if (value.arrangement) next.arrangement = pruneCompositionArrangement(value.arrangement, cells.map(cell => cell.id));
  if (value.links) {
    next.links = value.links.filter(link => cells.some(cell => cell.content === link.id));
    if (!next.links.length) delete next.links;
  }
  return next;
}

const withoutOpens = ({ opens: _opens, ...cell }) => cell;

// A page's name, and the chapter it starts.
export function setCompositionPageSettings(value, index, settings) {
  const paged = withPages(value), page = paged.pages[index];
  if (!page) throw new Error('This page is no longer available.');
  const next = { ...page };
  for (const [key, entry] of Object.entries(settings)) {
    if (!['name', 'chapter'].includes(key)) throw new Error('Choose an available page setting.');
    if (entry === null || entry === '') delete next[key]; else next[key] = String(entry).trim();
  }
  const pages = paged.pages.map((item, i) => i === index ? next : item);
  if (!fitsChapters(pages)) throw new Error(`A chapter holds at most ${CHAPTER_PAGE_LIMIT} pages: start a new chapter on a page in it first.`);
  if (!validCompositionPages(pages, paged.cells)) throw new Error('Choose a name up to 40 characters.');
  return { ...paged, pages };
}

// A chapter's name stays where the chapter starts: a page moved away from
// the start hands it to the page after it, and a page dropped on a
// chapter's first page takes it over. What opened the chapter still does.
export function moveCompositionPage(value, from, to) {
  const paged = withPages(value), pages = [...paged.pages];
  if (!pages[from] || to < 0 || to >= pages.length) throw new Error('This page is no longer available.');
  const renamed = new Map();
  const hand = (giver, taker) => {
    if (!giver?.chapter || !taker || taker.chapter) return;
    pages[pages.indexOf(taker)] = { ...taker, chapter: giver.chapter };
    pages[pages.indexOf(giver)] = { ...giver, chapter: undefined };
    renamed.set(giver.id, taker.id);
  };
  hand(pages[from], pages[from + 1]);
  if (to < from) hand(pages[to], pages[from]);
  const [page] = pages.splice(from, 1);
  pages.splice(to, 0, page);
  if (!fitsChapters(pages)) throw new Error(`A chapter holds at most ${CHAPTER_PAGE_LIMIT} pages.`);
  const clean = pages.map(({ chapter, ...item }) => chapter ? { ...item, chapter } : item);
  const opened = item => renamed.has(item.opens?.page) ? { ...item, opens: { page: renamed.get(item.opens.page) } } : item;
  return { ...paged, cells: paged.cells.map(opened),
    pages: clean.map(item => ({ ...item, placements: item.placements.map(opened) })) };
}
