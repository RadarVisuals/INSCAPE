import { currentStudioDraft } from './studioComposition.js';
import { isRecord as object, hasExactKeys as exact } from '../../../app/recordValidation.js';
import { withoutRetiredInterfaceAppearance } from './retiredInterfaceAppearance.js';
import { assertValidStudioDraft, createBlankCompositionDraft, SYSTEM_WORKFLOW_DRAFT_VERSION, SYSTEM_WORKFLOW_LIMITS } from './studioDraft.js';

export const COMPOSITION_COLLECTION_TYPE = 'inscape-local-compositions';
export const FIRST_COMPOSITION_ID = 'composition:main';
export const MAX_COMPOSITIONS = 30;
export const MAX_COMPOSITION_INTRODUCTION = 280;
export const COMPOSITION_COLLECTION_LIMIT = MAX_COMPOSITIONS * SYSTEM_WORKFLOW_LIMITS.maxJsonBytes;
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
export const isCompositionCollection = value => value?.type === COMPOSITION_COLLECTION_TYPE;

// This is the persisted ownership boundary. Modules still receive their existing
// validated operation input, derived from one composition and shared profile data.
// No mutable module content is copied into the overview or another composition.
// Detached local records may still contain an unrelated profile section.
export function currentLocalDraft(input) {
  if (!object(input) || !Object.hasOwn(input, 'reception')) return input;
  const draft = { ...input };
  delete draft.reception;
  return draft;
}

function sharedProfileFields({ identityPresentation, companions }) {
  return { identityPresentation, ...(companions === undefined ? {} : { companions }) };
}

function splitDraft(draft) {
  const { profileAddress, draftVersion, identityPresentation, companions, appearance, ...content } = draft;
  return {
    shared: sharedProfileFields({ identityPresentation, companions }),
    content: { ...content, appearance },
  };
}

export function projectCompositionDraft(collection, id = collection.activeId) {
  const item = collection.compositions.find(item => item.id === id);
  if (!item) throw new Error('This scape is unavailable.');
  const shared = sharedProfileFields(collection.shared);
  return { profileAddress: collection.profileAddress, draftVersion: SYSTEM_WORKFLOW_DRAFT_VERSION,
    ...item.content, ...shared, appearance: { ...item.content.appearance } };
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
  if (collection.compositions.length >= MAX_COMPOSITIONS) throw new Error(`You can keep up to ${MAX_COMPOSITIONS} local scapes.`);
  // Build a candidate; the persistence boundary validates all IDs and names
  // together before writing or activating it.
  const { content } = splitDraft(draft);
  return { ...collection, activeId: id, compositions: [...collection.compositions, { id, name, content, ...details }] };
}

export function removeCompositions(collection, ids) {
  const selected = new Set(ids);
  if (!selected.size || selected.size !== ids.length
    || ids.some(id => !collection.compositions.some(item => item.id === id)))
    throw new Error('The selected drafts have changed. Review the collection again.');
  const compositions = collection.compositions.filter(item => !selected.has(item.id));
  const refersToRemoved = ref => ref?.profileAddress === collection.profileAddress && selected.has(ref.compositionId);
  for (const item of compositions) {
    const links = item.content.links || [];
    if (links.some(link => [link.destination, link.source, link.controller, ...Object.values(link.sources || {})].some(refersToRemoved)))
      throw new Error('Remove the links to these drafts first, or select the linked drafts together.');
  }
  const index = collection.compositions.findIndex(item => item.id === collection.activeId);
  return { ...collection, compositions, activeId: selected.has(collection.activeId)
    ? (compositions[Math.min(index, compositions.length - 1)]?.id ?? null) : collection.activeId };
}

export function assertValidCompositionCollection(input) {
  if (!exact(input, ['type', 'version', 'profileAddress', 'activeId', 'shared', 'compositions'])
    || !isCompositionCollection(input) || input.version !== 1
    || !object(input.shared)
    || !Object.keys(input.shared).every(key => ['identityPresentation', 'companions', 'menuSurfaceId', 'reception'].includes(key))
    || !Array.isArray(input.compositions) || input.compositions.length > MAX_COMPOSITIONS)
    throw new Error('Invalid local scapes.');
  const ids = new Set(), compositions = [];
  for (const item of input.compositions) {
    if (!exact(item, ['id', 'name', 'content', ...['introduction', 'thumbnailCrop'].filter(key => Object.hasOwn(item || {}, key))]) || !validId(item.id) || ids.has(item.id)
      || !validCompositionName(item.name) || !object(item.content)
      || ['profileAddress', 'draftVersion', 'identityPresentation', 'companions'].some(key => Object.hasOwn(item.content, key))
      || Object.hasOwn(item.content.appearance || {}, 'menuSurfaceId'))
      throw new Error('Invalid or duplicate scape.');
    if (Object.hasOwn(item, 'introduction')) assertCompositionIntroduction(item.introduction);
    if (Object.hasOwn(item, 'thumbnailCrop')) assertThumbnailCrop(item.thumbnailCrop);
    ids.add(item.id);
    const { content } = splitDraft(currentStudioDraft(projectCompositionDraft(input, item.id)));
    compositions.push({ ...item, content });
  }
  if (!compositions.length) assertValidStudioDraft({ ...createBlankCompositionDraft(input.profileAddress), ...sharedProfileFields(input.shared) });
  if (compositions.length ? !ids.has(input.activeId) : input.activeId !== null) throw new Error('The active scape is unavailable.');
  const collection = withoutRetiredInterfaceAppearance({ ...input, shared: sharedProfileFields(input.shared), compositions });
  if (new TextEncoder().encode(JSON.stringify(collection)).length > COMPOSITION_COLLECTION_LIMIT)
    throw new Error('The local scapes exceed the storage limit.');
  return collection;
}
