import test from 'node:test';
import assert from 'node:assert/strict';
import { attachSpaceSelectionInput } from './spaceSelectionInput.js';

function target() {
  const listeners = new Map();
  const key = (name, capture) => `${name}:${Boolean(capture)}`;
  return {
    ownerDocument: {},
    dataset: {},
    listeners,
    focused: false,
    getAttribute: () => null,
    closest: () => null,
    matches: () => false,
    contains: () => true,
    focus() {
      this.focused = true;
    },
    addEventListener(name, callback, capture) {
      const id = key(name, capture),
        entries = listeners.get(id) || new Set();
      entries.add(callback);
      listeners.set(id, entries);
    },
    removeEventListener(name, callback, capture) {
      listeners.get(key(name, capture))?.delete(callback);
    },
    dispatch(name, event, capture = false) {
      for (const callback of listeners.get(key(name, capture)) || []) callback(event);
    },
  };
}
const event = (target, key, extra = {}) => ({
  target,
  key,
  type: 'keydown',
  defaultPrevented: false,
  preventDefault() {
    this.defaultPrevented = true;
  },
  stopPropagation() {},
  ...extra,
});
function fixture({ locked = false, cells = null } = {}) {
  const host = target(),
    events = target(),
    calls = [];
  let view = {
    entries: new Map(),
    presentationTransforms: {},
    selection: [],
    selectionMode: 'explicit',
    layers: [],
    content: {},
    interactionTool: 'select',
    setSelection(ids) {
      this.selection = ids;
    },
  };
  let commands = {
    navigation: {
      goBack: () => {
        calls.push('back');
        return true;
      },
      isPanning: () => false,
      hasCapturedPointer: () => false,
    },
  };
  const release = attachSpaceSelectionInput({
    host,
    events,
    readView: () => view,
    readCells: () => cells,
    readCommands: () => commands,
    gestures: { isActive: () => false },
    locked,
    focusModules: ids => {
      calls.push(ids);
      return true;
    },
    inspectionTarget: { current: null },
    clusterDrag: { current: null },
  });
  return {
    host,
    events,
    calls,
    release,
    view: value => {
      view = value;
    },
    commands: value => {
      commands = value;
    },
  };
}

test('arrow keys move selected free elements while the canvas has the focus, but never cells', () => {
  const moves = [], cells = { cells: [{ id: 'shape:cell', members: [] }], editingCellId: null };
  const f = fixture({ cells });
  const select = selection => f.view({ entries: new Map(), presentationTransforms: {}, selection, selectionMode: 'explicit' });
  f.commands({ navigation: {}, moveByKey: (pressed, ids, step) => moves.push([pressed.key, ids, step]) });
  select(['shape:free', 'text:free']);
  f.host.dispatch('keydown', event(f.host, 'ArrowRight'), true);
  f.host.dispatch('keydown', event(f.host, 'ArrowUp', { shiftKey: true }), true);
  select(['shape:cell']);
  f.host.dispatch('keydown', event(f.host, 'ArrowRight'), true);
  select([]);
  f.host.dispatch('keydown', event(f.host, 'ArrowRight'), true);
  assert.deepEqual(moves, [['ArrowRight', ['shape:free', 'text:free'], 1], ['ArrowUp', ['shape:free', 'text:free'], 10]]);
  f.release();
});

test('arrow keys on a focused work move every selected work, and leave a single work to itself', () => {
  const moves = [], f = fixture(), work = target();
  work.closest = selector => (['[data-space-selectable]', '[data-space-view-id]'].includes(selector) ? work : null);
  work.getAttribute = () => 'image:one';
  const entries = new Map([['image:one', work], ['image:two', target()]]);
  const select = selection => f.view({ entries, presentationTransforms: {}, transforms: {}, selection, selectionMode: 'explicit' });
  f.commands({ navigation: {}, moveByKey: (pressed, ids, step) => moves.push([ids, step]) });
  select(['image:one', 'image:two']);
  f.host.dispatch('keydown', event(work, 'ArrowRight'), true);
  select(['image:one']);
  f.host.dispatch('keydown', event(work, 'ArrowRight'), true);
  assert.deepEqual(moves, [[['image:one', 'image:two'], 1]]);
  f.release();
});

test('attached input reads current view and commands without retaining an old canvas selection', () => {
  const f = fixture();
  f.host.dispatch('keydown', event(f.host, 'f'), true);
  assert.deepEqual(f.calls, ['back']);
  f.view({
    entries: new Map([['shape:next', {}]]),
    presentationTransforms: {},
    selection: ['shape:next'],
    selectionMode: 'explicit',
  });
  f.host.dispatch('keydown', event(f.host, 'f'), true);
  assert.deepEqual(f.calls.at(-1), ['shape:next']);
  f.commands({
    navigation: {
      goBack: () => {
        f.calls.push('new back');
        return true;
      },
    },
  });
  f.events.dispatch('keydown', event(f.host, 'Escape'));
  assert.equal(f.calls.at(-1), 'new back');
  f.release();
});

test('Back respects handled Escape, editable input and events outside this canvas', () => {
  const f = fixture();
  f.events.dispatch('keydown', event(f.host, 'Escape', { defaultPrevented: true }));
  const editable = target();
  editable.closest = () => editable;
  f.events.dispatch('keydown', event(editable, 'Escape'));
  f.host.contains = () => false;
  f.events.dispatch('keydown', event(target(), 'Escape'));
  assert.deepEqual(f.calls, []);
  f.release();
});

test('disposing one canvas removes only its own host and global listeners', () => {
  const f = fixture(),
    unrelated = () => f.calls.push('unrelated');
  f.events.addEventListener('keydown', unrelated);
  f.release();
  f.release();
  f.events.dispatch('keydown', event(f.host, 'Escape'));
  f.host.dispatch('keydown', event(f.host, 'f'), true);
  assert.deepEqual(f.calls, ['unrelated']);
  assert.equal(
    [...f.host.listeners.values()].reduce((sum, items) => sum + items.size, 0),
    0
  );
  assert.equal(
    [...f.events.listeners.values()].reduce((sum, items) => sum + items.size, 0),
    1
  );
});

test('native input safely ignores events without an element target', () => {
  const f = fixture();
  for (const target of [null, { nodeType: 3 }]) {
    f.host.dispatch('keydown', event(target, 'f'), true);
    f.host.dispatch('pointerdown', event(target, '', { type: 'pointerdown', button: 0 }), true);
    f.host.dispatch('dblclick', event(target, '', { type: 'dblclick', button: 0 }), true);
    f.events.dispatch('keydown', event(target, 'Escape'));
  }
  assert.deepEqual(f.calls, []);
  f.release();
});

test('inspection focus does not navigate to an ID absent from the mounted registry', () => {
  const f = fixture();
  const stale = target();
  stale.getAttribute = () => 'shape:removed';
  stale.closest = selector => (selector === '[data-space-inspection-target]' ? stale : null);
  f.host.dispatch('keydown', event(stale, 'f'), true);
  assert.deepEqual(f.calls, ['back']);
  f.release();
});

test('host-retargeted double-click focuses free artwork while native and cell handlers keep ownership', () => {
  const cells = { cells: [], editingCellId: null, enterCellAt: (id, point) => calls.push(['cell', id, point]) };
  const f = fixture({ cells }),
    calls = f.calls,
    source = target();
  source.closest = selector =>
    ['[data-space-view-id]', '[data-space-selectable]'].includes(selector) ? source : null;
  source.getAttribute = name => (name === 'data-space-view-id' ? 'shape:one' : null);
  f.host.ownerDocument.elementFromPoint = () => source;
  f.view({
    entries: new Map([['shape:one', source]]),
    content: {},
    layers: [],
    selection: [],
    interactionTool: 'select',
    presentationTransforms: {},
  });
  const doubleClick = target => event(target, '', { type: 'dblclick', button: 0, clientX: 30, clientY: 40 });
  const native = doubleClick(source);
  f.host.dispatch('dblclick', native, true);
  assert.deepEqual(calls, [], 'ordinary module double-click is not duplicated by the host');
  assert.equal(native.defaultPrevented, false);
  const retargeted = doubleClick(f.host);
  f.host.dispatch('dblclick', retargeted, true);
  assert.deepEqual(calls, [['shape:one']]);
  assert.equal(retargeted.defaultPrevented, true);
  cells.cells.push({ id: 'shape:one', members: [] });
  f.host.dispatch('dblclick', doubleClick(f.host), true);
  assert.deepEqual(calls, [['shape:one'], ['cell', 'shape:one', { x: 30, y: 40 }]], 'a cell still enters content editing');
  f.release();
});
