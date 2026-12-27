import { currentStudioDraft } from './studioComposition.js';
import { isRecord as object, hasExactKeys as exact } from '../../../app/recordValidation.js';
import { assertValidStudioDraft, createBlankCompositionDraft, STUDIO_DRAFT_VERSION, STUDIO_LIMITS } from './studioDraft.js';

export const COMPOSITION_COLLECTION_TYPE = 'inscape-local-compositions';
export const FIRST_COMPOSITION_ID = 'composition:main';
// The one scape that is the artist's Profile page instead of a Gallery work.
export const LANDING_ID = 'composition:landing';
export const MAX_COMPOSITIONS = 30;
export const MAX_COMPOSITION_INTRODUCTION = 280;
export const COMPOSITION_COLLECTION_LIMIT = MAX_COMPOSITIONS * STUDIO_LIMITS.maxJsonBytes;
export const validCompositionName = name => typeof name === 'string' && name === name.trim()
  && name.length > 0 && name.length <= 64 && !/[\u0000-\u001f\u007f]/u.test(name);
export function assertCompositionName(name) {
  if (!validCompositionName(name)) throw new Error('Use a scape name of 1–64 characters.');
  return name;
}
export function assertCompositionIntroduction(value) {
  if (typeof value !== 'string' || value !== value.trim() || value.length > MAX_COMPOSITION_INTRODUCTION
    || /[\u0000-\u0009\u000b-\u001f\u007f]/u.test(value))
    throw new Error(`Use an introduction of up to ${MAX_COMPOSITION_INTRODUCTION} characters.`);
  return value;
}
const validId = id => typeof id === 'string' && /^composition:[A-Za-z0-9_-]{1,80}$/u.test(id);
export function assertThumbnailCrop(crop) {
  if (crop !== null && (!exact(crop, ['x', 'y', 'zoom'])
    || !Number.isFinite(crop.x) || crop.x < 0 || crop.x > 1
    || !Number.isFinite(crop.y) || crop.y < 0 || crop.y > 1
    || !Number.isFinite(crop.zoom) || crop.zoom < 1 || crop.zoom > 4))
    throw new Error('Use a thumbnail crop with a valid position and zoom from 1 to 4.');
  return crop;
}
// A new scape is called after the first free number: Scape 1, Scape 2, …
export function nextScapeName(names) {
  const taken = new Set(names);
  let number = 1;
  while (taken.has(`Scape ${number}`)) number++;
  return `Scape ${number}`;
}
export const isCompositionCollection =value => value?.type === COMPOSITION_COLLECTION_TYPE;

// A collection keeps the shared profile data once; each composition keeps
// only its own content.
function sharedProfileFields({ identityPresentation, companions }) {
  return { identityPresentation, ...(companions === undefined ? {} : { companions }) };
}

function splitDraft(draft) {
  const { profileAddress, draftVersion, identityPresentation, companions, ...content } = draft;
  return {
    shared: sharedProfileFields({ identityPresentation, companions }),
    content,
  };
}

export function projectCompositionDraft(collection, id = collection.activeId) {
  const item = collection.compositions.find(item => item.id === id);
  if (!item) throw new Error('This scape is unavailable.');
  const shared = sharedProfileFields(collection.shared);
  return { profileAddress: collection.profileAddress, draftVersion: STUDIO_DRAFT_VERSION,
    ...item.content, ...shared };
}

/** @returns {import('../../../types/studio.js').CompositionCollection} */
export function createEmptyCompositionCollection(draft) {
  return { type: COMPOSITION_COLLECTION_TYPE, version: 1, profileAddress: draft.profileAddress,
    activeId: null, shared: sharedProfileFields(draft), compositions: [] };
}

export function createCompositionCollection(draft) {
  const value = currentStudioDraft(draft);
  return appendComposition(createEmptyCompositionCollection(value), FIRST_COMPOSITION_ID, 'Scape 1', value);
}

export function replaceCompositionDraft(collection, id, draft) {
  if (draft.profileAddress !== collection.profileAddress || !collection.compositions.some(item => item.id === id))
    throw new Error('This scape no longer belongs to the active profile.');
  const { shared, content } = splitDraft(draft);
  return { ...collection, shared, compositions: collection.compositions.map(item => item.id === id ? { ...item, content } : item) };
}

export function appendComposition(collection, id, name, draft, details = {}) {
  if (collection.compositions.length >= MAX_COMPOSITIONS) throw new Error(`You can keep up to ${MAX_COMPOSITIONS} scapes and folders together.`);
  // Build a candidate; the persistence boundary validates all IDs and names
  // together before writing or activating it.
  const { content } = splitDraft(draft);
  return { ...collection, activeId: id, compositions: [...collection.compositions, { id, name, content, ...details }] };
}

// The profile details and the shared Keeper of `draft`, for a device that has
// none of its own yet.
export function adoptSharedProfile(collection, draft) {
  return { ...collection, shared: splitDraft(draft).shared };
}

export function removeCompositions(collection, ids) {
  const selected = new Set(ids);
  if (!selected.size || selected.size !== ids.length
    || ids.some(id => !collection.compositions.some(item => item.id === id)))
    throw new Error('The selected drafts have changed. Review the collection again.');
  const compositions = collection.compositions.filter(item => !selected.has(item.id));
  const shownLinks = content => (content.links || [])
    .filter(link => content.cells?.some(cell => cell.content === link.id));
  const removedBy = link => [link.source, link.destination]
    .find(ref => ref?.profileAddress === collection.profileAddress && selected.has(ref.compositionId));
  for (const item of compositions) {
    const ref = shownLinks(item.content).map(removedBy).find(Boolean);
    if (!ref) continue;
    const removed = collection.compositions.find(other => other.id === ref.compositionId);
    throw new Error(`“${removed.name}” is still placed on “${item.name}”. Take it off there first, or delete them together.`);
  }
  const index = collection.compositions.findIndex(item => item.id === collection.activeId);
  return { ...collection, compositions, activeId: selected.has(collection.activeId)
    ? (compositions[Math.min(index, compositions.length - 1)]?.id ?? null) : collection.activeId };
}

export function assertValidCompositionCollection(input) {
  if (!exact(input, ['type', 'version', 'profileAddress', 'activeId', 'shared', 'compositions'])
    || !isCompositionCollection(input) || input.version !== 1
    || !object(input.shared)
    || !Object.keys(input.shared).every(key => ['identityPresentation', 'companions'].includes(key))
    || !Array.isArray(input.compositions) || input.compositions.length > MAX_COMPOSITIONS)
    throw new Error('Invalid local scapes.');
  const ids = new Set(), compositions = [];
  for (const item of input.compositions) {
    if (!exact(item, ['id', 'name', 'content', ...['introduction', 'thumbnailCrop'].filter(key => Object.hasOwn(item || {}, key))]) || !validId(item.id) || ids.has(item.id)
      || !validCompositionName(item.name) || !object(item.content)
      || ['profileAddress', 'draftVersion', 'identityPresentation', 'companions'].some(key => Object.hasOwn(item.content, key)))
      throw new Error('Invalid or duplicate scape.');
    if (Object.hasOwn(item, 'introduction')) assertCompositionIntroduction(item.introduction);
    if (Object.hasOwn(item, 'thumbnailCrop')) assertThumbnailCrop(item.thumbnailCrop);
    ids.add(item.id);
    const { content } = splitDraft(currentStudioDraft(projectCompositionDraft(input, item.id)));
    compositions.push({ ...item, content });
  }
  if (!compositions.length) assertValidStudioDraft({ ...createBlankCompositionDraft(input.profileAddress), ...sharedProfileFields(input.shared) });
  if (compositions.length ? !ids.has(input.activeId) : input.activeId !== null) throw new Error('The active scape is unavailable.');
  const collection = structuredClone({ ...input, shared: sharedProfileFields(input.shared), compositions });
  if (new TextEncoder().encode(JSON.stringify(collection)).length > COMPOSITION_COLLECTION_LIMIT)
    throw new Error('The local scapes exceed the storage limit.');
  return collection;
}
