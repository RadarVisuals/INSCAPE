import { publishedCompositions } from '../domain/publishedCompositions.js';
import { PROFILE_DETAILS } from '../domain/onlineBasis.js';
import { compositionSaveError } from '../../studio/editor/compositionActions.js';
import { takePublishedScapes } from '../../studio/saving/domain/takePublishedScapes.js';
import { reconcileCompositionCells } from '../../studio/composition/compositionEditorDocument.js';
import { missingScapes, publicationOf } from './ownerDraftReconciliation.js';
import { compareScapes, onlineDraft, onlineProfileDetails, rememberTaken, scapesHere } from './scapesOnline.js';

const COPY_SUFFIX = ' (this device)';
const copyName = name => name.slice(0, 64 - COPY_SUFFIX.length).trimEnd() + COPY_SUFFIX;

// Puts the online version of these scapes, or of the profile details, in the
// place of the one here. A scape with work of its own stays as a copy beside it.
export function takeOnlineVersions(store, ids, resolution) {
  const document = publicationOf(resolution, store.getProfileAddress());
  if (!document) throw new Error('What is online could not be read. Try again in a moment.');
  const { edited } = compareScapes(store, document);
  const entries = publishedCompositions(document).filter(entry => ids.includes(entry.id));
  const replaced = entries.map(entry => {
    const own = store.readComposition(entry.id);
    const { id, name, introduction, thumbnailCrop } = entry;
    return { id, name, introduction, thumbnailCrop, draft: withoutLeftovers(onlineDraft(document, entry, own.draft), own.draft),
      ...(edited.includes(id) && { copyName: copyName(own.name) }) };
  });
  const missing = new Map(entries.flatMap(entry => missingScapes(store, entry.id, resolution, true)).map(item => [item.id, item]));
  const shared = ids.includes(PROFILE_DETAILS) ? onlineProfileDetails(document, store.getSnapshot()) : null;
  const saved = store.changeScapes(
    collection => takePublishedScapes(collection, { replaced, recovered: [...missing.values()], shared }),
    { replacedIds: entries.map(entry => entry.id), changeContext: Boolean(shared) || ids.includes(store.getCompositionId()) });
  if (!saved) throw compositionSaveError(store);
  rememberTaken(store.getProfileAddress(), scapesHere(store), document, [...ids, ...missing.keys()]);
}

const PLACED = ['texts', 'imageModules', 'shapes'];

// Reading the online version keeps everything it does not hold as private work.
// What was public here belonged to the version that goes, so it goes along.
function withoutLeftovers(taken, own) {
  const placed = PLACED.flatMap(key => own[key] || []);
  const hiddenCells = new Set(placed.filter(item => item.visibility === 'PRIVATE').map(item => item.id));
  const hiddenWork = new Set((own.cells || []).filter(cell => hiddenCells.has(cell.id)).flatMap(cell => cell.members));
  const publicHere = new Set(placed.filter(item => item.visibility === 'PUBLIC' && !hiddenWork.has(item.id)).map(item => item.id));
  const next = { ...taken, canvas: { ...taken.canvas } };
  for (const key of PLACED) {
    if (!taken[key]) continue;
    const gone = new Set(taken[key].filter(item => item.visibility === 'PRIVATE' && publicHere.has(item.id)).map(item => item.id));
    next[key] = taken[key].filter(item => !gone.has(item.id));
    if (next.canvas[key]) next.canvas[key] = next.canvas[key].filter(item => !gone.has(item.id));
  }
  return reconcileCompositionCells(taken, next);
}
