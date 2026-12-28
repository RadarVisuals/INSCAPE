import { editArtworkLayers } from '../saving/artworkLayerSession.js';

const NEW_TEXT = 'Add Text';

export const holdsNothing = article => !article.title.trim()
  && (article.content.content || []).every(block => block.type === 'paragraph' && !block.content?.length);

const looksNew = (article, created) => article.font === created.font
  && JSON.stringify(article.appearance) === JSON.stringify(created.appearance);

// Remembers a new free text; the text of a cell belongs to its cell.
export function newText(store, id) {
  if (store.getEditingCell?.()) return null;
  const record = store.getDraft().texts.find(item => item.id === id);
  return { id, scape: store.getCompositionId(), generation: store.getGeneration(), article: record.article };
}

// Takes away a new text the maker left without writing or styling anything:
// nobody can see it, and the canvas would not count as empty.
export function removeEmptyText(store, profile, created, presentation) {
  if (store.getCompositionId() !== created.scape || !store.hasWriteAccess()) return false;
  const record = store.getDraft().texts?.find(item => item.id === created.id);
  if (!record || !holdsNothing(record.article) || !looksNew(record.article, created.article)) return false;
  const { undo, redo } = store.getHistory();
  // What was written and undone can still come back with Redo.
  if (redo) return false;
  if (undo === NEW_TEXT && store.getGeneration() === created.generation) return store.undo();
  editArtworkLayers(store, profile, { type: 'delete', ids: [created.id] }, store.getGeneration(), presentation);
  return true;
}
