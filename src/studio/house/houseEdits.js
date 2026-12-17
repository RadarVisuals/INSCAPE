import { compositionModuleWindow, withCompositionModuleWindow } from '../composition/compositionEditorDocument.js';
import { workFrames } from '../composition/compositionStarters.js';

// Edits made on the Profile page itself, one page document at a time. A cell
// is a slot of its template: what it holds can change, what it is stays.

const mediaOf = record => record?.artwork?.asset?.media?.url || null;
const imagesOf = (value, cell) => value.imageModules.filter(image => cell.members.includes(image.id));

// A new work in a cell takes the place of the work it showed. Where the cell
// is explored, its details on the page showed that work too and follow it,
// each still looking at its own part of the work.
// Without a work in the cell, there is nothing to replace: null.
export function replaceCellWork(value, cellId, artwork) {
  const cell = value.cells.find(item => item.id === cellId);
  if (!cell) throw new Error('This cell is no longer on the page.');
  const [shown] = imagesOf(value, cell);
  if (!shown) return null;
  const media = mediaOf(shown);
  const detail = image => image !== shown && cell.opens === 'explore' && media && mediaOf(image) === media;
  const placed = image => ({ ...image, name: artwork.asset?.name?.slice(0, 48) || image.name,
    artwork: { ...structuredClone(artwork), id: `artwork:${crypto.randomUUID()}`, ...(detail(image) && { crop: image.artwork.crop }) } });
  return { ...value, imageModules: value.imageModules.map(image => image === shown || detail(image) ? placed(image) : image) };
}

// The frame a work needs to cover the cell, centred: a work in a slot fills it.
export function coverFrame(cellFrame, width, height) {
  const scale = Math.max(cellFrame.width / width, cellFrame.height / height);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  return { left: cellFrame.left + (cellFrame.width - w) / 2, top: cellFrame.top + (cellFrame.height - h) / 2, width: w, height: h };
}

// What a cell holds, with where it sits, so it can move to another cell.
const CONTENT_KEYS = ['members', 'memberAnchors', 'fitText', 'lockedMembers', 'slides', 'captions', 'details', 'content', 'contentLayout'];
function contentOf(value, cell) {
  const frames = Object.fromEntries(cell.members.map(id => [id, compositionModuleWindow(value, id)]));
  const kept = Object.fromEntries(CONTENT_KEYS.filter(key => Object.hasOwn(cell, key)).map(key => [key, cell[key]]));
  return { kept, frames, from: compositionModuleWindow(value, cell.id), fitText: cell.fitText, anchors: cell.memberAnchors };
}
const withoutContent = cell => Object.fromEntries(Object.entries(cell).filter(([key]) => !CONTENT_KEYS.includes(key)));

// Two cells trade what they hold; each keeps its place, size and what it opens.
export function swapCellContents(value, a, b) {
  const first = value.cells.find(cell => cell.id === a), second = value.cells.find(cell => cell.id === b);
  if (!first || !second || a === b) throw new Error('Choose two cells on this page.');
  const moving = { [a]: contentOf(value, second), [b]: contentOf(value, first) };
  let next = { ...value, cells: value.cells.map(cell => moving[cell.id]
    ? { ...withoutContent(cell), ...moving[cell.id].kept, members: moving[cell.id].kept.members || [] } : cell) };
  for (const id of [a, b]) {
    const work = moving[id], to = compositionModuleWindow(next, id);
    if (!Object.keys(work.frames).length) continue;
    const frames = workFrames(to, work);
    for (const [member, frame] of Object.entries(frames)) next = withCompositionModuleWindow(next, member, frame);
  }
  return next;
}
