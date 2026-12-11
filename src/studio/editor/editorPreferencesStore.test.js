import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorPreferencesStore, editorPreferencesKey } from './editorPreferencesStore.js';
import { validToolDockLayout, createToolDockLayout } from './spaceToolDockState.js';
const storage = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };
const make = (disk, profile = 'alice', more = {}) => createEditorPreferencesStore({ storage: disk, profile, delay: 100000, ...more });

test('editor preferences round-trip open tabs, panel sizes and profile-level Library settings', () => {
  const disk = storage(), store = make(disk);
  assert.equal(disk.getItem(editorPreferencesKey('alice')), null, 'reading defaults never writes');
  assert.deepEqual(store.getSnapshot().docks.hidden, ['Layers', 'Library'], 'a scape starts with only the Inspector');
  store.tools.change({ type: 'open', tab: 'Inspector', section: 'Info' });
  store.tools.change({ type: 'open', tab: 'Library', focus: true });
  store.section('library').update(current => ({ ...current, sort: 'title-desc', query: 'moon',
    navigationMode: 'icons', assetSize: 240 }));
  store.section('sideDock').update(current => ({ ...current, leftWidth: 360, collapsed: { right: true } }));
  store.section('creationBar').update(false);
  store.section('textOpen').update(true);
  const expected = store.getSnapshot();
  assert.equal(store.flush(), true);
  const persisted = JSON.parse(disk.getItem(editorPreferencesKey('alice'))).value;
  assert.equal('focusRequest' in persisted.docks, false, 'focus requests are transient');
  store.dispose();
  const restored = make(disk);
  assert.deepEqual(restored.getSnapshot(), { ...expected, docks: { ...expected.docks, focusRequest: undefined } });
  assert.equal(restored.tools.libraryVisible(), true);
  assert.equal(restored.tools.layersVisible(), false);
  assert.equal(restored.tools.infoVisible(), true);
  assert.equal(restored.getSnapshot().sideDock.leftWidth, 360);
  assert.equal(make(disk, 'bob').getSnapshot().library.query, '', 'profiles cannot share preferences');
  restored.dispose();
});

test('invalid saved docks are retained and cannot overwrite until explicit retry', () => {
  const disk = storage(); disk.setItem(editorPreferencesKey('alice'), '{broken');
  const store = make(disk); store.update('creationBar', false);
  assert.equal(store.flush(), false); assert.equal(disk.getItem(editorPreferencesKey('alice')), '{broken');
  assert.match(store.getError(), /could not be read/);
  assert.equal(store.retry(), true); assert.equal(store.getError(), null); store.dispose();
  for (const change of [layout => { layout.hidden.push('Color'); },
    layout => { layout.hidden.push('Inspector', 'Inspector'); }, layout => { layout.tools = 'Inspector'; }]) {
    const layout = createToolDockLayout(); change(layout); assert.equal(validToolDockLayout(layout), false);
  }
});
test('failed writes retain current preferences and retry saves them without modifying unrelated data', () => {
  const disk = storage(), set = disk.setItem; disk.setItem('composition', 'unchanged');
  disk.setItem = () => { throw Error('Quota'); };
  const store = make(disk); store.update('creationBar', false);
  assert.equal(store.flush(), false); assert.match(store.getError(), /could not be saved/);
  assert.equal(store.getSnapshot().creationBar, false);
  disk.setItem = set; assert.equal(store.retry(), true);
  assert.equal(disk.getItem('composition'), 'unchanged'); store.dispose();
});
test('revoked authority and external changes cannot be silently overwritten', () => {
  const disk = storage(); let writable = false;
  const store = make(disk, 'alice', { canSave: () => writable }); store.update('creationBar', false);
  assert.equal(store.flush(), false); assert.equal(disk.getItem(editorPreferencesKey('alice')), null);
  writable = true; assert.equal(store.retry(), true);
  disk.setItem(editorPreferencesKey('alice'), 'external'); store.update('creationBar', true);
  assert.equal(store.flush(), false); assert.equal(disk.getItem(editorPreferencesKey('alice')), 'external');
  assert.match(store.getError(), /another window/); store.dispose();
});
test('disposing flushes pending changes and rejects stale callbacks from the departed profile', () => {
  const disk = storage(), store = make(disk), section = store.section('library');
  section.update(current => ({ ...current, query: 'last keystroke' })); store.dispose();
  const saved = disk.getItem(editorPreferencesKey('alice'));
  section.update(current => ({ ...current, query: 'late callback' }));
  assert.equal(disk.getItem(editorPreferencesKey('alice')), saved);
  assert.equal(make(disk).getSnapshot().library.query, 'last keystroke');
});
