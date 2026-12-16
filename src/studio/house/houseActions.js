import { compositionModuleWindow } from '../composition/compositionEditorDocument.js';
import { compositionTextDefaults } from '../composition/compositionTextDefaults.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { addTextModule } from '../text/textSession.js';
import { sharedWithOtherPages } from '../composition/compositionPages.js';
import { replaceCellWork, swapCellContents, coverFrame } from './houseEdits.js';

// What the owner does on their own Profile page, through the editor's store:
// each edit opens the page it happens on, so Undo and the Studio follow it.

function onPage(store, page) {
  store.showPage(page);
  if (store.getPage() !== page) throw new Error('This page is no longer in your Profile page.');
  return store.getComposition();
}
const inCell = (store, cellId) => ({ ...store, commitCompletedOperation: (candidate, options) => store.commitInCell(cellId, candidate, options) });
function commit(store, next, label) {
  if (!store.commitCompletedOperation(next, { expectedGeneration: store.getGeneration(), historyLabel: label }))
    throw new Error('The change could not be saved. Your saved work is unchanged.');
}

// A work takes the place of what the cell showed, or fills an empty cell.
// Where other pages show the cell too, the work changes on this page only
// (the editor gives the page its own cell).
export function placeWork(store, page, cellId, artwork) {
  const value = onPage(store, page);
  const replaced = !sharedWithOtherPages({ pages: store.getPages() }, page, cellId) && replaceCellWork(value, cellId, artwork);
  if (replaced) return commit(store, replaced, 'Replace work');
  const { width, height } = artwork.asset.media;
  const frame = coverFrame(compositionModuleWindow(value, cellId), width, height);
  addImageModule(store, store.getProfileAddress(), { cellId, artwork,
    position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
}

// An article from Writing becomes the cell's text.
export function placeArticle(store, page, cellId, article, mode) {
  const value = onPage(store, page);
  addTextModule(inCell(store, cellId), store.getProfileAddress(), { frame: compositionModuleWindow(value, cellId), cellId },
    { ...compositionTextDefaults(value, cellId, mode), article });
}

export function swapCells(store, page, a, b) {
  commit(store, swapCellContents(onPage(store, page), a, b), 'Swap what two cells hold');
}

export function setCellOpens(store, page, cellId, opens) {
  onPage(store, page);
  store.editBento('cellOpens', [cellId, opens], store.getGeneration());
}

export function applyPageTemplate(store, page, id) {
  onPage(store, page);
  store.applyStarter(id, store.getGeneration());
}

// The cell as the owner chose it in the Studio: its name and what it opens.
export function describeCell(store, page, cellId) {
  const value = onPage(store, page), cell = value.cells.find(item => item.id === cellId);
  if (!cell) return null;
  const shape = value.shapes.find(item => item.id === cellId);
  return { id: cellId, name: shape?.name || 'Cell', opens: cell.opens || null, holds: cell.members.length > 0 };
}
