import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionActions } from './compositionActions.js';
import { createStudioDraftStore, studioDraftKey } from '../saving/studioDraftStore.js';
import { MAX_COMPOSITIONS } from '../saving/domain/compositionCollection.js';
import { addTextModule } from '../text/textSession.js';
import { createDefaultCanvasLayout, createTextPresentation } from '../../publication/domain/canvasLayout.js';
import { retainTextRecovery, clearTextRecovery, textRecoveryScope } from '../text/textEditRecovery.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { canvasLayoutKey } from '../saving/canvasLayoutKey.js';

const profile = `0x${'a'.repeat(40)}`;
test('leaving the workspace saves the live layout and revokes its editor', () => {
  const { root, store, actions, projection, faults, raw } = fixture();
  const before = raw(), activation = root.getActivation();
  faults.write = true;
  assert.throws(() => actions.leave(), /Could not save/);
  assert.equal(store.isCurrent(), true); assert.equal(raw(), before);
  faults.write = false;
  const release = store.guardSpaceTransition(() => 'Finish the gesture');
  assert.throws(() => actions.leave(), /Finish the gesture/); release();
  actions.leave();
  assert.deepEqual(root.readComposition(root.getCompositionId()).draft.canvas, projection.value);
  assert.equal(root.getActivation(), activation + 1);
  assert.equal(store.isCurrent(), false);
  root.switchComposition(root.getCompositionId());
  assert.notEqual(root.getCompositionScope(), store);
  assert.throws(() => actions.leave(), /cannot save/);
});
test('browsing saves geometry and enforces departure guards without revoking the mounted editor', () => {
  const { root, store, actions, projection, faults, raw } = fixture();
  const activation = root.getActivation(), before = raw();
  faults.write = true;
  assert.throws(() => actions.browse(), /Could not save/);
  assert.equal(raw(), before); assert.equal(store.isCurrent(), true);
  faults.write = false;
  const release = store.guardSpaceTransition(() => 'Finish the gesture');
  assert.throws(() => actions.browse(), /Finish the gesture/); release();
  actions.browse();
  assert.equal(root.getActivation(), activation);
  assert.equal(root.getCompositionScope(), store);
  assert.deepEqual(root.readComposition(root.getCompositionId()).draft.canvas, projection.value);
  actions.create('Another canvas');
  assert.equal(store.isCurrent(), false, 'opening a different document still revokes the old editor');
});
function fixture() {
  const records = new Map(), faults = { write: false, read: false };
  const storage = {
    getItem(key) { if (faults.read) throw Error('unavailable'); return records.get(key) ?? null; },
    setItem(key, value) { if (faults.write) throw Error('full'); records.set(key, value); },
    removeItem(key) { records.delete(key); },
  };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  addTextModule(root, profile);
  const draft = root.getDraft();
  draft.canvas = createDefaultCanvasLayout();
  draft.canvas.texts = [createTextPresentation(draft.texts[0].id, 0)];
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  const store = root.getCompositionScope();
  const projection = { value: store.getDraft().canvas, error: null };
  projection.value.texts[0].frame.left += 123;
  let flushes = 0;
  const options = { store, projection, flushLayout: () => { flushes++; return true; } };
  return { root, store, records, storage, faults, projection,
    actions: createCompositionActions(options),
    actionsWith: overrides => createCompositionActions({ ...options, ...overrides }),
    flushes: () => flushes,
    raw: () => records.get(studioDraftKey(profile)),
  };
}

test('renaming saves the visible layout and name together, including backup and reopening', () => {
  const { root, store, actions, storage, projection } = fixture();
  const history = store.getHistory(), activation = root.getActivation();
  actions.rename('  Lunar Desert  ');
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.listCompositions()[0].name, 'Lunar Desert');
  assert.deepEqual(reopened.getDraft().canvas, projection.value);
  assert.deepEqual(store.getBackupSnapshot().compositions[0].content.canvas, projection.value);
  assert.equal(root.getActivation(), activation, 'renaming does not remount the canvas');
  assert.deepEqual(store.getHistory(), history, 'renaming does not replace content Undo');
});

test('deleting a local canvas retains its neighbors, checks pending changes, and only departs after storage accepts it', () => {
  const { root, store, actions, actionsWith, storage, faults, raw } = fixture();
  const first = store.getCompositionId();
  const second = actions.create('Study'), third = root.createComposition('Another study');
  root.switchComposition(second);
  const scope = root.getCompositionScope(), remove = actionsWith({ store: scope, projection: { value: scope.getDraft().canvas } }).remove;
  const saved = raw(), survivor = root.readComposition(first), shared = JSON.parse(saved).shared;
  const removedLayout = canvasLayoutKey(profile, second);
  const retainedLayouts = [canvasLayoutKey(profile, first), canvasLayoutKey('0x' + 'b'.repeat(40), second)];
  for (const key of [removedLayout, ...retainedLayouts]) storage.setItem(key, 'cached layout');
  assert.throws(() => remove(third), /Reopen/);
  const release = scope.guardSpaceTransition(() => 'Finish the crop.');
  assert.throws(() => remove(second), /Finish the crop/);
  release();
  faults.write = true;
  assert.throws(() => remove(second), /Could not save/);
  assert.equal(raw(), saved); assert.ok(scope.isCurrent());
  assert.equal(storage.getItem(removedLayout), 'cached layout');
  faults.write = false;
  assert.equal(remove(second), third);
  assert.equal(storage.getItem(removedLayout), null);
  for (const key of retainedLayouts) assert.equal(storage.getItem(key), 'cached layout');
  assert.equal(scope.isCurrent(), false);
  assert.throws(() => remove(third), /cannot save/);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getCompositionId(), third);
  assert.equal(reopened.readComposition(second), null);
  assert.deepEqual(reopened.readComposition(first), survivor);
  assert.deepEqual(JSON.parse(raw()).shared, shared);
});

test('a local Grid link to the canvas prevents deletion', () => {
  const { root, actions, raw } = fixture();
  const added = actions.create('Linked canvas');
  root.switchComposition('composition:main');
  const linked = root.getDraft();
  const { version, ...layout } = createStudioComposition('grid');
  Object.assign(linked, layout);
  linked.cells[0].content = 'link:study';
  linked.links = [{ id: 'link:study', kind: 'source', destination: null,
    source: { profileAddress: profile, compositionId: added, moduleId: 'text:study' } }];
  assert.ok(root.commitCompletedOperation(linked, { expectedGeneration: root.getGeneration() }));
  root.switchComposition(added);
  const saved = raw();
  assert.throws(() => root.getCompositionScope().deleteComposition(added), /“Linked canvas” is still placed on “Scape 1”/);
  assert.equal(raw(), saved);
});

test('failed rename preserves name, layout and history, and retry commits both', () => {
  const { store, actions, faults, raw, projection } = fixture();
  const before = raw(), history = store.getHistory();
  faults.write = true;
  assert.throws(() => actions.rename('Lunar Desert'), /Could not save/);
  assert.equal(raw(), before);
  assert.deepEqual(store.getHistory(), history);
  faults.write = false;
  actions.rename('Lunar Desert');
  assert.equal(store.listCompositions()[0].name, 'Lunar Desert');
  assert.deepEqual(store.getDraft().canvas, projection.value);
});

test('creation captures the departing canvas and delayed actions cannot touch its replacement', () => {
  const { root, store, actions, raw, flushes, projection } = fixture();
  const first = store.getCompositionId();
  actions.create('Studies');
  const accepted = raw(), count = flushes();
  assert.notEqual(root.getCompositionId(), first);
  assert.deepEqual(root.getDraft().texts, []);
  assert.deepEqual(JSON.parse(accepted).compositions[0].content.canvas, projection.value);
  assert.throws(() => actions.rename('Late rename'), /cannot save/);
  assert.throws(() => actions.switchTo(root.getCompositionId()), /cannot save/);
  assert.equal(raw(), accepted);
  assert.equal(flushes(), count, 'obsolete commands cannot flush an old layout cache');
});

test('invalid names and the collection limit preserve saved content', () => {
  const { root, actions, actionsWith, raw } = fixture();
  const before = raw();
  for (const name of ['   ', 'a'.repeat(65), 'bad\u0000name']) {
    assert.throws(() => actions.create(name), /1–64/);
    assert.throws(() => actions.rename(name), /1–64/);
  }
  assert.equal(raw(), before);
  for (let index = 1; index < MAX_COMPOSITIONS; index++) root.createComposition(`Workbench ${index + 1}`);
  const full = raw();
  assert.throws(() => actionsWith({ store: root.getCompositionScope(),
    projection: { value: root.getDraft().canvas } }).create('Overflow'), /up to 30/);
  assert.equal(raw(), full);
});

test('preview, invalid layout and cache failures keep the current canvas and name', () => {
  const { actionsWith, raw } = fixture();
  const before = raw();
  assert.throws(() => actionsWith({ busy: true }).create('B'), /preview/);
  assert.throws(() => actionsWith({ projection: { value: null, error: 'Invalid live layout' } }).rename('A'), /Invalid live layout/);
  assert.throws(() => actionsWith({ flushLayout: () => false }).create('B'), /layout could not be saved/);
  assert.equal(raw(), before);
});

test('pending Text and registered unfinished edits still prevent departure', () => {
  const { store, actions, raw } = fixture();
  const scope = textRecoveryScope(profile, store.getDraft().texts[0].id), before = raw();
  retainTextRecovery(store, scope, { title: 'saved' }, { title: 'unsaved' }, 'write_failed');
  assert.throws(() => actions.create('B'), /unsaved changes/);
  assert.equal(raw(), before);
  clearTextRecovery(store, scope);
  const release = store.guardSpaceTransition(() => 'Finish the crop.');
  assert.throws(() => actions.create('B'), /Finish the crop/);
  assert.throws(() => actions.rename('A'), /Finish the crop/);
  assert.equal(raw(), before);
  release();
  actions.create('B');
});

test('external writes and read failures have distinct recovery messages and preserve saved bytes', () => {
  const { actions, records, faults, raw } = fixture();
  const other = JSON.parse(raw()); other.identityPresentation.alias = 'External edit';
  records.set(studioDraftKey(profile), JSON.stringify(other));
  const changed = raw();
  assert.throws(() => actions.rename('A'), /changed elsewhere/);
  assert.equal(raw(), changed);
  faults.read = true;
  assert.throws(() => actions.rename('A'), /could not be read/);
  assert.equal(raw(), changed);
});
