import { canvasArea, canvasAreaBounds } from '../saving/domain/canvasArea.js';
import { createArticle, MAX_TEXT_MODULES, withoutStrayMarks } from './domain/article.js';
import { createDefaultCanvasLayout, createTextPresentation, TEXT_WINDOW_LIMITS, CELL_TEXT_WINDOW_LIMITS, MIN_COMPOSITION_CELL_SIZE } from '../../publication/domain/canvasLayout.js';
import { clampSpacePosition } from '../editor/spaceGeometry.js';

export function prepareTextResize(draft, { expected }) {
  if (JSON.stringify(draft.texts?.find(item => item.id === expected.id)) !== JSON.stringify(expected))
    throw new Error('Text changed during resizing. Save your text and try again.');
  return draft;
}

export function addTextModule(store, profile, placed = null, { visibility = 'PRIVATE', font, appearance, article } = {}) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft(), generation = store.getGeneration();
  if ((draft.texts?.length || 0) >= MAX_TEXT_MODULES) throw new Error(`At most ${MAX_TEXT_MODULES} Text modules are supported.`);
  // An article from Writing keeps its words, title and font; the cell's text style dresses it.
  const item = { id: `text:${crypto.randomUUID()}`, visibility,
    article: article ? { ...createArticle(), ...structuredClone(article), appearance: createArticle().appearance } : createArticle() };
  if (font && !article) item.article.font = font;
  if (appearance) item.article.appearance = { ...item.article.appearance, ...appearance };
  const next = { ...draft, texts: [...(draft.texts || []), item] };
  const presentation = createTextPresentation(item.id, draft.texts?.length || 0);
  if (placed) {
    if (placed.frame) {
      const { width, height } = placed.frame;
      const cellId = placed.cellId ?? store.getEditingCell?.();
      const inCell = cellId && store.getCells?.().some(cell => cell.id === cellId);
      const limits = inCell ? CELL_TEXT_WINDOW_LIMITS : TEXT_WINDOW_LIMITS;
      const minimumWidth = inCell ? MIN_COMPOSITION_CELL_SIZE.width : limits.minimumWidth;
      const minimumHeight = inCell ? MIN_COMPOSITION_CELL_SIZE.height : limits.minimumHeight;
      if (!Number.isFinite(width) || !Number.isFinite(height) || width < minimumWidth || height < minimumHeight
        || width > limits.maximumWidth || height > limits.maximumHeight)
        throw new Error(`Text needs at least ${minimumWidth} × ${minimumHeight} px. Enlarge the cell before adding Text.`);
      presentation.frame = { ...placed.frame };
    } else presentation.frame = { ...presentation.frame, ...clampSpacePosition(placed.position, presentation.frame, canvasAreaBounds(canvasArea(draft.canvas))) };
  }
  const canvas = placed?.canvas || draft.canvas || createDefaultCanvasLayout();
  next.canvas = { ...canvas, texts: [...(canvas.texts || []), presentation] };
  const cellId = placed?.cellId ?? store.getEditingCell?.();
  if (!store.commitCompletedOperation(next, { expectedGeneration: generation, historyLabel: 'Add Text',
    ...(cellId ? { newText: item.id } : {}) })) throw new Error('Text could not be saved.');
  return item.id;
}
export function saveTextModule(store, profile, expected, next) {
  const result = saveTextModuleResult(store, profile, expected, next);
  return result.committed ?? result.saved;
}

export function duplicateTextModule(store, profile, expected, canvas) {
  if (store.getProfileAddress() !== profile) throw new Error('This profile is no longer active.');
  const draft = store.getDraft(), generation = store.getGeneration();
  prepareTextResize(draft, { expected });
  if (draft.texts.length >= MAX_TEXT_MODULES) throw new Error(`At most ${MAX_TEXT_MODULES} Text modules are supported.`);
  const record = { ...structuredClone(expected), id: `text:${crypto.randomUUID()}` };
  const layout = canvas || draft.canvas || createDefaultCanvasLayout();
  const original = layout.texts?.find(item => item.id === expected.id) || createTextPresentation(expected.id);
  const { left, top } = original.frame;
  const offset = clampSpacePosition({ left: left + 24, top: top + 24 }, original.frame,
    canvasAreaBounds(canvasArea(layout)));
  const presentation = { ...structuredClone(original), id: record.id, open: true,
    frame: { ...original.frame, ...offset } };
  if (!store.commitCompletedOperation({ ...draft, texts: [...draft.texts, record], canvas: { ...layout, texts: [...(layout.texts || []), presentation] } },
    { expectedGeneration: generation, historyLabel: 'Duplicate Text', historyPresentation: layout }))
    throw new Error('The Text copy could not be saved. Your saved work is unchanged.');
  return record.id;
}

const messages = {
  locked: 'Unlock this layer before editing it. Your unsaved text is still here.',
  editor_unavailable: 'This tab no longer has editing access. Your unsaved text is still here.',
  profile: 'This profile is no longer active. Your unsaved text is still here.',
  conflict: 'This Text was changed elsewhere. Your edits are still here. Retry checks the latest saved version.',
  missing: 'This Text was removed from the saved draft. Your unsaved text is still here.',
  changed: 'The saved draft changed elsewhere. Retry will preserve unrelated changes.',
  stale: 'The draft changed while saving. Retry checks the latest version.',
  invalid: 'The draft could not be validated. Your unsaved text is still here.',
  corrupt: 'The saved draft could not be read safely. It has not been overwritten.',
  read_failed: 'Browser storage could not be read. Your unsaved text is still here.',
  write_failed: 'Browser storage could not save your changes. It may be full or blocked. Your unsaved text is still here.',
};
export const textSaveFailure = code => ({ saved: false, reason: code, message: messages[code] || messages.write_failed });
export function acceptedTextRecord(store, record) {
  const committed = store.whenCommitted?.() ?? true;
  return committed === true ? { saved: true, record } : { accepted: true, saved: false, record, committed };
}
const textWindows = { read: draft => draft.texts, replace: (draft, texts) => ({ ...draft, texts }) };
export function saveTextModuleResult(store, profile, expected, next, options) {
  return saveTextRecordResult(store, profile, expected, next, options, textWindows);
}
// The host supplies the canonical collection; conflict detection, recovery and
// accepted saves remain the same for every article editor.
export function saveTextRecordResult(store, profile, expected, raw, { retry = false, replace = false } = {}, collection) {
  const next = raw?.article ? { ...raw, article: withoutStrayMarks(raw.article) } : raw;
  let reason;
  const failed = textSaveFailure;
  if (store.getProfileAddress() !== profile) return failed('profile');
  const generation = store.getGeneration();
  const candidate = draft => {
    const current = collection.read(draft)?.find(item => item.id === expected.id);
    if (!current) { reason = 'missing'; return null; }
    const value = { ...current };
    for (const key of ['article', 'visibility']) {
      if (JSON.stringify(expected[key]) === JSON.stringify(next[key])) continue;
      if (JSON.stringify(current[key]) !== JSON.stringify(expected[key]) && JSON.stringify(current[key]) !== JSON.stringify(next[key]) && !replace) {
        reason = 'conflict'; return null;
      }
      value[key] = next[key];
    }
    if (!retry && JSON.stringify(current) !== JSON.stringify(expected)) { reason = 'conflict'; return null; }
    const texts = collection.read(draft).map(item => item.id === current.id ? value : item);
    // The draft store validates this collection with the complete candidate.
    // Revalidating every sibling article here duplicated that work per keypress.
    return collection.replace(draft, texts);
  };
  try {
    const options = { expectedGeneration: generation, historyLabel: 'Edit Text' };
    // This transformation reads the accepted immutable snapshot and copies only
    // the edited record. The store still validates and detaches before accepting.
    const nextDraft = retry ? null : candidate(store.getSnapshot());
    const saved = retry ? store.retryCompletedOperation(candidate, options) : nextDraft && store.commitCompletedOperation(nextDraft, options);
    return saved ? acceptedTextRecord(store, structuredClone(collection.read(store.getSnapshot()).find(item => item.id === expected.id)))
      : failed(reason || store.getLastCommitFailure?.() || 'write_failed');
  } catch (error) { return { saved: false, reason: 'invalid', message: error.message }; }
}
