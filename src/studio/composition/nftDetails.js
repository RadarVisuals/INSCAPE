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

// The work a details cell describes right now, on the page its source shows.
export function describedWork(composition, cell, positions, page = null) {
  const source = composition.cells.find(item => item.id === cell.details);
  return source ? shownWork(composition, source, page ?? slideIndex(source, positions)) : null;
}

// The cells a details cell can follow: every other cell that holds a work.
export function detailsSources(composition, id) {
  const works = new Set(composition.imageModules.filter(item => item.artwork?.asset).map(item => item.id));
  return composition.cells.filter(cell => cell.id !== id && !cell.details && cell.members.some(member => works.has(member)));
}

const shown = value => typeof value === 'string' ? value.trim()
  : typeof value === 'number' && Number.isFinite(value) ? String(value)
    : typeof value === 'boolean' ? value ? 'Yes' : 'No' : '';

// The traits worth showing: each with a name and a value, in their own order.
export function workTraits(asset) {
  const attributes = Array.isArray(asset?.attributes) ? asset.attributes : [];
  return attributes.map(item => ({ name: shown(item?.key), value: shown(item?.value) }))
    .filter(item => item.name && item.value).slice(0, MAX_TRAITS);
}

const PROFILE_SETTINGS = ['tile', 'profileLayout', 'picture'];

// Lets a cell describe the work another cell shows, or stop: null.
export function setCompositionCellDetails(value, id, source) {
  if (!value.cells.some(cell => cell.id === id)) throw new Error('Select an available cell.');
  if (source !== null && (source === id || !value.cells.some(cell => cell.id === source))) {
    throw new Error('Choose another cell with a work in it.');
  }
  return { ...value, cells: value.cells.map(cell => {
    if (cell.id !== id) return cell;
    const rest = Object.fromEntries(Object.entries(cell).filter(([key]) => ![...PROFILE_SETTINGS, 'details'].includes(key)));
    return source ? { ...rest, details: source } : rest;
  }) };
}
