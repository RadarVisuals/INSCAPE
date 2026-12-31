import { LANDING_ID, isCompositionCollection, createCompositionCollection, projectCompositionDraft } from '../../studio/saving/domain/compositionCollection.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
import { assertValidProfileDocument } from './profileDocumentValidation.js';
import { compositionContent, compositionDetails, publishedCompositions, sharedProfileFields } from './publishedCompositions.js';
import { normalizeProfileAddress } from '../../library/config.js';
import { normalizeProfileDocument } from './profileDocumentFormat.js';
import { withCurrentAssetFacts, withKnownFacts } from './currentAssetFacts.js';
import { cellScape, reachedScapes } from './compositionLinks.js';
import { canonicalSerializeProfileDocument } from './profileDocumentSerialization.js';

import { canReplaceInvalidPublication } from './canReplaceInvalidPublication.js';
export { canReplaceInvalidPublication };

export function resolvePublicationBaseline(resolution, profileAddress, { replaceInvalid = false } = {}) {
  if (!resolution?.busy && resolution?.status === 'RESOLVED') {
    const document = assertValidProfileDocument(resolution.document);
    if (document.profile.address !== normalizeProfileAddress(profileAddress)) throw new Error('The publication must belong to this profile.');
    return document;
  }
  if (!resolution?.busy && resolution?.status === 'UNAVAILABLE') return null;
  if (canReplaceInvalidPublication(resolution, profileAddress)) {
    if (replaceInvalid) return null;
    throw new Error('Confirm replacement of the invalid publication before preparing changes.');
  }
  throw new Error(resolution && !resolution.busy
    ? 'What is online could not be read, so nothing can be published yet. Close this window and open it again to try again.'
    : 'Wait for the latest publication to be verified before preparing changes.');
}

// A publication replaces the whole Gallery document, so it must build on the
// publication that is live at the moment of sending: another device or tab may
// have published since this one prepared its changes. `latest` is a fresh read.
export function assertPublicationBaselineCurrent(latest, baseline, profileAddress) {
  if (latest?.busy) throw new Error('The latest publication could not be verified. Try again.');
  const changed = 'Gallery changed since this publication was prepared, perhaps on another device.'
    + ' Prepare the publication again.';
  if (latest?.status === 'RESOLVED') {
    if (!baseline || canonicalSerializeProfileDocument(latest.document) !== canonicalSerializeProfileDocument(baseline))
      throw new Error(changed);
    return;
  }
  if (baseline) throw new Error(latest?.status === 'UNAVAILABLE' || latest?.status === 'INVALID'
    ? changed : 'The latest publication could not be verified. Try again.');
  if (latest?.status !== 'UNAVAILABLE' && !canReplaceInvalidPublication(latest, profileAddress))
    throw new Error('The latest publication could not be verified. Try again.');
}

const canonical = value => JSON.stringify(value, function (key, item) {
  return item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]])) : item;
});
// Every local composition, built as it would be published.
export function compositionPublicationCandidates({ record, assetRecords, profile }) {
  const collection = isCompositionCollection(record) ? record : createCompositionCollection(record);
  return collection.compositions.map(item => {
    try {
      const document = buildCompositionDocument({ studioDraft: projectCompositionDraft(collection, item.id),
        profileAddress: collection.profileAddress, profileIdentity: profile, assetRecords });
      return { ...compositionDetails(item), content: compositionContent(document), document };
    } catch (error) { return { ...compositionDetails(item), error: error.message }; }
  });
}
// The folders on a page: its tiles that show one work of the scape behind them.
const folderIdsOn = content => (content?.cells || []).filter(cell => cell.scapeWork).map(cell => cellScape(content, cell)?.source.compositionId);
// The names of the folders on a page that have no work to show yet.
function emptyFolders(content, candidates) {
  const ids = folderIdsOn(content);
  return candidates.filter(({ id, content: folder }) => ids.includes(id) && folder && !folder.imageModules?.some(image => image.artwork?.asset))
    .map(item => item.name);
}
export function compositionPublicationChanges(candidates, previous, assetRecords) {
  const comparable = value => canonical(withKnownFacts(value, assetRecords));
  const published = previous ? publishedCompositions(previous) : [];
  const folders = folderIdsOn(candidates.find(item => item.id === LANDING_ID)?.content);
  return candidates.map(({ document, error, ...entry }) => {
    const before = published.find(item => item.id === entry.id);
    return { id: entry.id, name: entry.id === LANDING_ID ? 'Profile page' : entry.name, error, first: !before, folder: folders.includes(entry.id), emptyFolders: emptyFolders(entry.content, candidates),
      changed: Boolean(error) || comparable(before) !== comparable(entry) };
  });
}
// What Publish has ticked when it opens: work that is online and changed since,
// and the scape whose editor the maker came from. Other new drafts go online
// only when the maker ticks them.
// `held` work may be older than what is online, so it never gets a tick by itself.
export const ticksAtOpening = (changes, cameFrom, held = {}) => changes
  .filter(item => item.changed && !held[item.id] && (!item.first || item.id === cameFrom)).map(item => item.id);
// Whether the profile details or the shared Keeper differ from the published
// ones: the name, picture, aliases and the rest of the card, and the Keeper.
export function sharedProfileChanged(candidates, previous, assetRecords) {
  const current = candidates.find(item => item.document)?.document;
  if (!current || !previous) return Boolean(current);
  const shared = document => canonical(withKnownFacts([document.identityPresentation, document.companions ?? null], assetRecords));
  return shared(current) !== shared(previous);
}
// Published scapes keep the facts of an NFT (name, description, collection,
// creators, attributes) from the day they were published, so two scapes can
// describe the same NFT differently. Those facts are public LUKSO metadata,
// not the artist's design: the Library's current facts replace them in every
// scape, and an NFT the Library no longer holds takes the facts of its first use.

// The scapes to publish with these: every scape placed on them, and on those.
// A held one stays as it is online, unless it was chosen itself.
export function withPlacedScapes(candidates, ids, held = {}) {
  const goes = id => ids.includes(id) || !held[id];
  const content = id => goes(id) ? candidates.find(item => item.id === id)?.content : undefined;
  return reachedScapes(ids, content).filter(id => goes(id) && candidates.some(item => item.id === id));
}

export function buildCompositionPublication({ candidates, selectedIds, includeShared, previousDocument, assetRecords, held, exportedAt = new Date() }) {
  const previous = previousDocument ? assertValidProfileDocument(previousDocument) : null;
  if (!selectedIds.length && !includeShared) throw new Error('Select at least one changed scape or profile details.');
  if (new Set(selectedIds).size !== selectedIds.length || selectedIds.some(id => !candidates.some(item => item.id === id)))
    throw new Error('The selected scape is unavailable.');
  const publishedIds = withPlacedScapes(candidates, selectedIds, held);
  const selected = candidates.filter(item => publishedIds.includes(item.id));
  const invalid = selected.find(item => item.error);
  if (invalid) throw new Error(invalid.name + ': ' + invalid.error);
  const current = candidates.find(item => item.document)?.document;
  if (!current || previous && current.profile.address !== previous.profile.address) throw new Error('The publication must belong to this profile.');
  if (!previous && !includeShared) throw new Error('The first publication also needs profile details.');
  const compositions = previous ? publishedCompositions(previous) : [];
  for (const { document, ...entry } of selected) {
    const index = compositions.findIndex(item => item.id === entry.id);
    if (index < 0) compositions.push(entry); else compositions[index] = entry;
  }
  if (!compositions.length && !previous) throw new Error('Select a scape for the first publication.');
  return assertValidProfileDocument(normalizeProfileDocument(withCurrentAssetFacts({ ...structuredClone(sharedProfileFields(includeShared ? current : previous)),
    compositions: structuredClone(compositions),
    // Articles are published from Writing; here they stay as they are.
    ...(previous?.articles?.length && { articles: structuredClone(previous.articles) }),
    createdAt: previous?.createdAt || new Date(exportedAt).toISOString(), exportedAt: new Date(exportedAt).toISOString(),
    revision: (previous?.revision || 0) + 1 }, assetRecords)));
}

// Replaces the published articles and leaves everything else as it is online.
// Changes to scapes or profile details never go along unseen.
export function buildWritingPublication({ previousDocument, articles, exportedAt = new Date() }) {
  if (!previousDocument) throw new Error('Publish your Profile page first. Your articles stand beside it.');
  const { articles: _before, ...document } = assertValidProfileDocument(structuredClone(previousDocument));
  return assertValidProfileDocument(normalizeProfileDocument({ ...document,
    ...(articles.length && { articles: structuredClone(articles) }),
    revision: document.revision + 1, exportedAt: new Date(exportedAt).toISOString() }));
}

// The folders that go offline with the Profile page. They were made on that page,
// so nobody expects them to stay. One that also stands on work that stays online
// does not go: that work still shows it.
export function withFoldersOfPage(document, ids) {
  if (!ids.includes(LANDING_ID)) return ids;
  const online = publishedCompositions(document);
  const contentOf = id => online.find(item => item.id === id)?.content;
  const folders = folderIdsOn(contentOf(LANDING_ID)).filter(id => !ids.includes(id) && contentOf(id));
  const going = new Set([...ids, ...folders]);
  const kept = reachedScapes(online.map(item => item.id).filter(id => !going.has(id)), contentOf);
  return [...going].filter(id => ids.includes(id) || !kept.includes(id));
}

// This edit is based solely on the verified public revision. Pending local edits
// in Studio must never be published along with a Gallery removal.
export function buildGalleryRemoval(previousVerifiedDocument, compositionIds, exportedAt = new Date()) {
  const document = assertValidProfileDocument(previousVerifiedDocument);
  const ids = Array.isArray(compositionIds) ? compositionIds : [compositionIds];
  const selection = new Set(ids);
  if (!selection.size || selection.size !== ids.length) throw new Error('Select one or more distinct Gallery scapes.');
  if (ids.some(id => !document.compositions.some(item => item.id === id))) throw new Error('A selected scape is no longer in the published Gallery.');
  document.compositions = document.compositions.filter(item => !selection.has(item.id));
  document.revision++;
  document.exportedAt = new Date(exportedAt).toISOString();
  try {
    return assertValidProfileDocument(document);
  } catch (error) {
    const blockers = error.errors?.filter(issue => issue.code === 'unavailable_composition_link');
    if (blockers?.length) {
      const names = [...new Set(blockers.map(issue => issue.compositionName))].map(name => '“' + name + '”').join(', ');
      throw new Error(`Still placed on ${names}. Take it off there and publish that page first, or remove them together.`);
    }
    throw error;
  }
}
