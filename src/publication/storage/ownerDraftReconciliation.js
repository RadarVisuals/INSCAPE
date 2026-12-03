import { normalizeProfileAddress } from '../../library/config.js';
import { reconcileStudioDraftFromProfileDocument as createOwnerDraftFromPublishedProfile } from '../domain/profileDocumentReconciliation.js';
import { assertValidProfileDocument } from '../domain/profileDocumentValidation.js';
import { compositionDocument, publishedCompositions } from '../domain/publishedCompositions.js';
import { createCompositionCollection, appendComposition } from '../../studio/saving/domain/compositionCollection.js';

export { reconcileStudioDraftFromProfileDocument as createOwnerDraftFromPublishedProfile } from '../domain/profileDocumentReconciliation.js';

function matchingDocument(documentInput, profileAddress) {
  if (!documentInput) return null;
  try {
    const document = assertValidProfileDocument(documentInput);
    return document.profile.address === normalizeProfileAddress(profileAddress) ? document : null;
  } catch {
    return null;
  }
}

function restoreCompositionDraft(document, entry) {
  return createOwnerDraftFromPublishedProfile(compositionDocument(document, entry));
}

// The caller supplies an already validated publication for this profile.
export function publishedCompositionCollection(document) {
  if (!document.compositions.length) return null;
  const entries = publishedCompositions(document);
  const first = restoreCompositionDraft(document, entries[0]);
  let collection = createCompositionCollection(first);
  const { id, name, introduction, thumbnailCrop } = entries[0];
  Object.assign(collection.compositions[0], { id, name, introduction, thumbnailCrop });
  for (const entry of entries.slice(1)) {
    collection = appendComposition(collection, entry.id, entry.name, restoreCompositionDraft(document, entry),
      { introduction: entry.introduction, thumbnailCrop: entry.thumbnailCrop });
  }
  collection.activeId = id;
  return collection;
}

export function openStudioSpace(store, id, resolution) {
  const localIds = new Set(store.listCompositions().map(item => item.id));
  if (localIds.has(id)) return store.switchComposition(id);
  const document = ['RESOLVED', 'STALE'].includes(resolution?.status)
    && matchingDocument(resolution.document, store.getProfileAddress());
  const published = new Map(document ? publishedCompositions(document).map(entry => [entry.id, entry]) : []);
  if (!published.has(id)) throw new Error('This work has no editable canvas in this workspace.');

  // Recover only this work and its missing linked sources, even for cyclic links.
  const required = new Set([id]);
  const recovered = [];
  for (const key of required) {
    const entry = published.get(key);
    if (localIds.has(key) || !entry) continue;
    const { name, introduction, thumbnailCrop } = entry;
    recovered.push({ id: key, name, introduction, thumbnailCrop, draft: restoreCompositionDraft(document, entry) });
    for (const link of entry.content.links || []) {
      for (const ref of [link.destination, link.source, link.controller, ...Object.values(link.sources || {})]) {
        if (ref?.profileAddress === document.profile.address) required.add(ref.compositionId);
      }
    }
  }
  return store.switchComposition(id, { recovered });
}
