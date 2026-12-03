import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { editWorkbenchGroups } from '../../studio/saving/workbenchGroupSession.js';
import { addShape } from '../../studio/shape/shapeSession.js';
import { buildCompositionDocument, profileDocumentFromComposition } from './profileDocumentBuilder.js';
import { validateCompositionDocument, parseProfileDocumentJson } from './profileDocumentValidation.js';
import { canonicalSerializeProfileDocument, profileDocumentCanonicalHash } from './profileDocumentSerialization.js';
import { reconcileStudioDraftFromProfileDocument } from './profileDocumentReconciliation.js';

const profile = `0x${'1'.repeat(40)}`;
const publish = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft });
function fixture() {
  const values = new Map(); let fail = false;
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); values.set(key, value); } };
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  const a = addShape(store, profile), b = addShape(store, profile), c = addShape(store, profile);
  const create = (name, memberIds) => editWorkbenchGroups(store, profile, { type: 'create', name, memberIds });
  const edit = (id, type, values) => editWorkbenchGroups(store, profile, { id, type, expected: store.getDraft().canvasGroups.find(group => group.id === id), ...values });
  return { store, a, b, c, create, edit, fail: value => { fail = value; } };
}

test('groups are private by default and preserve old canonical bytes; visibility is explicit and undoable', () => {
  const f = fixture(), before = publish(f.store.getDraft());
  const id = f.create('Secret studio notes', [f.a, f.b]);
  assert.equal(canonicalSerializeProfileDocument(profileDocumentFromComposition(publish(f.store.getDraft()))), canonicalSerializeProfileDocument(profileDocumentFromComposition(before)));
  f.edit(id, 'visibility', { visibility: 'PUBLIC' });
  const after = publish(f.store.getDraft());
  assert.equal(after.canvasGroups[0].name, 'Secret studio notes');
  assert.notEqual(profileDocumentCanonicalHash(profileDocumentFromComposition(before)), profileDocumentCanonicalHash(profileDocumentFromComposition(after)));
  assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(profileDocumentFromComposition(after))), profileDocumentFromComposition(after));
  assert.ok(f.store.undo()); assert.deepEqual(publish(f.store.getDraft()), before);
  assert.ok(f.store.redo()); assert.deepEqual(publish(f.store.getDraft()), after);
  const saved = f.store.getDraft(), history = f.store.getHistory();
  f.fail(true); assert.throws(() => f.edit(id, 'visibility', { visibility: 'PRIVATE' }), /could not be saved/);
  assert.deepEqual(f.store.getDraft(), saved); assert.deepEqual(f.store.getHistory(), history);
  f.fail(false); assert.throws(() => f.edit(id, 'visibility', { visibility: 'everyone' }));
});

test('public groups include only projected members and never leak private groups, private member names or empty groups', () => {
  const f = fixture(), mixed = f.create('Public story', [f.a, f.b]);
  f.create('Private notebook', [f.c]); f.edit(mixed, 'visibility', { visibility: 'PUBLIC' });
  f.edit(mixed, 'position', { position: { left: 450, top: 600 } });
  const draft = f.store.getDraft();
  draft.shapes.find(shape => shape.id === f.b).visibility = 'PRIVATE';
  draft.shapes.find(shape => shape.id === f.b).name = 'Secret member';
  const published = publish(draft), json = canonicalSerializeProfileDocument(profileDocumentFromComposition(published));
  assert.deepEqual(published.canvasGroups, [{ id: mixed, name: 'Public story', visibility: 'PUBLIC', memberIds: [f.a], position: { left: 450, top: 600 } }]);
  for (const secret of ['Private notebook', 'Secret member', f.b]) assert.equal(json.includes(secret), false);
  const before = structuredClone(draft); publish(draft); assert.deepEqual(draft, before);
  draft.shapes.find(shape => shape.id === f.a).visibility = 'PRIVATE';
  assert.equal(Object.hasOwn(publish(draft), 'canvasGroups'), false, 'no eligible members means no published title or preview');
});

test('strict public validation rejects private, empty, overlapping, unknown and malformed groups', () => {
  const f = fixture(), id = f.create('Public story', [f.a]); f.edit(id, 'visibility', { visibility: 'PUBLIC' });
  const published = publish(f.store.getDraft()), good = published.canvasGroups[0];
  for (const groups of [null, {}, [{ ...good, visibility: 'PRIVATE' }], [{ ...good, visibility: undefined }],
    [{ ...good, memberIds: [] }], [{ ...good, memberIds: ['shape:missing'] }], [{ ...good, memberIds: [f.a, f.a] }],
    [good, { ...good, id: 'canvas-group:second' }], [{ ...good, position: { left: 4000, top: -16385 } }], [{ ...good, privateCount: 99 }]]) {
    assert.equal(validateCompositionDocument({ ...published, canvasGroups: groups }).valid, false);
  }
  assert.equal(validateCompositionDocument({ ...published, canvasGroups: [] }).valid, true);
});

test('public groups contain only published members', () => {
  const f = fixture();
  const id = f.create('Mixed visibility', [f.b, f.a]); f.edit(id, 'visibility', { visibility: 'PUBLIC' });
  const draft = f.store.getDraft();
  draft.shapes.find(shape => shape.id === f.b).visibility = 'PRIVATE';
  const published = publish(draft);
  assert.deepEqual(published.canvasGroups[0].memberIds, [f.a]);
  assert.equal(validateCompositionDocument(published).valid, true);
});

test('restore retains private organization and private members without promoting them into a public snapshot', () => {
  const f = fixture(), publicId = f.create('Public story', [f.a, f.b]), privateId = f.create('Local notes', [f.c]);
  f.edit(publicId, 'visibility', { visibility: 'PUBLIC' });
  const current = f.store.getDraft(); current.shapes.find(shape => shape.id === f.b).visibility = 'PRIVATE';
  const published = publish(current), restored = reconcileStudioDraftFromProfileDocument(published, current);
  assert.deepEqual(restored.canvasGroups.find(group => group.id === publicId).memberIds, [f.a, f.b]);
  assert.deepEqual(restored.canvasGroups.find(group => group.id === privateId), current.canvasGroups.find(group => group.id === privateId));
  assert.deepEqual(publish(restored).canvasGroups, published.canvasGroups);
  const fresh = reconcileStudioDraftFromProfileDocument(published);
  assert.deepEqual(fresh.canvasGroups, published.canvasGroups);
  const hidden = structuredClone(current); hidden.canvasGroups[0].visibility = 'PRIVATE';
  const protectedRestore = reconcileStudioDraftFromProfileDocument(published, hidden);
  assert.deepEqual(protectedRestore.canvasGroups.find(group => group.id === publicId), hidden.canvasGroups[0]);
  assert.equal(Object.hasOwn(publish(protectedRestore), 'canvasGroups'), false);
  const without = structuredClone(published); delete without.canvasGroups;
  const withdrawn = reconcileStudioDraftFromProfileDocument(without, current);
  assert.equal(withdrawn.canvasGroups.find(group => group.id === publicId).visibility, 'PRIVATE');
  assert.deepEqual(current.canvasGroups[0].memberIds, [f.a, f.b]);
});

test('restoring a public regrouping transfers public members while keeping withdrawn local groups private', () => {
  const f = fixture(), oldId = f.create('Old public group', [f.a, f.b]);
  f.edit(oldId, 'visibility', { visibility: 'PUBLIC' });
  const current = f.store.getDraft(), document = publish(current);
  document.canvasGroups = [{ id: 'canvas-group:new', name: 'New route', visibility: 'PUBLIC', memberIds: [f.a, f.b] }];
  const restored = reconcileStudioDraftFromProfileDocument(document, current);
  assert.deepEqual(restored.canvasGroups.find(group => group.id === 'canvas-group:new'), document.canvasGroups[0]);
  assert.deepEqual(restored.canvasGroups.find(group => group.id === oldId).memberIds, []);
  assert.equal(restored.canvasGroups.find(group => group.id === oldId).visibility, 'PRIVATE');
  assert.deepEqual(publish(restored).canvasGroups, document.canvasGroups);
});

test('restore fails without dropping private groups when the combined group limit would be exceeded', () => {
  const f = fixture(), id = f.create('Published route', [f.a]); f.edit(id, 'visibility', { visibility: 'PUBLIC' });
  const document = publish(f.store.getDraft()), current = f.store.getDraft();
  current.canvasGroups = Array.from({ length: 32 }, (_, i) => ({ id: 'canvas-group:private-' + i, name: 'Local ' + i, memberIds: [] }));
  const before = structuredClone(current);
  assert.throws(() => reconcileStudioDraftFromProfileDocument(document, current), /32-group limit/);
  assert.deepEqual(current, before);
});
