import { saveKeeperDock } from '../../keeper/keeperSession.js';
import { removeCompositionModule } from '../saving/removeCompositionModule.js';
import { duplicateCompositionLayers, duplicateCompositionSlide } from './duplicateCompositionLayers.js';
import { applyCompositionStarter, applyFolderLayout } from './compositionStarters.js';
import { setCellCaption, editCellSlides, slideIndex, slideKey, slideCount, showingPageHolds, assignSlide } from './cellSlides.js';
import { drawCompositionBentoCell } from './compositionCellDrawing.js';
import { fitBentoFormat } from './bentoFormats.js';
import { fitCompositionCanvas, resizeCompositionBentoFrame, splitCompositionBentoCell, equalizeCompositionCells } from './compositionBentoGrid.js';
import { followText, followWidth } from '../text/freeTextBox.js';
import { bindTextWindowRecovery, textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';
import { applyCompositionLayout } from './compositionLayoutGenerator.js';
import { setCompositionBentoSettings,
  setCompositionCellRadius, setCompositionCellClip, setCompositionCellGrain, setCompositionCellMemberAnchor, setCompositionCellSingleLine,
  setCompositionCellPhoneHalf,
  setCompositionCellTile, setCompositionCellPicture, setCompositionCellProfileLayout, setCompositionCellHref } from './compositionBento.js';
import { setCompositionCellDetails, setCompositionCellStrips } from './nftDetails.js';
import { readPublishedScapes, recoverPublishedScape } from '../../publication/storage/ownerDraftReconciliation.js';
import { assertCellTakesWorks, placeableScapes, setCompositionCellScape, setCompositionCellScapeColor,
  setCompositionCellScapeView, setCompositionCellScapeWork, asVisitorsSeeIt } from './scapeTiles.js';
import { assertMenuStays, doorNeeds, withProfileCard } from './doorNeeds.js';
import { createFolderActions } from './folderActions.js';
import { cardLookFor, keepCardLook } from './cardLook.js';
import { leadingWork } from '../../profile/doors.js';
import { setCompositionCellSize, resizeCompositionCell } from './compositionCellSizing.js';
import { moveCompositionMembers, removeSlideWithWorks } from './compositionCellMembership.js';
import { mergeCompositionCells } from './compositionCellStructure.js';
import { addCompositionBentoStrip } from './compositionBentoEdge.js';
import { moveCompositionCells, swapCompositionCells } from './compositionCellMove.js';
import { alignCompositionTexts, fitCompositionText, setCompositionTextFit } from './compositionTextFit.js';
import { compositionModuleWindow, withCompositionModuleWindow, reconcileCompositionCells, compositionModuleLimits,
  COMPOSITION_CELL_LIMIT } from './compositionEditorDocument.js';

import { changesLockedArtwork, withArtworkLocks } from '../saving/domain/artworkLayers.js';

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
  const underlying = rootStore.getCompositionScope();
  const profile = underlying.getProfileAddress();
  let snapshot, released = false, editingCell = null, commitFailure = null;
  let slidePositions = {}, pendingPage = null;
  // With its first cell a free canvas becomes a grid, and a grid has a fixed format.
  const startGrid = (before, after) => before.cells.length ? after : fitBentoFormat(after, documentId);
  const guards = new Set(), listeners = new Set();
  const current = () => !released && underlying.isCurrent();
  const writable = () => current() && underlying.hasWriteAccess();
  // Scapes that are published but not on this device, read once per publication.
  let publishedRead = null;
  // Counts what this editor changed on other scapes, for tiles that show them.
  let scapeEdits = 0;
  const published = () => {
    const resolution = options.publication?.();
    if (!publishedRead || publishedRead.resolution !== resolution)
      publishedRead = { resolution, ...readPublishedScapes(resolution, profile) };
    return publishedRead;
  };
  const isLocal = id => rootStore.listCompositions().some(item => item.id === id);
  // Placing a published scape first brings it onto this device.
  const bringScapeHere = (cellId, id) => {
    if (isLocal(id) || !published().scapes.some(item => item.id === id)) return;
    setCompositionCellScape(underlying.getSnapshot(), cellId, { profileAddress: profile, compositionId: id });
    recoverScape(id);
  };
  const recoverScape = id => {
    if (!isLocal(id) && !recoverPublishedScape(rootStore, id, options.publication()))
      throw new Error('The scape could not be saved on this device. Your saved work is unchanged.');
  };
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
  // The size each free text got to fit its words; a box that still has it keeps following them.
  const fittedText = new Map();
  const fitFreeTexts = (before, candidate) => {
    let next = candidate;
    if (!options.measureText) return next;
    for (const { id, article } of candidate.texts) {
      const old = before.texts.find(text => text.id === id)?.article;
      const inCell = value => value.cells.some(cell => cell.members.includes(id));
      if (!old || inCell(before) || inCell(candidate)) continue;
      const frame = compositionModuleWindow(next, id), measure = options.measureText;
      const fitted = same(old, article)
        ? followWidth({ article, before: compositionModuleWindow(before, id), frame, canvas: next.canvas, measure })
        : followText({ before: old, after: article, frame, canvas: next.canvas, measure, fitted: fittedText.get(id) });
      if (fitted === frame) continue;
      // Only a box that takes the width of its words gets another width here.
      if (fitted.width !== frame.width) fittedText.set(id, fitted);
      else fittedText.delete(id);
      next = withCompositionModuleWindow(next, id, fitted);
    }
    return next;
  };
  const completeCellEdit = (candidate, before = read(), targetCell = editingCell, newText, asLayer = false) => {
    if (!candidate || candidate.profileAddress !== profile) throw new Error('This scape is no longer active.');
    if (targetCell && !before.cells.some(cell => cell.id === targetCell)) throw new Error('This Grid cell is no longer available.');
    let next = candidate;
    const added = recordIds(candidate).filter(id => !recordIds(before).includes(id));
    let page = null;
    if (targetCell && added.length) {
      assertCellTakesWorks(before, targetCell);
      // A work dropped on a cell from outside it opens a new page when the page
      // showing already holds something, unless it is dropped as a layer.
      // A strips cell has no pages: every work joins the row.
      const target = next.cells.find(cell => cell.id === targetCell);
      page = slideIndex(target, slidePositions);
      if (!asLayer && !target.strips && targetCell !== editingCell && added.every(id => id.startsWith('image:')) && showingPageHolds(target, slidePositions)
        && next.cells.every(cell => slideKey(cell) !== slideKey(target) || slideCount(cell) < 32)) {
        page = slideCount(target);
        next = editCellSlides(next, targetCell, 'add');
      }
      next = { ...next, cells: next.cells.map(cell => cell.id === targetCell ? assignSlide({ ...cell, members: [...cell.members, ...added] }, added, page) : cell) };
      pendingPage = { key: slideKey(target), index: page };
    }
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
    next = fitFreeTexts(before, next);
    if (changesLockedArtwork(before, next)) throw lockedLayerError();
    return next;
  };
  const reject = reason => { commitFailure = reason; listeners.forEach(listener => listener()); return false; };
  const commit = (candidate, opts = {}, targetCell = editingCell) => {
    commitFailure = null;
    if (!writable()) return reject('editor_unavailable');
    assertMenuStays(rootStore, documentId, underlying.getSnapshot(), candidate);
    pendingPage = null;
    try {
      const saved = underlying.commitCompletedOperation(completeCellEdit(candidate, undefined, targetCell, opts.newText, opts.asLayer), opts);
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
    assertMenuStays(rootStore, documentId, original, composition);
    if (changesLockedArtwork(original, composition)) throw lockedLayerError();
    if (same(composition, original)) return true;
    if (!underlying.commitCompletedOperation(composition, { expectedGeneration: generation, historyLabel: label, cellReconciliation: reconciliationOptions,
      ...(presentation ? { historyPresentation: before.canvas } : {}) }))
      throw new Error('The change could not be saved. Your saved work is unchanged.');
    keepCardLook(original, composition, profile, documentId);
    return true;
  };
  const checkTransition = () => {
    for (const guard of guards) { const reason = guard(); if (reason) throw new Error(reason); }
  };
  const folders = createFolderActions({ root: rootStore, profile, bringHere: recoverScape,
    ready() {
      if (!writable()) throw new Error('This scape is no longer active.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      return underlying.getSnapshot();
    },
    changed() {
      scapeEdits += 1;
      listeners.forEach(listener => listener());
    } });
  const api = Object.freeze({
    checkTransition,
    folders,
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
    // Reads another scape, to show it on a tile; only while this editor is open.
    readComposition: id => !current() ? null : rootStore.readComposition(id)
      || published().scapes.find(item => item.id === id) || null,
    // Every scape once: the drafts on this device, then those only published.
    listScapes: () => [...rootStore.listCompositions(),
      ...published().scapes.filter(item => !isLocal(item.id)).map(({ id, name }) => ({ id, name }))],
    // The same object until another publication arrives.
    getPublished: published,
    getScapeEdits: () => scapeEdits,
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
      const placed = { resizeContents: false };
      return mutate(value => applyCompositionStarter(value, id), 'Apply template', undefined, placed);
    },
    arrangeFolder(expectedGeneration) {
      if (!current()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The folder changed. Try again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      return mutate(applyFolderLayout, 'Arrange the folder again', undefined, { resizeContents: false });
    },
    duplicateLayers(ids, delta, destination, expectedGeneration, presentation) {
      if (underlying.getGeneration() !== expectedGeneration) throw Error('The scape changed. Try the drag again.');
      if (textRecoveries(api, profile).length) throw Error(TEXT_RECOVERY_MESSAGE);
      let copies;
      mutate(value => {
        if (destination) assertCellTakesWorks(value, destination);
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
      if (action === 'cellScape' && !placeableScapes(api).find(item => item.id === args[1])?.reason) bringScapeHere(...args);
      const operations = { duplicateSlide: duplicateCompositionSlide, slides: editCellSlides, removeSlide: removeSlideWithWorks, drawCell: (value, ...rest) => startGrid(value, drawCompositionBentoCell(value, ...rest)),
        fitFormat: value => fitBentoFormat(value, documentId), fitCanvas: fitCompositionCanvas, resizeFrame: resizeCompositionBentoFrame, resizeCell: resizeCompositionCell,
        swapCells: swapCompositionCells, equalCells: equalizeCompositionCells, splitCell: splitCompositionBentoCell,
        addStrip: addCompositionBentoStrip, moveCells: moveCompositionCells,
        fitText: (value, cellId, id, enabled) => {
          const next = setCompositionTextFit(value, cellId, id, enabled);
          return enabled ? fitCompositionText(next, cellId, id, options.measureText) : next;
        },
        alignTexts: (value, cellIds, placement, only) => alignCompositionTexts(value, cellIds, placement, options.measureText, only),
        settings: setCompositionBentoSettings, cellRadius: setCompositionCellRadius, cellClip: setCompositionCellClip, cellGrain: setCompositionCellGrain, cellSingleLine: setCompositionCellSingleLine,
        cellPhoneHalf: setCompositionCellPhoneHalf,
        cellTile: (value, id, tile) => {
          const next = setCompositionCellTile(value, id, tile);
          const look = tile === 'profile' && cardLookFor(value, profile, documentId);
          return look ? setCompositionCellProfileLayout(next, id, look) : next;
        }, cellPicture: setCompositionCellPicture,
        cellProfileLayout: setCompositionCellProfileLayout, cellHref: setCompositionCellHref,
        cellScape: (value, id, scapeId) => {
          const scape = placeableScapes(api).find(item => item.id === scapeId);
          if (!scape) throw new Error('Choose one of your other scapes.');
          if (scape.reason) throw new Error(scape.reason);
          return setCompositionCellScape(value, id, { profileAddress: profile, compositionId: scapeId });
        },
        cellScapeView: setCompositionCellScapeView, cellScapeColor: setCompositionCellScapeColor, cellScapeWork: setCompositionCellScapeWork,
        cellDetails: setCompositionCellDetails, cellStrips: setCompositionCellStrips, cellCaption: setCellCaption,
        anchorMembers: setCompositionCellMemberAnchor, moveMembers: (value, ids, target, ...rest) => {
          assertCellTakesWorks(value, target);
          const next = moveCompositionMembers(value, ids, target, ...rest);
          const added = ids.filter(id => !value.cells.find(cell => cell.id === target)?.members.includes(id));
          return !added.length || !target ? next : { ...next, cells: next.cells.map(cell => cell.id === target
            ? assignSlide(cell, added, slideIndex(cell, slidePositions)) : cell) };
        }, cellSize: setCompositionCellSize, merge: mergeCompositionCells };
      const labels = { duplicateSlide: 'Duplicate slide', slides: 'Edit cell slides', removeSlide: 'Remove slide', drawCell: 'Draw Grid cell', fitFormat: 'Give the Grid a fixed format', fitCanvas: 'Fit canvas to works', resizeFrame: 'Resize canvas', resizeCell: 'Resize Grid cell',
        swapCells: 'Swap Grid cells', equalCells: 'Make cells the same size', splitCell: 'Split Grid cell',
        addStrip: 'Add Grid column or row', moveCells: 'Move Grid cells',
        settings: 'Change Grid settings', cellRadius: 'Change cell radius', cellClip: 'Change cell clipping', cellGrain: 'Change cell grain coverage', anchorMembers: 'Position cell contents', alignTexts: 'Align text',
        cellSize: 'Resize Grid cell', fitText: 'Fit box to text', moveMembers: 'Move Grid layers', merge: 'Merge Grid cells', cellSingleLine: 'Change single-line text',
        cellPhoneHalf: 'Change width on phone',
        cellTile: 'Profile tile', cellPicture: 'Profile picture', cellProfileLayout: 'Profile tile', cellHref: 'Link tile', cellCaption: 'Slide caption', cellDetails: 'Work details', cellStrips: 'Work strips',
        cellScape: 'Place scape', cellScapeView: 'Frame tile', cellScapeColor: 'Change tile color', cellScapeWork: 'Change what the tile shows' };
      if (!operations[action]) throw new Error('Choose an available grid action.');
      return mutate(value => operations[action](value, ...args), labels[action], presentation,
        { resizeContents: action !== 'merge', preserveMemberAnchors: ['anchorMembers', 'alignTexts', 'duplicateSlide'].includes(action), moveContents: action !== 'merge' });
    },
    // The maker's own details (identityEdits.js), as one step of this scape's history.
    editIdentity(change) {
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      return mutate(value => ({ ...value, identityPresentation: change(value.identityPresentation) }), 'Edit card');
    },
    // Makes a cell of the Profile page a door to a scape, on which the profile
    // card then has a place. `addColumn`: the maker agreed to a new column there.
    placeDoor(cellId, scapeId, expectedGeneration, presentation, { addColumn = false } = {}) {
      if (!current()) throw new Error('This scape is no longer active.');
      if (expectedGeneration !== underlying.getGeneration()) throw new Error('The scape changed. Try the change again.');
      if (textRecoveries(api, profile).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      const scape = placeableScapes(api).find(item => item.id === scapeId);
      if (!scape || scape.reason) throw new Error(scape?.reason || 'Choose one of your other scapes.');
      const source = { profileAddress: profile, compositionId: scapeId };
      setCompositionCellScape(underlying.getSnapshot(), cellId, source);
      const target = api.readComposition(scapeId), needs = doorNeeds(target);
      if (needs.reason) throw new Error(needs.reason);
      if (needs.card === 'column' && !addColumn) throw new Error(`“${scape.name}” has no empty cell for your profile card.`);
      const { id: work } = leadingWork(asVisitorsSeeIt(target).draft);
      bringScapeHere(cellId, scapeId);
      if (needs.card !== 'there') {
        if (!rootStore.updateSpaceContent(scapeId, draft => withProfileCard(draft, needs), 'Give the profile card a place'))
          throw new Error('Your profile card could not be saved on that scape. Your saved work is unchanged.');
        scapeEdits += 1;
      }
      return mutate(value => setCompositionCellScapeWork(setCompositionCellScape(value, cellId, source), cellId, work),
        'Make it a folder', presentation, { resizeContents: true, moveContents: true });
    },
    turnShapeIntoCell(id, presentation) {
      mutate(value => {
        const shape = value.shapes.find(item => item.id === id);
        if (!shape || shape.kind || !compositionModuleWindow(value, id)) throw new Error('Select an available rectangle.');
        if (value.cells.some(cell => cell.id === id)) return value;
        if (value.cells.some(cell => cell.members.includes(id))) throw new Error('Remove this shape from its cell before turning it into a cell.');
        if (value.cells.length >= COMPOSITION_CELL_LIMIT) throw new Error(`A scape supports up to ${COMPOSITION_CELL_LIMIT} new cells.`);
        const height = Math.round(Math.max(80, Math.min(1200, compositionModuleWindow(value, id).height)));
        const cell = { id, members: [], mobile: { columns: 2, height } };
        return startGrid(value, { ...value, cells: [...value.cells, cell] });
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
