import { exact } from '../text/domain/article.js';

// A bento scape can have several pages. Every page is the same canvas with its
// own cells: `pages` lists, per page, the ids of its cells and loose layers.
// What sits inside a cell goes along with the cell. A scape without `pages`
// has one page.
export const PAGE_LIMIT = 12;
const PAGE_ID = /^page:[A-Za-z0-9_-]{1,80}$/u;
const RECORD_KEYS = ['shapes', 'imageModules', 'texts'];

export const newPageId = () => `page:${globalThis.crypto.randomUUID()}`;

// The usual limits on cells, images, texts and shapes hold per page.
export const pageCount = value => Array.isArray(value?.pages) ? Math.min(value.pages.length, PAGE_LIMIT) : 1;

// Cells and layers that are in no cell: what a page lists.
export function pageLayerIds(value) {
  const inCells = new Set(value.cells.flatMap(cell => cell.members));
  return RECORD_KEYS.flatMap(key => (value[key] || []).map(item => item.id)).filter(id => !inCells.has(id));
}

export function validCompositionPages(value, cellLimit) {
  const { pages } = value;
  if (!Array.isArray(pages) || pages.length < 2 || pages.length > PAGE_LIMIT) return false;
  const available = new Set(pageLayerIds(value)), cells = new Set(value.cells.map(cell => cell.id));
  const ids = new Set(), listed = new Set();
  for (const page of pages) {
    if (!exact(page, ['id', 'layers']) || typeof page.id !== 'string' || !PAGE_ID.test(page.id)
      || ids.has(page.id) || !Array.isArray(page.layers)) return false;
    ids.add(page.id);
    for (const id of page.layers) {
      if (!available.has(id) || listed.has(id)) return false;
      listed.add(id);
    }
    if (page.layers.filter(id => cells.has(id)).length > cellLimit) return false;
  }
  return listed.size === available.size;
}

// After layers come, go or move into a cell, every page lists what it still
// has. A layer that no page lists lands on the first one.
export function reconcileCompositionPages(value) {
  if (!Array.isArray(value.pages)) return value;
  const available = pageLayerIds(value), remaining = new Set(available);
  const pages = value.pages.map(page => {
    const layers = page.layers.filter(id => remaining.delete(id));
    return layers.length === page.layers.length ? page : { ...page, layers };
  });
  const unlisted = available.filter(id => remaining.has(id));
  if (unlisted.length) pages[0] = { ...pages[0], layers: [...pages[0].layers, ...unlisted] };
  return pages.every((page, index) => page === value.pages[index]) ? value : { ...value, pages };
}
