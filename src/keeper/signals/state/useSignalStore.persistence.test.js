import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSignalDocument } from '../storage/signalStorage.js';
import { flushSignalDocument, resetSignalStoreForTests, useSignalStore } from './useSignalStore.js';

const PROFILE = '0xf3c189819fd5b042f692983bfbfd57ab607ee709';
const OTHER_PROFILE = '0x2222222222222222222222222222222222222222';
const memoryStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), values };
};

test('obsolete profile activity callbacks cannot mutate the current account', async () => {
  const storage = memoryStorage();
  resetSignalStoreForTests(PROFILE, storage);
  const old = useSignalStore.getState();
  old.setProfileAddress(OTHER_PROFILE);
  const before = structuredClone(useSignalStore.getState().document);
  assert.equal(old.markSeen(null, PROFILE), false);
  await old.synchronize({ expectedProfile: PROFILE });
  assert.deepEqual(useSignalStore.getState().document, before);
  assert.equal(storage.values.size, 0);
});

test('failed read markers remain unread and retry stores the same existing record', () => {
  const storage = memoryStorage(); let blocked = false;
  const writer = storage.setItem;
  storage.setItem = (key, value) => { if (blocked) throw new Error('quota'); writer(key, value); };
  resetSignalStoreForTests(PROFILE, storage);
  const signal = { id: 'received', profileAddress: PROFILE, type: 'ASSET_RECEIVED', timestamp: 1720000000000, read: false };
  const document = { ...useSignalStore.getState().document, history: [signal] };
  useSignalStore.setState({ document, history: document.history });
  assert.equal(flushSignalDocument(), true);
  blocked = true;
  assert.equal(useSignalStore.getState().markSeen(signal.id), false);
  assert.equal(useSignalStore.getState().history[0].read, false);
  assert.equal(loadSignalDocument(storage, PROFILE).history[0].read, false);
  blocked = false;
  assert.equal(useSignalStore.getState().markSeen(signal.id), true);
  resetSignalStoreForTests(PROFILE, storage);
  assert.equal(useSignalStore.getState().history[0].read, true);
  assert.equal(useSignalStore.getState().history[0].id, signal.id);
});

test('activity synchronization retains the previous document on save failure and recovers on retry', async () => {
  const storage = memoryStorage(); let blocked = true;
  const writer = storage.setItem;
  storage.setItem = (key, value) => { if (blocked) throw new Error('quota'); writer(key, value); };
  resetSignalStoreForTests(PROFILE, storage);
  const before = structuredClone(useSignalStore.getState().document);
  await useSignalStore.getState().synchronize({ mode: 'FIXTURE' });
  assert.equal(useSignalStore.getState().status, 'error');
  assert.match(useSignalStore.getState().persistenceError, /could not be saved/);
  assert.deepEqual(useSignalStore.getState().document, before);
  blocked = false;
  await useSignalStore.getState().synchronize({ mode: 'FIXTURE' });
  assert.equal(useSignalStore.getState().status, 'partial');
  assert.match(useSignalStore.getState().partialError, /metadata resolver failed/);
  assert.equal(useSignalStore.getState().persistenceError, null);
  assert.ok(useSignalStore.getState().history.length > 0);
  assert.deepEqual(loadSignalDocument(storage, PROFILE), useSignalStore.getState().document);
});


test('activity flushing reports storage failure', () => {
  resetSignalStoreForTests(PROFILE, memoryStorage());
  assert.equal(flushSignalDocument(), true);
  resetSignalStoreForTests(PROFILE, { getItem: () => null, setItem: () => { throw new Error('quota'); } });
  assert.equal(flushSignalDocument(), false);
  resetSignalStoreForTests(PROFILE, memoryStorage());
});

test('switching installed profiles isolates activity history', () => {
  const storage = memoryStorage();
  resetSignalStoreForTests(PROFILE, storage);
  const signal = { id: 'profile-a-event', profileAddress: PROFILE, type: 'ASSET_RECEIVED', timestamp: 1720000000000 };
  useSignalStore.setState({ document: { ...useSignalStore.getState().document, history: [signal] }, history: [signal] });
  assert.equal(flushSignalDocument(), true);

  assert.equal(useSignalStore.getState().setProfileAddress(OTHER_PROFILE), true);
  assert.equal(useSignalStore.getState().document.profileAddress, OTHER_PROFILE);
  assert.deepEqual(useSignalStore.getState().history, []);

  assert.equal(useSignalStore.getState().setProfileAddress(PROFILE), true);
  assert.equal(useSignalStore.getState().history[0].id, 'profile-a-event');
});
