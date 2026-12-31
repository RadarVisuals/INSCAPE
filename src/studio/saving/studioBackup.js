import { assertValidProfileDocument } from '../../publication/domain/profileDocumentValidation.js';
import { publishedCompositionCollection } from '../../publication/storage/ownerDraftReconciliation.js';
import { forgetOnlineBasis } from '../../publication/storage/onlineBasisStorage.js';
import { currentStudioDraft } from './domain/studioComposition.js';
import { LUKSO_CHAIN_ID, normalizeProfileAddress } from '../../library/config.js';
import { textRecoveries, textWindowRecovery } from '../text/textEditRecovery.js';
import { currentCollection, withoutRetiredFields } from './readCompositionRecord.js';
import { canvasLayoutKey } from './canvasLayoutKey.js';
import { normalizeWorkspace } from '../../library/storage/libraryWorkspaceStorage.js';
import { imageResourceIdentity } from '../../library/data/resolveContentUrl.js';
import { readWriting } from '../../writing/domain/writingCollection.js';
import { validTextModules } from '../text/domain/article.js';
import { compositionLinkProblems } from '../../publication/domain/compositionLinks.js';
import { curatedSnapshot } from '../../library/curatedSnapshots.js';
import { validateWorkspaceRows } from './workspace/validateWorkspaceRows.js';
import { committedWorkspace, recordExport, restoreWorkspaceRows, workspaceSession } from './workspace/profileWorkspace.js';
import { assetIds, equivalent, mergeBackup, visitCanvasReferences, workLostByReplacing } from './workspaceBackupMerge.js';
import { createCompositionCollection, isCompositionCollection, assertValidCompositionCollection, projectCompositionDraft, MAX_COMPOSITIONS, COMPOSITION_COLLECTION_LIMIT } from './domain/compositionCollection.js';

export const STUDIO_BACKUP_TYPE = 'inscape-private-space';
export const STUDIO_BACKUP_LIMIT = COMPOSITION_COLLECTION_LIMIT + 2048;
const keys = ['type', 'version', 'createdAt', 'draft'];

export function serializeStudioBackup(draft, createdAt = new Date().toISOString()) {
  const collection = isCompositionCollection(draft);
  const backup = { type: STUDIO_BACKUP_TYPE, version: collection ? 2 : 1, createdAt,
    draft: collection ? assertValidCompositionCollection(draft) : currentStudioDraft(draft) };
  const source = JSON.stringify(backup);
  parseLegacyStudioBackup(source, draft.profileAddress);
  return source;
}

export function parseLegacyStudioBackup(source, profile) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > STUDIO_BACKUP_LIMIT)
    throw new Error('This Studio backup is too large.');
  let value;
  try { value = JSON.parse(source); } catch { throw new Error('Choose a valid INSCAPE Studio JSON backup.'); }
  if (!value || typeof value !== 'object' || Object.keys(value).length !== keys.length
    || keys.some(key => !Object.hasOwn(value, key)) || value.type !== STUDIO_BACKUP_TYPE
    || value.version !== (isCompositionCollection(value.draft) ? 2 : 1)
    || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)))
    throw new Error('This is not a supported INSCAPE Studio backup.');
  const candidate = withoutRetiredFields(value.draft);
  const draft = isCompositionCollection(candidate) ? assertValidCompositionCollection(candidate) : currentStudioDraft(candidate);
  if (draft.profileAddress !== normalizeProfileAddress(profile)) throw new Error('This backup belongs to a different Universal Profile.');
  return { ...value, draft: structuredClone(draft) };
}

export function summarizeStudioBackup(draft) {
  if (isCompositionCollection(draft) && draft.activeId === null) return 'No local scapes.';
  if (isCompositionCollection(draft)) return `${draft.compositions.length} Compositions: ${draft.compositions.map(item => item.name).join(', ')}. Active: ${
    draft.compositions.find(item => item.id === draft.activeId).name}. ${summarizeStudioBackup(projectCompositionDraft(draft))}`;
  return [
    ['Text', draft.texts?.length || 0], ['Images', draft.imageModules?.length || 0],
    ['Shapes', draft.shapes?.length || 0],
    ['Keepers', draft.companions?.length || 0],
    ['Groups', draft.canvasGroups?.length || 0],
    ['Grid cells', draft.cells?.length ?? 0],
  ].map(([name, count]) => `${count} ${name}`).join(' · ');
}

// The canonical write is owned by the draft store. Derived layout records
// cannot remain authoritative after an explicit replacement. Clear only after
// confirmed persistence and report any cleanup failure separately from saving.
export function restoreStudioBackup(store, backup, options, storage) {
  const profile = store.getProfileAddress();
  if (textRecoveries(store, profile).length || backup.draft.profileAddress !== profile) return { saved: false };
  const layoutIds = new Set(store.listCompositions?.().map(item => item.id));
  forgetOnlineBasis(profile);
  try {
    if (!store.restoreBackup(backup.draft, options)) return { saved: false };
  } catch (error) { return { saved: false, error: error.message }; }
  store.listCompositions?.().forEach(item => layoutIds.add(item.id));
  const complete = committed => {
    if (!committed) return { saved: false, error: 'Restore is in memory. Keep this tab open and retry the workspace save.' };
    return finishRestore(storage, profile, layoutIds);
  };
  const committed = store.whenCommitted?.() ?? true;
  return typeof committed?.then === 'function' ? committed.then(complete) : complete(committed);
}

function finishRestore(storage, profile, layoutIds) {
  let warning = null;
  try {
    if (!storage?.removeItem) throw Error('Storage cleanup unavailable');
    storage.removeItem(canvasLayoutKey(profile));
    for (const id of layoutIds) storage.removeItem(canvasLayoutKey(profile, id));
  } catch {
    warning = 'The draft was restored. Layout could not be cleared; download a backup before reloading.';
  }
  return { saved: true, warning };
}

const workspaceKind = 'inscape.backup';
const workspaceBackupVersion = 1;
const recordKinds = ['library', 'compositions', 'textRecovery', 'writing'];
const decoded = rows => Object.fromEntries(recordKinds.map(key => [key, JSON.parse(rows[key])]));
const encoded = workspace => Object.fromEntries(recordKinds.map(key => [key, workspace[key] === null ? null : JSON.stringify(workspace[key])]));
function exactRecord(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function brokenLink(group) {
  const view = { profileAddress: group.profileAddress,
    entries: group.compositions.map(item => ({ id: item.id, draft: projectCompositionDraft(group, item.id) })) };
  for (const { content } of group.compositions) {
    const [issue] = compositionLinkProblems(content, view);
    if (issue) return issue;
  }
  return null;
}
function validatePortable(workspace, profile) {
  if (!exactRecord(workspace, recordKinds)) throw Error('Incomplete workspace backup.');
  validateWorkspaceRows(encoded(workspace), profile);
  const { library, compositions } = workspace;
  if (library !== null) {
    const normalized = normalizeWorkspace(library, profile);
    for (const selections of [library.curatedImageSelections, ...library.folders.map(folder => folder.imageSelections)])
      if (selections?.some(item => /^data:/i.test(item.url))) throw Error('Inline image selections must use portable identifiers.');
    if (!equivalent(normalized, library)) throw Error('Invalid or dangling Library reference.');
    for (const snapshot of Object.values(library.curatedSnapshots || {}))
      if (!equivalent(snapshot, curatedSnapshot(snapshot))) throw Error('Snapshots must use portable media URLs.');
  }
  const recoveryContexts = new Set();
  if (compositions !== null) {
    const group = assertValidCompositionCollection(compositions);
    if (!equivalent(group, compositions)) throw Error('Invalid or obsolete backup fields.');
    if (group.profileAddress !== profile) throw Error('Backup profile mismatch.');
    const ids = new Set(group.compositions.map(item => item.id));
    for (const id of ids) recoveryContexts.add(profile + '/' + id);
    const issue = brokenLink(group);
    if (issue) throw Error('Unresolved canvas link ' + issue.id + '. ' + issue.reason);
    visitCanvasReferences(group, ref => { if (!ids.has(ref.compositionId)) throw Error('Dangling scape reference: ' + ref.compositionId); });
  }
  const contexts = new Set();
  for (const [context, entries] of workspace.textRecovery || []) {
    if (!recoveryContexts.has(context) || contexts.has(context)) throw Error('Missing or duplicate article recovery context.');
    contexts.add(context);
    const seen = new Set();
    for (const { expected, scope, value } of entries) {
      const key = JSON.stringify([scope.moduleId, scope.gridId, scope.id]);
      if (seen.has(key) || expected.id !== scope.id) throw Error('Invalid pending article reference.');
      seen.add(key);
      // Pending text is kept because saving it failed, often for being too large
      // or not yet valid. The backup carries it as it is; saving it again checks it.
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid pending article.');
      if (!(scope.gridId && scope.moduleId) && (!validTextModules([expected]) || value.id !== scope.id))
        throw Error('Invalid pending article.');
    }
  }
  return workspace;
}

export function parseStudioBackup(source, profile) {
  let value;
  try { value = JSON.parse(source); } catch { throw Error('Choose a valid INSCAPE Studio JSON backup.'); }
  if (value?.kind !== workspaceKind) return parseLegacyStudioBackup(source, profile);
  if (value.schemaVersion !== workspaceBackupVersion) throw Error('Unsupported workspace backup schema version: ' + value.schemaVersion);
  const active = normalizeProfileAddress(profile);
  if (!active || value.chainId !== LUKSO_CHAIN_ID || value.profileAddress !== active)
    throw Error('Open the matching workspace for profile ' + value.profileAddress + ' on chain ' + value.chainId + '.');
  const publication = value.publication;
  if (publication?.status === 'verified' && exactRecord(publication, ['status', 'document'])) {
    const document = assertValidProfileDocument(publication.document);
    if (document.profile.address !== active) throw Error('The publication belongs to a different profile.');
  } else if (!exactRecord(publication, ['status']) || !['unpublished', 'local-only'].includes(publication.status)) {
    throw Error('Invalid publication in workspace backup.');
  }
  if (!exactRecord(value, ['publication', 'kind','schemaVersion','chainId','profileAddress','exportedAt','workspaceRevision','workspace'])
    || !Number.isSafeInteger(value.workspaceRevision) || value.workspaceRevision < 0
    || typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) throw Error('Invalid workspace backup envelope.');
  if (!exactRecord(value.workspace, recordKinds)) throw Error('Incomplete workspace backup.');
  if (value.workspace.compositions) value.workspace.compositions = currentCollection(value.workspace.compositions);
  validatePortable(value.workspace, value.profileAddress);
  return value;
}

function serializeWorkspaceRows(profileAddress, rows, workspaceRevision, exportedAt, publication = { status: 'local-only' }) {
  const workspace = decoded(rows);
  workspace.textRecovery = textWindowRecovery(workspace.textRecovery, profileAddress);
  validateWorkspaceRows(encoded(workspace), profileAddress);
  if (workspace.compositions) workspace.compositions = currentCollection(workspace.compositions);
  if (workspace.library) {
    workspace.library = normalizeWorkspace(workspace.library, profileAddress);
    const library = workspace.library;
    for (const selections of [library.curatedImageSelections, ...library.folders.map(folder => folder.imageSelections)])
      for (const selection of selections || []) if (/^data:/i.test(selection.url)) selection.url = imageResourceIdentity(selection.url);
    for (const [id, snapshot] of Object.entries(library.curatedSnapshots || {})) {
      for (const group of snapshot.imageGroups) if (/^data:/i.test(group.resourceId)) group.resourceId = imageResourceIdentity(group.resourceId);
      library.curatedSnapshots[id] = curatedSnapshot(snapshot);
    }
  }
  validatePortable(workspace, profileAddress);
  return JSON.stringify({ kind: workspaceKind, schemaVersion: workspaceBackupVersion, chainId: LUKSO_CHAIN_ID, profileAddress,
    exportedAt, workspaceRevision, workspace, publication });
}

export function serializeWorkspaceRecovery(address) {
  const profile = normalizeProfileAddress(address);
  const session = workspaceSession(profile);
  if (!['memory', 'unsaved'].includes(session?.state.status)) throw Error('Workspace recovery is no longer needed.');
  // The envelope identifies the last confirmed base, or zero for a memory-only session.
  return serializeWorkspaceRows(profile, session.rows, session.lastCommittedWorkspaceRevision ?? 0, new Date().toISOString());
}

async function resolveBackupPublication(profile) {
  const { publishedProfileResolutionStore } = await import('../../publication/state/publishedProfileResolutionStore.js');
  return publishedProfileResolutionStore.resolve(profile);
}

export async function exportWorkspaceBackup(address, requestDownload, resolvePublication = resolveBackupPublication) {
  const profileAddress = normalizeProfileAddress(address);
  let resolution;
  try { resolution = await resolvePublication(profileAddress); } catch { /* Local work can still be exported offline. */ }
  let publication = { status: 'local-only' };
  if (!resolution?.busy && resolution?.status === 'RESOLVED') {
    const document = assertValidProfileDocument(resolution.document);
    if (document.profile.address !== profileAddress) throw Error('The publication belongs to a different profile.');
    publication = { status: 'verified', document };
  } else if (resolution?.status === 'UNAVAILABLE' && !resolution.busy && resolution.address === profileAddress) {
    publication = { status: 'unpublished' };
  }
  const base = await committedWorkspace(profileAddress);
  // Unreadable Writing stays on the device and out of the file, which would
  // not open otherwise. Such a file does not count as a backup of everything.
  const writingMissing = !readable(() => readWriting(base.rows.writing, profileAddress));
  const rows = writingMissing ? { ...base.rows, writing: null } : base.rows;
  const exportedAt = new Date().toISOString(), workspaceRevision = base.lastCommittedWorkspaceRevision;
  await requestDownload(serializeWorkspaceRows(profileAddress, rows, workspaceRevision, exportedAt, publication), publication.status);
  if (!writingMissing) await recordExport(profileAddress, workspaceRevision, exportedAt);
  return { status: publication.status, writingMissing };
}

function readable(read) {
  try { read(); return true; } catch { return false; }
}

export function workspaceCounts(workspace) {
  const draft = workspace.compositions;
  return (workspace.library?.folders.length || 0) + ' folders, ' + assetIds(workspace.library).length + ' assets, '
    + (draft?.compositions?.length ?? (draft ? 1 : 0)) + ' scape drafts, '
    + (workspace.writing?.articles?.length || 0) + ' articles';
}

async function checkCapacity(rows, before) {
  const bytes = raw => raw === null ? 0 : new Blob([raw]).size;
  const increase = recordKinds.reduce((total, key) => total + bytes(rows[key]) - bytes(before[key]), 0);
  let estimate;
  try { estimate = await globalThis.navigator?.storage?.estimate?.(); }
  catch { /* The atomic write still enforces quota when estimates are unavailable. */ }
  if (estimate && increase > Math.max(0, estimate.quota - estimate.usage)) throw Error('Insufficient device storage for this restore.');
}

const scapesIn = compositions => compositions?.compositions?.length ?? (compositions ? 1 : 0);

// The published scapes that come along with the drafts, from all of them to
// none: Studio holds a limited number, and the drafts always go first.
function publishedChoices(published, drafts) {
  if (!published) return [null];
  const held = new Set(drafts?.compositions.map(item => item.id));
  const others = published.compositions.filter(item => !held.has(item.id));
  const choices = [published];
  if (others.length && others.length < published.compositions.length)
    choices.push({ ...published, activeId: others[0].id, compositions: others });
  return [...choices, null];
}

// What this device holds after the restore, and which published scapes had to
// stay in the file to make it fit.
export function restoredWorkspace({ profile, local, incoming, legacy, mode, importKey, published }) {
  const drafts = incoming.compositions;
  // Normalize optional metadata before comparing a public work with its local draft.
  for (const work of published?.compositions || []) {
    const draft = drafts?.compositions.find(item => item.id === work.id);
    if (!draft) continue;
    if (!work.introduction && !Object.hasOwn(draft, 'introduction')) delete work.introduction;
    if (!work.thumbnailCrop && !Object.hasOwn(draft, 'thumbnailCrop')) delete work.thumbnailCrop;
  }
  let needed;
  for (const chosen of publishedChoices(published, drafts)) {
    const contents = chosen ? { ...incoming, compositions:
      mergeBackup({ compositions: drafts }, { compositions: chosen }, 'published', importKey).workspace.compositions } : incoming;
    needed ??= scapesIn(contents.compositions);
    if (scapesIn(contents.compositions) > MAX_COMPOSITIONS) continue;
    // A published scape can need something its neighbour no longer has as a draft.
    if (chosen && chosen !== published && brokenLink(contents.compositions)) continue;
    const result = mode === 'merge'
      ? mergeBackup({ ...local, textRecovery: textWindowRecovery(local.textRecovery, profile) }, contents, 'imported', importKey)
      : { workspace: legacy ? { ...local, compositions: contents.compositions } : contents };
    needed = scapesIn(result.workspace.compositions);
    if (needed > MAX_COMPOSITIONS) continue;
    const taken = new Set(chosen?.compositions.map(item => item.id));
    const leftOut = (published?.compositions || []).filter(item => !taken.has(item.id)
      && !drafts?.compositions.some(draft => equivalent(draft, item))).map(item => item.name);
    return { ...result, contents, leftOut };
  }
  throw Error(`This restore needs ${needed} scapes and Studio can hold ${MAX_COMPOSITIONS}. Your work has not been changed. `
    + 'Delete scapes you no longer need, or choose Replace.');
}

export async function previewWorkspaceRestore(source, address, mode = 'replace') {
  if (!['replace','merge'].includes(mode)) throw Error('Choose Replace or Merge.');
  const profile = normalizeProfileAddress(address);
  const backup = parseStudioBackup(source, profile);
  const base = await committedWorkspace(profile);
  const legacy = backup.kind !== workspaceKind;
  // A valid file can repair an unreadable Space with explicit Replace.
  const repairable = mode !== 'replace' ? [] : legacy ? ['compositions'] : ['compositions', 'writing'];
  const unreadable = [];
  const local = Object.fromEntries(recordKinds.map(key => {
    try { return [key, JSON.parse(base.rows[key])]; }
    catch (error) {
      if (!repairable.includes(key)) throw error;
      unreadable.push(key);
      return [key, null];
    }
  }));
  const incoming = legacy ? { library: null, compositions: backup.draft, textRecovery: null, writing: null } : backup.workspace;
  // Stable per-file IDs keep repeated Merge operations from multiplying conflicts.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  const importKey = Array.from(new Uint8Array(digest, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
  const publication = backup.publication?.document;
  const { workspace, stats, contents, leftOut } = restoredWorkspace({
    profile, local, incoming, legacy, mode, importKey, published: publication && publishedCompositionCollection(publication) });
  const blocked = legacy && mode === 'replace' && local.textRecovery
    ? 'Resolve pending text before replacing scapes from a legacy file, or choose Merge.' : null;
  const rows = encoded(workspace);
  for (const key of recordKinds) if (equivalent(workspace[key], local[key]) && base.rows[key] !== null && local[key] !== null) rows[key] = base.rows[key];
  if (local.compositions && !isCompositionCollection(local.compositions) && isCompositionCollection(workspace.compositions)) {
    try {
      const current = currentStudioDraft(local.compositions);
      if (equivalent(current, local.compositions) && equivalent(createCompositionCollection(current), workspace.compositions))
        rows.compositions = base.rows.compositions;
    } catch { /* Explicit Replace can repair an invalid local draft. */ }
  }
  if (legacy) {
    validateWorkspaceRows(rows, profile);
    const restored = workspace.compositions;
    validatePortable({ ...incoming, compositions: isCompositionCollection(restored) ? restored : createCompositionCollection(restored) }, profile);
  }
  else if (mode === 'merge' || publication) {
    validateWorkspaceRows(rows, profile);
    validatePortable({ ...workspace, library: null }, profile);
  }
  await checkCapacity(rows, base.rows);
  Object.freeze(base.rows);
  return Object.freeze({ profile, mode, base: Object.freeze(base), rows: Object.freeze(rows), stats, legacy, blocked, leftOut,
    madeAt: legacy ? backup.createdAt : backup.exportedAt, lost: mode === 'replace' ? workLostByReplacing(local, workspace, unreadable) : [],
    localCounts: workspaceCounts(local), incomingCounts: workspaceCounts(contents), publicationStatus: backup.publication?.status || 'local-only' });
}

export async function applyWorkspaceRestore(plan, isCurrent) {
  await checkCapacity(plan.rows, plan.base.rows);
  if (plan.blocked) throw Error(plan.blocked);
  forgetOnlineBasis(plan.profile);
  try { await restoreWorkspaceRows(plan.profile, plan.base, plan.rows, isCurrent, () => {
    if (plan.mode !== 'replace' || plan.rows.compositions === plan.base.rows.compositions) return;
    try {
      const restored = JSON.parse(plan.rows.compositions);
      for (const id of [undefined, 'composition:main', ...(restored?.compositions || []).map(item => item.id)])
        globalThis.localStorage.removeItem(canvasLayoutKey(plan.profile, id));
    } catch { return 'Backup restored. Some cached layouts could not be cleared.'; }
  }); }
  catch (error) { if (error.name === 'QuotaExceededError') throw Error('Device storage is full. The current workspace is intact.'); throw error; }
}
