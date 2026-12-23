import { artworkLayers, ARTWORK_KEYS } from '../saving/domain/artworkLayers.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import { compositionBentoSettings, scaleCompositionBento } from './compositionBento.js';
import { withCompositionModuleWindow } from './compositionEditorDocument.js';
import { GROUP_LIMIT, GROUP_NAME_LIMIT, PAGE_LIMIT, newPageId, pageLayerIds } from './compositionPageRecords.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The scape's pages; a scape without `pages` is its own only page.
export const compositionPages = value => value.pages || [{ id: 'page:only', layers: pageLayerIds(value), group: '' }];
const withPages = value => value.pages ? value
  : { ...value, pages: [{ id: newPageId(), layers: pageLayerIds(value), group: '' }] };

// The pages by group. A group opens with its first page: the bento that
// explains it, with the loose works after it.
export function compositionPageGroups(value) {
  const groups = [];
  compositionPages(value).forEach((page, index) => {
    if (!groups.length || Object.hasOwn(page, 'group')) groups.push({ name: page.group || '', pages: [] });
    groups.at(-1).pages.push(index);
  });
  return groups;
}

const filterGroups = (layers, ids) => layers.flatMap(layer => {
  if (typeof layer === 'string') return ids.has(layer) ? [layer] : [];
  const children = layer.children.filter(id => ids.has(id));
  return children.length ? [children.length === layer.children.length ? layer : { ...layer, children }] : [];
});

// One page as if it were a whole scape: only its own cells and layers.
export function compositionPageDocument(value, index) {
  if (!value.pages) return value;
  const { pages, ...rest } = value, listed = new Set(pages[index].layers);
  const cells = value.cells.filter(cell => listed.has(cell.id));
  const ids = new Set([...listed, ...cells.flatMap(cell => cell.members)]);
  const mine = items => (items || []).filter(item => ids.has(item.id));
  const view = { ...rest, cells, canvas: { ...value.canvas }, artworkLayers: filterGroups(artworkLayers(value), ids) };
  for (const key of ARTWORK_KEYS) {
    if (value[key]) view[key] = mine(value[key]);
    if (value.canvas[key]) view.canvas[key] = mine(value.canvas[key]);
  }
  if (value.canvas.lockedLayerIds) view.canvas.lockedLayerIds = value.canvas.lockedLayerIds.filter(id => ids.has(id));
  if (value.canvasGroups) view.canvasGroups = value.canvasGroups.map(group =>
    ({ ...group, memberIds: group.memberIds.filter(id => ids.has(id)) }));
  if (value.arrangement) view.arrangement = { groups: value.arrangement.groups.filter(group => group.members.every(id => ids.has(id))) };
  return view;
}

// Every page as a scape of its own, with only the links it uses.
export const separateCompositionPages = value => compositionPages(value).map((_page, index) => {
  const page = compositionPageDocument(value, index), { links, ...rest } = page;
  const used = (links || []).filter(link => page.cells.some(cell => cell.content === link.id));
  return used.length ? { ...rest, links: used } : rest;
});

// Size, margin and gap belong to the scape: the other pages refit when they change.
function refitted(view, after) {
  const area = canvasArea(after.canvas);
  if (!view.cells.length || same(canvasArea(view.canvas), area) && same(view.bento, after.bento)) return view;
  const { gap, padding } = after.bento || compositionBentoSettings(view);
  return scaleCompositionBento(view, area, padding, gap);
}

// Join the pages into one scape. `shared` supplies what belongs to all pages.
function joinPages(shared, pages, parts) {
  const all = read => parts.flatMap(part => read(part) || []);
  const { arrangement: _arrangement, canvasGroups: _groups, ...look } = shared;
  const joined = { ...look, cells: all(part => part.cells), artworkLayers: all(part => artworkLayers(part)),
    canvas: { ...shared.canvas } };
  for (const key of ARTWORK_KEYS) {
    joined[key] = all(part => part[key]);
    joined.canvas[key] = all(part => part.canvas[key]);
  }
  const locked = all(part => part.canvas.lockedLayerIds);
  if (locked.length) joined.canvas.lockedLayerIds = locked; else delete joined.canvas.lockedLayerIds;
  const groups = all(part => part.arrangement?.groups);
  if (groups.length || parts.some(part => part.arrangement)) joined.arrangement = { groups };
  if (shared.canvasGroups) joined.canvasGroups = joinCanvasGroups(shared.canvasGroups, parts);
  const links = joinLinks(parts);
  if (links.length) joined.links = links; else delete joined.links;
  joined.pages = pages.map((page, index) => {
    const present = pageLayerIds(parts[index]), listed = new Set(page.layers);
    const layers = [...page.layers.filter(id => present.includes(id)), ...present.filter(id => !listed.has(id))];
    return same(layers, page.layers) ? page : { ...page, layers };
  });
  return joined;
}

function joinCanvasGroups(groups, parts) {
  const others = id => parts.flatMap(part => part.canvasGroups?.find(group => group.id === id)?.memberIds || []);
  return groups.map(group => ({ ...group, memberIds: [...new Set([...group.memberIds, ...others(group.id)])] }));
}

// Every page sees all links; a link stays while a cell on any page uses it.
function joinLinks(parts) {
  const used = new Set(parts.flatMap(part => part.cells.map(cell => cell.content)));
  const links = new Map(parts.flatMap(part => part.links || []).map(link => [link.id, link]));
  return [...links.values()].filter(link => used.has(link.id));
}

// Put an edited page back among the others.
export function mergeCompositionPage(value, index, after) {
  if (!value.pages) return after;
  const parts = value.pages.map((_page, at) => at === index ? after : refitted(compositionPageDocument(value, at), after));
  return joinPages(after, value.pages, parts);
}

function splitPages(value) {
  const full = withPages(value);
  return { full, pages: full.pages, parts: full.pages.map((_page, index) => compositionPageDocument(full, index)) };
}
const checkPage = (pages, index) => {
  if (!Number.isInteger(index) || !pages[index]) throw new Error('This page is no longer available.');
};
const checkRoom = pages => {
  if (pages.length >= PAGE_LIMIT) throw new Error(`A scape has at most ${PAGE_LIMIT} pages.`);
};
const checkGroup = (groups, index) => {
  if (!Number.isInteger(index) || !groups[index]) throw new Error('This group is no longer available.');
};
const inserted = (items, index, item) => [...items.slice(0, index), item, ...items.slice(index)];

function insertPage({ full, pages, parts }, index, part, opens = {}) {
  const page = { id: newPageId(), layers: pageLayerIds(part), ...opens };
  return joinPages(full, inserted(pages, index, page), inserted(parts, index, part));
}

// The scape with its pages in another order or grouping. The first page of a
// group carries its name; a group without pages is gone.
function arrangePages({ full, pages, parts }, groups) {
  const kept = groups.filter(group => group.pages.length);
  const order = kept.flatMap(group => group.pages);
  const arranged = kept.flatMap(({ name, pages: members }) => members.map((from, at) => {
    const { group: _group, ...page } = pages[from];
    return at ? page : { ...page, group: name };
  }));
  return joinPages(full, arranged, order.map(from => parts[from]));
}

// A new page in the same group, right after this one.
export function addCompositionPage(value, after) {
  const split = splitPages(value);
  checkPage(split.pages, after);
  checkRoom(split.pages);
  return insertBlankPage(value, split, after);
}

// A new group at the end, opened by one empty page.
export function addCompositionGroup(value) {
  const split = splitPages(value);
  checkRoom(split.pages);
  if (compositionPageGroups(split.full).length >= GROUP_LIMIT) throw new Error(`A page has at most ${GROUP_LIMIT} groups.`);
  return insertBlankPage(value, split, split.pages.length - 1, { group: '' });
}

// It starts as one empty cell that fills the frame, in the look of the cells on
// the page before it.
function insertBlankPage(value, split, after, opens) {
  const neighbour = split.parts[after], cell = neighbour.cells[0] || value.cells[0];
  const look = value.shapes.find(shape => shape.id === cell?.id);
  if (!look) throw new Error('Add a cell to this scape before adding a page.');
  const id = `shape:${globalThis.crypto.randomUUID()}`, area = canvasArea(value.canvas);
  const { gap, padding } = compositionBentoSettings(neighbour.cells.length ? neighbour : value);
  const frame = { left: area.left + padding, top: area.top + padding, width: area.width - 2 * padding, height: area.height - 2 * padding };
  const height = Math.round(Math.max(80, Math.min(1200, frame.height)));
  const blank = { ...neighbour, canvas: { ...neighbour.canvas, texts: [], imageModules: [], shapes: [] }, texts: [], imageModules: [],
    shapes: [{ ...structuredClone(look), id, name: 'Cell 1', visibility: 'PUBLIC' }], artworkLayers: [id],
    cells: [{ id, members: [], mobile: { columns: 2, height }, ...(cell.radius !== undefined && { radius: cell.radius }) }] };
  delete blank.arrangement;
  delete blank.canvas.lockedLayerIds;
  if (blank.canvasGroups) blank.canvasGroups = blank.canvasGroups.map(group => ({ ...group, memberIds: [] }));
  const shared = { ...split.full, bento: { gap, padding } };
  return insertPage({ ...split, full: shared }, after + 1, withCompositionModuleWindow(blank, id, frame), opens);
}

// Every cell, layer and group in the copy gets its own id, wherever it is named.
function copyPart(part) {
  const named = [...ARTWORK_KEYS.flatMap(key => (part[key] || []).map(item => item.id)),
    ...part.cells.map(cell => cell.swipeLink).filter(Boolean), ...(part.arrangement?.groups || []).map(group => group.id),
    ...artworkLayers(part).filter(layer => typeof layer !== 'string').map(layer => layer.id)];
  const ids = new Map(named.map(id => [id, `${id.split(':')[0]}:${globalThis.crypto.randomUUID()}`]));
  const copy = value => {
    if (typeof value === 'string') return ids.get(value) || value;
    if (Array.isArray(value)) return value.map(copy);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)]));
  };
  return copy(part);
}

// A copy with its own cells and contents; changing one page leaves the other.
export function duplicateCompositionPage(value, index) {
  const split = splitPages(value);
  checkPage(split.pages, index);
  checkRoom(split.pages);
  return insertPage(split, index + 1, copyPart(split.parts[index]));
}

export function deleteCompositionPage(value, index) {
  const split = splitPages(value);
  checkPage(split.pages, index);
  if (split.pages.length < 2) throw new Error('A scape keeps at least one page.');
  const next = arrangePages(split, withoutPage(compositionPageGroups(split.full), index));
  if (next.pages.length === 1) delete next.pages;
  return next;
}
const withoutPage = (groups, index) => groups.map(group => ({ ...group, pages: group.pages.filter(page => page !== index) }));

// Put a page in a group, at this place among the group's other pages.
export function moveCompositionPage(value, index, group, place) {
  const split = splitPages(value), groups = compositionPageGroups(split.full);
  checkPage(split.pages, index);
  checkGroup(groups, group);
  const others = withoutPage(groups, index);
  return arrangePages(split, others.map((item, at) => at === group ? { ...item, pages: inserted(item.pages, place, index) } : item));
}

export function moveCompositionGroup(value, from, to) {
  const split = splitPages(value), groups = compositionPageGroups(split.full);
  checkGroup(groups, from);
  checkGroup(groups, to);
  return arrangePages(split, inserted(groups.filter((_group, at) => at !== from), to, groups[from]));
}

export function renameCompositionGroup(value, index, name) {
  const split = splitPages(value), groups = compositionPageGroups(split.full);
  checkGroup(groups, index);
  const trimmed = name.replace(/\s+/gu, ' ').trim().slice(0, GROUP_NAME_LIMIT).trim();
  return arrangePages(split, groups.map((group, at) => at === index ? { ...group, name: trimmed } : group));
}

// The page a layer is on; -1 when it is gone.
export function compositionPageOf(value, id) {
  const cell = value.cells.find(item => item.members.includes(id));
  return compositionPages(value).findIndex(page => page.layers.includes(cell?.id || id));
}
