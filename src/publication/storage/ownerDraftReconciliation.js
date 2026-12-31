import { normalizeProfileAddress } from '../../library/config.js';
import { reconcileStudioDraftFromProfileDocument as createOwnerDraftFromPublishedProfile, restoreSharedProfile } from '../domain/profileDocumentReconciliation.js';
import { assertValidProfileDocument } from '../domain/profileDocumentValidation.js';
import { canReplaceInvalidPublication } from '../domain/canReplaceInvalidPublication.js';
import { compositionDocument, publishedCompositions } from '../domain/publishedCompositions.js';
import { compositionSaveError } from '../../studio/editor/compositionActions.js';
import { createCompositionCollection, appendComposition, LANDING_ID } from '../../studio/saving/domain/compositionCollection.js';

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

export const publicationOf = (resolution, profileAddress) => ['RESOLVED', 'STALE'].includes(resolution?.status)
  ? matchingDocument(resolution.document, profileAddress) : null;

// The published scapes as drafts, to show ones this device does not hold.
// `status` tells an empty publication from one that is not (yet) readable.
export function readPublishedScapes(resolution, profileAddress) {
  const document = publicationOf(resolution, profileAddress);
  if (document) return { status: 'ready', scapes: publishedCompositions(document).map(entry => ({
    id: entry.id, name: entry.name, introduction: entry.introduction || '',
    thumbnailCrop: entry.thumbnailCrop || null, draft: restoreCompositionDraft(document, entry) })) };
  if (resolution?.busy || resolution?.status === 'LOADING') return { status: 'loading', scapes: [] };
  const nothingPublished = resolution?.status === 'UNAVAILABLE' && resolution.address === normalizeProfileAddress(profileAddress);
  return { status: nothingPublished ? 'ready' : 'failed', scapes: [] };
}

export function openStudioSpace(store, id, resolution) {
  if (store.listCompositions().some(item => item.id === id)) return store.switchComposition(id);
  const recovered = missingScapes(store, id, resolution);
  return takeAlong(store, resolution, recovered, () => store.switchComposition(id, { recovered }));
}

// Remembers which publication the recovered scapes come from. A device without
// saved work takes the profile details from there too. The comparison loads when
// it is needed, so what is here now is read first. Should the tab close before
// that, Inscape only knows less and asks more.
function takeAlong(store, resolution, recovered, save) {
  const ids = recovered.map(item => item.id);
  const withDetails = store.getRecordState().status === 'absent';
  const saved = save();
  const profileAddress = store.getProfileAddress(), document = publicationOf(resolution, profileAddress);
  if (saved && document && (ids.length || withDetails)) {
    const scapes = store.listCompositions().map(item => store.readComposition(item.id));
    import('./scapesOnline.js').then(({ rememberTaken, PROFILE_DETAILS }) =>
      rememberTaken(profileAddress, scapes, document, withDetails ? [...ids, PROFILE_DETAILS] : ids)).catch(() => {});
  }
  return saved;
}

// A new scape carries the maker's profile details, and Publish sends those along
// when they differ. On a device without drafts they come from the publication,
// or the first scape made there would replace them with empty ones.
function publishedProfile(resolution, profileAddress) {
  const document = publicationOf(resolution, profileAddress);
  return document ? restoreSharedProfile(document) : undefined;
}

// Making a first scape or Profile page needs to know what is online. When that
// could not be read before, it is read again here.
export async function knownPublication(store, resolution, readAgain) {
  const { status } = readPublishedScapes(resolution, store.getProfileAddress());
  return status === 'ready' ? resolution : await readAgain?.() ?? resolution;
}

export function createScape(store, name, { resolution }) {
  const profileAddress = store.getProfileAddress();
  const known = readPublishedScapes(resolution, profileAddress).status === 'ready'
    || canReplaceInvalidPublication(resolution, profileAddress);
  if (store.getRecordState().status === 'absent' && !known)
    throw new Error('Inscape could not check yet what you already published. Try again in a moment.');
  const id = takeAlong(store, resolution, [],
    () => store.createComposition(name, { published: publishedProfile(resolution, profileAddress) }));
  if (!id) throw compositionSaveError(store);
  return id;
}

// The id of the maker's Profile page, made here only when there is none yet.
// While the publication is unknown a new one could later replace a published page.
export function ensureProfilePage(store, resolution) {
  if (store.listCompositions().some(item => item.id === LANDING_ID)) return LANDING_ID;
  const { status, scapes } = readPublishedScapes(resolution, store.getProfileAddress());
  if (scapes.some(scape => scape.id === LANDING_ID)) return LANDING_ID;
  if (status !== 'ready') throw new Error('Inscape could not check yet whether you already have a Profile page. Try again in a moment.');
  const id = takeAlong(store, resolution, [],
    () => store.createLanding({ published: publishedProfile(resolution, store.getProfileAddress()) }));
  if (!id) throw compositionSaveError(store);
  return id;
}

// Brings a published scape onto this device beside the open one, which stays
// open with its history: a page can then show it, also offline and in a backup.
export function recoverPublishedScape(store, id, resolution) {
  const recovered = missingScapes(store, id, resolution);
  return takeAlong(store, resolution, recovered, () => store.addRecoveredScapes(recovered));
}

// With `replacing` the scape itself is here already, but maybe not what its
// online version is linked with.
export function missingScapes(store, id, resolution, replacing = false) {
  const localIds = new Set(store.listCompositions().map(item => item.id));
  const document = publicationOf(resolution, store.getProfileAddress());
  const published = new Map(document ? publishedCompositions(document).map(entry => [entry.id, entry]) : []);
  if (!published.has(id)) throw new Error('This scape cannot be opened for editing here.');

  // Recover only this work and its missing linked sources, even for cyclic links.
  const required = new Set([id]);
  const recovered = [];
  for (const key of required) {
    const entry = published.get(key);
    const replaced = replacing && key === id;
    if (localIds.has(key) && !replaced || !entry) continue;
    const { name, introduction, thumbnailCrop } = entry;
    if (!replaced) recovered.push({ id: key, name, introduction, thumbnailCrop, draft: restoreCompositionDraft(document, entry) });
    for (const link of entry.content.links || []) {
      for (const ref of [link.destination, link.source, link.controller, ...Object.values(link.sources || {})]) {
        if (ref?.profileAddress === document.profile.address) required.add(ref.compositionId);
      }
    }
  }
  return recovered;
}
