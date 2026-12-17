import { saveKeeperDock } from '../../keeper/keeperSession.js';
import { removeCompositionModule } from '../saving/removeCompositionModule.js';
import { duplicateCompositionLayers, duplicateCompositionSlide } from './duplicateCompositionLayers.js';
import { applyCompositionStarter } from './compositionStarters.js';
import { emptyDetailCells, fillExploredDetails, newlyExploredCells } from './compositionExplore.js';
import { setCellCaption, editCellSlides, slideIndex, slideKey, slideCount, showingPageHolds, assignSlide } from './cellSlides.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';
import { swapCompositionBentoCells, splitCompositionBentoCell } from './compositionBentoGrid.js';
import { bindTextWindowRecovery, textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';
import { applyCompositionLayout } from './compositionLayoutGenerator.js';
import { setCompositionBentoSettings,
  setCompositionCellRadius, setCompositionCellClip, setCompositionCellGrain, setCompositionCellMemberAnchor, setCompositionCellSingleLine,
  setCompositionCellTile, setCompositionCellPicture, setCompositionCellProfileLayout, setCompositionCellHref, setCompositionCellDepth, setCompositionCellOpens } from './compositionBento.js';
import { setCompositionCellDetails } from './nftDetails.js';
import { setCompositionCellSize, resizeCompositionCell } from './compositionCellSizing.js';
import { moveCompositionMembers } from './compositionCellMembership.js';
import { mergeCompositionCells } from './compositionCellStructure.js';
import { moveCompositionBentoCellToEdge } from './compositionBentoEdge.js';
import { fitCompositionText, setCompositionTextFit } from './compositionTextFit.js';
import { compositionModuleWindow, withCompositionModuleWindow, reconcileCompositionCells, compositionModuleLimits,
  COMPOSITION_CELL_LIMIT } from './compositionEditorDocument.js';

import { changesLockedArtwork, withArtworkLocks } from '../saving/domain/artworkLayers.js';
import { createCompositionPageScope } from './compositionPageScope.js';
import { compositionPages, ownPageCell, ownPageCopy, sharedWithOtherPages, addCompositionPage, addCompositionChapter, duplicateCompositionPage, deleteCompositionPage, moveCompositionPage, setCompositionPageSettings,
  setCompositionPagesBento } from './compositionPages.js';

const lockedLayerError = () => Object.assign(new Error('Unlock this layer before changing it.'), { code: 'locked' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const moduleKeys = ['imageModules', 'texts', 'shapes'];
// Preserve host-only values when capturing a Composition edit.
const compositionSpace = (presentation, saved) => {
  const next = { ...presentation };
  for (const key of ['companions', 'lockedLayerIds']) {
    if (Object.hasOwn(saved, key)) next[key] = saved[key]; else delete next[key];
  }
  return next;
};
const recordIds = draft => moduleKeys.flatMap(key => (draft[key] || []).map(item => item.id));

export function createCompositionEditorScope(rootStore, options = {}) {
  const documentId = options.documentId ?? rootStore.getCompositionId();
  if (documentId !== rootStore.getCompositionId()) throw new Error('Reopen the scape to edit it.');
  // The editor edits one page of the scape at a time.
  const underlying = createCompositionPageScope(rootStore.getCompositionScope());
  const profile = underlying.getProfileAddress();
  let snapshot, released = false, editingCell = null, commitFailure = null;
  let slidePositions = {}, pendingPage = null;
  const guards = new Set(), listeners = new Set();
  const current = () => !released && underlying.isCurrent();
  const writable = () => current() && underlying.hasWriteAccess();
  const read = () => {
    if (!current()) return snapshot;
    const next = underlying.getSnapshot();
    if (next !== snapshot) {
      commitFailure = null;
      if (editingCell && !next.cells.some(cell => cell.id === editingCell)) editingCell = null;
      snapshot = next;
    }
    return snapshot;
  };
  const completeCellEdit = (candidate, before = read(), targetCell = editingCell, newText, asLayer = false) => {
    if (!candidate || candidate.profileAddress !== profile) throw new Error('This scape is no longer active.');
    if (targetCell && !before.cells.some(cell => cell.id === targetCell)) throw new Error('This Grid cell is no longer available.');
    let next = candidate;
    const added = recordIds(candidate).filter(id => !recordIds(before).includes(id));
    let page = null;
    if (targetCell && added.length && shared(targetCell)) {
      // What is added to a cell that other pages also show is added on this
      // page only. A work dropped on it from outside replaces what it showed.
      const own = 'shape:' + globalThis.crypto.randomUUID();
      const replaces = !asLayer && targetCell !== editingCell && added.every(id => id.startsWith('image:'));
      next = (replaces ? ownPageCell : ownPageCopy)(next, targetCell, own);
      next = { ...next, cells: next.cells.map(cell => cell.id === own ? { ...cell, members: cell.members.filter(id => !added.includes(id)) } : cell) };
      if (editingCell === targetCell) editingCell = own;
      targetCell = own;
    }
    if (targetCell && added.length) {
      // A work dropped on a cell from outside it opens a new page when the page
      // showing already holds something, unless it is dropped as a layer.
      const target = next.cells.find(cell => cell.id === targetCell);
      page = slideIndex(target, slidePositions);
      if (!asLayer && targetCell !== editingCell && added.every(id => id.startsWith('image:')) && showingPageHolds(target, slidePositions)
        && next.cells.every(cell => slideKey(cell) !== slideKey(target) || slideCount(cell) < 32)) {
        page = slideCount(target);
        next = editCellSlides(next, targetCell, 'add');
      }
      next = { ...next, cells: next.cells.map(cell => cell.id === targetCell ? assignSlide({ ...cell, members: [...cell.members, ...added] }, added, page) : cell) };
      pendingPage = { key: slideKey(target), index: page };
    }
    // A work that lands in an explored cell fills the page's empty details
    // too, on this page only.
    for (const explored of newlyExploredCells(before, next))
      next = fillExploredDetails(ownCells(next, emptyDetailCells(next)), explored.id);
    if (targetCell) {
      const cell = compositionModuleWindow(next, targetCell);
      for (const id of added) {
        const window = compositionModuleWindow(next, id);
        if (!window || window.left < cell.left + cell.width && window.left + window.width > cell.left
          && window.top < cell.top + cell.height && window.top + window.height > cell.top) continue;
        const limits = compositionModuleLimits(id), minimum = { width: limits.minimumWidth, height: limits.minimumHeight };
        const scale = Math.min(1, cell.width / window.width, cell.height / window.height);
        const width = Math.max(minimum.width, Math.min(cell.width, window.width * scale)), height = Math.max(minimum.height, Math.min(cell.height, window.height * scale));
        next = withCompositionModuleWindow(next, id, { left: cell.left + (cell.width - width) / 2, top: cell.top + (cell.height - height) / 2, width, height });
      }
    }
    if (targetCell && newText && added.includes(newText)) {
      const frame = compositionModuleWindow(next, targetCell);
      const inset = Math.min(24, frame.width / 8, frame.height / 8);
      const width = Math.min(560, frame.width - inset * 2), height = Math.min(160, frame.height - inset * 2);
      next = withCompositionModuleWindow(next, newText, { width, height,
        left: frame.left + (frame.width - width) / 2, top: frame.top + (frame.height - height) / 2 });
    }
    for (const cell of before.cells) for (const id of cell.fitText || []) {
      const current = next.texts.find(text => text.id === id);
      if (!current) continue;
      const old = before.texts.find(text => text.id === id);
      if (!same(old.article, current.article)) {
        next = fitCompositionText(next, cell.id, id, options.measureText);
      } else {
        const prior = compositionModuleWindow(before, id), frame = compositionModuleWindow(next, id);
        if (frame && (prior.width !== frame.width || prior.height !== frame.height)
          && same(compositionModuleWindow(before, cell.id), compositionModuleWindow(next, cell.id)))
          next = setCompositionTextFit(next, cell.id, id, false);
      }
    }
    if (changesLockedArtwork(before, next)) throw lockedLayerError();
    return next;
  };
  const reject = reason => { commitFailure = reason; listeners.forEach(listener => listener()); return false; };
  const shared = cellId => sharedWithOtherPages(underlying.getFullSnapshot?.(), underlying.getPage?.(), cellId);
  // Cells other pages show too become this page's own before an edit that
  // should change this page only.
  const ownCells = (value, cells) => cells.filter(cell => shared(cell.id))
    .reduce((next, cell) => ownPageCopy(next, cell.id, 'shape:' + globalThis.crypto.randomUUID()), value);
  // A work replaced by another in a cell that other pages also show changes on
  // this page only: the page gets its own copy of the cell, with all it holds.
  const ownReplacedWorks = (candidate, before = read()) => candidate.imageModules.reduce((next, image) => {
    const old = before.imageModules.find(item => item.id === image.id);
    const cell = old?.artwork?.id !== image.artwork?.id && next.cells.find(item => item.members.includes(image.id));
    if (!old || !cell || !shared(cell.id)) return next;
    const own = 'shape:' + globalThis.crypto.randomUUID();
    if (editingCell === cell.id) editingCell = own;
    return ownPageCopy(next, cell.id, own);
  }, candidate);
  const commit = (candidate, opts = {}, targetCell = editingCell) => {
    commitFailure = null;
    if (!writable()) return reject('editor_unavailable');
    pendingPage = null;
    try {
      const saved = underlying.commitCompletedOperation(completeCellEdit(ownReplacedWorks(candidate), undefined, targetCell, opts.newText, opts.asLayer), opts);
      if (saved && pendingPage && slidePositions[pendingPage.key] !== pendingPage.index) {
        slidePositions = { ...slidePositions, [pendingPage.key]: pendingPage.index };
        listeners.forEach(listener => listener());
      }
      return saved;
    } catch (error) { return reject(error.code || 'invalid'); }
  };
  const mutate = (make, label, presentation, reconciliationOptions) => {
    if (!writable()) throw new Error('This scape is no longer active.');
    const generation = underlying.getGeneration(), original = underlying.getSnapshot();
    const before = presentation ? reconcileCompositionCells(original,
      { ...original, canvas: compositionSpace(structuredClone(presentation), original.canvas) }) : original;
    const composition = make(before);
    if (changesLockedArtwork(original, composition)) throw lockedLayerError();
    if (same(composition, original)) return true;
    if (!underlying.commitCompletedOperation(composition, { expectedGeneration: generation, historyLabel: label, cellReconciliation: reconciliationOptions,
      ...(presentation ? { historyPresentation: before.canvas } : {}) }))
      throw new Error('The change could not be saved. Your saved work is unchanged.');
    return true;
  };
  const checkTransition = () => {
    for (const guard of guards) { const reason = guard(); if (reason) throw new Error(reason); }
  };
  const api = Object.freeze({
    checkTransition,
    // The dock belongs to the profile. Its writes expire with this editor lease.
    keeper: Object.freeze({
      records: () => current() ? underlying.getSnapshot().companions : undefined,
      save: (expected, changes) => writable() && saveKeeperDock(rootStore, profile, expected, changes),
      remove: expected => writable() && removeCompositionModule(rootStore, profile, 'keeper', expected),
    }),
    isCurrent: current, hasWriteAccess: writable,
    getProfileAddress: () => profile, getCompositionId: () => documentId, getRecoveryContext: () => documentId,
    getSnapshot: read, getDraft: () => structuredClone(read()), getGeneration: underlying.getGeneration,
    getHistory: underlying.getHistory, getRecordState: underlying.getRecordState, getLastCommitFailure: () => commitFailure || underlying.getLastCommitFailure(),
    whenCommitted: underlying.whenCommitted,
    getBackupSnapshot(candidate) {
      if (!current()) throw new Error('This scape is no longer active.');
      return underlying.getBackupSnapshot(candidate);
    },
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commitCompletedOperation: commit,
    // A drop targets its cell explicitly. Creating its native module and
    // membership is one operation; the user's editing focus never changes.
    commitInCell: (cellId, candidate, opts) => Boolean(cellId && api.getCells().some(cell => cell.id === cellId)) && commit(candidate, opts, cellId),
    retryCompletedOperation: (make, opts = {}) => {
      commitFailure = null;
      if (!writable()) return reject('editor_unavailable');
      return underlying.retryCompletedOperation(recovered => {
        try { const next = make(structuredClone(recovered)); return next && completeCellEdit(next, recovered); }
        catch (error) { return reject(error.code || 'invalid'); }
      }, opts);
    },
    undo: () => writable() && underlying.undo(), redo: () => writable() && underlying.redo(),
    beginHistoryGroup: () => writable() && underlying.beginHistoryGroup(), endHistoryGroup: () => writable() && underlying.endHistoryGroup(),
    isCollection: underlying.isCollection, listCompositions: underlying.listCompositions,
    restoreBackup: underlying.restoreBackup,
    createComposition: underlying.createComposition, deleteComposition: underlying.deleteComposition,
    switchComposition: underlying.switchComposition, renameComposition: underlying.renameComposition,
    leaveSpace: underlying.leaveSpace,
    guardSpaceTransition: check => {
      guards.add(check);
      const stop = underlying.guardSpaceTransition(check);
      return () => { guards.delete(check); stop(); };
    },
    getCells: () => { read(); return current() ? snapshot.cells : []; },
    getComposition: () => { read(); return current() ? snapshot : null; },
    previewFittedTextFrame(cellId, id, article) {
      const before = api.getComposition();
      if (!before?.cells.some(cell => cell.id === cellId && cell.fitText?.includes(id))) return null;
      const candidate = { ...before, texts: before.texts.map(text => text.id === id ? { ...text, article } : text) };
      const fitted = fitCompositionText(candidate, cellId, id, options.measureText);
      return compositionModuleWindow(reconcileCompositionCells(before, fitted), id);
    },
    setArtworkLocks(ids, lock) {
      return mutate(value => withArtworkLocks(value, ids, lock), lock ? 'Lock artwork' : 'Unlock artwork');
    },
    // The scape's pages. Selecting one edits it; the others wait unchanged.
    getPages: () => current() ? compositionPages(underlying.getFullSnapshot()) : [],
    getPage: () => underlying.getPage(),
    getFullDraft: draft => underlying.fullDraft(draft),
    getScape: () => current() ? underlying.getFullSnapshot() : null,
    showPage(index) {
      if (!current() || index === underlying.getPage() || !compositionPages(underlying.getFullSnapshot())[index]) return;
      editingCell = null;
      underlying.setPage(index);
    },
    editPages(action, args, expectedGeneration) {
      if (!writable()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The scape changed. Try the change again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      const operations = { add: addCompositionPage, chapter: addCompositionChapter, duplicate: duplicateCompositionPage,
        remove: deleteCompositionPage, move: moveCompositionPage, settings: setCompositionPageSettings };
      const labels = { add: 'Add page', chapter: 'Add chapter', duplicate: 'Next page', remove: 'Delete page', move: 'Move page', settings: 'Change page' };
      if (!operations[action]) throw new Error('Choose an available page action.');
      const before = compositionPages(underlying.getFullSnapshot()).map(page => page.id);
      const next = operations[action](underlying.getFullSnapshot(), ...args);
      if (!underlying.commitFullOperation(next, { expectedGeneration, historyLabel: labels[action] }))
        throw new Error('The change could not be saved. Your saved work is unchanged.');
      const [index, to] = args, count = next.pages.length;
      // The first page of a scape without pages gets its id here too; the new page comes after it.
      const added = next.pages.findLastIndex(page => !before.includes(page.id));
      const shown = { add: added, chapter: added, duplicate: added, remove: Math.min(index, count - 1), move: to, settings: index }[action];
      editingCell = null;
      underlying.setPage(shown);
      return true;
    },
    getSlidePositions: () => slidePositions,
    showSlide(id, index) {
      const cell = api.getCells().find(item => item.id === id);
      if (!cell || !Number.isInteger(index) || index < 0 || index > (cell.slides?.length || 0)) return;
      slidePositions = { ...slidePositions, [slideKey(cell)]: index };
      listeners.forEach(listener => listener());
    },
    getEditingCell: () => { read(); return current() ? editingCell : null; },
    setEditingCell(id) {
      if (!current() || id !== null && !api.getCells().some(cell => cell.id === id)) return false;
      if (editingCell !== id) { editingCell = id; listeners.forEach(listener => listener()); }
      return true;
    },
    generateCellLayout(settings, seed, expectedGeneration) {
      if (!current()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The scape changed. Close and reopen the layout generator to try again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      return mutate(value => applyCompositionLayout(value, settings, seed), 'Generate Grid cell layout', undefined, { moveContents: true });
    },
    applyStarter(id, expectedGeneration) {
      if (!current()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The scape changed. Choose the start again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      // The template places every work itself; the reconciler must not move them again.
      // The template changes this page only.
      const placed = { resizeContents: false };
      return mutate(value => applyCompositionStarter(ownCells(value, value.cells), id), 'Apply template', undefined, placed);
    },
    duplicateLayers(ids, delta, destination, expectedGeneration, presentation) {
      if (underlying.getGeneration() !== expectedGeneration) throw Error('The scape changed. Try the drag again.');
      if (textRecoveries(api, profile).length) throw Error(TEXT_RECOVERY_MESSAGE);
      let copies;
      mutate(value => {
        const result = duplicateCompositionLayers(value, ids, delta, destination, slidePositions);
        copies = result.selection;
        return result.value;
      }, 'Duplicate selection', presentation);
      return copies;
    },
    editBento(action, args, expectedGeneration, presentation) {
      if (!current()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The scape changed. Try the change again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      const operations = { duplicateSlide: duplicateCompositionSlide, slides: editCellSlides, drawCell: drawCompositionBentoCell, resizeCell: resizeCompositionCell,
        swapCells: swapCompositionBentoCells, splitCell: splitCompositionBentoCell,
        moveCellToEdge: moveCompositionBentoCellToEdge,
        fitText: (value, cellId, id, enabled) => {
          const next = setCompositionTextFit(value, cellId, id, enabled);
          return enabled ? fitCompositionText(next, cellId, id, options.measureText) : next;
        },
        settings: setCompositionBentoSettings, cellRadius: setCompositionCellRadius, cellClip: setCompositionCellClip, cellGrain: setCompositionCellGrain, cellSingleLine: setCompositionCellSingleLine,
        cellTile: setCompositionCellTile, cellPicture: setCompositionCellPicture,
        cellProfileLayout: setCompositionCellProfileLayout, cellHref: setCompositionCellHref,
        cellDepth: setCompositionCellDepth, cellOpens: setCompositionCellOpens,
        cellDetails: setCompositionCellDetails, cellCaption: setCellCaption,
        anchorMembers: setCompositionCellMemberAnchor, moveMembers: (value, ids, target, ...rest) => {
          const next = moveCompositionMembers(value, ids, target, ...rest);
          const added = ids.filter(id => !value.cells.find(cell => cell.id === target)?.members.includes(id));
          return !added.length || !target ? next : { ...next, cells: next.cells.map(cell => cell.id === target
            ? assignSlide(cell, added, slideIndex(cell, slidePositions)) : cell) };
        }, cellSize: setCompositionCellSize, merge: mergeCompositionCells };
      const labels = { duplicateSlide: 'Duplicate slide', slides: 'Edit cell slides', drawCell: 'Draw Grid cell', resizeCell: 'Resize Grid cell',
        swapCells: 'Swap Grid cells', splitCell: 'Split Grid cell',
        moveCellToEdge: 'Move cell to Grid edge',
        settings: 'Change Grid settings', cellRadius: 'Change cell radius', cellClip: 'Change cell clipping', cellGrain: 'Change cell grain coverage', anchorMembers: 'Position cell contents',
        cellSize: 'Resize Grid cell', fitText: 'Fit box to text', moveMembers: 'Move Grid layers', merge: 'Merge Grid cells', cellSingleLine: 'Change single-line text',
        cellTile: 'Profile tile', cellPicture: 'Profile picture', cellProfileLayout: 'Profile tile', cellHref: 'Link tile', cellCaption: 'Slide caption', cellDepth: 'Change cell depth', cellOpens: 'Change what a cell opens' };
      if (!operations[action]) throw new Error('Choose an available grid action.');
      // Gap and margin refit every page, not only the one in view.
      const scape = underlying.getFullSnapshot();
      if (action === 'settings' && ['gap', 'padding'].some(key => Object.hasOwn(args[0], key)) && scape?.pages?.length > 1) {
        const next = setCompositionPagesBento(scape, view => setCompositionBentoSettings(view, args[0]));
        if (!underlying.commitFullOperation(next, { expectedGeneration, historyLabel: labels.settings }))
          throw new Error('The change could not be saved. Your saved work is unchanged.');
        return true;
      }
      return mutate(value => operations[action](value, ...args), labels[action], presentation,
        { resizeContents: action !== 'merge', preserveMemberAnchors: action === 'anchorMembers' || action === 'duplicateSlide', moveContents: action !== 'merge' });
    },
    turnShapeIntoCell(id, presentation) {
      mutate(value => {
        const shape = value.shapes.find(item => item.id === id);
        if (!shape || shape.kind || !compositionModuleWindow(value, id)) throw new Error('Select an available rectangle.');
        if (value.cells.some(cell => cell.id === id)) return value;
        if (value.cells.some(cell => cell.members.includes(id))) throw new Error('Remove this shape from its cell before turning it into a cell.');
        if (value.cells.length >= COMPOSITION_CELL_LIMIT) throw new Error(`A scape supports up to ${COMPOSITION_CELL_LIMIT} new cells.`);
        return { ...value, cells: [...value.cells, { id, members: [], mobile: { columns: 2, height: Math.round(Math.max(80, Math.min(1200, compositionModuleWindow(value, id).height))) } }] };
      }, 'Turn rectangle into cell', presentation);
      return id;
    },
    release({ force = false } = {}) {
      if (released) return;
      if (current() && !force && textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      if (current() && !force) checkTransition();
      read(); released = true; editingCell = null; guards.clear(); listeners.clear(); unsubscribeUnderlying(); underlying.release();
      options.disposeTextMeasure?.();
    },
  });
  read();
  // Invalidate ephemeral editing focus on every canonical transition, even when
  // no React consumer reads between deleting a cell and undoing that deletion.
  const unsubscribeUnderlying = underlying.subscribe(() => {
    if (!current()) { editingCell = null; return; }
    read(); listeners.forEach(listener => listener());
  });
  bindTextWindowRecovery(api);
  return api;
}
