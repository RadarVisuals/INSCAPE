import { textAppearance } from '../text/domain/article.js';
import { slideOf } from './cellSlides.js';
import { setCompositionCellMemberAnchor } from './compositionBento.js';
import { compositionMemberAnchor } from './editorCellGeometry.js';
import { compositionModuleWindow, withCompositionModuleWindow } from './compositionEditorDocument.js';

export function setCompositionTextFit(value, cellId, id, enabled) {
  const cell = value.cells.find(item => item.id === cellId);
  if (!cell?.members.includes(id) || !value.texts.some(text => text.id === id))
    throw new Error('Select text in this cell.');
  if (cell.lockedMembers?.includes(id)) throw new Error('Unlock text to resize.');
  const { fitText = [], ...rest } = cell;
  if (fitText.includes(id) === enabled) return value;
  const ids = enabled ? [...fitText, id] : fitText.filter(member => member !== id);
  return { ...value, cells: value.cells.map(item => item === cell ? { ...rest, ...(ids.length ? { fitText: ids } : {}) } : item) };
}

// Measure in work pixels, before camera zoom. Keep the box's centre as it grows;
// the cell reconciler then applies any authored edge or group anchor. The words
// break within that anchor's padding.
export function fitCompositionText(value, cellId, id, measure) {
  const article = value.texts.find(item => item.id === id).article;
  const cell = compositionModuleWindow(value, cellId), previous = compositionModuleWindow(value, id);
  const anchor = compositionMemberAnchor(value.cells.find(item => item.id === cellId), [id]);
  const room = { ...cell, width: Math.max(1, cell.width - 2 * (anchor?.paddingX || 0)) };
  const measured = measure(article, room);
  if (!measured.width || !measured.height) return value;
  const width = Math.max(1, Math.min(room.width, Math.ceil(measured.width)));
  const height = Math.max(1, Math.min(cell.height, Math.ceil(measured.height)));
  return withCompositionModuleWindow(value, id, { width, height,
    left: previous.left + (previous.width - width) / 2, top: previous.top + (previous.height - height) / 2 });
}

// Room around a text that nothing shows would put its words beside those in the next cell.
function withoutHiddenPadding(article) {
  const { padding, ...look } = textAppearance(article);
  if (look.background || look.frame || look.compact && !padding) return article;
  return { ...article, appearance: { ...look, compact: true } };
}

// The box follows the words, so a position in the cell is the position of the words.
// A text broken over lines by its box keeps that width, and only its height follows.
function fitTextToAlign(value, cellId, id, paddingX, measure) {
  const article = withoutHiddenPadding(value.texts.find(text => text.id === id).article);
  const next = { ...value, texts: value.texts.map(text => text.id === id && text.article !== article ? { ...text, article } : text) };
  const room = Math.max(1, compositionModuleWindow(next, cellId).width - 2 * paddingX);
  const frame = compositionModuleWindow(next, id), width = Math.min(frame.width, room);
  const inBox = measure(article, { width }), free = measure(article, { width: room });
  if (!inBox.height || !free.width) return next;
  if (free.width <= width && Math.abs(inBox.height - free.height) < 1)
    return fitCompositionText(setCompositionTextFit(next, cellId, id, true), cellId, id, measure);
  return withCompositionModuleWindow(setCompositionTextFit(next, cellId, id, false), id, { ...frame, width, height: Math.ceil(inBox.height) });
}

// Gives the texts of every chosen cell the same place in their cell. Texts that
// show together in one cell keep their places beside each other. `only` names
// the texts to move; without it all texts of these cells move.
export function alignCompositionTexts(value, cellIds, placement, measure, only) {
  let next = value, aligned = false;
  for (const cellId of cellIds) {
    const cell = value.cells.find(item => item.id === cellId);
    if (!cell) throw new Error('Choose cells that are on the page.');
    for (const ids of textsPerSlide(cell, only)) {
      aligned = true;
      next = setCompositionCellMemberAnchor(next, cellId, ids, placement);
      if (!placement || ids.length > 1 || !measure) continue;
      next = fitTextToAlign(next, cellId, ids[0], placement.paddingX, measure);
      next = setCompositionCellMemberAnchor(next, cellId, ids, placement);
    }
  }
  if (!aligned) throw new Error('Choose cells with text in them.');
  return next;
}

export function textsPerSlide(cell, only) {
  const slides = new Map();
  for (const id of cell.members) {
    if (!id.startsWith('text:') || only && !only.includes(id)) continue;
    const slide = slideOf(cell, id);
    slides.set(slide, [...(slides.get(slide) || []), id]);
  }
  return [...slides.values()];
}
