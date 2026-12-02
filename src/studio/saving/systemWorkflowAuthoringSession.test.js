import { resolveIdentityCard } from '../../profile/identity/domain/identityCard.js';
import { currentStudioDraft } from './domain/studioComposition.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptySystemWorkflowDraft } from './domain/systemWorkflowDraft.js';
import {
  SYSTEM_WORKFLOW_RECORD_STATUS,
  createSystemWorkflowDraftStore,
  systemWorkflowDraftKey,
} from './systemWorkflowDraftStore.js';

const PROFILE_A = '0x1111111111111111111111111111111111111111';
const PROFILE_B = '0x2222222222222222222222222222222222222222';

function memoryStorage(initial = {}) {
  const records = new Map(Object.entries(initial));
  const activity = { reads: 0, writes: 0, removes: 0 };
  const failures = { read: false, write: false, remove: false };
  return {
    activity,
    failures,
    records,
    getItem(key) {
      activity.reads += 1;
      if (failures.read) throw new Error('read failed');
      return records.has(key) ? records.get(key) : null;
    },
    setItem(key, value) {
      activity.writes += 1;
      if (failures.write) throw new Error('write failed');
      records.set(key, value);
    },
    removeItem(key) {
      activity.removes += 1;
      if (failures.remove) throw new Error('remove failed');
      records.delete(key);
    },
  };
}

const createStore = (storage, profileAddress = PROFILE_A) => createSystemWorkflowDraftStore({
  generateGridId: () => profileAddress === PROFILE_A ? 'home-a' : 'home-b',
  profileAddress,
  storage,
});

test('drafts written with the removed subtitle still open and save without losing other content', () => {
  const original = createEmptySystemWorkflowDraft(PROFILE_A);
  original.identityPresentation.alias = 'Human Underneath';
  original.identityPresentation.card = { ...resolveIdentityCard(), subtitle: 'Old subtitle', fields: [
    { id: 'field:role', label: 'Role', type: 'text', value: 'Artist' },
  ] };
  const raw = JSON.stringify(original);
  const storage = memoryStorage({ [systemWorkflowDraftKey(PROFILE_A)]: raw });
  const store = createStore(storage);
  assert.equal(store.getRecordState().status, SYSTEM_WORKFLOW_RECORD_STATUS.VALID);
  const clean = structuredClone(original); delete clean.identityPresentation.card.subtitle;
  const expected = currentStudioDraft(clean);
  assert.deepEqual(store.getDraft(), expected);
  assert.equal(storage.getItem(systemWorkflowDraftKey(PROFILE_A)), raw);
  assert.equal(storage.activity.writes, 0);
  assert.equal(store.commitCompletedOperation(store.getDraft(), { expectedGeneration: store.getGeneration() }), true);
  assert.deepEqual(JSON.parse(storage.getItem(systemWorkflowDraftKey(PROFILE_A))), expected);
  assert.deepEqual(createStore(storage).getDraft(), expected);
  const invalid = structuredClone(original); invalid.identityPresentation.card.background.type = 'invalid';
  const invalidStorage = memoryStorage({ [systemWorkflowDraftKey(PROFILE_A)]: JSON.stringify(invalid) });
  assert.equal(createStore(invalidStorage).getRecordState().status, SYSTEM_WORKFLOW_RECORD_STATUS.CORRUPT);
  assert.equal(invalidStorage.activity.removes, 0);
});


test('a second editor cannot overwrite an already saved external change', () => {
  const storage = memoryStorage();
  const first = createStore(storage); const second = createStore(storage);
  const earlier = second.getDraft();
  const newer = first.getDraft(); newer.identityPresentation.alias = 'saved in first tab';
  assert.equal(first.commitCompletedOperation(newer, { expectedGeneration: 0 }), true);
  const saved = storage.records.get(systemWorkflowDraftKey(PROFILE_A));
  earlier.identityPresentation.alias = 'stale second tab';
  assert.equal(second.commitCompletedOperation(earlier, { expectedGeneration: 0 }), false);
  assert.equal(second.getGeneration(), 0);
  assert.equal(storage.records.get(systemWorkflowDraftKey(PROFILE_A)), saved);
  second.reload();
  const refreshed = second.getDraft(); refreshed.identityPresentation.alias = 'continued after reload';
  assert.equal(second.commitCompletedOperation(refreshed, { expectedGeneration: second.getGeneration() }), true);
});

test('external removal and read failure preserve the accepted draft and do not write', () => {
  const storage = memoryStorage(); const store = createStore(storage);
  assert.equal(store.commitCompletedOperation(store.getDraft(), { expectedGeneration: 0 }), true);
  const before = store.getDraft(); const writes = storage.activity.writes;
  storage.failures.read = true;
  assert.equal(store.commitCompletedOperation(before, { expectedGeneration: 1 }), false);
  storage.failures.read = false;
  storage.records.delete(systemWorkflowDraftKey(PROFILE_A));
  assert.equal(store.commitCompletedOperation(before, { expectedGeneration: 1 }), false);
  assert.equal(storage.activity.writes, writes);
  assert.deepEqual(store.getDraft(), before);
  assert.equal(store.getGeneration(), 1);
});

test('a stale corruption confirmation never removes a replacement record', () => {
  for (const replacement of ['different corruption', JSON.stringify(createEmptySystemWorkflowDraft(PROFILE_A, { generateId: () => 'replacement' }))]) {
    const key = systemWorkflowDraftKey(PROFILE_A);
    const storage = memoryStorage({ [key]: '{broken' }); const store = createStore(storage);
    const expectedFingerprint = store.getRecordState().fingerprint;
    storage.records.set(key, replacement);
    assert.equal(store.resetCorruptDraft({ expectedFingerprint, profileAddress: PROFILE_A }), false);
    assert.equal(storage.records.get(key), replacement);
    assert.equal(storage.activity.removes, 0);
  }
});

test('corrupt canonical records block authoring and require exact explicit recovery', () => {
  const key = systemWorkflowDraftKey(PROFILE_A);
  const storage = memoryStorage({ [key]: '{not-json' });
  const store = createStore(storage);
  const corrupt = store.getRecordState();
  assert.equal(corrupt.status, SYSTEM_WORKFLOW_RECORD_STATUS.CORRUPT);
  assert.match(corrupt.fingerprint, /^0x[0-9a-f]{64}$/u);
  assert.throws(() => store.getDraft(), { code: 'SYSTEM_WORKFLOW_DRAFT_CORRUPT' });
  assert.equal(store.commitCompletedOperation(createEmptySystemWorkflowDraft(PROFILE_A, {
    generateId: () => 'candidate',
  }), {
    expectedGeneration: store.getGeneration(),
  }), false);
  assert.equal(storage.records.get(key), '{not-json');
  assert.equal(storage.activity.writes, 0);
  assert.equal(store.resetCorruptDraft({
    expectedFingerprint: `${corrupt.fingerprint.slice(0, -1)}0`,
    profileAddress: PROFILE_A,
  }), false);
  assert.equal(store.resetCorruptDraft({
    expectedFingerprint: corrupt.fingerprint,
    profileAddress: PROFILE_B,
  }), false);
  storage.failures.remove = true;
  assert.equal(store.resetCorruptDraft({
    expectedFingerprint: corrupt.fingerprint,
    profileAddress: PROFILE_A,
  }), false);
  assert.equal(storage.records.get(key), '{not-json');
  storage.failures.remove = false;
  assert.equal(store.resetCorruptDraft({
    expectedFingerprint: corrupt.fingerprint,
    profileAddress: PROFILE_A,
  }), true);
  assert.equal(storage.records.has(key), false);
  assert.equal(store.getRecordState().status, SYSTEM_WORKFLOW_RECORD_STATUS.ABSENT);
  assert.equal(storage.activity.writes, 0);
});

test('read and write failures fail closed without changing the accepted generation or draft', () => {
  const unreadableStorage = memoryStorage();
  unreadableStorage.failures.read = true;
  const unreadable = createStore(unreadableStorage);
  assert.equal(unreadable.getRecordState().status, SYSTEM_WORKFLOW_RECORD_STATUS.UNAVAILABLE);
  assert.throws(() => unreadable.getDraft(), { code: 'SYSTEM_WORKFLOW_STORAGE_UNAVAILABLE' });
  unreadableStorage.failures.read = false;
  assert.equal(unreadable.reload(), true);
  assert.equal(unreadable.getRecordState().status, SYSTEM_WORKFLOW_RECORD_STATUS.ABSENT);

  const storage = memoryStorage();
  const store = createStore(storage);
  const generation = store.getGeneration();
  const before = store.getDraft();
  const candidate = structuredClone(before);
  candidate.identityPresentation.alias = 'candidate';
  storage.failures.write = true;
  assert.equal(store.commitCompletedOperation(candidate, { expectedGeneration: generation }), false);
  assert.equal(store.getGeneration(), generation);
  assert.deepEqual(store.getDraft(), before);
  assert.equal(storage.records.has(systemWorkflowDraftKey(PROFILE_A)), false);
});

test('getDraft is detached and profile records remain isolated', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  const detached = store.getDraft();
  detached.identityPresentation.alias = 'MUTATED';
  assert.equal(store.getDraft().identityPresentation.alias, '');

  const draftA = store.getDraft();
  draftA.identityPresentation.alias = 'profile-a';
  assert.equal(store.commitCompletedOperation(draftA, {
    expectedGeneration: store.getGeneration(),
  }), true);
  assert.equal(store.setProfileAddress(PROFILE_B), true);
  assert.equal(store.getDraft().profileAddress, PROFILE_B);
  assert.equal(store.getDraft().identityPresentation.alias, '');
  assert.equal(store.setProfileAddress(PROFILE_A), true);
  assert.equal(store.getDraft().identityPresentation.alias, 'profile-a');
});
