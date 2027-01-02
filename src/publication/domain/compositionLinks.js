import { isRecord as object } from '../../app/recordValidation.js';
import { exact } from '../../studio/text/domain/article.js';

const id = (value, prefix) => typeof value === 'string' && new RegExp(`^${prefix}:[A-Za-z0-9_-]{1,80}$`, 'u').test(value);
// A source names one work or text in a scape, or, without a moduleId, the
// whole scape: a scape tile.
export function validPresentationReference(value, destination = false) {
  const part = destination ? 'cameraPointId' : 'moduleId';
  const prefix = destination ? 'camera-point' : '(?:image|text)';
  return exact(value, ['profileAddress', 'compositionId'], [part])
    && /^0x[0-9a-f]{40}$/u.test(value.profileAddress)
    && id(value.compositionId, 'composition')
    && (!Object.hasOwn(value, part) || id(value[part], prefix));
}

// The scape a cell shows as a tile, as a link, or null.
export function cellScape(composition, cell) {
  const link = cell.content && composition.links?.find(item => item.id === cell.content);
  return link && !link.source.moduleId ? link : null;
}
// The ids of the scapes placed on this one.
export function placedScapes(composition) {
  const placed = (composition?.cells || []).map(cell => cellScape(composition, cell)).filter(Boolean);
  return [...new Set(placed.map(link => link.source.compositionId))];
}
// Every scape reached from these through tiles, theirs included, each once.
export function reachedScapes(ids, readComposition) {
  const reached = new Set();
  const visit = id => {
    if (reached.has(id)) return;
    reached.add(id);
    placedScapes(readComposition(id)).forEach(visit);
  };
  ids.forEach(visit);
  return [...reached];
}

export function validCompositionLinks(links) {
  if (!Array.isArray(links) || links.length > 32) return false;
  const ids = new Set();
  return links.every(link => {
    if (!object(link) || !id(link.id, 'link') || ids.has(link.id)) return false;
    ids.add(link.id);
    if (link.destination !== null && !validPresentationReference(link.destination, true)) return false;
    return link.kind === 'source' && exact(link, ['id', 'kind', 'source', 'destination']) && validPresentationReference(link.source);
  });
}

// Referential checks run against the final publication, after selective canvas
// updates have been assembled. A link never adds a private canvas to publication.
export function compositionLinkProblems(composition, snapshot) {
  const entry = ref => ref.profileAddress === snapshot.profileAddress.toLowerCase() && snapshot.entries.find(item => item.id === ref.compositionId);
  const source = ref => {
    const draft = entry(ref)?.draft;
    if (!draft) return false;
    const native = draft;
    const image = native.imageModules?.find(item => item.id === ref.moduleId);
    if (image) return Boolean(image.artwork);
    const text = native.texts?.find(item => item.id === ref.moduleId);
    return Boolean(text);
  };
  const draftOf = id => snapshot.entries.find(item => item.id === id)?.draft;
  const containsItself = id => reachedScapes(placedScapes(draftOf(id)), draftOf).includes(id);
  const used = (composition?.links || []).filter(link => composition.cells.some(region => region.content === link.id));
  return used.flatMap(link => {
    if (!link.source.moduleId) {
      const { compositionId } = link.source;
      if (!entry(link.source)) return [{ id: link.id, reason: 'A scape placed on this page is not in this publication.' }];
      return containsItself(compositionId) ? [{ id: link.id, reason: 'A scape placed on this page contains itself.' }] : [];
    }
    const destination = link.destination && entry(link.destination)?.draft;
    if (link.destination && (!destination || link.destination.cameraPointId && !destination.cameraPoints?.points.some(item => item.id === link.destination.cameraPointId)))
      return [{ id: link.id, reason: 'The linked canvas or camera point is not in this publication.' }];
    return source(link.source) ? [] : [{ id: link.id, reason: 'Linked content is not in this publication.' }];
  });
}

// Where a cell of the Profile page leads: a folder, which is a scape with one of
// its works on the tile. Also while it is empty.
export const folderIn = (page, cell) => cell.scapeWork ? cellScape(page, cell)?.source.compositionId || null : null;
export const folderIds = page => (page?.cells || []).map(cell => folderIn(page, cell)).filter(Boolean);
