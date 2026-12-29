import { publishedCompositions } from '../domain/publishedCompositions.js';
import { PROFILE_DETAILS } from '../domain/onlineBasis.js';
import { compositionSaveError } from '../../studio/editor/compositionActions.js';
import { takePublishedScapes } from '../../studio/saving/domain/takePublishedScapes.js';
import { reconcileCompositionCells } from '../../studio/composition/compositionEditorDocument.js';
import { cellScape } from '../domain/compositionLinks.js';
import { reconcileRemovedSpaceMembers } from '../../studio/saving/domain/canvasGroups.js';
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
    const draft = onlineDraft(document, entry, withoutLeftovers(own.draft, entry.content));
    const keepsOwn = edited.includes(id) || losesPrivateWork(own.draft, draft);
    return { id, name, introduction, thumbnailCrop, draft, ...(keepsOwn && { copyName: copyName(own.name) }) };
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
// What was public here belonged to the version that goes, so it goes first: a
// cell that shows a folder online cannot also hold the work that was in it here,
// not even private work. That stays in the copy.
function withoutLeftovers(own, online) {
  const placed = PLACED.flatMap(key => own[key] || []);
  const hiddenCells = new Set(placed.filter(item => item.visibility === 'PRIVATE').map(item => item.id));
  const hiddenWork = new Set((own.cells || []).filter(cell => hiddenCells.has(cell.id)).flatMap(cell => cell.members));
  const stays = new Set(PLACED.flatMap(key => online[key] || []).map(item => item.id));
  const filled = new Set((online.cells || []).filter(cell => cellScape(online, cell)).map(cell => cell.id));
  const noRoom = new Set((own.cells || []).filter(cell => filled.has(cell.id)).flatMap(cell => cell.members));
  const gone = new Set(placed.filter(item => !stays.has(item.id)
    && (noRoom.has(item.id) || item.visibility === 'PUBLIC' && !hiddenWork.has(item.id))).map(item => item.id));
  const next = { ...own, ...withoutOldNotes(own, online), canvas: { ...own.canvas } };
  if (!gone.size) return next;
  for (const key of PLACED) {
    if (!own[key]) continue;
    next[key] = own[key].filter(item => !gone.has(item.id));
    if (next.canvas[key]) next.canvas[key] = next.canvas[key].filter(item => !gone.has(item.id));
  }
  return reconcileCompositionCells(own, reconcileRemovedSpaceMembers(own, next));
}

function withoutOldNotes({ cameraPoints }, online) {
  if (!cameraPoints) return {};
  const stays = new Set((online.cameraPoints?.points || []).map(point => point.id));
  const points = cameraPoints.points.filter(point => point.visibility === 'PRIVATE' || stays.has(point.id));
  const startId = points.some(point => point.id === cameraPoints.startId) ? cameraPoints.startId : null;
  return { cameraPoints: { ...cameraPoints, points, startId } };
}

// Private work goes with its cell when that cell is gone online.
function losesPrivateWork(own, taken) {
  const kept = new Set(PLACED.flatMap(key => taken[key] || []).map(item => item.id));
  return PLACED.flatMap(key => own[key] || []).some(item => item.visibility === 'PRIVATE' && !kept.has(item.id));
}
