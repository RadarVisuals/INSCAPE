import { compositionLinkProblems } from '../../../publication/domain/compositionLinks.js';
import { adoptSharedProfile, appendComposition, replaceCompositionDraft } from './compositionCollection.js';

// Puts published versions in the place of the scapes here. A `copyName` keeps
// the version that was here as a scape of its own.
export function takePublishedScapes(before, { replaced, recovered, shared }) {
  let next = before;
  for (const { id, name, introduction, thumbnailCrop, draft, copyName } of replaced) {
    if (copyName) next = withCopy(next, id, copyName);
    next = { ...replaceCompositionDraft(next, id, draft), shared: before.shared };
    next.compositions = next.compositions.map(item => item.id === id ? { ...item, name, introduction, thumbnailCrop } : item);
  }
  for (const { id, name, introduction, thumbnailCrop, draft } of recovered)
    next = appendComposition(next, id, name, draft, { introduction, thumbnailCrop });
  next = { ...next, activeId: before.activeId };
  if (shared) next = adoptSharedProfile(next, shared);
  assertLinksKept(before, next);
  return next;
}

const withScapeId = (ref, from, to) => ref?.compositionId === from ? { ...ref, compositionId: to } : ref;

function withCopy(collection, id, name) {
  const { content, id: _id, name: _name, ...details } = collection.compositions.find(item => item.id === id);
  const copyId = `composition:${globalThis.crypto.randomUUID()}`;
  const links = content.links?.map(link => ({ ...link,
    source: withScapeId(link.source, id, copyId), destination: withScapeId(link.destination, id, copyId) }));
  return appendComposition(collection, copyId, name, { ...content, ...(links && { links }) }, details);
}

// A link to a work that the online version no longer has would show nothing,
// and stop the next backup.
function assertLinksKept(before, next) {
  const known = brokenLinks(before).map(problem => problem.key);
  const added = brokenLinks(next).find(problem => !known.includes(problem.key));
  if (added) throw new Error(`“${added.name}” shows a work that is not in the online version. `
    + 'Take it off there first, or use the online version of both.');
}

function brokenLinks({ profileAddress, compositions }) {
  const entries = compositions.map(({ id, content }) => ({ id, draft: content }));
  return compositions.flatMap(({ id, name, content }) => compositionLinkProblems(content, { profileAddress, entries })
    .map(problem => ({ key: `${id}/${problem.id}`, name })));
}
