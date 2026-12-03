import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore, studioDraftKey } from './studioDraftStore.js';
import { createBlankCompositionDraft } from './domain/studioDraft.js';
import { currentStudioDraft } from './domain/studioComposition.js';
import { createCompositionCollection, appendComposition, projectCompositionDraft } from './domain/compositionCollection.js';
import { saveSpaceLayout } from '../editor/spaceLayoutStorage.js';
import { addShape } from '../shape/shapeSession.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';

const profile = '0x' + 'c'.repeat(40);
function fixture(value) {
  const key = studioDraftKey(profile), data = new Map(value ? [[key, JSON.stringify(value)]] : []);
  let broken = false;
  const storage = { getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { if (broken) throw Error('Full'); data.set(key, value); }, removeItem: key => data.delete(key) };
  return { key, data, storage, fail: value => { broken = value; }, open: () => createStudioDraftStore({ profileAddress: profile, storage }) };
}
function freeDraft() {
  const state = fixture(), root = state.open();
  addShape(root, profile, { position: { left: -30, top: 80 }, size: { width: 200, height: 160 } });
  const draft = root.getDraft();
  delete draft.cells;
  return draft;
}

test('matching cached geometry is captured for every current free document and saved on the next operation', () => {
  const first = freeDraft(), second = freeDraft();
  const collection = appendComposition(createCompositionCollection(first), 'composition:second', 'Second', second);
  for (const item of collection.compositions) delete item.content.cells;
  const state = fixture(collection);
  const live = structuredClone(first.canvas);
  live.shapes[0].window.left = 570;
  assert.ok(saveSpaceLayout(profile, first, live, {}, state.storage, 'composition:main'));
  const raw = state.data.get(state.key), root = state.open();
  assert.deepEqual(root.readComposition('composition:main').draft.canvas.shapes, live.shapes);
  assert.deepEqual(root.readComposition('composition:second').draft.canvas.shapes, second.canvas.shapes);
  assert.equal(state.data.get(state.key), raw);
  assert.ok(root.renameComposition('Reopened'));
  const saved = JSON.parse(state.data.get(state.key));
  assert.deepEqual(projectCompositionDraft(saved, 'composition:main').canvas.shapes, live.shapes);
  assert.deepEqual(state.open().getBackupSnapshot(), root.getBackupSnapshot());
});

test('adoption is idempotent and keeps current window ordering and omitted optional geometry', () => {
  const current = currentStudioDraft(createBlankCompositionDraft(profile));
  delete current.canvas.area;
  delete current.canvas.shapes;
  assert.deepEqual(currentStudioDraft(current), current);
});

test('cell member locks apply at the shared storage boundary as well as the editor', () => {
  const state = fixture(), root = state.open(), scope = createCompositionEditorScope(root);
  const cell = addShape(scope, profile), child = addShape(scope, profile);
  scope.turnShapeIntoCell(cell);
  const draft = scope.getDraft(); draft.cells[0].members = [child]; draft.cells[0].lockedMembers = [child];
  assert.ok(scope.commitCompletedOperation(draft, { expectedGeneration: scope.getGeneration() }));
  const before = root.getSnapshot(), candidate = root.getDraft();
  candidate.shapes.find(item => item.id === child).name = 'Forbidden edit';
  assert.equal(root.commitCompletedOperation(candidate, { expectedGeneration: root.getGeneration() }), false);
  assert.equal(root.getLastCommitFailure(), 'locked');
  assert.equal(root.getSnapshot(), before);
  scope.release();
});
