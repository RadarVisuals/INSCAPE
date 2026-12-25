import test from 'node:test';
import assert from 'node:assert/strict';
import { createLibraryChoice } from './libraryChoice.js';
import { activeToolTab, changeToolDock, createToolDockLayout, SPACE_TOOL_GROUPS, toolIsVisible } from './spaceToolDockState.js';

function setup({ open = [], collapsed = false } = {}) {
  let layout = open.reduce((current, tab) => changeToolDock(current, { type: 'open', tab }), createToolDockLayout());
  const listeners = new Set(), side = { left: collapsed };
  const docks = {
    getSnapshot: () => layout,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    libraryVisible: () => toolIsVisible(layout, 'Library'),
    change: action => { layout = changeToolDock(layout, action); listeners.forEach(listener => listener()); },
  };
  const choices = createLibraryChoice(docks, {
    getSnapshot: () => ({ layout: { collapsed: side } }), setCollapsed: (name, value) => { side[name] = value; } });
  choices.watch();
  return { docks, choices, side, shown: () => activeToolTab(layout, SPACE_TOOL_GROUPS[0]) };
}

test('the Library opens for a choice and goes back to how it was', () => {
  for (const [open, before] of [[[], undefined], [['Layers'], 'Layers'], [['Library', 'Layers'], 'Layers'], [['Layers', 'Library'], 'Library']]) {
    const { choices, shown } = setup({ open });
    choices.begin({ cellId: 'a' });
    assert.equal(shown(), 'Library');
    choices.end();
    assert.equal(shown(), before);
    assert.equal(choices.getSnapshot(), null);
  }
  const { choices, side } = setup({ open: ['Library'], collapsed: true });
  choices.begin({ cellId: 'a' });
  side.left = false;
  choices.end();
  assert.equal(side.left, true);
});

test('a new target takes the choice over; ending the old one changes nothing', () => {
  const { choices, shown } = setup();
  const first = { cellId: 'a' }, second = { imageId: 'b' };
  choices.begin(first);
  choices.begin(second);
  choices.end(first);
  assert.equal(choices.getSnapshot(), second);
  choices.end(second);
  assert.equal(shown(), undefined, 'closed before the first choice, so closed after the last');
});

test('leaving the Library ends the choice and keeps what the maker opened', () => {
  const { choices, docks, shown } = setup({ open: ['Layers', 'Library'] });
  choices.begin({ cellId: 'a' });
  docks.change({ type: 'select', tab: 'Layers' });
  assert.equal(choices.getSnapshot(), null);
  assert.equal(shown(), 'Layers');
});

test('only a cancelled choice drops a work that is still being read', () => {
  const { choices } = setup();
  const left = { cellId: 'a' }, cancelled = { cellId: 'b' };
  choices.begin(left);
  choices.end();
  choices.begin(cancelled);
  choices.cancel();
  assert.equal(choices.getSnapshot(), null);
  assert.equal(Boolean(left.cancelled), false);
  assert.equal(cancelled.cancelled, true);
});
