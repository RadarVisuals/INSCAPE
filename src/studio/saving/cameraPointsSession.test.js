import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from './studioDraftStore.js';
import { addShape } from '../shape/shapeSession.js';
import { editCameraPoints } from './cameraPointsSession.js';
import { validCameraPoints, resolveCameraPoint } from './domain/cameraPoints.js';
import { buildCompositionDocument } from '../../publication/domain/profileDocumentBuilder.js';
import { validateCompositionDocument } from '../../publication/domain/profileDocumentValidation.js';
import { reconcileStudioDraftFromProfileDocument } from '../../publication/domain/profileDocumentReconciliation.js';
const profile = `0x${'3'.repeat(40)}`;
function fixture() {
  const values = new Map(); let fail = false;
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); values.set(key, value); } };
  return { storage, fail: value => { fail = value; }, store: createStudioDraftStore({ profileAddress: profile, storage }) };
}
const destination = (id, visibility = 'PUBLIC') => ({ id: `camera-point:${id}`, name: id, visibility, view: { left: 100, top: 200, width: 800, height: 500 } });
const publish = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: [] });

test('camera points create/edit/reorder/delete, undo and reload share completed draft operations', () => {
  const { store, storage } = fixture(), before = store.getDraft();
  editCameraPoints(store, profile, store.getDraft().cameraPoints, { points: [], startId: null });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before); assert.ok(store.redo());
  let index = store.getDraft().cameraPoints;
  editCameraPoints(store, profile, index, { ...index, points: [destination('one'), destination('two')], startId: 'camera-point:one' });
  index = store.getDraft().cameraPoints;
  editCameraPoints(store, profile, index, { ...index, points: [...index.points].reverse() });
  index = store.getDraft().cameraPoints;
  editCameraPoints(store, profile, index, { ...index, points: index.points.slice(0, 1), startId: null });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft().cameraPoints, index);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), store.getDraft());
});
test('following a group translates the authored view; resizing members does not refit it, missing groups retain fixed framing', () => {
  const { store } = fixture(); const id = addShape(store, profile);
  const draft = store.getDraft(); draft.canvasGroups = [{ id: 'canvas-group:test', name: 'Composition', memberIds: [id] }];
  const item = { ...destination('one'), follow: { groupId: 'canvas-group:test', anchorId: id, origin: { left: 120, top: 120 } } };
  draft.canvas.shapes[0].window = { left: 420, top: 370, width: 2000, height: 1200 };
  assert.deepEqual(resolveCameraPoint(item, draft), { left: 400, top: 450, width: 800, height: 500 });
  assert.deepEqual(resolveCameraPoint(item, { ...draft, canvasGroups: [] }), item.view);
  assert.deepEqual(draft.canvas.shapes[0].window, { left: 420, top: 370, width: 2000, height: 1200 });
});
test('publication filters private camera points and private group references, including the starting view; old documents load', () => {
  const { store } = fixture(); const old = publish(store.getDraft()), id = addShape(store, profile);
  editCameraPoints(store, profile, store.getDraft().cameraPoints, { points: [], startId: null });
  const draft = store.getDraft();
  draft.canvasGroups = [{ id: 'canvas-group:private', name: 'Secret', memberIds: [id], visibility: 'PRIVATE' }];
  const privateLink = { ...destination('linked'), follow: { groupId: 'canvas-group:private', anchorId: id, origin: { left: 120, top: 120 } } };
  draft.cameraPoints = { ...draft.cameraPoints, points: [destination('public'), destination('secret', 'PRIVATE'), privateLink], startId: privateLink.id };
  assert.ok(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }));
  const doc = publish(store.getDraft());
  assert.deepEqual(doc.cameraPoints.points.map(item => item.name), ['public']);
  assert.equal(doc.cameraPoints.startId, null);
  assert.equal(JSON.stringify(doc).includes('Secret'), false);
  const restored = reconcileStudioDraftFromProfileDocument(doc, store.getDraft());
  assert.deepEqual(restored.cameraPoints.points.map(item => item.name), ['public', 'secret', 'linked']);
  assert.equal(restored.cameraPoints.points[1].visibility, 'PRIVATE');
  assert.ok(validateCompositionDocument(old).valid);
  assert.ok(reconcileStudioDraftFromProfileDocument(old, store.getDraft()).cameraPoints);
  const invalid = structuredClone(doc); invalid.cameraPoints.points[0].follow = privateLink.follow;
  assert.equal(validateCompositionDocument(invalid).valid, false);
});
test('camera points reject malformed views, unknown fields, duplicate ids and failed/stale saves atomically', () => {
  const f = fixture(); editCameraPoints(f.store, profile, f.store.getDraft().cameraPoints, { points: [], startId: null }); const index = f.store.getDraft().cameraPoints;
  for (const next of [{ ...index, points: [destination('a'), destination('a')] },
    { ...index, startId: 'camera-point:missing' }, { ...index, extra: true }, { ...index, open: true },
    { ...index, points: [{ ...destination('a'), view: { left: 0, top: 0, width: NaN, height: 20 } }] },
    { ...index, points: [{ ...destination('a'), follow: null }] }]) assert.equal(validCameraPoints(next, f.store.getDraft()), false);
  f.fail(true);
  const named = { ...index, points: [destination('a')] };
  assert.throws(() => editCameraPoints(f.store, profile, index, named));
  assert.deepEqual(f.store.getDraft().cameraPoints, index);
  f.fail(false); editCameraPoints(f.store, profile, index, named);
  assert.throws(() => editCameraPoints(f.store, profile, index, { ...index, startId: null }), /changed/);
  assert.throws(() => editCameraPoints(f.store, `0x${'9'.repeat(40)}`, f.store.getDraft().cameraPoints, index));
});
