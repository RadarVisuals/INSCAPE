import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpaceTransformCommands } from './spaceTransformCommands.js';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../composition/compositionEditorScope.js';
import { addShape } from '../shape/shapeSession.js';
import { artworkLayers } from '../saving/domain/artworkLayers.js';
import { compositionModuleWindow } from '../composition/compositionEditorDocument.js';
import { editCanvasGroups } from '../saving/canvasGroupSession.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';

const profile = `0x${'1'.repeat(40)}`;
function fixture() {
  let failed = false,
    writes = 0,
    pending,
    preview;
  const data = new Map(),
    errors = [];
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (failed) throw Error('full');
      data.set(key, value);
      writes++;
    },
  };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const scope = createCompositionEditorScope(root);
  const id = addShape(scope, profile, {
    position: { left: 100, top: 120 },
    size: { width: 240, height: 180 },
  });
  const frame = compositionModuleWindow(scope.getComposition(), id);
  const node = {
    isConnected: true,
    dataset: { spaceViewId: id },
    matches: () => false,
    getAttribute: name => (name === 'data-space-view-id' ? id : null),
    hasAttribute: () => false,
    contains: target => target === node,
    closest: selector => (selector === '[data-space-view-id]' ? node : null),
    getBoundingClientRect: () => frame,
  };
  const host = {
    ownerDocument: { elementsFromPoint: () => [] },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    contains: target => target === node,
    focus() {
      host.ownerDocument.activeElement = host;
    },
  };
  const view = {
    store: scope,
    content: scope.getSnapshot(),
    profileAddress: profile,
    entries: new Map([[id, node]]),
    frames: new Map([[id, { current: frame }]]),
    transforms: {},
    selection: [id],
    layers: artworkLayers(scope.getSnapshot()),
    hiddenModuleIds: [],
    editorHiddenIds: [],
    scale: 1,
    getPresentation: () => scope.getSnapshot().canvas,
    selectLayers: ids => {
      view.selection = ids;
    },
    setTransforms: value => {
      view.transforms = value;
    },
  };
  const cells = { store: scope, cells: [], moveLayers() {} };
  const options = {
    readView: () => view,
    readCells: () => cells,
    getHost: () => host,
    gestures: {
      isActive: () => false,
      beginResize: (_event, operation) => {
        pending = operation;
      },
      beginMove: (_event, operation) => {
        pending = operation;
      },
    },
    navigation: { getCamera: () => ({ scale: 1, offset: { x: 0, y: 0 } }) },
    snap: Object.assign(rectangle => rectangle, {
      begin() {},
      rectangle: nodes => nodes[0].getBoundingClientRect(),
    }),
    workspaceBounds: () => ({ left: 0, top: 0, right: 1440, bottom: 900 }),
    areaBounds: () => ({ left: 0, top: 0, right: 1440, bottom: 900 }),
    canvasArea: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
    selectionBounds: () => frame,
    selectedIds: () => view.selection,
    dropTarget: { current: null },
    reportError: error => errors.push(error),
    previewMarquee: value => {
      preview = value;
    },
  };
  const commands = createSpaceTransformCommands(options);
  const event = {
    ctrlKey: true,
    button: 0,
    target: node,
    clientX: 120,
    clientY: 140,
    preventDefault() {},
    stopPropagation() {},
  };
  return {
    root,
    scope,
    id,
    frame,
    view,
    options,
    commands,
    event,
    errors,
    writes: () => writes,
    fail: () => {
      failed = true;
    },
    pending: () => pending,
    preview: () => preview,
  };
}

test('command construction does not require the canvas to be mounted', () => {
  assert.doesNotThrow(() => createSpaceTransformCommands({ getHost: () => null }));
});

test('duplicate input previews without writes, then makes one undoable authored copy', () => {
  const f = fixture(),
    before = f.scope.getComposition(),
    writes = f.writes();
  assert.equal(f.commands.beginDuplicate(f.event), true);
  const operation = f.pending();
  assert.equal(operation.valid(), true);
  operation.preview({ x: 60, y: 40 });
  assert.ok(f.preview());
  assert.equal(f.writes(), writes);
  assert.deepEqual(f.scope.getComposition(), before);
  assert.equal(operation.commit({ clientX: 180, clientY: 180 }), true);
  assert.equal(f.writes(), writes + 1);
  const [copy] = f.view.selection;
  assert.notEqual(copy, f.id);
  assert.deepEqual(compositionModuleWindow(f.scope.getComposition(), copy), {
    ...f.frame,
    left: f.frame.left + 60,
    top: f.frame.top + 40,
  });
  assert.ok(f.scope.undo());
  assert.deepEqual(f.scope.getComposition(), before);
  f.scope.release();
});

test('duplicate input becomes invalid when the draft changes or its scope expires', () => {
  const f = fixture();
  f.commands.beginDuplicate(f.event);
  const operation = f.pending();
  addShape(f.scope, profile);
  assert.equal(operation.valid(), false);
  f.commands.beginDuplicate(f.event);
  f.scope.release();
  assert.equal(f.pending().valid(), false);
});

for (const stacked of [false, true])
  test(`Ctrl-drag duplicates an authored ${stacked ? 'stack' : 'selection overlay'} without a module DOM identity`, () => {
    const f = fixture();
    let stack;
    if (stacked) {
      const secondId = addShape(f.scope, profile);
      editArtworkLayers(f.scope, profile, {
        type: 'group',
        ids: [f.id, secondId],
        id: 'composition:copies',
        name: 'Copies',
      });
      editArtworkLayers(f.scope, profile, {
        type: 'stack',
        id: 'composition:copies',
        position: { left: 100, top: 120 },
      });
      stack = {
        getAttribute: name => (name === 'data-space-stack' ? 'composition:copies' : null),
        getBoundingClientRect: () => f.frame,
      };
    }
    f.view.content = f.scope.getSnapshot();
    f.view.layers = artworkLayers(f.view.content);
    const before = f.scope.getComposition(),
      writes = f.writes();
    const surface = {
      matches: selector => !stacked && selector === '.space-selection',
      closest: selector =>
        stacked && selector === '[data-space-stack]'
          ? stack
          : stacked && selector === '.canvas-group-stack__grip'
            ? surface
            : null,
    };
    assert.equal(f.commands.beginDuplicate({ ...f.event, target: surface }), true);
    f.pending().preview({ x: 60, y: 40 });
    assert.deepEqual(f.scope.getComposition(), before);
    assert.equal(f.writes(), writes, 'preview does not persist');
    assert.equal(f.pending().commit({ clientX: 180, clientY: 180 }), true);
    const copied = f.scope.getComposition();
    assert.equal(copied.shapes.length, before.shapes.length + (stacked ? 2 : 1));
    assert.equal(f.writes(), writes + 1, 'one completed duplication persists once');
    if (stacked) {
      const copy = copied.artworkLayers.find(
        layer => typeof layer === 'object' && layer.id !== 'composition:copies'
      );
      assert.deepEqual(copy.stackPosition, { left: 160, top: 160 });
      assert.notEqual(copy.children[0], f.id);
    }
    assert.ok(f.scope.undo());
    assert.deepEqual(f.scope.getComposition(), before, 'one Undo restores the whole operation');
    f.scope.release();
  });

test('duplicate input rejects an unknown stack rather than reusing an unrelated selection', () => {
  const f = fixture(),
    writes = f.writes();
  const stack = { getAttribute: () => 'group:detached' };
  const grip = {
    matches: () => false,
    closest: selector =>
      selector === '[data-space-stack]'
        ? stack
        : selector === '.canvas-group-stack__grip'
          ? grip
          : null,
  };
  assert.equal(f.commands.beginDuplicate({ ...f.event, target: grip }), false);
  assert.equal(f.pending(), undefined);
  assert.equal(f.writes(), writes);
  f.scope.release();
});

test('failed duplication preserves the source and selected IDs and reports the failure', () => {
  const f = fixture(),
    before = f.scope.getComposition(),
    selection = [...f.view.selection];
  f.commands.beginDuplicate(f.event);
  f.pending().preview({ x: 60, y: 40 });
  f.fail();
  assert.equal(f.pending().commit({ clientX: 180, clientY: 180 }), false);
  assert.deepEqual(f.scope.getComposition(), before);
  assert.deepEqual(f.view.selection, selection);
  assert.equal(f.errors.length, 1);
  assert.ok(f.errors[0]);
  f.scope.release();
});

test('duplicate input rejects detached DOM identities and non-element targets without writing', () => {
  const f = fixture(),
    writes = f.writes();
  assert.equal(f.commands.beginDuplicate({ ...f.event, target: null }), false);
  f.view.entries.clear();
  assert.equal(f.commands.beginDuplicate(f.event), false);
  assert.equal(f.pending(), undefined);
  assert.equal(f.writes(), writes);
  f.scope.release();
});

test('duplicate preview is invalidated when the canvas host is replaced', () => {
  const f = fixture();
  let host = f.options.getHost();
  const commands = createSpaceTransformCommands({ ...f.options, getHost: () => host });
  assert.equal(commands.beginDuplicate(f.event), true);
  const operation = f.pending();
  assert.equal(operation.valid(), true);
  host = { ...host };
  assert.equal(operation.valid(), false);
  f.scope.release();
});

function moveFixture({ group = false, target, elementsAt } = {}) {
  const f = fixture(),
    calls = [];
  const cellId = addShape(f.scope, profile, {
    position: { left: 500, top: 100 },
    size: { width: 400, height: 400 },
  });
  f.scope.turnShapeIntoCell(cellId);
  const groupId = editCanvasGroups(f.scope, profile, {
    type: 'create',
    name: 'Destination',
    memberIds: [],
  });
  f.view.content = f.scope.getSnapshot();
  f.view.layers = artworkLayers(f.view.content);
  const surface = {
    closest: () => null,
    hasAttribute: name => name === 'data-editor-cell-surface',
    getAttribute: name => (name === 'data-editor-cell-surface' ? cellId : null),
    setAttribute() {},
    removeAttribute() {},
  };
  const host = f.options.getHost();
  host.contains = () => true;
  host.ownerDocument.elementsFromPoint = (x, y) => (!elementsAt || elementsAt(x, y) ? [surface] : []);
  f.view.groupDrop = {
    current: {
      preview: () => calls.push('preview group'),
      commit: (_pointer, ids) => {
        calls.push('commit group');
        if (!group) return false;
        const expected = f.scope.getDraft().canvasGroups.find(item => item.id === groupId);
        editCanvasGroups(f.scope, profile, { type: 'members', id: groupId, expected, memberIds: ids });
        return true;
      },
    },
  };
  const cells = {
    ...f.options.readCells(),
    cells: f.scope.getCells(),
    editingCellId: null,
    moveLayers: (ids, target, generation, presentation, { offsets }) => {
      calls.push('commit cell');
      f.scope.editBento('moveMembers', [ids, target, undefined, offsets], generation, presentation);
    },
  };
  let operation;
  const commands = createSpaceTransformCommands({
    ...f.options,
    readCells: () => cells,
    gestures: {
      isActive: () => false,
      beginMove: (_event, pending) => {
        operation = pending;
      },
    },
  });
  commands.beginMove({ ...f.event, ...(target && { target, clientY: 60 }), ctrlKey: false }, [f.id]);
  return { ...f, calls, cellId, groupId, operation };
}

for (const group of [true, false])
  test(`${group ? 'group' : 'cell fallback'} drop commits one undoable membership change with Studio cell context present`, () => {
    const f = moveFixture({ group }),
      before = f.scope.getDraft(),
      writes = f.writes();
    f.operation.preview({ x: 24, y: 8 });
    f.operation.previewDrop(f.event);
    assert.equal(f.writes(), writes, 'preview does not author');
    assert.equal(f.operation.commitDrop(f.event), true);
    assert.deepEqual(
      f.calls,
      group ? ['preview group', 'commit group'] : ['preview group', 'commit group', 'commit cell']
    );
    assert.equal(f.writes(), writes + 1);
    const after = f.scope.getDraft();
    if (group) {
      assert.deepEqual(after.canvasGroups.find(item => item.id === f.groupId).memberIds, [f.id]);
      assert.deepEqual(after.canvas, before.canvas, 'membership drop cannot move artwork');
    } else assert.deepEqual(after.cells.find(item => item.id === f.cellId).members, [f.id]);
    assert.equal(f.scope.undo(), true);
    assert.deepEqual(f.scope.getDraft(), before);
    f.scope.release();
  });

test('dragging the toolbar above an object enters a cell only once the object itself is over it', () => {
  const header = {
    matches: () => false,
    closest: selector => (selector === 'header[data-space-selectable]' ? header : null),
  };
  // The object spans y 120 to 300 with its toolbar at 60; the other cell ends at y 100.
  const f = moveFixture({ target: header, elementsAt: (_x, y) => y < 100 });
  f.operation.preview({ x: 0, y: -30 });
  assert.equal(f.operation.commitDrop({ clientX: 120, clientY: 30 }), false, 'the pointer alone changes no cell');
  assert.ok(!f.calls.includes('commit cell'));
  f.operation.preview({ x: 0, y: -120 });
  assert.equal(f.operation.commitDrop({ clientX: 120, clientY: -60 }), true);
  assert.deepEqual(f.scope.getDraft().cells.find(item => item.id === f.cellId).members, [f.id]);
  f.scope.release();
});

for (const invalidation of ['generation', 'released scope'])
  test(`${invalidation} rejects both group and cell drop ports before authoring`, () => {
    const f = moveFixture();
    f.operation.preview({ x: 24, y: 8 });
    if (invalidation === 'generation') addShape(f.scope, profile);
    else f.scope.release();
    const writes = f.writes();
    assert.equal(f.operation.valid(), false);
    f.operation.previewDrop(f.event);
    assert.equal(f.operation.commitDrop(f.event), false);
    assert.deepEqual(f.calls, []);
    assert.equal(f.writes(), writes);
    f.scope.release();
  });

test('single registered module retains its own focus while a move remains atomic and undoable', () => {
  const f = fixture(),
    host = f.options.getHost(),
    node = f.view.entries.get(f.id);
  host.ownerDocument.activeElement = node;
  const before = f.scope.getDraft(),
    writes = f.writes();
  f.commands.beginMove({ ...f.event, ctrlKey: false }, [f.id]);
  assert.equal(host.ownerDocument.activeElement, node);
  assert.equal(f.pending().focusTarget, node, 'the gesture keeps the same keyboard focus owner');
  assert.equal(f.pending().valid(), true);
  f.pending().preview({ x: 24, y: 8 }, true);
  assert.equal(f.writes(), writes, 'preview does not author');
  assert.equal(f.pending().commit(), true);
  assert.equal(f.writes(), writes + 1);
  assert.deepEqual(compositionModuleWindow(f.scope.getComposition(), f.id), {
    ...f.frame,
    left: f.frame.left + 24,
    top: f.frame.top + 8,
  });
  assert.ok(f.scope.undo());
  assert.deepEqual(f.scope.getDraft(), before);
  f.scope.release();
});

for (const state of [
  'unfocused',
  'detached',
  'replaced registration',
  'outside host',
  'different target',
  'multiple selection',
  'overlay',
])
  test(`move focus uses its existing fallback for ${state}`, () => {
    const f = fixture(),
      host = f.options.getHost(),
      node = f.view.entries.get(f.id);
    host.ownerDocument.activeElement = node;
    let target = node,
      ids = [f.id];
    if (state === 'unfocused') host.ownerDocument.activeElement = null;
    if (state === 'detached') node.isConnected = false;
    if (state === 'replaced registration') f.view.entries.set(f.id, { ...node });
    if (state === 'outside host') host.contains = () => false;
    if (state === 'different target') target = { matches: () => false, closest: () => null };
    if (state === 'multiple selection') {
      const second = addShape(f.scope, profile);
      const frame = compositionModuleWindow(f.scope.getComposition(), second);
      f.view.content = f.scope.getSnapshot();
      f.view.layers = artworkLayers(f.view.content);
      f.view.entries.set(second, { ...node, getBoundingClientRect: () => frame });
      f.view.frames.set(second, { current: frame });
      ids = [f.id, second];
    }
    if (state === 'overlay')
      target = {
        matches: selector => selector === '.space-selection',
        closest: () => null,
        focus: () => {
          host.ownerDocument.activeElement = target;
        },
      };
    const before = f.scope.getDraft();
    f.commands.beginMove({ ...f.event, target, ctrlKey: false }, ids);
    assert.equal(host.ownerDocument.activeElement, state === 'overlay' ? target : host);
    assert.equal(f.pending()?.focusTarget, undefined, 'fallback cannot retain an unrelated module focus target');
    assert.deepEqual(f.scope.getDraft(), before, 'choosing focus never authors content');
    f.scope.release();
  });
