import { publishedCompositions, compositionDocument } from '../publication/domain/publishedCompositions.js';
import { resolveCameraPoint } from '../studio/saving/domain/cameraPoints.js';

// Call only after document verification. The assembled publication is the sole
// source, including retained versions of canvases excluded from this update.
export function publishedPresentationSnapshot(document) {
  return Object.freeze({ kind: 'published', profileAddress: document.profile.address.toLowerCase(),
    revision: `${document.documentId}:${document.revision}`, stale: false,
    entries: Object.freeze(publishedCompositions(document).map(entry => Object.freeze({
      ...entry, draft: { ...compositionDocument(document, entry), profileAddress: document.profile.address },
    }))),
  });
}

// What Studio shows: every scape once, the drafts on this device first, then
// those that are only published. A page can show a scape of either kind.
export function studioPresentationSnapshot(local, published, loading = false) {
  const localIds = new Set(local.entries.map(entry => entry.id));
  return { ...local, loading,
    entries: [...local.entries, ...(published?.entries || []).filter(entry => !localIds.has(entry.id))] };
}

const unavailable = reason => ({ status: 'unavailable', reason });
function canvasSource(snapshot, reference) {
  if (!snapshot || !reference || reference.profileAddress?.toLowerCase() !== snapshot.profileAddress?.toLowerCase())
    return unavailable('profile');
  const entry = snapshot.entries.find(entry => entry.id === reference.compositionId);
  return entry ? { status: 'ready', entry, stale: snapshot.stale } : unavailable('canvas');
}

// Showing a source and opening a camera point are intentionally separate APIs.
export function resolvePresentationSource(snapshot, reference) {
  const result = canvasSource(snapshot, reference);
  if (result.status !== 'ready') return result;
  const { draft } = result.entry, id = reference.moduleId;
  if (!id) return { ...result, kind: 'scape' };
  const native = draft;
  const image = native.imageModules?.find(record => record.id === id);
  if (image) {
    return image.artwork ? { ...result, kind: 'image', record: image, artwork: image.artwork } : unavailable('image');
  }
  const text = native.texts?.find(record => record.id === id);
  return text ? { ...result, kind: 'text', record: text, article: text.article } : unavailable('module');
}

export function resolvePresentationDestination(snapshot, reference) {
  const result = canvasSource(snapshot, reference);
  if (result.status !== 'ready' || !reference.cameraPointId) return result;
  const destination = result.entry.draft.cameraPoints?.points.find(item => item.id === reference.cameraPointId);
  return destination ? { ...result, destination, view: resolveCameraPoint(destination, result.entry.draft) } : unavailable('destination');
}
