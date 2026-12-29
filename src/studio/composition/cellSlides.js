import { cellScape } from '../../publication/domain/compositionLinks.js';

// Slide 1 contains all members without an explicit assignment.
export const slideOf = (cell, id) => (cell.slides || []).findIndex(slide => slide.includes(id)) + 1;
export const slideCount = cell => 1 + (cell.slides?.length || 0);
// Whether a swipe shows a visitor something else: slides can also be empty.
export const slidesHoldWork = cell => Boolean(cell.slides?.some(slide => slide.length));
export const slideKey = cell => cell.swipeLink || cell.id;
export const slideIndex = (cell, positions) => Math.min(positions[slideKey(cell)] || 0, slideCount(cell) - 1);
// Whether a work in this cell is on screen: on the slide showing now, and not
// painted by the cell itself as one of its strips.
export const memberShows = (cell, id, positions) => slideOf(cell, id) === slideIndex(cell, positions)
  && !(cell.strips && id.startsWith('image:'));
// Whether the slide showing already holds work; a work dropped there then opens a new slide.
export const showingPageHolds = (cell, positions) => cell.members.some(id => slideOf(cell, id) === slideIndex(cell, positions));
// Unit offset of the incoming slide when advancing in the authored direction.
export const swipeOffsets = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
// On a touch screen an up/down swipe is how people scroll the page, so a cell
// authored to swipe up or down plays sideways there: up turns into left and
// down into right. The page keeps scrolling straight through the cell.
const touchScreen = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
const sideways = { up: 'left', down: 'right' };
export const playedSwipeDirection = cell => {
  const direction = cell.swipeDirection || 'left';
  return touchScreen?.matches && sideways[direction] || direction;
};
export const swipeOffset = cell => swipeOffsets[playedSwipeDirection(cell)];
// The slide positions that have this work in view.
export function positionsShowing(cells, work) {
  const cell = cells.find(item => item.slides && item.members.includes(work));
  return cell ? { [slideKey(cell)]: slideOf(cell, work) } : {};
}
export function validSlides(cell) {
  if ('swipeDirection' in cell && (!cell.slides || !Object.hasOwn(swipeOffsets, cell.swipeDirection))) return false;
  if ('swipeLink' in cell && (!cell.slides || typeof cell.swipeLink !== 'string' || !/^swipe:[a-zA-Z0-9_-]{1,80}$/u.test(cell.swipeLink))) return false;
  if (!('slides' in cell)) return true;
  if (!Array.isArray(cell.slides) || !cell.slides.length || cell.slides.length >= 32 || cell.slides.some(slide => !Array.isArray(slide))) return false;
  const ids = cell.slides.flat();
  return ids.every(id => cell.members.includes(id)) && new Set(ids).size === ids.length;
}
export function assignSlide(cell, ids, index) {
  if (!Number.isInteger(index) || index < 0 || index >= slideCount(cell) || ids.some(id => !cell.members.includes(id))) throw Error('Choose an available slide and layer.');
  if (!cell.slides) return cell;
  return { ...cell, slides: cell.slides.map((slide, i) => [...slide.filter(id => !ids.includes(id)), ...(i + 1 === index ? ids : [])]) };
}
export function editCellSlides(value, id, action, argument, memberId) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell) throw Error('Choose an available cell.');
  const peers = value.cells.filter(item => slideKey(item) === slideKey(cell));
  if (['add', 'link'].includes(action) && [cell, ...value.cells.filter(item => item.id === argument)].some(item => item.strips)) {
    throw Error('A cell with strips shows all its works at once; it has no slides.');
  }
  const showsScape = item => cellScape(value, item);
  if (['add', 'link'].includes(action) && (showsScape(cell) || value.cells.some(item => item.id === argument && showsScape(item)))) {
    throw Error('A cell with a scape has no slides.');
  }
  let cells;
  if (action === 'direction') {
    if (!cell.slides || !Object.hasOwn(swipeOffsets, argument)) throw Error('Choose a swipe direction for this cell.');
    const { swipeDirection, ...base } = cell;
    cells = value.cells.map(item => item !== cell ? item : argument === 'left' ? base : { ...base, swipeDirection: argument });
  } else if (action === 'assign') {
    if (cell.lockedMembers?.includes(memberId)) throw Error('Unlock this layer before changing its slide.');
    cells = value.cells.map(item => item === cell ? assignSlide(cell, [memberId], argument) : item);
  } else if (action === 'add') {
    if (peers.some(item => slideCount(item) >= 32)) throw Error('A cell can contain up to 32 slides.');
    cells = value.cells.map(item => peers.includes(item) ? { ...item, slides: [...(item.slides || []), []] } : item);
  } else if (action === 'remove') {
    // Removes one slide (the last when none is named) from the cell and its linked cells, once it is empty in each.
    const index = argument ?? slideCount(cell) - 1;
    if (!cell.slides || !Number.isInteger(index) || index < 0 || index >= slideCount(cell)) throw Error('Choose an available slide.');
    const holds = item => item.members.some(member => slideOf(item, member) === index);
    if (peers.some(holds)) throw Error('Delete the works on this slide first, in each linked cell.');
    cells = value.cells.map(item => {
      if (!peers.includes(item)) return item;
      const { slides, swipeLink, swipeDirection, ...base } = item;
      // Slide 1 holds the unassigned works, so removing it makes slide 2 the new slide 1.
      const kept = index ? slides.filter((_, i) => i + 1 !== index) : slides.slice(1);
      const captions = item.captions?.filter((_, i) => i !== index);
      return withCaptions(kept.length ? { ...item, slides: kept } : base, captions);
    });
  } else if (action === 'link') {
    const target = value.cells.find(item => item.id === argument);
    if (!target || target === cell) throw Error('Choose another cell to link.');
    const group = value.cells.filter(item => item === cell || slideKey(item) === slideKey(target));
    const count = Math.max(2, ...group.map(slideCount));
    const swipeLink = target.swipeLink || 'swipe:' + crypto.randomUUID();
    cells = value.cells.map(item => group.includes(item) ? { ...item, swipeLink,
      slides: Array.from({ length: count - 1 }, (_, i) => item.slides?.[i] || []) } : item);
  } else if (action === 'unlink') {
    const { swipeLink, ...standalone } = cell;
    cells = value.cells.map(item => item === cell ? standalone : item);
  } else throw Error('Unknown slide action.');
  return { ...value, cells: pruneSwipeLinks(cells) };
}
// Captions follow their slides; trailing empty lines are dropped.
export function withCaptions(cell, captions) {
  const { captions: _old, ...rest } = cell;
  const kept = (captions || []).slice(0, slideCount(rest));
  while (kept.length && !kept.at(-1)) kept.pop();
  return kept.length ? { ...rest, captions: kept } : rest;
}
export function setCellCaption(value, id, index, text) {
  const cell = value.cells.find(item => item.id === id);
  if (!cell) throw Error('Choose an available cell.');
  if (!Number.isInteger(index) || index < 0 || index >= slideCount(cell)) throw Error('Choose an available slide.');
  const line = String(text).replace(/\s+/gu, ' ').trim();
  if (line.length > 80) throw Error('Keep a caption to 80 characters.');
  const captions = Array.from({ length: Math.max(index + 1, cell.captions?.length || 0) }, (_, i) => i === index ? line : cell.captions?.[i] || '');
  return { ...value, cells: value.cells.map(item => item === cell ? withCaptions(cell, captions) : item) };
}
// The caption that names this one work: a caption under several works names none.
export function workCaption(cell, id) {
  const page = slideOf(cell, id);
  const together = cell.members.filter(member => member.startsWith('image:') && slideOf(cell, member) === page);
  return !cell.strips && together.length === 1 && cell.captions?.[page] || '';
}
export function pruneSwipeLinks(cells) {
  return cells.map(cell => {
    if (!('swipeLink' in cell) || cell.swipeLink && cells.some(other => other !== cell && other.swipeLink === cell.swipeLink)) return cell;
    const { swipeLink, ...standalone } = cell;
    return standalone;
  });
}
