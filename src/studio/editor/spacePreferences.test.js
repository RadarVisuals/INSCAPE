import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SPACE_PREFERENCES,
  createSpacePreferencesStore,
  loadSpacePreferences,
  normalizeSpacePreferences,
  saveSpacePreferences,
  spaceGridColorPreview,
  spacePreferencesStorageKey,
} from './spacePreferences.js';

const memoryStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    values,
  };
};

test('space preferences remain profile-scoped local editor state', () => {
  const storage = memoryStorage();
  const profile = '0xAbC';
  const saved = saveSpacePreferences(profile, {
    chromeNoise: false, compositionLocked: true, canvasColor: '#A2B3C4', gridColor: '#AABBCC', gridMode: 'DOTS', shortcutSnap: false, surfaceId: 'carbon',
  }, storage);

  assert.deepEqual(saved, {
    galleryCardSize: 2, gridSpacing: 24, edgeSnap: true, moduleGap: 0, chromeNoise: false, compositionLocked: true, canvasColor: '#a2b3c4', gridColor: '#aabbcc', gridMode: 'DOTS', shortcutSnap: false,
  });
  assert.deepEqual(loadSpacePreferences(profile, storage), saved);
  assert.equal(storage.values.size, 1);
  assert.ok(storage.values.has(spacePreferencesStorageKey(profile)));
});

test('failed writes keep the latest visible preferences and retry only their own profile record', () => {
  const storage = memoryStorage(), write = storage.setItem;
  storage.setItem('composition', 'unchanged');
  const store = createSpacePreferencesStore({ profile: 'alice', storage, fresh: true });
  assert.equal(storage.values.size, 1, 'constructing the store does not write');
  assert.equal(store.flush(), true);
  assert.equal(store.getSnapshot().gridMode, 'NONE');
  storage.setItem = () => { throw Error('Quota'); };
  store.update(current => ({ ...current, gridSpacing: 41 }));
  store.update(current => ({ ...current, gridSpacing: 52 }));
  assert.match(store.getError(), /could not be saved/);
  assert.equal(store.getSnapshot().gridSpacing, 52);
  assert.equal(loadSpacePreferences('alice', storage).gridSpacing, 24);
  assert.equal(store.retry(), false);
  storage.setItem = write;
  assert.equal(store.retry(), true);
  assert.equal(store.getError(), null);
  assert.equal(loadSpacePreferences('alice', storage).gridSpacing, 52);
  assert.equal(Object.hasOwn(loadSpacePreferences('alice', storage), 'dockVisible'), false);
  assert.equal(storage.getItem('composition'), 'unchanged');
  assert.equal(storage.getItem(spacePreferencesStorageKey('bob')), null);
  store.dispose();
});

test('unreadable preference records remain intact until explicitly saving current settings', () => {
  for (const corrupt of ['{broken', 'null', '[]', 'false', '"text"']) {
    const storage = memoryStorage(), key = spacePreferencesStorageKey('alice');
    storage.setItem(key, corrupt);
    const store = createSpacePreferencesStore({ profile: 'alice', storage });
    assert.match(store.getError(), /could not be read/);
    store.update(current => ({ ...current, edgeSnap: false }));
    assert.equal(store.flush(), false);
    assert.equal(storage.getItem(key), corrupt);
    assert.equal(store.retry(), true);
    assert.equal(loadSpacePreferences('alice', storage).edgeSnap, false);
    assert.equal(Object.hasOwn(loadSpacePreferences('alice', storage), 'surfaceId'), false);
    store.dispose();
  }
});

test('read failures do not overwrite saved preferences when storage becomes available again', () => {
  const storage = memoryStorage(), read = storage.getItem;
  const original = JSON.stringify({ gridSpacing: 80 });
  storage.setItem(spacePreferencesStorageKey('alice'), original);
  storage.getItem = () => { throw Error('Denied'); };
  const store = createSpacePreferencesStore({ profile: 'alice', storage });
  storage.getItem = read;
  store.update(current => ({ ...current, chromeNoise: false }));
  store.dispose();
  assert.equal(storage.getItem(spacePreferencesStorageKey('alice')), original);
  assert.match(store.getError(), /could not be read/);
});

test('external edits and lost authority block saves; disposed callbacks cannot change either profile', () => {
  const storage = memoryStorage(); let writable = true;
  const store = createSpacePreferencesStore({ profile: 'alice', storage, canSave: () => writable });
  store.flush();
  storage.setItem(spacePreferencesStorageKey('alice'), 'external');
  store.update(current => ({ ...current, shortcutSnap: false }));
  assert.match(store.getError(), /another window/);
  assert.equal(storage.getItem(spacePreferencesStorageKey('alice')), 'external');
  writable = false;
  assert.equal(store.retry(), false);
  assert.match(store.getError(), /write access/);
  writable = true;
  assert.equal(store.retry(), true);
  store.dispose();
  const saved = storage.getItem(spacePreferencesStorageKey('alice'));
  store.update(() => { throw Error('Disposed callback must not run'); });
  assert.equal(store.retry(), false);
  assert.equal(storage.getItem(spacePreferencesStorageKey('alice')), saved);
  const other = createSpacePreferencesStore({ profile: 'bob', storage });
  assert.equal(other.getSnapshot().shortcutSnap, true);
  other.dispose();
});

test('unavailable storage and direct storage helpers cannot report a successful save', () => {
  const store = createSpacePreferencesStore({ profile: 'alice', storage: null });
  assert.match(store.getError(), /could not be read/);
  assert.equal(store.retry(), false);
  assert.match(store.getError(), /could not be saved/);
  assert.throws(() => saveSpacePreferences('alice', {}, null));
  assert.throws(() => loadSpacePreferences('alice', null));
  store.dispose();
});

test('retired navigation visibility is ignored without rewriting stored preferences', () => {
  const storage = memoryStorage();
  const key = spacePreferencesStorageKey('0xabc');
  const legacy = JSON.stringify({ surfaceId: 'carbon', shortcutSnap: false, dockVisible: true });
  storage.setItem(key, legacy);
  const loaded = loadSpacePreferences('0xabc', storage);
  assert.equal(Object.hasOwn(loaded, 'dockVisible'), false);
  assert.equal(storage.getItem(key), legacy);
  saveSpacePreferences('0xabc', { ...loaded, dockVisible: true }, storage);
  assert.equal(Object.hasOwn(loadSpacePreferences('0xabc', storage), 'dockVisible'), false);
  assert.equal(Object.hasOwn(loadSpacePreferences('0xdef', storage), 'dockVisible'), false);
});

test('retired frame preferences are ignored without changing other settings or rewriting on read', () => {
  const storage = memoryStorage(), key = spacePreferencesStorageKey('0xabc');
  const legacy = JSON.stringify({ surfaceId: 'carbon', shortcutSnap: false,
    referenceFrameVisible: true, referenceFrameSize: { width: 1080, height: 1920 } });
  storage.setItem(key, legacy);
  const loaded = loadSpacePreferences('0xabc', storage);
  assert.equal('referenceFrameVisible' in loaded, false);
  assert.equal('referenceFrameSize' in loaded, false);
  assert.equal(storage.getItem(key), legacy, 'reading does not rewrite existing preferences');
  saveSpacePreferences('0xabc', { ...loaded, gridMode: 'DOTS' }, storage);
  const restored = loadSpacePreferences('0xabc', storage);
  assert.equal('referenceFrameVisible' in restored, false);
  assert.equal('referenceFrameSize' in restored, false);
  assert.equal(restored.gridMode, 'DOTS');
  assert.equal(Object.hasOwn(restored, 'surfaceId'), false);
  assert.equal(restored.shortcutSnap, false);
  assert.equal(Object.hasOwn(restored, 'dockVisible'), false);
  assert.equal(loadSpacePreferences('0xdef', storage).gridMode, 'LINES');
  for (const width of [0, -1, 1.5, 7945, Infinity, NaN, '1920', null]) {
    assert.equal('referenceFrameSize' in normalizeSpacePreferences({ referenceFrameSize: { width, height: 1080 } }), false);
  }
});

test('space preferences reject malformed values and discard retired background choices', () => {
  const storage = memoryStorage();
  storage.setItem(spacePreferencesStorageKey('0xdef'), JSON.stringify({
    chromeNoise: 'no', gridColor: 'red', gridMode: 'BROKEN', shortcutSnap: 'yes', surfaceId: 'unknown',
  }));

  assert.deepEqual(loadSpacePreferences('0xdef', storage), {
    ...DEFAULT_SPACE_PREFERENCES,
  });
  assert.deepEqual(normalizeSpacePreferences(null), {
    ...DEFAULT_SPACE_PREFERENCES,
  });
  assert.equal(spaceGridColorPreview('dark'), '#3d3d3c');
});

test('cell size persists, invalid spacing is rejected, and only fresh workspaces begin without guides', () => {
  const storage = memoryStorage();
  assert.equal(loadSpacePreferences('fresh', storage, true).gridMode, 'NONE');
  assert.equal(loadSpacePreferences('existing', storage, false).gridMode, 'LINES');
  saveSpacePreferences('fresh', { gridMode: 'DOTS', gridSpacing: 37.5 }, storage);
  assert.equal(loadSpacePreferences('fresh', storage, true).gridMode, 'DOTS');
  assert.equal(loadSpacePreferences('fresh', storage, true).gridSpacing, 37.5);
  for (const gridSpacing of [0, 7, 513, NaN, '24']) assert.equal(normalizeSpacePreferences({ gridSpacing }).gridSpacing, 24);
});
