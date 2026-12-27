import { slideIndex, slideOf } from './cellSlides.js';

// A details cell describes a work shown in another cell: its name,
// collection, description and traits, as the NFT's own metadata gives them.
// It follows that cell: swipe to the next work and the details follow.

const MAX_TRAITS = 24;

// The cell it follows may be gone since; then it shows nothing.
export const validDetailsSource = cell => typeof cell.details === 'string' && cell.details.length <= 160
  && cell.details !== cell.id && !cell.tile;

// The work a cell shows on one of its pages: the first work there.
export function shownWork(composition, source, page) {
  const works = new Map(composition.imageModules.map(item => [item.id, item.artwork?.asset]));
  const id = source.members.find(member => works.get(member) && slideOf(source, member) === page);
  return id ? works.get(id) : null;
}

// The works a strips cell shows, left to right: every work in it, in the
// order they came in.
export function stripWorks(composition, cell) {
  const works = new Map(composition.imageModules.filter(item => item.artwork?.asset).map(item => [item.id, item]));
  return cell.members.filter(id => works.has(id)).map(id => works.get(id));
}

// The work a details cell describes right now: in a strips cell the one a
// visitor picked (the first until then), else the page its source shows.
export function describedWork(composition, cell, positions, page = null, picks = {}) {
  const source = composition.cells.find(item => item.id === cell.details);
  if (!source) return null;
  if (source.strips) {
    const works = stripWorks(composition, source);
    return (works.find(item => item.id === picks[source.id]) || works[0])?.artwork.asset || null;
  }
  return shownWork(composition, source, page ?? slideIndex(source, positions));
}

// The one work a click on this cell points at: the strip that was picked, or
// the only work on the slide showing. Null where that could be more than one.
export function pointedWork(composition, cell, positions, picks) {
  const works = stripWorks(composition, cell);
  const inView = cell.strips ? works : works.filter(item => slideOf(cell, item.id) === slideIndex(cell, positions));
  const picked = cell.strips && works.find(item => item.id === picks[cell.id]);
  return picked || (inView.length === 1 ? inView[0] : null);
}

// The cells a details cell can follow: every other cell that holds a work.
export function detailsSources(composition, id) {
  const works = new Set(composition.imageModules.filter(item => item.artwork?.asset).map(item => item.id));
  return composition.cells.filter(cell => cell.id !== id && !cell.details && cell.members.some(member => works.has(member)));
}

const shown = value => typeof value === 'string' ? value.trim()
  : typeof value === 'number' && Number.isFinite(value) ? String(value)
    : typeof value === 'boolean' ? value ? 'Yes' : 'No' : '';

// Figures a collection writes as traits but that read better as numbers
// set large: Burnt Pix keeps how long a work was refined and what it burnt.
const STATS = { Iterations: 'Iterations', FeesBurnt: 'Fees burnt', GasUsed: 'Gas used', TipsPaid: 'Tips paid' };
const grouped = value => /^\d{4,}$/u.test(value) ? Number(value).toLocaleString('en-US') : value;
// '515.00mLYX' reads as '515.00 mLYX'; a one-letter scale such as '5.07B' stays.
const spaced = value => value.replace(/^([\d.,]+)\s*([^\d\s.,]{2,})$/u, '$1 $2');

const pairs = asset => (Array.isArray(asset?.attributes) ? asset.attributes : [])
  .map(item => ({ name: shown(item?.key), value: shown(item?.value) })).filter(item => item.name && item.value);

// The figures to set large, in a fixed order.
export function workStats(asset) {
  const found = new Map(pairs(asset).filter(item => Object.hasOwn(STATS, item.name)).map(item => [item.name, item.value]));
  return Object.keys(STATS).filter(key => found.has(key))
    .map(key => ({ name: STATS[key], value: spaced(grouped(found.get(key))) }));
}

// The traits worth showing: each with a name and a value, in their own order.
// Figures shown as stats are left out here.
export function workTraits(asset) {
  return pairs(asset).filter(item => !Object.hasOwn(STATS, item.name)).slice(0, MAX_TRAITS);
}

// A cell can show its works as thin strips side by side; a visitor opens
// one by pointing at it, and picks one for a details cell by clicking it.
// Strips and pages exclude each other, and so do strips and a tile.
export function setCompositionCellStrips(value, id, strips) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell) throw new Error('Select an available cell.');
  if (typeof strips !== 'boolean') throw new Error('Choose whether this cell shows strips.');
  if (strips && cell.slides) throw new Error('Remove the extra slides of this cell first; strips show all its works at once.');
  return { ...value, cells: value.cells.map(item => {
    if (item.id !== id) return item;
    const rest = Object.fromEntries(Object.entries(item).filter(([key]) => ![...PROFILE_SETTINGS, 'details', 'strips'].includes(key)));
    return strips ? { ...rest, strips: true } : rest;
  }) };
}

const PROFILE_SETTINGS = ['tile', 'profileLayout', 'picture', 'content', 'contentLayout', 'scapeView', 'scapeColor', 'scapeWork'];

// Lets a cell describe the work another cell shows, or stop: null.
export function setCompositionCellDetails(value, id, source) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (source !== null && (source === id || !value.cells.some(cell => cell.id === source))) {
    throw new Error('Choose another cell with a work in it.');
  }
  return { ...value, cells: value.cells.map(cell => {
    if (cell.id !== id) return cell;
    const rest = Object.fromEntries(Object.entries(cell).filter(([key]) => ![...PROFILE_SETTINGS, 'details', 'strips'].includes(key)));
    return source ? { ...rest, details: source } : rest;
  }) };
}
