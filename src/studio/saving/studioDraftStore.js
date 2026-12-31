// @ts-check
import { authoredStorage, confirmWorkspaceSaved, hydrateWorkspace, workspaceSession } from './workspace/profileWorkspace.js';
import { reconcileRemovedSpaceMembers } from './domain/canvasGroups.js';
import { assertLockedCellMembersUnchanged } from '../composition/compositionEditGuards.js';
import { compositionModuleWindow, reconcileCompositionCells } from '../composition/compositionEditorDocument.js';
import { changesLockedArtwork, reconcileArtworkLayers } from './domain/artworkLayers.js';
import { captureProfileDraftWriteAccess } from './profileEditorLease.js';
import { createStudioDraft, currentStudioDraft } from './domain/studioComposition.js';
import { createBlankCompositionDraft } from './domain/studioDraft.js';
import { validCameraPoints } from './domain/cameraPoints.js';
import { withAbout, withAvatar, withBrand, withTags } from '../../profile/identity/domain/identityEdits.js';
import { loadSpaceLayout } from '../editor/spaceLayoutStorage.js';
import { canvasLayoutKey } from './canvasLayoutKey.js';
import { readCompositionRecord, STUDIO_RECORD_STATUS, validateStoredDraft } from './readCompositionRecord.js';
import { normalizeProfileAddress } from '../../library/config.js';
import { draftChanges, applyDraftChanges, draftChangeLabel } from './draftHistory.js';
import { bindTextWindowRecovery, textRecoveries, TEXT_RECOVERY_MESSAGE } from '../text/textEditRecovery.js';
import { placedScapes } from '../../publication/domain/compositionLinks.js';
import {
  FIRST_COMPOSITION_ID, LANDING_ID, COMPOSITION_COLLECTION_LIMIT, isCompositionCollection, createEmptyCompositionCollection, createCompositionCollection, assertValidCompositionCollection,
  projectCompositionDraft, replaceCompositionDraft, appendComposition, adoptSharedProfile, removeCompositions, assertCompositionName, assertCompositionIntroduction, assertThumbnailCrop,
} from './domain/compositionCollection.js';

/** @typedef {import('../../types/studio.js').WorkflowDraft} WorkflowDraft */
/** @typedef {import('../../types/studio.js').CompositionCollection} CompositionCollection */
/** @typedef {import('../../types/studio.js').CompositionScope} CompositionScope */
/** @typedef {import('../../types/studio.js').RecordState} RecordState */
/** @typedef {{path: (string | number)[], before: unknown, after: unknown}} HistoryChange */
/** `elsewhere`: what the same step changed on another scape. `created`: the scape it made, as it was then.
 * `renamed`: the scape it gave another name.
 * @typedef {{changes: HistoryChange[], label: string, elsewhere?: {id: string, changes: HistoryChange[]},
 * created?: CompositionCollection['compositions'][number], renamed?: {id: string, before: string, after: string}}} HistoryEntry */
/** @typedef {{undo: HistoryEntry[], redo: HistoryEntry[], acceptedRaw?: string | null}} History */
/** @typedef {import('./readCompositionRecord.js').LoadedDraft} LoadedDraft */
/** @typedef {{id: string, name: string, draft: import('../../types/studio.js').WorkflowDraft, introduction: string,
 * thumbnailCrop: import('../../types/studio.js').ThumbnailCrop | null}} RecoveredScape */
/** @typedef {Pick<WorkflowDraft, 'identityPresentation' | 'companions'>} SharedProfile */
/** @typedef {{activation: number, snapshot: WorkflowDraft | null, generation: number, profile: string, id: import('../../types/studio.js').CompositionId, api?: CompositionScope}} ScopedSession */

export const STUDIO_DRAFT_STORAGE_VERSION = 2;
export const STUDIO_DRAFT_KEY_PREFIX =
  `inscape.compositions.v${STUDIO_DRAFT_STORAGE_VERSION}:`;
export { STUDIO_RECORD_STATUS } from './readCompositionRecord.js';

/** @param {string} code @param {string} message */
function storeError(code, message) {
  return Object.assign(new Error(message), { code });
}

/** @param {unknown} profileAddress */
function requireProfileAddress(profileAddress) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!profile) throw new TypeError('A valid profile address is required');
  return profile;
}

/** @param {unknown} profileAddress */
export function studioDraftKey(profileAddress) {
  return `${STUDIO_DRAFT_KEY_PREFIX}${requireProfileAddress(profileAddress)}`;
}

/** @template T @param {T} value @param {WeakSet<object>} [seen] @returns {T} */
function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value) || seen.has(value)) return value;
  seen.add(value);
  Reflect.ownKeys(value).forEach((key) => deepFreeze(/** @type {Record<PropertyKey, unknown>} */ (value)[key], seen));
  return Object.freeze(value);
}

/** @template T @param {T} value @returns {T} */
function detached(value) {
  return structuredClone(value);
}

/** @template T @param {T} value @returns {T} */
function immutableDetached(value) {
  return deepFreeze(detached(value));
}

// Compare only detached, validated candidates with the accepted immutable draft.
// Reuse unchanged branches without changing key order or the serialized record.
// This is structural sharing, not another document cache or storage authority.
/** @template T @param {unknown} previous @param {T} next @returns {T} */
function reuseUnchanged(previous, next) {
  if (Object.is(previous, next)) return /** @type {T} */ (previous);
  if (!previous || !next || typeof previous !== 'object' || typeof next !== 'object'
    || Array.isArray(previous) !== Array.isArray(next)) return next;
  if (Object.isFrozen(next)) next = /** @type {T} */ (Array.isArray(next) ? [...next] : { ...next });
  const previousKeys = Object.keys(previous), nextKeys = Object.keys(/** @type {object} */ (next));
  let unchanged = previousKeys.length === nextKeys.length
    && (!Array.isArray(next) || /** @type {unknown[]} */ (previous).length === next.length);
  for (let index = 0; index < nextKeys.length; index++) {
    const key = nextKeys[index];
    /** @type {Record<string, unknown>} */ (next)[key] = reuseUnchanged(/** @type {Record<string, unknown>} */ (previous)[key], /** @type {Record<string, unknown>} */ (next)[key]);
    if (previousKeys[index] !== key || !Object.is(/** @type {Record<string, unknown>} */ (previous)[key], /** @type {Record<string, unknown>} */ (next)[key])) unchanged = false;
  }
  return unchanged ? /** @type {T} */ (previous) : next;
}

// Studio opens a new store for the overview and for every visit to the editor.
// The undo steps go along as long as the saved record is the one they belong to.
/** @type {{raw?: string | null, histories: Map<string, History>}} */
let kept = { histories: new Map() };

const TYPING_PAUSE = 1000;
const TYPING_LONGEST = 10_000;

/**
 * @param {{profileAddress?: import('../../types/studio.js').ProfileAddress,
 * storage?: import('../../types/studio.js').DraftStorage, requireEditor?: boolean, startEmpty?: boolean}} [options]
 */
export function createStudioDraftStore({
  profileAddress,
  storage,
  requireEditor = false,
  startEmpty = false,
} = {}) {
  const leaseStorage = storage;
  storage = authoredStorage(storage);
  let activeProfileAddress = requireProfileAddress(profileAddress);
  let writeAccess = requireEditor ? captureProfileDraftWriteAccess(activeProfileAddress, leaseStorage) : () => true;
  let generation = 0;
  /** @type {WorkflowDraft | null} */ let currentDraft = null;
  /** @type {WorkflowDraft | CompositionCollection | null} */ let currentRecord = null;
  let activation = 0;
  /** @type {ScopedSession | null} */ let scopedSession = null;
  /** @type {Map<object, {activation: number, check: import('../../types/studio.js').TransitionGuard}>} */ const transitionGuards = new Map();
  /** @type {RecordState | null} */ let recordState = null;
  /** @type {string | null | undefined} */ let acceptedRaw;
  /** @type {string | null} */ let lastCommitFailure = null;
  /** @type {Set<() => void>} */ const listeners = new Set();
  /** @type {Map<string, History>} */ let histories = new Map();
  // Derived size of each session-only history entry. Invalidate only when a
  // grouped gesture replaces its changes; discarded entries are weakly held.
  /** @type {WeakMap<HistoryEntry, number>} */ const historySizes = new WeakMap();
  /** @param {HistoryEntry[]} entries */
  const historySize = entries => 2 + Math.max(0, entries.length - 1) + entries.reduce((size, entry) => {
    if (!historySizes.has(entry)) historySizes.set(entry, JSON.stringify(entry).length);
    return size + /** @type {number} */ (historySizes.get(entry));
  }, 0);
  /** @type {{before: WorkflowDraft, entry: HistoryEntry | null} | null} */ let historyGroup = null;
  // Typing saves every letter. Letters in a row are one step until the maker
  // pauses, or has typed so long that Undo would take back a whole paragraph.
  /** @typedef {{before: WorkflowDraft, entry: HistoryEntry | null, id: string, after: WorkflowDraft, started: number, last: number}} TypingGroup */
  /** @type {TypingGroup | null} */ let typingGroup = null;
  /** @param {string} id @param {WorkflowDraft} before @returns {TypingGroup} */
  const groupTyping = (id, before) => {
    const now = Date.now(), group = typingGroup;
    // Any other change in between, Undo included, leaves another draft here.
    const goesOn = group?.id === id && group.after === currentDraft && (!group.entry || history().undo.at(-1) === group.entry)
      && now - group.last < TYPING_PAUSE && now - group.started < TYPING_LONGEST;
    return goesOn ? { ...group, last: now } : { id, before, entry: null, after: before, started: now, last: now };
  };
  const compositionId = () => isCompositionCollection(currentRecord) ? /** @type {CompositionCollection} */ (currentRecord).activeId : FIRST_COMPOSITION_ID;
  const historyKey = (id = compositionId()) => `${activeProfileAddress}/${id}`;
  const clearProfileHistory = () => {
    for (const key of histories.keys()) if (key.startsWith(`${activeProfileAddress}/`)) histories.delete(key);
  };
  const history = (id = compositionId()) => {
    const key = historyKey(id);
    if (!histories.has(key)) histories.set(key, { undo: [], redo: [] });
    return /** @type {History} */ (histories.get(key));
  };
  /** @param {History} h */
  const trimHistory = h => {
    while (h.undo.length > 50 || h.undo.length > 1 && historySize(h.undo) > 4_000_000) h.undo.shift();
  };

  /** @param {string} profile @returns {WorkflowDraft} */
  const createEmpty = profile => deepFreeze(createStudioDraft(profile));

  /** @param {string} profile @returns {LoadedDraft} */
  const load = (profile) => {
    if (!storage?.getItem) return {
      draft: null,
      state: Object.freeze({ status: STUDIO_RECORD_STATUS.UNAVAILABLE, reason: 'storage_unavailable' }),
    };
    let raw;
    try { raw = storage.getItem(studioDraftKey(profile)); }
    catch {
      return {
        draft: null,
        state: Object.freeze({ status: STUDIO_RECORD_STATUS.UNAVAILABLE, reason: 'storage_read_failed' }),
      };
    }
    if (raw === null) return {
      raw,
      ...(startEmpty ? { record: deepFreeze(createEmptyCompositionCollection(createBlankCompositionDraft(profile))), draft: null } : { draft: createEmpty(profile) }),
      state: Object.freeze({ status: STUDIO_RECORD_STATUS.ABSENT }),
    };
    const loaded = readCompositionRecord(raw, profile, (draft, id) => {
      const cached = loadSpaceLayout(profile, draft, storage, id);
      if (cached?.blocked) throw Object.assign(new Error(cached.error), { code: 'STUDIO_LAYOUT_UNAVAILABLE' });
      return cached?.layout;
    });
    deepFreeze(loaded.record);
    deepFreeze(loaded.draft);
    return loaded;
  };

  /** @param {LoadedDraft} loaded */
  const acceptLoaded = (loaded) => {
    acceptedRaw = loaded.raw;
    currentDraft = loaded.draft;
    currentRecord = loaded.record || loaded.draft;
    recordState = loaded.state;
  };
  const notify = () => {
    if (scopedSession?.activation === activation) scopedSession.snapshot = currentDraft;
    listeners.forEach(listener => listener());
  };

  let hydrationRequest = 0;
  function hydrateCurrentProfile() {
    const profile = activeProfileAddress, request = ++hydrationRequest;
    if (storage === leaseStorage || workspaceSession(profile)?.rows) return;
    void hydrateWorkspace(profile).then(() => {
      if (request !== hydrationRequest || profile !== activeProfileAddress || !workspaceSession(profile)?.rows) return;
      acceptLoaded(load(profile));
      activation++; generation++; notify();
    });
  }
  acceptLoaded(load(activeProfileAddress));
  hydrateCurrentProfile();
  // Only the workspace of the browser itself: every other storage stands alone.
  const keepsHistory = storage !== leaseStorage;
  if (keepsHistory && acceptedRaw && kept.raw === acceptedRaw) histories = kept.histories;
  const keepHistory = () => { if (keepsHistory) kept = { raw: acceptedRaw, histories }; };

  // Reject stale commands locally. The database rechecks the bytes inside the write transaction.
  const storageStillCurrent = () => {
    try { return Boolean(storage?.getItem) && /** @type {import('../../types/studio.js').DraftStorage} */ (storage).getItem(studioDraftKey(activeProfileAddress)) === acceptedRaw; }
    catch { return false; }
  };

  const api = {
    whenCommitted() { return storage === leaseStorage ? true : confirmWorkspaceSaved(activeProfileAddress); },
    hasWriteAccess() { return writeAccess(); },
    beginHistoryGroup() { if (!historyGroup && currentDraft) historyGroup = { before: currentDraft, entry: null }; },
    endHistoryGroup() { historyGroup = null; },
    getHistory() { const h = history(); return { undo: h.undo.at(-1)?.label || null, redo: h.redo.at(-1)?.label || null }; },
    undo() { return travel('undo'); },
    redo() { return travel('redo'); },
    /** @param {() => void} listener */
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    // Rendering can share the already frozen, accepted document. This is the
    // store's authoritative value, replaced on acceptance/profile/reload; it
    // is never a writable operation candidate or a second cached document.
    getSnapshot() {
      if (!currentDraft) {
        if (compositionId() === null) throw storeError('STUDIO_NO_COMPOSITION', 'There are no local scapes.');
        const unavailable = /** @type {RecordState} */ (recordState).status === STUDIO_RECORD_STATUS.UNAVAILABLE;
        throw storeError(
          unavailable ? 'STUDIO_STORAGE_UNAVAILABLE' : 'STUDIO_DRAFT_CORRUPT',
          unavailable ? 'Canonical System Workflow storage is unavailable' : 'Canonical System Workflow storage is corrupt',
        );
      }
      return currentDraft;
    },
    getDraft() {
      return detached(api.getSnapshot());
    },

    getGeneration() {
      return generation;
    },

    getProfileAddress() {
      return activeProfileAddress;
    },
    getCompositionId: compositionId,
    getActivation: () => activation,
    isCollection: () => isCompositionCollection(currentRecord),
    /** @returns {{id: import('../../types/studio.js').CompositionId, name: string}[]} */
    listCompositions: () => isCompositionCollection(currentRecord)
      ? /** @type {CompositionCollection} */ (currentRecord).compositions.map(({ id, name }) => ({ id, name }))
      : [{ id: FIRST_COMPOSITION_ID, name: 'Scape 1' }],
    // The overview reads one selected composition without activating an editor.
    // Returned content shares only the store's immutable, validated records.
    /** @param {import('../../types/studio.js').CompositionId} id */
    readComposition(id) {
      if (!isCompositionCollection(currentRecord)) return id === FIRST_COMPOSITION_ID
        ? Object.freeze({ id, name: 'Scape 1', introduction: '', thumbnailCrop: null, draft: api.getSnapshot() }) : null;
      const collection = /** @type {CompositionCollection} */ (currentRecord);
      const item = collection.compositions.find(item => item.id === id);
      return item ? Object.freeze({ id, name: item.name, introduction: item.introduction || '', thumbnailCrop: item.thumbnailCrop || null,
        draft: deepFreeze(projectCompositionDraft(collection, id)) }) : null;
    },
    /** @param {import('../../types/studio.js').CompositionId} id @param {{name: string, introduction: string, thumbnailCrop?: import('../../types/studio.js').ThumbnailCrop | null}} details */
    updateSpaceDetails(id, { name, introduction, thumbnailCrop }) {
      assertCompositionName(name); assertCompositionIntroduction(introduction);
      if (thumbnailCrop !== undefined) assertThumbnailCrop(thumbnailCrop);
      const collection = withCurrentLayout();
      if (!collection.compositions.some(item => item.id === id)) return false;
      return persistCollection({ ...collection, compositions: collection.compositions.map(item => item.id === id
        ? { ...item, name, introduction, ...(thumbnailCrop === undefined ? {} : { thumbnailCrop }) } : item) }, { checkEdits: true });
    },
    // Camera points are set while looking at the scape as visitors see it, from
    // the Scapes page, without opening the editor.
    updateSpaceCameraPoints(id, cameraPoints) {
      const collection = withCurrentLayout();
      if (!collection.compositions.some(item => item.id === id)) return false;
      const draft = projectCompositionDraft(collection, id);
      if (!validCameraPoints(cameraPoints, draft)) throw new Error('Check the camera point names and positions.');
      return persistCollection(replaceCompositionDraft(collection, id, { ...draft, cameraPoints }), { checkEdits: true });
    },
    // Changes a scape other than the open one, as its own editor would. Undo
    // on that scape takes it back.
    /** @param {import('../../types/studio.js').CompositionId} id @param {(draft: WorkflowDraft) => WorkflowDraft} change @param {string} label */
    updateSpaceContent(id, change, label) {
      const collection = withCurrentLayout();
      if (!collection.compositions.some(item => item.id === id)) return false;
      const changed = changedScape(collection, id, change);
      if (!persistCollection(changed.collection, { checkEdits: true })) return false;
      changed.remember(label);
      return true;
    },
    // Changes another scape from the open one, which can change along in the same
    // save. It is a step of the open scape: Undo there takes both back.
    /** @param {import('../../types/studio.js').CompositionId} id @param {(draft: WorkflowDraft) => WorkflowDraft} change
     * @param {string} label @param {(draft: WorkflowDraft) => WorkflowDraft} [changeOpen] */
    updateSpaceFromOpen(id, change, label, changeOpen = draft => draft) {
      const other = changedScape(withCurrentLayout(), id, change);
      const open = changedScape(other.collection, compositionId(), changeOpen);
      if (!persistCollection(open.collection, { checkEdits: true })) return false;
      open.remember(label, { elsewhere: { id, changes: other.changes() } });
      return true;
    },
    // Gives another scape a new name, as a step of the open one.
    /** @param {import('../../types/studio.js').CompositionId} id @param {string} name @param {string} label */
    renameSpaceFromOpen(id, name, label) {
      assertCompositionName(name);
      const collection = withCurrentLayout(), before = storedScape(id).name;
      const open = changedScape(renamedIn(collection, id, name), compositionId(), draft => draft);
      if (!persistCollection(open.collection, { checkEdits: true })) return false;
      open.remember(label, { renamed: { id, before, after: name } });
      return true;
    },
    // The maker's profile details belong to the profile, shared by every scape
    // (identityEdits.js). The editor changes them as part of its scape.
    updateIdentity(change) {
      const collection = withCurrentLayout();
      const id = collection.activeId || collection.compositions[0]?.id;
      if (!id) return false;
      const draft = projectCompositionDraft(collection, id);
      return persistCollection(replaceCompositionDraft(collection, id,
        { ...draft, identityPresentation: change(draft.identityPresentation) }), { checkEdits: true });
    },
    updateProfileBrand: input => api.updateIdentity(identity => withBrand(identity, input)),
    updateProfileWords: ({ about, tags }) => api.updateIdentity(identity => withTags(withAbout(identity, about), tags)),
    updateProfileAvatar: choice => api.updateIdentity(identity => withAvatar(identity, choice)),
    /** @param {import('../../types/studio.js').CompositionId[]} ids */
    reorderSpaces(ids) {
      const collection = withCurrentLayout();
      if (ids.length !== collection.compositions.length || new Set(ids).size !== ids.length
        || ids.some(id => !collection.compositions.some(item => item.id === id))) return false;
      return persistCollection({ ...collection, compositions: ids.map(id => collection.compositions.find(item => item.id === id)) }, { checkEdits: true });
    },
    // Export the whole local collection; the supplied active view captures live
    // geometry without treating panel/camera state as another authored document.
    getBackupSnapshot(draft = currentDraft) {
      if (compositionId() === null) return detached(currentRecord);
      return isCompositionCollection(currentRecord)
        ? assertValidCompositionCollection(replaceCompositionDraft(currentRecord, compositionId(), draft))
        : detached(draft);
    },
    /** @param {string} name @param {{canvas?: import('../../types/studio.js').CanvasLayout, start?: string, published?: SharedProfile, size?: { width: number, height: number }, generateId?: () => string}} [options] */
    createComposition(name, { canvas: canvas, start, published, size, generateId = () => globalThis.crypto.randomUUID() } = {}) {
      assertCompositionName(name);
      const collection = withPublishedProfile(withCurrentLayout(canvas), published);
      const fresh = createStudioDraft(activeProfileAddress, start, size);
      /** @type {import('../../types/studio.js').CompositionId} */
      const id = `composition:${generateId()}`;
      return persistCollection(appendComposition(collection, id, name, fresh), { changeContext: true }) ? id : false;
    },
    // Makes a scape while the open one stays open, and puts it there in the same
    // save. Undo takes it off again, and the new scape with it as long as nothing
    // was changed on it.
    /** @param {string} name @param {{fill: (draft: WorkflowDraft) => WorkflowDraft, place: (draft: WorkflowDraft, id: import('../../types/studio.js').CompositionId) => WorkflowDraft, label: string}} options */
    createPlacedScape(name, { fill, place, label }) {
      assertCompositionName(name);
      const collection = withCurrentLayout(), open = compositionId();
      /** @type {import('../../types/studio.js').CompositionId} */
      const id = `composition:${globalThis.crypto.randomUUID()}`;
      const added = appendComposition(collection, id, name, fill(createStudioDraft(activeProfileAddress)));
      const placed = changedScape({ ...added, activeId: open }, open, draft => place(draft, id));
      if (!persistCollection(placed.collection, { checkEdits: true })) return false;
      placed.remember(label, { created: storedScape(id) });
      return id;
    },
    // The Profile page starts as a bento whose largest cell shows the profile text.
    /** @param {{canvas?: import('../../types/studio.js').CanvasLayout, published?: SharedProfile}} [options] */
    createLanding({ canvas, published } = {}) {
      const collection = withPublishedProfile(withCurrentLayout(canvas), published);
      if (collection.compositions.some(item => item.id === LANDING_ID)) return LANDING_ID;
      const fresh = createStudioDraft(activeProfileAddress, 'grid');
      const area = cell => { const frame = compositionModuleWindow(fresh, cell.id); return frame.width * frame.height; };
      const largest = fresh.cells.reduce((best, cell) => area(cell) > area(best) ? cell : best);
      fresh.cells = fresh.cells.map(cell => cell === largest ? { ...cell, tile: 'profile' } : cell);
      return persistCollection(appendComposition(collection, LANDING_ID, 'Profile page', fresh), { changeContext: true })
        ? LANDING_ID : false;
    },
    /** @param {import('../../types/studio.js').CompositionId} id @param {{canvas?: import('../../types/studio.js').CanvasLayout,
     * recovered?: RecoveredScape[]}} [options] */
    switchComposition(id, { canvas: canvas, recovered = [] } = {}) {
      if (!id) return false;
      if (id === compositionId()) return true;
      let collection = withCurrentLayout(canvas);
      collection = withPublishedProfile(collection, recovered[0]?.draft);
      if (recovered.some(item => item.draft.profileAddress !== activeProfileAddress)) return reject('invalid');
      collection = withRecovered(collection, recovered);
      if (!collection.compositions.some(item => item.id === id)) return false;
      return persistCollection({ ...collection, activeId: id }, { changeContext: true });
    },
    // Adds published scapes beside the open one, which stays open.
    /** @param {RecoveredScape[]} recovered */
    addRecoveredScapes(recovered) {
      if (recovered.some(item => item.draft.profileAddress !== activeProfileAddress)) return reject('invalid');
      const collection = withCurrentLayout();
      return persistCollection({ ...withRecovered(collection, recovered), activeId: collection.activeId });
    },
    // Saves a change to several scapes at once. Those in `replacedIds` hold
    // another version afterwards, so their undo steps no longer fit.
    /** @param {(collection: CompositionCollection) => CompositionCollection} change
     * @param {{replacedIds: string[], changeContext: boolean}} options */
    changeScapes(change, { replacedIds, changeContext }) {
      if (!persistCollection(change(withCurrentLayout()), { changeContext, checkEdits: true })) return false;
      replacedIds.forEach(forgetScapeSession);
      return true;
    },
    /** @param {import('../../types/studio.js').CompositionId} id */
    deleteComposition(id, { fromManager = false } = {}) {
      if (!fromManager && id !== compositionId()) throw new Error('Reopen the canvas you want to delete.');
      return api.deleteCompositions([id]) ? compositionId() : false;
    },
    /** @param {import('../../types/studio.js').CompositionId[]} ids @param {{expectedGeneration?: number}} [options] */
    deleteCompositions(ids, { expectedGeneration = generation } = {}) {
      if (expectedGeneration !== generation) return reject('stale');
      const next = removeCompositions(withCurrentLayout(), ids);
      const activeId = compositionId();
      if (!persistCollection(next, { changeContext: activeId !== null && ids.includes(activeId), checkEdits: true })) return false;
      ids.forEach(forgetScapeSession);
      return true;
    },
    /** @param {string} name @param {{canvas?: import('../../types/studio.js').CanvasLayout}} [options] */
    renameComposition(name, { canvas: canvas } = {}) {
      assertCompositionName(name);
      const collection = withCurrentLayout(canvas);
      return persistCollection({ ...collection, compositions: collection.compositions.map(item =>
        item.id === collection.activeId ? { ...item, name } : item) }, { checkEdits: Boolean(canvas) });
    },
    // Browsing within the mounted workspace keeps its editor handle. A real
    // departure still revokes it; both paths enforce the same transition guards.
    /** @param {undefined} _value @param {{canvas?: import('../../types/studio.js').CanvasLayout, retainEditor?: boolean}} [options] */
    leaveSpace(_value, { canvas: canvas, retainEditor = false } = {}) {
      return persistCollection(withCurrentLayout(canvas), { changeContext: !retainEditor, checkEdits: true });
    },
    /** @param {import('../../types/studio.js').TransitionGuard} check */
    guardSpaceTransition(check) {
      const token = {};
      transitionGuards.set(token, { activation, check });
      return () => transitionGuards.delete(token);
    },
    // An activation owns its store handle. A delayed operation keeps its old
    // readable snapshot, but can never write after A → B → A.
    /** @returns {import('../../types/studio.js').CompositionScope} */
    getCompositionScope() {
      if (scopedSession?.activation === activation) return /** @type {CompositionScope} */ (scopedSession.api);
      const id = compositionId();
      if (id === null) throw storeError('STUDIO_NO_COMPOSITION', 'There are no local scapes.');
      /** @type {ScopedSession} */ const session = { activation, snapshot: currentDraft, generation, profile: activeProfileAddress, id };
      const current = () => session.activation === activation;
      const writable = () => current() && api.hasWriteAccess();
      /**
       * @template {unknown[]} Args
       * @template Result
       * @param {(...args: Args) => Result} method
       * @returns {(...args: Args) => Result | false}
       */
      const write = method => (...args) => writable() ? method(...args) : false;
      // Only the root owns profile/reload/reset and acquiring another scope.
      // New root methods never become capabilities of an existing editor.
      session.api = Object.freeze(/** @satisfies {import('../../types/studio.js').CompositionScope} */ ({
        hasWriteAccess: writable,
        beginHistoryGroup: write(api.beginHistoryGroup),
        endHistoryGroup: write(api.endHistoryGroup),
        undo: write(api.undo),
        redo: write(api.redo),
        commitCompletedOperation: write(api.commitCompletedOperation),
        retryCompletedOperation: write(api.retryCompletedOperation),
        restoreBackup: write(api.restoreBackup),
        createComposition: write(api.createComposition),
        deleteComposition: write(api.deleteComposition),
        switchComposition: write(api.switchComposition),
        renameComposition: write(api.renameComposition),
        leaveSpace: write(api.leaveSpace),
        getHistory: api.getHistory,
        getRecordState: api.getRecordState,
        getLastCommitFailure: api.getLastCommitFailure,
        isCollection: api.isCollection,
        listCompositions: api.listCompositions,
        getBackupSnapshot: api.getBackupSnapshot,
        whenCommitted: () => storage === leaseStorage || confirmWorkspaceSaved(session.profile),
        getProfileAddress: () => session.profile,
        getCompositionId: () => session.id,
        getSnapshot: () => current() ? api.getSnapshot() : session.snapshot,
        getDraft: () => detached(current() ? api.getSnapshot() : session.snapshot),
        getGeneration: () => current() ? generation : session.generation,
        subscribe: listener => api.subscribe(() => { if (current()) listener(); }),
        guardSpaceTransition: check => writable() ? api.guardSpaceTransition(check) : () => {},
        isCurrent: current,
        release() {
          if (!current()) return;
          historyGroup = null; activation++; transitionGuards.clear(); notify();
        },
      }));
      scopedSession = session;
      bindTextWindowRecovery(session.api);
      return session.api;
    },

    getRecordState() {
      return immutableDetached(/** @type {RecordState} */ (recordState));
    },

    reload() {
      historyGroup = null;
      clearProfileHistory();
      acceptLoaded(load(activeProfileAddress));
      hydrateCurrentProfile();
      activation++;
      generation += 1;
      notify();
      return /** @type {RecordState} */ (recordState).status !== STUDIO_RECORD_STATUS.UNAVAILABLE;
    },

    // The saved drafts as they are, for a file: also when this version cannot read them.
    readSavedDrafts: () => storage?.getItem(studioDraftKey(activeProfileAddress)) ?? null,

    /** @param {{expectedFingerprint?: string, profileAddress?: string}} [options] */
    resetCorruptDraft({ expectedFingerprint, profileAddress: confirmedProfileAddress } = {}) {
      if (!writeAccess() || /** @type {RecordState} */ (recordState).status !== STUDIO_RECORD_STATUS.CORRUPT
        || confirmedProfileAddress !== activeProfileAddress
        || expectedFingerprint !== /** @type {RecordState} */ (recordState).fingerprint
        || !storage?.removeItem || !storageStillCurrent()) return false;
      try { storage.removeItem(studioDraftKey(activeProfileAddress)); }
      catch { return false; }
      clearProfileHistory();
      currentDraft = createEmpty(activeProfileAddress);
      currentRecord = currentDraft;
      acceptedRaw = null;
      recordState = Object.freeze({ status: STUDIO_RECORD_STATUS.ABSENT });
      generation += 1;
      activation++;
      notify();
      return true;
    },

    /** @param {string} nextProfileAddress */
    setProfileAddress(nextProfileAddress) {
      const next = normalizeProfileAddress(nextProfileAddress);
      if (!next) return false;
      if (next === activeProfileAddress) return true;
      historyGroup = null;
      const departingHistory = histories.get(historyKey());
      if (departingHistory) departingHistory.acceptedRaw = acceptedRaw;
      const loaded = load(next);
      // History paths belong to the exact accepted record. A different tab may
      // reorder Grids while this profile is inactive, so matching leaf values
      // alone cannot establish that an old index still identifies its owner.
      const returningKey = `${next}/${isCompositionCollection(loaded.record) ? /** @type {CompositionCollection} */ (loaded.record).activeId : FIRST_COMPOSITION_ID}`;
      const returningHistory = histories.get(returningKey);
      if (returningHistory && returningHistory.acceptedRaw !== loaded.raw) histories.delete(returningKey);
      activeProfileAddress = next;
      writeAccess = requireEditor ? captureProfileDraftWriteAccess(activeProfileAddress, leaseStorage) : () => true;
      acceptLoaded(loaded);
      hydrateCurrentProfile();
      activation++;
      generation += 1;
      notify();
      return true;
    },

    getLastCommitFailure() { return lastCommitFailure; },
    /** @param {unknown} candidate @param {import('../../types/studio.js').RestoreOptions} [options] */
    restoreBackup(candidate, { expectedGeneration, expectedFingerprint } = {}) {
      if (/** @type {RecordState} */ (recordState).status === STUDIO_RECORD_STATUS.UNAVAILABLE
        || (/** @type {RecordState} */ (recordState).status === STUDIO_RECORD_STATUS.CORRUPT && expectedFingerprint !== /** @type {RecordState} */ (recordState).fingerprint)) return false;
      if (isCompositionCollection(candidate)) {
        if (expectedGeneration !== generation) return false;
        return persistCollection(candidate, { changeContext: true, restore: true });
      }
      // A single-composition backup can populate an empty Studio without replacing another work.
      if (compositionId() === null) {
        if (expectedGeneration !== generation) return false;
        let next;
        try { next = createCompositionCollection(candidate); } catch { return reject('invalid'); }
        return persistCollection(next, { changeContext: true, restore: true });
      }
      if (isCompositionCollection(currentRecord)) return false;
      return commit(candidate, { expectedGeneration, recordHistory: false }, null, true);
    },
    /** @param {(draft: import('../../types/studio.js').WorkflowDraft) => import('../../types/studio.js').WorkflowDraft | null | false} createCandidate @param {import('../../types/studio.js').CommitOptions} [options] */
    retryCompletedOperation(createCandidate, options = {}) {
      const loaded = load(activeProfileAddress);
      if (!loaded.draft) {
        return reject(loaded.state.status === STUDIO_RECORD_STATUS.CORRUPT ? 'corrupt' : 'read_failed');
      }
      if (isCompositionCollection(loaded.record) !== isCompositionCollection(currentRecord)
        || isCompositionCollection(loaded.record) && /** @type {CompositionCollection} */ (loaded.record).activeId !== compositionId()) {
        return reject('changed');
      }
      const candidate = createCandidate(detached(loaded.draft));
      if (!candidate) return false;
      return commit(candidate, options, loaded);
    },
    /** @param {unknown} candidate @param {import('../../types/studio.js').CommitOptions} [options] */
    commitCompletedOperation(candidate, options = {}) { return commit(candidate, options); },
  };
  /** @param {import('../../types/studio.js').CanvasLayout} [canvas] @returns {CompositionCollection} */
  function withCurrentLayout(canvas) {
    if (compositionId() === null) return /** @type {CompositionCollection} */ (currentRecord);
    const draft = canvas ? { ...api.getDraft(), canvas: detached(canvas) } : api.getDraft();
    const validated = validateStoredDraft(draft, activeProfileAddress).value;
    if (!validated) throw new Error('The current canvas layout is not ready. Finish the edit and try again.');
    return isCompositionCollection(currentRecord)
      ? replaceCompositionDraft(currentRecord, compositionId(), validated) : /** @type {CompositionCollection} */ (createCompositionCollection(validated));
  }
  // Without saved Studio work this device has no profile details or Keeper of
  // its own: the publication supplies them.
  /** @param {CompositionCollection} collection @param {SharedProfile} [published] @returns {CompositionCollection} */
  function withPublishedProfile(collection, published) {
    return published && /** @type {RecordState} */ (recordState).status === STUDIO_RECORD_STATUS.ABSENT
      ? adoptSharedProfile(collection, published) : collection;
  }
  // The undo steps and cached layout of a scape that is gone or replaced.
  /** @param {string} id */
  function forgetScapeSession(id) {
    histories.delete(`${activeProfileAddress}/${id}`);
    // Layout is only a cache; the confirmed draft is authoritative.
    try { storage?.removeItem?.(canvasLayoutKey(activeProfileAddress, id)); } catch { /* A stale layout is never saved work. */ }
  }
  /** @param {CompositionCollection} collection @param {RecoveredScape[]} recovered @returns {CompositionCollection} */
  function withRecovered(collection, recovered) {
    return recovered.reduce((next, { id, name, draft, introduction, thumbnailCrop }) =>
      appendComposition(next, id, name, draft, { introduction, thumbnailCrop }), collection);
  }
  /** @param {string} reason */
  function reject(reason) {
    if (lastCommitFailure !== reason) {
      lastCommitFailure = reason;
      notify();
    }
    return false;
  }
    // The collection with one scape changed as its own editor would, and what
  // records that as an undo step of that scape once it is saved.
  /** @param {CompositionCollection} collection @param {import('../../types/studio.js').CompositionId} id @param {(draft: WorkflowDraft) => WorkflowDraft} change */
  function changedScape(collection, id, change) {
    const before = projectCompositionDraft(collection, id);
    const next = reconcileCompositionCells(before, reconcileArtworkLayers(before, change(before)), { resizeContents: true, moveContents: true });
    if (changesLockedArtwork(before, next)) throw new Error('A work on that scape is locked. Unlock it there first.');
    const changes = () => draftChanges(before, projectCompositionDraft(/** @type {CompositionCollection} */ (currentRecord), id));
    return { collection: replaceCompositionDraft(collection, id, next), changes,
      /** @param {string} label @param {Partial<HistoryEntry>} [along] */
      remember(label, along) {
        const h = history(id);
        h.redo = [];
        h.undo.push({ label, changes: changes(), ...along });
        trimHistory(h);
        notify();
      } };
  }
  /** @param {string} id */
  const storedScape = id => /** @type {CompositionCollection} */ (currentRecord).compositions.find(item => item.id === id);
  /** @param {CompositionCollection} collection @param {string} id @param {string} name @returns {CompositionCollection} */
  const renamedIn = (collection, id, name) => ({ ...collection, compositions: collection.compositions.map(item => item.id === id ? { ...item, name } : item) });
  // What a step did beside the open scape, taken back or done again. Null when
  // that other scape has changed since.
  /** @param {HistoryEntry} entry @param {'undo' | 'redo'} direction @returns {CompositionCollection | null} */
  function travelElsewhere({ elsewhere, created, renamed }, direction) {
    const collection = withCurrentLayout();
    if (renamed) return renamedIn(collection, renamed.id, direction === 'undo' ? renamed.before : renamed.after);
    if (elsewhere) {
      const draft = storedScape(elsewhere.id) && applyDraftChanges(projectCompositionDraft(collection, elsewhere.id), elsewhere.changes, direction);
      return draft ? replaceCompositionDraft(collection, elsewhere.id, draft) : null;
    }
    const made = /** @type {CompositionCollection['compositions'][number]} */ (created), now = storedScape(made.id);
    if (direction === 'undo') return now && JSON.stringify(now.content) === JSON.stringify(made.content)
      ? { ...collection, compositions: collection.compositions.filter(item => item.id !== made.id) } : collection;
    return now ? collection : { ...collection, compositions: [...collection.compositions, made] };
  }
  /** @param {unknown} candidate @param {{changeContext?: boolean, checkEdits?: boolean, restore?: boolean, acceptHistory?: (() => void) | null}} [options] */
  function persistCollection(candidate, { changeContext = false, checkEdits = changeContext, restore = false, acceptHistory = null } = {}) {
    if (!writeAccess()) return reject('editor_unavailable');
    if (checkEdits) {
      if (compositionId() !== null && textRecoveries(api.getCompositionScope(), activeProfileAddress).length) throw new Error(TEXT_RECOVERY_MESSAGE);
      for (const guard of transitionGuards.values()) if (guard.activation === activation) {
        const reason = guard.check();
        if (reason) throw new Error(reason);
      }
    }
    let next;
    try {
      next = assertValidCompositionCollection(candidate);
      if (next.profileAddress !== activeProfileAddress) return reject('invalid');
    } catch { return reject('invalid'); }
    if (!storage?.setItem) return reject('write_failed');
    try {
      if (storage.getItem(studioDraftKey(activeProfileAddress)) !== acceptedRaw) return reject('changed');
    } catch { return reject('read_failed'); }
    const raw = JSON.stringify(next);
    try { storage.setItem(studioDraftKey(activeProfileAddress), raw); }
    catch { return reject('write_failed'); }
    if (restore) clearProfileHistory();
    historyGroup = null;
    // Revoke the departing handle before publishing the arriving snapshot.
    if (changeContext) { activation++; transitionGuards.clear(); }
    currentRecord = deepFreeze(reuseUnchanged(currentRecord, next));
    currentDraft = next.activeId === null ? null : deepFreeze(reuseUnchanged(currentDraft, projectCompositionDraft(currentRecord)));
    acceptedRaw = raw;
    recordState = Object.freeze({ status: STUDIO_RECORD_STATUS.VALID });
    generation++;
    lastCommitFailure = null;
    keepHistory();
    acceptHistory?.();
    notify();
    return true;
  }
  /** @param {unknown} candidate @param {import('../../types/studio.js').CommitOptions} [options] @param {ReturnType<typeof load> | null} [recovered] @param {boolean} [restore] @param {(() => void) | null} [acceptHistory] */
  function commit(candidate, { expectedGeneration, historyLabel, typing, recordHistory = true, historyPresentation, cellReconciliation } = {}, recovered = null, restore = false, acceptHistory = null) {
      if (!writeAccess()) return reject('editor_unavailable');
      if (expectedGeneration !== generation || (!currentDraft && !restore)) return reject('stale');
      let validated;
      try {
        const before = historyPresentation ? { ...currentDraft, canvas: historyPresentation } : recovered?.draft || currentDraft;
        if (!restore && candidate && typeof candidate === 'object' && Object.hasOwn(candidate, 'composition')) return reject('invalid');
        const next = restore ? currentStudioDraft(candidate) : acceptHistory ? candidate : reconcileCompositionCells(before,
          reconcileArtworkLayers(before, reconcileRemovedSpaceMembers(before, candidate)), cellReconciliation);
        validated = validateStoredDraft(next, activeProfileAddress).value;
      } catch { return reject('invalid'); }
      if (!validated) return reject('invalid');
      if (!restore && !acceptHistory) {
        if (changesLockedArtwork(currentDraft, validated)) return reject('locked');
        try { assertLockedCellMembersUnchanged(currentDraft, validated, cellReconciliation); } catch { return reject('locked'); }
      }
      const draft = reuseUnchanged(currentDraft, validated);
      if (!storage?.setItem) return reject('write_failed');
      try {
        if (storage.getItem(studioDraftKey(activeProfileAddress)) !== (recovered ? recovered.raw : acceptedRaw)) return reject('changed');
      } catch { return reject('read_failed'); }
      const baseRecord = recovered?.record || currentRecord;
      let nextRecord = draft;
      if (isCompositionCollection(baseRecord)) {
        try {
          nextRecord = replaceCompositionDraft(baseRecord, compositionId(), draft);
          nextRecord.shared = reuseUnchanged(/** @type {CompositionCollection} */ (baseRecord).shared, nextRecord.shared);
          // The base is already validated and frozen (including on recovery).
          // Only this validated draft can replace its active content. Unchanged
          // compositions need no new validation or copies. A shared change can
          // affect every projection, including its byte limit, so validate all.
          if (nextRecord.shared !== /** @type {CompositionCollection} */ (baseRecord).shared)
            nextRecord = assertValidCompositionCollection(nextRecord);
        }
        catch { return reject('invalid'); }
      }
      const raw = JSON.stringify(nextRecord);
      // UTF-8 uses at most three bytes per UTF-16 code unit. Avoid allocating a
      // full encoded collection when that upper bound already fits the limit.
      if (isCompositionCollection(nextRecord) && raw.length * 3 > COMPOSITION_COLLECTION_LIMIT
        && new TextEncoder().encode(raw).length > COMPOSITION_COLLECTION_LIMIT) return reject('invalid');
      // A destructive composition edit captures the departing live layout for
      // Undo in this same write. It cannot mutate content or claim a prior save.
      const historyBefore = historyPresentation ? validateStoredDraft({ ...currentDraft, canvas: historyPresentation }, activeProfileAddress).value
        : recovered?.draft || currentDraft;
      if (historyPresentation && !historyBefore) return reject('invalid');
      const changes = recordHistory ? draftChanges(historyBefore, draft) : [];
      try { storage.setItem(studioDraftKey(activeProfileAddress), raw); }
      catch { return reject('write_failed'); }
      if (restore) { clearProfileHistory(); historyGroup = null; activation++; }
      // External edits invalidate local history only after a successful recovery.
      if (recovered && recovered.raw !== acceptedRaw) { clearProfileHistory(); historyGroup = null; }
      if (changes.length) {
        const h = history(); h.redo = [];
        if (!historyGroup && typing) typingGroup = { ...groupTyping(typing, historyBefore), after: draft };
        const group = historyGroup || (typing ? typingGroup : null);
        if (group?.entry && h.undo.at(-1) === group.entry) {
          if (historyPresentation) group.before = { ...group.before, canvas: historyPresentation };
          group.entry.changes = draftChanges(group.before, draft);
          historySizes.delete(group.entry);
          if (!group.entry.changes.length) { h.undo.pop(); group.entry = null; }
        } else {
          const entry = { changes, label: historyLabel || draftChangeLabel(changes) };
          h.undo.push(entry); if (group) group.entry = entry;
        }
        trimHistory(h);
      }
      acceptedRaw = raw;
      currentDraft = deepFreeze(draft);
      currentRecord = deepFreeze(reuseUnchanged(currentRecord, nextRecord));
      recordState = Object.freeze({ status: STUDIO_RECORD_STATUS.VALID });
      generation += 1;
      lastCommitFailure = null;
      keepHistory();
      acceptHistory?.();
      notify();
      return true;
  }
  /** @param {'undo' | 'redo'} direction */
  function travel(direction) {
    historyGroup = null;
    const h = history(), entry = h[direction].at(-1);
    if (!entry || !currentDraft) return false;
    const next = applyDraftChanges(currentDraft, entry.changes, direction);
    // A step from before another change, or one that shows a scape that was
    // deleted since: this step and the older ones no longer fit.
    const comesBack = direction === 'redo' && entry.created?.id;
    if (!next || isCompositionCollection(currentRecord)
      && placedScapes(next).some(id => id !== comesBack && !storedScape(id) && !placedScapes(currentDraft).includes(id))) {
      h[direction] = [];
      notify();
      return false;
    }
    // Move history only after storage succeeds, before acceptance is announced.
    // A failed write can notify its error without exposing provisional history.
    const other = direction === 'undo' ? 'redo' : 'undo';
    // A scape that goes with its step comes back under the name it has now.
    const made = entry.created && storedScape(entry.created.id);
    const acceptHistory = () => {
      h[direction].pop(); h[other].push(made ? { ...entry, created: { ...made, content: /** @type {typeof made} */ (entry.created).content } } : entry);
    };
    if (!entry.elsewhere && !entry.created && !entry.renamed) return commit(next, { expectedGeneration: generation, recordHistory: false }, null, false, acceptHistory);
    const collection = travelElsewhere(entry, direction);
    if (collection) return persistCollection(replaceCompositionDraft(collection, compositionId(), next), { acceptHistory });
    // Steps from before that change no longer fit together.
    h[direction] = [];
    notify();
    return false;
  }
  return Object.freeze(api);
}
