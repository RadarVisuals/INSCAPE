import { reconcileCompositionCells } from './compositionEditorDocument.js';
import { assertLockedCellMembersUnchanged } from './compositionEditGuards.js';
import { reconcileArtworkLayers } from '../saving/domain/artworkLayers.js';
import { reconcileRemovedSpaceMembers } from '../saving/domain/canvasGroups.js';
import { compositionPageDocument, mergeCompositionPage } from './compositionPages.js';

// The editor works on one page of a scape at a time. This wraps the saved
// scope so that everything above it reads and writes that page as if it were
// a whole scape, while the store keeps the scape with all of its pages.
// A scape without pages passes straight through.
export function createCompositionPageScope(base) {
  let page = 0, cache = null;
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener());
  const paged = full => Array.isArray(full?.pages);
  const index = full => Math.max(0, Math.min(page, full.pages.length - 1));
  const viewOf = full => {
    if (!paged(full)) return full;
    const at = index(full);
    if (cache?.full !== full || cache.page !== at) cache = { full, page: at, view: compositionPageDocument(full, at) };
    return cache.view;
  };
  const view = () => viewOf(base.getSnapshot());
  // The store reconciles the cells of what it receives against what it holds.
  // For a page, that has to happen on the page itself; the store then only
  // takes the result.
  const toFull = (full, before, candidate, { historyPresentation, cellReconciliation } = {}) => {
    const from = historyPresentation ? { ...before, canvas: historyPresentation } : before;
    const reconciled = reconcileCompositionCells(from,
      reconcileArtworkLayers(from, reconcileRemovedSpaceMembers(from, candidate)), cellReconciliation);
    assertLockedCellMembersUnchanged(before, reconciled, cellReconciliation);
    return mergeCompositionPage(full, index(full), before, reconciled);
  };
  const translate = (full, before, candidate, options = {}) => {
    const next = toFull(full, before, candidate, options);
    const history = options.historyPresentation
      ? mergeCompositionPage(full, index(full), before, { ...before, canvas: options.historyPresentation }).canvas : undefined;
    return [next, { ...options, ...(history ? { historyPresentation: history } : {}), cellReconciliation: 'page' }];
  };
  const fullCanvas = canvas => {
    const full = base.getSnapshot();
    if (!canvas || !paged(full)) return canvas;
    const before = viewOf(full);
    return mergeCompositionPage(full, index(full), before, { ...before, canvas }).canvas;
  };
  const withCanvas = method => (value, options = {}) => method(value, options.canvas
    ? { ...options, canvas: fullCanvas(options.canvas) } : options);
  return Object.freeze({
    ...base,
    getSnapshot: view,
    getDraft: () => structuredClone(view()),
    subscribe: listener => {
      listeners.add(listener);
      const stop = base.subscribe(listener);
      return () => { listeners.delete(listener); stop(); };
    },
    commitCompletedOperation(candidate, options = {}) {
      const full = base.getSnapshot();
      if (!paged(full)) return base.commitCompletedOperation(candidate, options);
      let next;
      try { next = translate(full, viewOf(full), candidate, options); } catch { return false; }
      return base.commitCompletedOperation(...next);
    },
    retryCompletedOperation(make, options = {}) {
      return base.retryCompletedOperation(recovered => {
        if (!paged(recovered)) return make(recovered);
        const before = compositionPageDocument(recovered, index(recovered));
        const candidate = make(structuredClone(before));
        return candidate && toFull(recovered, before, candidate, options);
      }, { ...options, cellReconciliation: 'page' });
    },
    getBackupSnapshot(candidate) {
      const full = base.getSnapshot();
      if (!paged(full) || !candidate) return base.getBackupSnapshot(candidate);
      return base.getBackupSnapshot(mergeCompositionPage(full, index(full), viewOf(full), candidate));
    },
    createComposition: (name, options = {}) => base.createComposition(name, options.canvas ? { ...options, canvas: fullCanvas(options.canvas) } : options),
    renameComposition: withCanvas(base.renameComposition),
    leaveSpace: withCanvas(base.leaveSpace),
    // The whole scape, with this page's unsaved layout in it: for Preview.
    fullDraft(draft) {
      const full = base.getSnapshot();
      if (!paged(full)) return draft;
      return mergeCompositionPage(full, index(full), viewOf(full), draft);
    },
    // Pages are a document change; the page being edited is not.
    getFullSnapshot: () => base.getSnapshot(),
    commitFullOperation: (candidate, options) => base.commitCompletedOperation(candidate, options),
    getPage: () => {
      const full = base.getSnapshot();
      return paged(full) ? index(full) : 0;
    },
    setPage(next) {
      if (next === page) return;
      page = next; cache = null; notify();
    },
  });
}
