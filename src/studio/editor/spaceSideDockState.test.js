import test from 'node:test';
import assert from 'node:assert/strict';
import { createSideDockStore, emptySideDock, sideDockFrames, validSideDock } from './spaceSideDockState.js';
import { createEditorPreferencesStore } from './editorPreferencesStore.js';

const framesOf = dock => {
  const state = dock.getSnapshot();
  return sideDockFrames(state.layout, state.windows, state.viewport);
};

test('panels sit in fixed columns: tools and Navigator left, Inspector right', () => {
  const dock = createSideDockStore();
  dock.viewport({ width: 1440, height: 900, top: 36 });
  dock.register('tools:tools', 280);
  dock.register('Navigator', 160);
  dock.register('tools:inspector', 280);
  dock.register('Keeper', 280);
  const frames = framesOf(dock);
  assert.equal(frames.Keeper, undefined, 'other tool windows float');
  assert.equal(frames['tools:tools'].left, 0);
  assert.equal(frames.Navigator.top, frames['tools:tools'].top + frames['tools:tools'].height);
  assert.equal(frames.Navigator.top + frames.Navigator.height, 900);
  assert.equal(frames['tools:inspector'].left + frames['tools:inspector'].width, 1440);
  assert.equal(frames['tools:inspector'].height, 900 - 36);
});

test('resizing moves only the shared edge and the column width', () => {
  const dock = createSideDockStore();
  dock.viewport({ width: 1440, height: 900, top: 36 });
  dock.register('tools:tools', 280);
  dock.register('Navigator', 160);
  const initial = framesOf(dock);
  dock.resize('tools:tools', { ...initial['tools:tools'], width: 400, height: initial['tools:tools'].height + 50 });
  const frames = framesOf(dock);
  assert.equal(frames.Navigator.width, 400);
  assert.equal(frames['tools:tools'].height, initial['tools:tools'].height + 50);
  assert.equal(frames.Navigator.top + frames.Navigator.height, 900);
});

test('a narrow screen keeps a work area beside both columns', () => {
  const dock = createSideDockStore();
  dock.viewport({ width: 700, height: 600, top: 0 });
  dock.register('tools:tools', 280);
  dock.register('tools:inspector', 280);
  const frames = framesOf(dock);
  assert.ok(frames['tools:tools'].width + frames['tools:inspector'].width <= 700 - 700 / 3 + .01);
});

test('collapsing a side keeps its geometry and is saved per profile', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const prefs = createEditorPreferencesStore({ profile: 'alice', storage, delay: 100000 });
  const dock = createSideDockStore(prefs.section('sideDock'));
  dock.register('tools:inspector', 280);
  const before = framesOf(dock);
  dock.setCollapsed('right', true);
  assert.deepEqual(framesOf(dock), before);
  dock.reveal('tools:inspector');
  assert.equal(dock.getSnapshot().layout.collapsed.right, false, 'opening a tool shows its side again');
  dock.setCollapsed('right', true);
  prefs.dispose();
  const restored = createEditorPreferencesStore({ profile: 'alice', storage });
  assert.deepEqual(restored.getSnapshot().sideDock.collapsed, { right: true });
  restored.dispose();
  const other = createEditorPreferencesStore({ profile: 'bob', storage });
  assert.equal(other.getSnapshot().sideDock.collapsed, undefined);
  other.dispose();
});

test('malformed side layouts are rejected', () => {
  assert.equal(validSideDock(emptySideDock()), true);
  for (const collapsed of [null, true, 1, 'left', [], { left: 1 }, { bottom: true }]) {
    assert.equal(validSideDock({ ...emptySideDock(), collapsed }), false);
  }
  assert.equal(validSideDock({ ...emptySideDock(), width: 20 }), false);
  assert.equal(validSideDock({ ...emptySideDock(), heights: { Navigator: 120 } }), false);
});
