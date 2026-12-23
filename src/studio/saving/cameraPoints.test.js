import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from './studioDraftStore.js';
import { addShape } from '../shape/shapeSession.js';
import { validCameraPoints, resolveCameraPoint, resolveCameraSpot } from './domain/cameraPoints.js';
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
const setCameraPoints = (store, next) => assert.ok(store.commitCompletedOperation({ ...store.getDraft(), cameraPoints: next },
  { expectedGeneration: store.getGeneration(), historyLabel: 'Edit camera points' }));
const publish = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: [] });

test('camera points create/edit/reorder/delete, undo and reload share completed draft operations', () => {
  const { store, storage } = fixture(), before = store.getDraft();
  setCameraPoints(store, { points: [], startId: null });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before); assert.ok(store.redo());
  let index = store.getDraft().cameraPoints;
  setCameraPoints(store, { ...index, points: [destination('one'), destination('two')], startId: 'camera-point:one' });
  index = store.getDraft().cameraPoints;
  setCameraPoints(store, { ...index, points: [...index.points].reverse() });
  index = store.getDraft().cameraPoints;
  setCameraPoints(store, { ...index, points: index.points.slice(0, 1), startId: null });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft().cameraPoints, index);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), store.getDraft());
});
test('following a group translates the authored view; resizing members does not refit it, missing groups retain fixed framing', () => {
  const { store } = fixture(); const id = addShape(store, profile);
  const draft = store.getDraft(); draft.canvasGroups = [{ id: 'canvas-group:test', name: 'Composition', memberIds: [id] }];
  const item = { ...destination('one'), follow: { groupId: 'canvas-group:test', anchorId: id, origin: { left: 120, top: 120 } } };
  draft.canvas.shapes[0].frame = { left: 420, top: 370, width: 2000, height: 1200 };
  assert.deepEqual(resolveCameraPoint(item, draft), { left: 400, top: 450, width: 800, height: 500 });
  assert.deepEqual(resolveCameraPoint(item, { ...draft, canvasGroups: [] }), item.view);
  assert.deepEqual(draft.canvas.shapes[0].frame, { left: 420, top: 370, width: 2000, height: 1200 });
});
test('publication filters private camera points and private group references, including the starting view; old documents load', () => {
  const { store } = fixture(); const old = publish(store.getDraft()), id = addShape(store, profile);
  setCameraPoints(store, { points: [], startId: null });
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
test('camera points reject malformed views, unknown fields and duplicate ids, and a failed save changes nothing', () => {
  const f = fixture(); setCameraPoints(f.store, { points: [], startId: null }); const index = f.store.getDraft().cameraPoints;
  for (const next of [{ ...index, points: [destination('a'), destination('a')] },
    { ...index, startId: 'camera-point:missing' }, { ...index, extra: true }, { ...index, open: true },
    { ...index, points: [{ ...destination('a'), view: { left: 0, top: 0, width: NaN, height: 20 } }] },
    { ...index, points: [{ ...destination('a'), follow: null }] }]) assert.equal(validCameraPoints(next, f.store.getDraft()), false);
  f.fail(true);
  assert.equal(f.store.commitCompletedOperation({ ...f.store.getDraft(), cameraPoints: { ...index, points: [destination('a')] } },
    { expectedGeneration: f.store.getGeneration() }), false);
  assert.deepEqual(f.store.getDraft().cameraPoints, index);
});

test('a tour of the camera points is checked, published and comes back with them', () => {
  const { store } = fixture();
  const points = { points: [destination('one'), destination('two')], startId: null, tour: { travel: 2, pause: 4 } };
  setCameraPoints(store, points);
  for (const tour of [{ travel: 0, pause: 1 }, { travel: 2, pause: -1 }, { travel: 2 }, { travel: 2, pause: 1, loop: true }])
    assert.equal(validCameraPoints({ ...points, tour }, store.getDraft()), false);
  const doc = publish(store.getDraft());
  assert.deepEqual(doc.cameraPoints.tour, { travel: 2, pause: 4 });
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(doc, store.getDraft()).cameraPoints.tour, { travel: 2, pause: 4 });
});
test('a note on a camera point is optional, short and kept as written', () => {
  const { store } = fixture(), withNote = note => ({ points: [{ ...destination('one'), note }], startId: null });
  setCameraPoints(store, withNote('Look at the eye.\nSomeone stands in it.'));
  assert.equal(publish(store.getDraft()).cameraPoints.points[0].note, 'Look at the eye.\nSomeone stands in it.');
  for (const note of ['', ' spaces ', 'x'.repeat(281), 'tab\there', null]) assert.equal(validCameraPoints(withNote(note), store.getDraft()), false);
});
test('a dot keeps its own spot and moves with the group its point follows; the notes share one colour', () => {
  const { store } = fixture(), spotted = { ...destination('one'), spot: { left: 150, top: 260 }, note: 'Here.' };
  setCameraPoints(store, { points: [spotted], startId: null, color: '#c00d0d' });
  const published = publish(store.getDraft()).cameraPoints;
  assert.equal(published.color, '#c00d0d'); assert.deepEqual(published.points[0].spot, spotted.spot);
  assert.deepEqual(resolveCameraSpot(spotted, {}), spotted.spot);
  const content = { canvasGroups: [{ id: 'canvas-group:a', memberIds: ['shape:a'], position: { left: 30, top: 40 } }] };
  assert.deepEqual(resolveCameraSpot({ ...spotted, follow: { groupId: 'canvas-group:a', anchorId: 'shape:a', origin: { left: 20, top: 20 } } }, content), { left: 160, top: 280 });
  for (const color of ['red', '#FFF', null]) assert.equal(validCameraPoints({ points: [], startId: null, color }, store.getDraft()), false);
});
