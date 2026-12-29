import { compareWithOnline, basisWithSent, fingerprint, publicationId, PROFILE_DETAILS } from '../domain/onlineBasis.js';
import { compositionDocument, publishedCompositions } from '../domain/publishedCompositions.js';
import { reconcileStudioDraftFromProfileDocument, restoreSharedProfile } from '../domain/profileDocumentReconciliation.js';
import { readOnlineBasis, saveOnlineBasis } from './onlineBasisStorage.js';

export { PROFILE_DETAILS };

// Here the links of tiles stand in the order they were made, online in the order
// of the tiles. That is no difference.
const inOrder = links => links?.length ? [...links].sort((a, b) => a.id < b.id ? -1 : 1) : null;

const scapeFingerprint = ({ name, introduction, thumbnailCrop }, content) =>
  fingerprint({ name, introduction: introduction || '', thumbnailCrop: thumbnailCrop || null,
    content: { ...content, links: inOrder(content.links) } });
const sharedFingerprint = ({ identityPresentation, companions }) =>
  fingerprint({ identityPresentation, companions: companions?.length ? companions : null });
const contentOf = ({ profileAddress: _address, draftVersion: _version, identityPresentation: _identity, companions: _companions, ...content }) => content;

// The online version of a scape as a draft. What is private here never went
// online, so it stays.
export const onlineDraft = (document, entry, draft) =>
  reconcileStudioDraftFromProfileDocument(compositionDocument(document, entry), draft);

export function onlineProfileDetails(document, shared) {
  const online = restoreSharedProfile(document);
  const privateDocks = (shared.companions || []).filter(dock => dock.visibility === 'PRIVATE'
    && !online.companions?.some(item => item.id === dock.id));
  const companions = [...(online.companions || []), ...structuredClone(privateDocks)];
  return { ...online, ...(companions.length || shared.companions ? { companions } : {}) };
}

function agrees(read) {
  try { return read(); } catch { return false; }
}

export const scapesHere = store => store.listCompositions().map(({ id }) => store.readComposition(id));

function scapeItems(scapes, document) {
  const online = new Map(publishedCompositions(document).map(entry => [entry.id, entry]));
  const items = scapes.map(scape => {
    const entry = online.get(scape.id);
    const local = scapeFingerprint(scape, contentOf(scape.draft));
    return { id: scape.id, local, online: entry ? scapeFingerprint(entry, entry.content) : null,
      same: () => agrees(() => scapeFingerprint(entry, contentOf(onlineDraft(document, entry, scape.draft))) === local) };
  });
  if (!scapes.length) return items;
  const shared = scapes[0].draft, local = sharedFingerprint(shared);
  return [...items, { id: PROFILE_DETAILS, local, online: sharedFingerprint(document),
    same: () => agrees(() => sharedFingerprint(onlineProfileDetails(document, shared)) === local) }];
}

// Compares what this device holds with a publication that was just read.
// `unchangedIds` are known to be the same, from a closer comparison.
export function compareScapes(store, document, unchangedIds) {
  return compare(store.getProfileAddress(), scapesHere(store), document, unchangedIds);
}

function compare(profileAddress, scapes, document, unchangedIds = []) {
  const items = scapeItems(scapes, document).map(item => unchangedIds.includes(item.id) ? { ...item, same: () => true } : item);
  return { items, ...compareWithOnline(readOnlineBasis('scapes', profileAddress), items, publicationId(document)) };
}

export function rememberComparison(profileAddress, { basis }) {
  saveOnlineBasis('scapes', profileAddress, basis);
}

// These were just taken from this publication. `scapes` is what this device held
// right after that.
export function rememberTaken(profileAddress, scapes, document, ids) {
  const { items, basis } = compare(profileAddress, scapes, document);
  const taken = items.filter(item => ids.includes(item.id) && item.online !== null)
    .map(({ id, local, online }) => [id, { publication: publicationId(document), online, local }]);
  rememberComparison(profileAddress, { basis: { ...basis, items: { ...basis.items, ...Object.fromEntries(taken) } } });
}

// Written before the wallet opens: the tab can close before LUKSO confirms.
export function rememberSent(profileAddress, { items, basis }, chosenIds, snapshot) {
  rememberComparison(profileAddress, { basis: basisWithSent(basis, items, chosenIds, publicationId(snapshot)) });
}
