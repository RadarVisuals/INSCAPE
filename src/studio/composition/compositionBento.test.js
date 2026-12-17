import { drawnCellArgs, drawOuterCell } from './fixtures/cellDrawing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionBentoSettings, compositionBentoDividers, resizeCompositionBento, setCompositionBentoSettings,
  setCompositionCellTile, setCompositionCellProfileLayout, setCompositionCellPicture } from './compositionBento.js';
import { compositionModuleWindow, withCompositionModuleWindow, validCompositionArtwork, projectCompositionEditorDocument, compositionResponsiveLayout } from './compositionEditorDocument.js';
import { addImageModule, saveImageModule } from '../image/imageModuleSession.js';
import { createCompositionExample } from './compositionExample.js';
import { addShape, editShape } from '../shape/shapeSession.js';
import { restoreCompositionEditorDocument } from './compositionEditorDocument.js';
import { compositionCellMerge, mergeCompositionCells } from './compositionCellStructure.js';
import { projectCompositionMember } from './editorCellGeometry.js';
import { addTextModule } from '../text/textSession.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { removeCompositionModule } from '../saving/removeCompositionModule.js';

const profile = '0x' + '7'.repeat(40);
function fixture(count = 6, seed = 42) {
  const data = new Map(); let failure = false;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => { if (failure) throw Error('Full'); data.set(key, value); }, removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage }), scope = createCompositionEditorScope(root);
  let columns = Math.min(4, Math.ceil(Math.sqrt(count)));
  while (count % columns) columns--;
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns, rows: count / columns }, seed, scope.getGeneration());
  return { root, scope, storage, fail: value => { failure = value; }, edit: (action, ...args) => scope.editBento(action, args, scope.getGeneration()) };
}
function bounded(value) {
  assert.ok(validCompositionArtwork(value));
  const { width, height, gap, padding } = compositionBentoSettings(value), area = value.canvas.area;
  const rectangles = value.cells.map(cell => compositionModuleWindow(value, cell.id));
  for (const [i, a] of rectangles.entries()) {
    assert.ok(a.width >= 80 && a.height >= 24);
    assert.ok(a.left >= area.left + padding && a.top >= area.top + padding);
    assert.ok(a.left + a.width <= area.left + width - padding && a.top + a.height <= area.top + height - padding);
    for (const b of rectangles.slice(i + 1)) assert.ok(a.left + a.width + gap <= b.left || b.left + b.width + gap <= a.left
      || a.top + a.height + gap <= b.top || b.top + b.height + gap <= a.top);
  }
}

function closed(value) {
  bounded(value);
  const { width, height, gap, padding } = compositionBentoSettings(value);
  const rectangles = value.cells.map(cell => compositionModuleWindow(value, cell.id));
  assert.equal(rectangles.reduce((sum, r) => sum + (r.width + gap) * (r.height + gap), 0), (width - padding * 2 + gap) * (height - padding * 2 + gap));
}

// Explicit empty geometry keeps merge/insertion fixtures independent of UI commands.
function seedCellFrames(state, entries) {
  const draft = state.root.getDraft(), value = draft, shape = value.shapes[0], cell = value.cells[0];
  value.shapes = entries.map(([id], index) => ({ ...shape, id, name: 'Cell ' + (index + 1) }));
  value.cells = entries.map(([id]) => ({ ...structuredClone(cell), id, members: [] }));
  value.canvas.shapes = entries.map(([id, window]) => ({ ...value.canvas.shapes[0], id, frame: window }));
  value.artworkLayers = entries.map(([id]) => id);
  assert.ok(state.root.commitCompletedOperation(draft, { expectedGeneration: state.root.getGeneration() }));
  closed(state.scope.getComposition());
}
function fourCells() {
  const state = fixture(1), first = state.scope.getCells()[0].id;
  seedCellFrames(state, [[first, { left: 24, top: 24, width: 684, height: 414 }],
    ['shape:bottom-left', { left: 24, top: 462, width: 684, height: 414 }],
    ['shape:right', { left: 732, top: 24, width: 684, height: 414 }],
    ['shape:bottom-right', { left: 732, top: 462, width: 684, height: 414 }]]);
  return { ...state, first };
}

test('one Grid cell retains overlapping independent Images when one artwork is replaced, including Undo and reload', () => {
  const { scope, storage } = fixture(1), cell = scope.getCells()[0].id;
  const frame = compositionModuleWindow(scope.getComposition(), cell);
  const artwork = createCompositionExample().imageModules[0].artwork;
  const placement = { cellId: cell, artwork, position: { left: frame.left, top: frame.top }, size: { width: Math.round(frame.width), height: Math.round(frame.height) } };
  const first = addImageModule(scope, profile, placement), second = addImageModule(scope, profile, placement);
  const before = scope.getComposition(), current = before.imageModules.find(image => image.id === first);
  const replacement = { ...current, artwork: { ...artwork, id: 'artwork:replacement',
    asset: { ...artwork.asset, media: { ...artwork.asset.media, url: 'https://images.example/replacement.webp' } },
    crop: { x: .3, y: .6, zoom: 2 } } };
  assert.ok(saveImageModule(scope, profile, current, replacement));
  const after = scope.getComposition();
  assert.deepEqual(after.imageModules.find(image => image.id === first), replacement);
  assert.deepEqual(after.cells.find(item => item.id === cell).members, [first, second]);
  assert.deepEqual(after.imageModules.find(image => image.id === second), before.imageModules.find(image => image.id === second));
  assert.deepEqual(after.canvas, before.canvas, 'replacement preserves positions, layer order and overlapping frames');
  assert.deepEqual(compositionModuleWindow(after, first), compositionModuleWindow(after, second));
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), after);
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release(); scope.release();
});

test('deleting cells keeps the grid closed: neighbours only grow, and a single deleted cell is always filled', () => {
  for (const count of [3, 6, 10, 16]) for (const seed of [1, 12, 42, 77]) {
    const { scope } = fixture(count, seed), before = structuredClone(scope.getComposition());
    const selections = [...before.cells.map(cell => [cell.id]), before.cells.filter((_, i) => i % 2 === 0).map(cell => cell.id),
      before.cells.filter(cell => compositionModuleWindow(before, cell.id).top === compositionModuleWindow(before, before.cells[0].id).top).map(cell => cell.id)];
    for (const ids of selections) {
      editArtworkLayers(scope, profile, { type: 'delete', ids });
      assert.equal(scope.getCells().length, count - ids.length);
      if (scope.getCells().length) bounded(scope.getComposition());
      const after = scope.getComposition(), inside = (outer, inner) => outer.left <= inner.left && outer.top <= inner.top
        && outer.left + outer.width >= inner.left + inner.width && outer.top + outer.height >= inner.top + inner.height;
      for (const cell of scope.getCells()) assert.ok(inside(compositionModuleWindow(after, cell.id), compositionModuleWindow(before, cell.id)));
      if (ids.length === 1 && scope.getCells().length) {
        const hole = compositionModuleWindow(before, ids[0]);
        const centre = { left: hole.left + hole.width / 2, top: hole.top + hole.height / 2, width: 0, height: 0 };
        assert.ok(scope.getCells().some(cell => inside(compositionModuleWindow(after, cell.id), centre)), 'the hole is filled');
      }
      assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
    }
    scope.release();
  }
});

test('deleting a spanning cell lets its neighbours fill the column, carries live artwork and remains one atomic history operation', () => {
  const { root, scope, edit, fail, storage, first } = fourCells();
  edit('merge', first, 'below');
  const neighbour = 'shape:right', frame = compositionModuleWindow(scope.getComposition(), neighbour);
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(neighbour, candidate, opts) };
  const image = addImageModule(target, profile, { artwork: createCompositionExample().imageModules[0].artwork,
    position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  fail(true);
  assert.equal(removeCompositionModule(scope, profile, 'shape', before.shapes.find(item => item.id === first)), false);
  assert.deepEqual(scope.getComposition(), before); fail(false);
  const presentation = structuredClone(scope.getSnapshot().canvas);
  presentation.imageModules.find(item => item.id === image).position.left += 10;
  editArtworkLayers(scope, profile, { type: 'delete', ids: [first] }, scope.getGeneration(), presentation);
  const after = structuredClone(scope.getComposition()); bounded(after);
  const hole = compositionModuleWindow(before, first), gap = before.bento.gap;
  assert.deepEqual(compositionModuleWindow(after, neighbour), { ...frame, left: hole.left, width: frame.width + hole.width + gap },
    'the neighbour grows into the deleted column');
  const filled = compositionModuleWindow(after, neighbour), artwork = compositionModuleWindow(after, image);
  assert.equal(artwork.width, filled.width);
  assert.ok(Math.abs(artwork.left - (filled.left + 10 * filled.width / frame.width)) < 1e-9, 'live content placement remains unchanged');
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition().cells, before.cells);
  assert.equal(compositionModuleWindow(scope.getComposition(), image).left, frame.left + 10);
  assert.equal(scope.redo(), true); assert.deepEqual(scope.getComposition(), after);
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
  const remaining = scope.getCells().map(cell => cell.id);
  editArtworkLayers(scope, profile, { type: 'delete', ids: remaining });
  assert.equal(scope.getCells().length, 0, 'deleting the final cells leaves an empty canvas');
  assert.equal(scope.getComposition().imageModules.some(item => item.id === image), false, 'deleting the owning cell also removes its artwork');
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), after, 'one Undo restores the deleted cells and their artwork');
  scope.release();
});

test('deletion leaves interlocking spans and remaining cell identities unchanged', () => {
  const { scope } = fixture(5), before = structuredClone(scope.getComposition()), ids = before.cells.map(cell => cell.id);
  let next = before;
  // A pinwheel has no complete neighbour along any side of its central cell.
  const frames = [[24, 24, 920, 276], [968, 24, 448, 576], [496, 624, 920, 252], [24, 324, 448, 552], [496, 324, 448, 276]];
  for (let i = 0; i < 5; i++) next = withCompositionModuleWindow(next, ids[i], Object.fromEntries(['left', 'top', 'width', 'height'].map((key, j) => [key, frames[i][j]])));
  const draft = scope.getDraft();
  assert.equal(scope.commitCompletedOperation({ ...draft, canvas: next.canvas }, { expectedGeneration: scope.getGeneration() }), true); closed(scope.getComposition());
  editArtworkLayers(scope, profile, { type: 'delete', ids: [ids[4]] });
  bounded(scope.getComposition());
  for (const id of ids.slice(0, 4)) assert.deepEqual(compositionModuleWindow(scope.getComposition(), id), compositionModuleWindow(next, id));
  assert.deepEqual(scope.getCells().map(cell => cell.id), ids.slice(0, 4)); scope.release();
});

test('directional merges create spanning cells without moving other cells', () => {
  for (const [direction, target, neighbour] of [['below', 'first', 'shape:bottom-left'], ['above', 'shape:bottom-left', 'first'],
    ['right', 'first', 'shape:right'], ['left', 'shape:right', 'first']]) {
    const { scope, edit, first } = fourCells(), before = structuredClone(scope.getComposition());
    const id = target === 'first' ? first : target, removed = neighbour === 'first' ? first : neighbour;
    const shape = before.shapes.find(item => item.id === id);
    edit('merge', id, direction);
    const merged = structuredClone(scope.getComposition()); closed(merged);
    assert.equal(merged.cells.length, 3); assert.equal(merged.cells.some(cell => cell.id === removed), false);
    assert.deepEqual(merged.shapes.find(item => item.id === id), shape);
    for (const divider of compositionBentoDividers(merged)) closed(resizeCompositionBento(merged, divider.id, divider.position + 20));
    for (const cell of merged.cells.filter(cell => cell.id !== id))
      assert.deepEqual(compositionModuleWindow(merged, cell.id), compositionModuleWindow(before, cell.id));
    assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
    assert.equal(scope.redo(), true); assert.deepEqual(scope.getComposition(), merged);
    scope.release();
  }
  const { scope, edit, first } = fourCells();
  edit('merge', first, 'below');
  assert.match(compositionCellMerge(scope.getComposition(), 'shape:right', 'left').reason, /outer boundary/u);
  edit('merge', first, 'right'); closed(scope.getComposition());
  assert.equal(scope.getCells().length, 1, 'a tall cell can absorb both stacked neighbours');
  scope.release();
});

function staggeredCells(gap = 24, transpose = false) {
  const state = fixture(6), draft = state.root.getDraft(), value = draft;
  const frames = [
    { left: 24, top: 24, width: 1000, height: 260 },
    { left: 1024 + gap, top: 24, width: 392 - gap, height: 260 },
    { left: 24, top: 284 + gap, width: 1080, height: 340 },
    { left: 1104 + gap, top: 284 + gap, width: 312 - gap, height: 340 },
    { left: 24, top: 624 + 2 * gap, width: 920, height: 252 - 2 * gap },
    { left: 944 + gap, top: 624 + 2 * gap, width: 472 - gap, height: 252 - 2 * gap },
  ];
  value.bento = { gap, padding: 24 };
  if (transpose) value.canvas.area = { left: 0, top: 0, width: 900, height: 1440 };
  value.cells.forEach((cell, i) => {
    const r = frames[i];
    value.canvas.shapes.find(item => item.id === cell.id).frame = transpose
      ? { left: r.top, top: r.left, width: r.height, height: r.width } : r;
  });
  assert.ok(state.root.commitCompletedOperation(draft, { expectedGeneration: state.root.getGeneration() }));
  closed(state.scope.getComposition());
  return { ...state, ids: value.cells.map(cell => cell.id) };
}

test('directional merge aligns staggered neighbouring cells and leaves other rows exact', () => {
  for (const gap of [0, 24]) for (const direction of ['above', 'below', 'left', 'right']) {
    const transpose = ['left', 'right'].includes(direction), reverse = ['above', 'left'].includes(direction);
    const { scope, edit, ids } = staggeredCells(gap, transpose), before = structuredClone(scope.getComposition());
    const selected = ids[reverse ? 2 : 0], removed = ids[reverse ? 0 : 2], cross = transpose ? 'top' : 'left', size = transpose ? 'height' : 'width';
    assert.equal(compositionCellMerge(before, selected, direction).reason, undefined);
    edit('merge', selected, direction);
    const after = structuredClone(scope.getComposition()); closed(after);
    assert.equal(after.cells.length, 5); assert.equal(after.cells.some(cell => cell.id === removed), false);
    assert.equal(compositionModuleWindow(after, selected)[cross], compositionModuleWindow(before, selected)[cross]);
    assert.equal(compositionModuleWindow(after, selected)[size], compositionModuleWindow(before, selected)[size]);
    for (const id of [ids[reverse ? 3 : 1], ...ids.slice(4)])
      assert.deepEqual(compositionModuleWindow(after, id), compositionModuleWindow(before, id));
    assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
    assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), after); scope.release();
  }
});

test('unequal-width merge fits native contents, preserves privacy and saves alignment with the merge atomically', () => {
  const { root, scope, edit, fail, storage, ids } = staggeredCells(), [first, , below, beside] = ids;
  for (const id of [first, below, beside]) {
    const frame = compositionModuleWindow(scope.getComposition(), id);
    const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(id, candidate, opts) };
    addImageModule(target, profile, { artwork: createCompositionExample().imageModules[0].artwork,
      position: { left: frame.left + 10, top: frame.top + 10 }, size: { width: 200, height: 160 } });
    addTextModule(target, profile, { frame: { left: frame.left + 20, top: frame.top + 20, width: 240, height: 120 } }, { visibility: 'PUBLIC' });
    addShape(target, profile, { position: { left: frame.left + 30, top: frame.top + 30 }, size: { width: 100, height: 100 } });
  }
  const draft = root.getDraft();
  draft.shapes.find(item => item.id === beside).visibility = 'PRIVATE';
  draft.cells.find(cell => cell.id === below).lockedMembers = [...draft.cells.find(cell => cell.id === below).members];
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  fail(true); assert.throws(() => edit('merge', first, 'below'), /could not be saved/u); fail(false);
  assert.deepEqual(scope.getComposition(), before, 'alignment is not saved separately when the merge cannot be saved');
  edit('merge', first, 'below');
  const after = structuredClone(scope.getComposition()); closed(after);
  const merged = after.cells.find(cell => cell.id === first), lower = before.cells.find(cell => cell.id === below);
  assert.deepEqual(merged.members, [...before.cells[0].members, ...lower.members]);
  assert.deepEqual(merged.lockedMembers, lower.members);
  for (const id of [first, below, beside]) {
    const oldFrame = compositionModuleWindow(before, id);
    const alignedFrame = id === below ? { ...oldFrame, width: 1000 }
      : id === beside ? compositionModuleWindow(after, id) : oldFrame;
    for (const member of before.cells.find(cell => cell.id === id).members) {
      const expected = projectCompositionMember(oldFrame, alignedFrame, compositionModuleWindow(before, member));
      if (member.startsWith('image:')) { expected.width = Math.round(expected.width); expected.height = Math.round(expected.height); }
      assert.deepEqual(compositionModuleWindow(after, member), expected);
    }
  }
  assert.deepEqual(after.texts, before.texts);
  assert.deepEqual(after.artworkLayers, before.artworkLayers.filter(id => id !== below));
  const published = projectCompositionEditorDocument(after);
  assert.ok(validCompositionArtwork(published, true));
  for (const id of [beside, ...before.cells.find(cell => cell.id === beside).members])
    assert.equal([...published.shapes, ...published.imageModules, ...published.texts].some(item => item.id === id), false);
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), after); scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
});

test('contents at their minimum never block alignment; incompatible visibility does', () => {
  const { root, scope, ids, edit } = staggeredCells(), below = ids[2];
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(below, candidate, opts) };
  const text = addTextModule(target, profile, { cellId: below, frame: { ...compositionModuleWindow(scope.getComposition(), below), width: 80, height: 100 } });
  // A manually sized frame at the native minimum stays at that minimum while
  // its cell contracts, instead of refusing the alignment.
  edit('fitText', below, text, false);
  let minimum = root.getDraft();
  minimum = withCompositionModuleWindow(minimum, text, { ...compositionModuleWindow(minimum, text), width: 1 });
  assert.ok(root.commitCompletedOperation(minimum, { expectedGeneration: root.getGeneration() }));
  assert.equal(compositionCellMerge(scope.getComposition(), ids[0], 'below').reason, undefined);
  const draft = root.getDraft(); draft.shapes.find(item => item.id === below).visibility = 'PRIVATE';
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  assert.match(compositionCellMerge(scope.getComposition(), ids[0], 'below').reason, /publication visibility/u);
  scope.release();
});

test('a staggered middle cell aligns both edges, making room before contraction', () => {
  const { root, scope, edit } = fixture(6), draft = root.getDraft(), ids = draft.cells.map(cell => cell.id);
  const widths = [[400, 500, 444], [300, 500, 544]];
  for (let row = 0; row < 2; row++) {
    let left = 24;
    for (let column = 0; column < 3; column++) {
      const width = widths[row][column];
      draft.canvas.shapes.find(item => item.id === ids[row * 3 + column]).frame = { left, top: 24 + row * 438, width, height: 414 };
      left += width + 24;
    }
  }
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  const lower = ids[4], target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(lower, candidate, opts) };
  const text = addTextModule(target, profile, { frame: { ...compositionModuleWindow(scope.getComposition(), lower), width: 180, height: 100 } });
  const before = structuredClone(scope.getComposition());
  edit('merge', ids[1], 'below');
  const after = scope.getComposition(); closed(after);
  assert.deepEqual(compositionModuleWindow(after, ids[1]), { left: 448, top: 24, width: 500, height: 852 });
  assert.equal(compositionModuleWindow(after, text).left, compositionModuleWindow(before, text).left + 100);
  assert.equal(compositionModuleWindow(after, text).width, 180);
  assert.equal(compositionModuleWindow(after, ids[3]).width, 400);
  assert.equal(compositionModuleWindow(after, ids[5]).width, 444);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before); scope.release();
});

test('available merges keep generated partitions closed without mutating the proposal input', () => {
  let alignedCount = 0;
  for (const count of [3, 6, 10, 16]) for (const seed of [1, 12, 42, 77]) {
    const { scope } = fixture(count, seed), before = structuredClone(scope.getComposition());
    for (const cell of before.cells) for (const direction of ['above', 'below', 'left', 'right']) {
      const plan = compositionCellMerge(before, cell.id, direction);
      if (plan.reason) continue;
      if (plan.aligned !== before) alignedCount++;
      closed(mergeCompositionCells(before, cell.id, direction));
    }
    assert.deepEqual(scope.getComposition(), before); scope.release();
  }
  assert.ok(alignedCount > 0);
});

test('merge preserves native content, locked members, ordering, publication and reload', () => {
  const { root, scope, edit, storage, first } = fourCells(), neighbour = 'shape:bottom-left';
  for (const id of [first, neighbour]) {
    const frame = compositionModuleWindow(scope.getComposition(), id);
    const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(id, candidate, opts) };
    addImageModule(target, profile, { artwork: createCompositionExample().imageModules[0].artwork,
      position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
    addShape(target, profile, { position: { left: frame.left + 20, top: frame.top + 20 }, size: { width: 100, height: 100 } });
    addTextModule(target, profile, { position: { left: frame.left + 30, top: frame.top + 30 } }, { visibility: 'PUBLIC' });
  }
  const draft = root.getDraft();
  draft.cells = draft.cells.map(cell => [first, neighbour].includes(cell.id) ? { ...cell, lockedMembers: [...cell.members],
    mobile: { ...cell.mobile, referenceWidth: 390, placements: [{ id: cell.members[0], frame: { left: 20, top: 30, width: 180, height: 140 } }] } } : cell);
  assert.equal(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }), true);
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  const members = before.cells.filter(cell => [first, neighbour].includes(cell.id)).flatMap(cell => cell.members);
  edit('merge', first, 'below');
  const merged = structuredClone(scope.getComposition()), cell = merged.cells.find(cell => cell.id === first); closed(merged);
  assert.deepEqual(cell.members, members); assert.deepEqual(cell.lockedMembers, members);
  assert.equal(cell.mobile.placements.length, 2); assert.ok(cell.mobile.placements[1].frame.top > cell.mobile.placements[0].frame.top);
  assert.deepEqual(merged.imageModules, before.imageModules); assert.deepEqual(merged.texts, before.texts);
  for (const id of members) assert.deepEqual(compositionModuleWindow(merged, id), compositionModuleWindow(before, id));
  assert.deepEqual(merged.artworkLayers, before.artworkLayers.filter(id => id !== neighbour));
  assert.ok(validCompositionArtwork(projectCompositionEditorDocument(merged), true));
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before); assert.ok(scope.redo());
  scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), merged); reopened.release();
});

test('merge rejects conflicting content, hidden/private neighbours and stale saves', () => {
  const { root, scope, edit, fail, first } = fourCells(), before = structuredClone(scope.getComposition());
  for (const [action, args] of [['merge', [first, 'below']]]) {
    fail(true); assert.throws(() => edit(action, ...args), /could not be saved/u); fail(false);
    assert.deepEqual(scope.getComposition(), before);
    assert.throws(() => scope.editBento(action, args, scope.getGeneration() - 1), /changed/u);
  }
  assert.throws(() => edit('merge', first, 'above'), /no neighbouring/u);
  const patch = make => { const draft = root.getDraft(); make(draft); assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() })); };
  const link = id => ({ id, kind: 'source', source: { profileAddress: profile, compositionId: root.getCompositionId(), moduleId: 'text:story' }, destination: null });
  patch(value => {
    value.links = [link('link:left'), link('link:right')];
    value.cells[0].content = 'link:left'; value.cells[1].content = 'link:right';
  });
  assert.throws(() => edit('merge', first, 'below'), /separate linked/u); assert.ok(scope.undo());
  patch(value => { value.links = [link('link:right')]; value.cells[1].content = 'link:right'; });
  edit('merge', first, 'below'); assert.equal(scope.getCells()[0].content, 'link:right'); assert.ok(scope.undo()); assert.ok(scope.undo());
  patch(value => { value.shapes.find(item => item.id === 'shape:bottom-left').visibility = 'PRIVATE'; });
  assert.throws(() => edit('merge', first, 'below'), /publication visibility/u); assert.ok(scope.undo());
  patch(value => { value.canvas.shapes.find(item => item.id === 'shape:bottom-left').open = false; });
  assert.throws(() => edit('merge', first, 'below'), /Show the neighbouring/u); assert.ok(scope.undo());
  const generation = scope.getGeneration(); scope.release();
  assert.throws(() => scope.editBento('merge', [first, 'below'], generation), /no longer active/u);
});

test('adding a cell includes live artwork placement in its history and preserves its size', () => {
  const { scope } = fixture(1), id = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), id);
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(id, candidate, opts) };
  const child = addShape(target, profile, { position: { left: frame.left + 20, top: frame.top + 20 }, size: { width: 100, height: 100 } });
  const presentation = structuredClone(scope.getSnapshot().canvas);
  presentation.shapes.find(item => item.id === child).frame.left += 60;
  const live = presentation.shapes.find(item => item.id === child).frame;
  drawOuterCell(scope, 'right', undefined, presentation);
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), id), frame);
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), child), live);
  assert.ok(scope.undo()); assert.deepEqual(compositionModuleWindow(scope.getComposition(), child), live);
  scope.release();
});

test('merging into a later cell keeps its background behind transferred artwork and preserves artwork blocks', () => {
  const { root, scope, edit, first } = fourCells(), lower = 'shape:bottom-left';
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(first, candidate, opts) };
  const child = addShape(target, profile, { position: { left: 50, top: 50 }, size: { width: 100, height: 100 } });
  const draft = root.getDraft(), rest = draft.artworkLayers.filter(id => ![first, lower, child].includes(id));
  draft.artworkLayers = [{ id: 'composition:test', name: 'Artwork block', children: [first, child] }, lower, ...rest];
  assert.ok(root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() }));
  edit('merge', lower, 'above');
  assert.deepEqual(scope.getComposition().artworkLayers, [{ id: 'composition:test', name: 'Artwork block', children: [lower, child] }, ...rest]);
  assert.ok(validCompositionArtwork(scope.getComposition())); scope.release();
});
test('Frameless Composition and cell outlines persist together without altering native geometry or another canvas', () => {
  const { root, scope, storage, edit, fail } = fixture();
  const shape = scope.getSnapshot().shapes[0], outline = { width: 3, color: '#ffffff', opacity: 1 };
  editShape(scope, profile, shape, { opacity: 0, outline });
  const before = structuredClone(scope.getComposition()), compositions = structuredClone(root.getDraft().compositions);
  edit('settings', { showFrame: false });
  const value = structuredClone(scope.getComposition());
  assert.deepEqual(value, { ...before, showFrame: false });
  assert.deepEqual(root.getDraft().compositions, compositions);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before); assert.ok(scope.redo());
  const published = projectCompositionEditorDocument(value);
  assert.ok(validCompositionArtwork(published, true)); assert.equal(published.showFrame, false);
  assert.deepEqual(published.shapes[0].outline, outline);
  assert.deepEqual(restoreCompositionEditorDocument(published).shapes[0].outline, outline);
  fail(true); assert.throws(() => edit('settings', { showFrame: true })); assert.deepEqual(scope.getComposition(), value); fail(false);
  for (const showFrame of [null, 'false', 0]) {
    assert.throws(() => edit('settings', { showFrame }));
    assert.equal(validCompositionArtwork({ ...value, showFrame }), false);
  }
  scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), value);
  reopened.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, ...compositionBentoSettings(value), showFrame: false }, 15, reopened.getGeneration());
  assert.equal(reopened.getComposition().showFrame, false); reopened.release();
});

test('Hiding the outer frame preserves fractional rectangles and different cell radii', () => {
  const { scope } = fixture(), value = structuredClone(scope.getComposition());
  value.canvas.shapes[0].frame.left += .25; value.cells[1].radius = 12;
  assert.deepEqual(setCompositionBentoSettings(value, { showFrame: false }), { ...value, showFrame: false });
  scope.release();
});

test('shared boundaries preserve a closed partition across rows and T junctions', () => {
  for (let count = 2; count <= 16; count++) for (let seed = 0; seed < 10; seed++) {
    const { scope } = fixture(count, seed), source = scope.getComposition(), dividers = compositionBentoDividers(source);
    assert.ok(dividers.length);
    for (const d of dividers) for (const position of [d.min - 100, d.position + 37, d.max + 100]) closed(resizeCompositionBento(source, d.id, position));
    scope.release();
  }
  const { scope, edit } = fixture(1);
  edit('settings', { width: 400, height: 900 });
  for (let i = 1; i < 16; i++) {
    drawOuterCell(scope, 'right'); closed(scope.getComposition());
  }
  const before = scope.getComposition();
  assert.throws(() => drawOuterCell(scope, 'right'), /room/u); assert.deepEqual(scope.getComposition(), before);
  scope.release();
});
test('size, gutter, margin and radius refit the closed grid and survive publication and reload', () => {
  const { scope, storage, edit } = fixture(8), before = structuredClone(scope.getComposition());
  edit('settings', { width: 1920, height: 1080, gap: 32, padding: 40, radius: 24 });
  const value = structuredClone(scope.getComposition()); closed(value);
  assert.deepEqual([value.canvas.area.width, value.canvas.area.height], [1920, 1080]);
  assert.deepEqual(value.bento, { gap: 32, padding: 40 }); assert.ok(value.cells.every(cell => cell.radius === 24));
  assert.ok(validCompositionArtwork(projectCompositionEditorDocument(value), true));
  edit('settings', { gap: 0 }); closed(scope.getComposition());
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), value);
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
  assert.equal(scope.redo(), true); scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), value); reopened.release();
});
test('existing generator geometry supplies initial spacing without changing saved work', () => {
  const { scope } = fixture(), value = structuredClone(scope.getComposition()); delete value.bento;
  const { columns, rows, ...geometry } = COMPOSITION_LAYOUT_DEFAULTS;
  assert.deepEqual(compositionBentoSettings(value), { ...geometry, count: columns * rows, showFrame: false, innerLines: null, frameOpacity: 1, frameRadius: 0, frameColor: null, backgroundColor: null, font: null, texture: null, room: { glass: true, parallax: false, glow: false } });
  bounded(setCompositionBentoSettings(value, { gap: 12, padding: 16 }));
  assert.equal(value.bento, undefined); scope.release();
});
test('stale gestures, invalid settings, failed storage and released scopes never partially change cells', () => {
  const { scope, edit, fail } = fixture(), before = structuredClone(scope.getComposition()), id = before.cells[0].id;
  const generation = scope.getGeneration();
  fail(true); assert.throws(() => edit('resizeCell', id, 'e', 10, 0), /could not be saved/u);
  assert.deepEqual(scope.getComposition(), before); fail(false);
  assert.throws(() => edit('settings', { gap: 257 }), /Gap must/u);
  assert.deepEqual(scope.getComposition(), before);
  drawOuterCell(scope, 'bottom');
  const changed = scope.getComposition();
  assert.throws(() => scope.editBento('resizeCell', [id, 'e', 20, 0], generation), /changed/u);
  assert.deepEqual(scope.getComposition(), changed);
  scope.release(); assert.throws(() => edit('settings', { radius: 16 }), /no longer active/u);
});

test('adding a full-height column grows the canvas, preserves sizes and carries artwork', () => {
  const { scope, edit, root, storage } = fixture(1);
  const first = scope.getCells()[0].id;
  drawOuterCell(scope, 'right'); drawOuterCell(scope, 'right'); drawOuterCell(scope, 'bottom');
  const frame = compositionModuleWindow(scope.getComposition(), first);
  const image = addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(first, candidate, opts) }, profile,
    { artwork: createCompositionExample().imageModules[0].artwork, position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  const before = structuredClone(scope.getComposition()), canvas = root.getDraft().compositions, delta = 320 + before.bento.gap;
  drawOuterCell(scope, 'right');
  const after = structuredClone(scope.getComposition()); bounded(after);
  assert.deepEqual(after.canvas.area, { ...before.canvas.area, width: before.canvas.area.width + delta });
  for (const cell of before.cells) {
    assert.deepEqual(compositionModuleWindow(after, cell.id), compositionModuleWindow(before, cell.id));
  }
  assert.deepEqual(compositionModuleWindow(after, image), compositionModuleWindow(before, image));
  assert.deepEqual(after.imageModules, before.imageModules); assert.deepEqual(after.texts, before.texts);
  assert.deepEqual(root.getDraft().compositions, canvas);
  const added = after.cells.find(cell => !before.cells.some(old => old.id === cell.id));
  assert.deepEqual(added.members, []);
  assert.equal(compositionModuleWindow(after, added.id).left, before.canvas.area.width - before.bento.padding + before.bento.gap);
  assert.ok(validCompositionArtwork(projectCompositionEditorDocument(after), true));
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
  assert.equal(scope.redo(), true); assert.deepEqual(scope.getComposition(), after); scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
});

test('a new bottom row extends the canvas without resizing existing rows or contents', () => {
  const { scope, edit, storage } = fixture(6);
  const first = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), first);
  const image = addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(first, candidate, opts) }, profile,
    { artwork: createCompositionExample().imageModules[0].artwork, position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  const before = structuredClone(scope.getComposition()); drawOuterCell(scope, 'bottom');
  const after = structuredClone(scope.getComposition()); closed(after);
  assert.equal(after.cells.length, before.cells.length + 1);
  for (const cell of before.cells) {
    const old = compositionModuleWindow(before,cell.id), next = compositionModuleWindow(after,cell.id);
    assert.deepEqual(next,old);
  }
  assert.deepEqual(compositionModuleWindow(after,image),compositionModuleWindow(before,image));
  assert.deepEqual(after.cells.slice(0, -1), before.cells);
  assert.equal(after.canvas.area.width, before.canvas.area.width);
  const last = compositionModuleWindow(after, after.cells.at(-1).id), { gap, padding } = compositionBentoSettings(before);
  assert.equal(last.width, before.canvas.area.width - 2 * padding);
  assert.deepEqual(after.canvas.area, { ...before.canvas.area, height: before.canvas.area.height + last.height + gap });
  assert.equal(last.top + last.height, after.canvas.area.top + after.canvas.area.height - padding);
  assert.ok(compositionBentoDividers(after).some(d => d.axis === 'y' && d.after.includes(after.cells.at(-1).id)));
  assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
  assert.equal(scope.redo(), true); scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), after); reopened.release();
});

test('adding beside a cell in a T junction preserves the closed band and valid shared edges', () => {
  const { root, scope, edit } = fixture(3), draft = root.getDraft();
  let value = draft;
  const frames = [{ left: 24, top: 24, width: 600, height: 852 },
    { left: 648, top: 24, width: 768, height: 414 }, { left: 648, top: 462, width: 768, height: 414 }];
  value.cells.forEach((cell, index) => { value = withCompositionModuleWindow(value, cell.id, frames[index]); });
  assert.equal(root.commitCompletedOperation(value, { expectedGeneration: root.getGeneration() }), true);
  drawOuterCell(scope, 'right');
  const after = scope.getComposition(); closed(after);
  assert.deepEqual(after.canvas.area, { ...value.canvas.area, width: value.canvas.area.width + 320 + value.bento.gap });
  for (const cell of value.cells) assert.deepEqual(compositionModuleWindow(after, cell.id), compositionModuleWindow(value, cell.id));
  assert.equal(compositionModuleWindow(after, after.cells.at(-1).id).height, 852);
  for (const d of compositionBentoDividers(after)) closed(resizeCompositionBento(after, d.id, d.position + 50));
  scope.release();
});

test('row/cell growth rejects size limits, failed storage and stale authority atomically', () => {
  const { scope, root, edit, fail } = fixture(1);
  const large = root.getDraft(); large.canvas.area = { ...large.canvas.area, width: 16384, height: 16384 };
  assert.ok(root.commitCompletedOperation(large, { expectedGeneration: root.getGeneration() }));
  const before = structuredClone(scope.getComposition()), generation = scope.getGeneration(), history = scope.getHistory();
  assert.throws(() => edit('drawCell', 'shape:overflow-x', {left:16384,top:24,width:320,height:240}, 'right'), /maximum Grid size/);
  assert.throws(() => edit('drawCell', 'shape:overflow-y', {left:24,top:16384,width:320,height:240}, 'bottom'), /maximum Grid size/);
  assert.deepEqual(scope.getComposition(), before); assert.deepEqual(scope.getHistory(), history);
  assert.ok(scope.undo());
  const current = structuredClone(scope.getComposition());
  for (const side of ['right', 'bottom']) {
    const action='drawCell', args=drawnCellArgs(current,side);
    fail(true); assert.throws(() => edit(action, ...args), /could not be saved/u); fail(false);
    assert.deepEqual(scope.getComposition(), current);
    assert.throws(() => scope.editBento(action, args, generation), /changed/u);
  }
  scope.release(); assert.throws(() => edit('drawCell', ...drawnCellArgs(current,'bottom')), /no longer active/u);
});

test('Grid preserves mixed radii through geometry, replacement and explicit per-cell styling', () => {
  const { scope, edit } = fixture(2);
  const [a, b] = scope.getCells();
  edit('cellRadius', a.id, 12); edit('cellRadius', b.id, 64);
  assert.equal(compositionBentoSettings(scope.getComposition()).radius, null);
  edit('settings', { width: 1600, gap: 30 });
  assert.deepEqual(scope.getCells().map(cell => cell.radius), [12, 64]);
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 1 }, 8, scope.getGeneration());
  assert.deepEqual(scope.getCells().map(cell => cell.radius), [12, 64]);
  edit('settings', { radius: 28 });
  assert.deepEqual(scope.getCells().map(cell => cell.radius), [28, 28]);
  scope.undo(); assert.deepEqual(scope.getCells().map(cell => cell.radius), [12, 64]);
  scope.release();
});

test('adding beside Text keeps its transparent article and supports a narrow native frame', () => {
  const { scope, edit } = fixture(1);
  edit('settings', { width: 320, height: 320 });
  const cell = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), cell);
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(cell, candidate, options) };
  const text = addTextModule(target, profile, { frame: frame }, { visibility: 'PUBLIC', appearance: { background: null } });
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), text), frame);
  assert.equal(scope.getComposition().texts[0].article.appearance.background, null);
  const before = structuredClone(scope.getComposition());
  drawOuterCell(scope, 'right');
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), cell), frame);
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), text), frame);
  edit('cellSize', cell, { width: 100 });
  const small = compositionModuleWindow(scope.getComposition(), cell);
  assert.ok(small.width >= 80 && small.width < 180);
  assert.deepEqual(compositionModuleWindow(scope.getComposition(), text), small);
  assert.deepEqual(scope.getComposition().texts, before.texts);
  assert.throws(() => addTextModule(target, profile, { cellId: cell, frame: { ...small, width: 79 } }), /Enlarge the cell/);
  assert.equal(scope.getComposition().texts.length, 1);
  scope.release();
});

test('a manually sized text box stays proportional when its cell reaches the minimum width', () => {
  const { scope, edit } = fixture(1);
  const cell = scope.getCells()[0].id;
  drawOuterCell(scope, 'right');
  const frame = compositionModuleWindow(scope.getComposition(), cell);
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(cell, candidate, options) };
  const text = addTextModule(target, profile, { frame: { ...frame, width: frame.width / 2 } });
  edit('resizeCell', cell, 'e', -20000, 0);
  assert.equal(compositionModuleWindow(scope.getComposition(), cell).width, 80);
  assert.equal(compositionModuleWindow(scope.getComposition(), text).width, 40);
  assert.ok(validCompositionArtwork(scope.getComposition()));
  edit('cellSize', cell, { width: frame.width });
  assert.equal(compositionModuleWindow(scope.getComposition(), text).width, frame.width / 2);
  scope.release();
});

test('cell height changes crop stationary text through preview, save, Undo and reload', () => {
  const { scope, edit, storage, first } = fourCells();
  const frame = compositionModuleWindow(scope.getComposition(), first);
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(first, candidate, options) };
  const text = addTextModule(target, profile, { frame: { ...frame, top: frame.top + 30, width: frame.width - 60, height: 180 } });
  const before = structuredClone(scope.getComposition());
  for (const height of [240, 100, 500]) {
    edit('cellSize', first, { height });
    const saved = scope.getComposition(), cell = compositionModuleWindow(saved, first), child = compositionModuleWindow(saved, text);
    const original = compositionModuleWindow(before, text);
    assert.deepEqual(child, original, 'cell height edits never move or resize the authored text');
    const gap = cell.top + cell.height - child.top - child.height;
    assert.deepEqual(saved.texts, before.texts, 'resizing does not rewrite the article');
    for (const width of [1440, 1100, 900]) {
      const layout = compositionResponsiveLayout(saved, width), r = layout.windows[first], t = layout.windows[text];
      assert.ok(Math.abs((r.top + r.height - t.top - t.height) / r.height - gap / cell.height) < .001,
        'the public projection preserves the overflow instead of pulling text back inside');
    }
    const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
    assert.deepEqual(reopened.getComposition(), saved); reopened.release();
    assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
    assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), saved);
    assert.ok(scope.undo());
  }
  scope.release();
});

test('minimum Image content rejects proportional shrink with a useful error and no history or data loss', () => {
  const { scope, edit, first: cell } = fourCells();
  const frame = compositionModuleWindow(scope.getComposition(), cell);
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(cell, candidate, options) };
  addImageModule(target, profile, { artwork: createCompositionExample().imageModules[0].artwork, position: { left: frame.left, top: frame.top }, size: { width: 32, height: 32 } });
  const before = structuredClone(scope.getComposition()), history = structuredClone(scope.getHistory());
  assert.throws(() => edit('cellSize', cell, { width: 60 }), /between|Image needs a frame/);
  assert.deepEqual(scope.getComposition(), before); assert.deepEqual(scope.getHistory(), history);
  scope.release();
});


test('numeric sizes move the shared edge: the neighbour takes the space and the canvas stays', () => {
  const { scope, edit, first } = fourCells(), before = scope.getComposition();
  edit('cellSize', first, { width: 400, height: 250 });
  const after = scope.getComposition(); closed(after);
  assert.deepEqual(after.canvas.area, before.canvas.area);
  assert.deepEqual(compositionModuleWindow(after, first), { left: 24, top: 24, width: 400, height: 250 });
  assert.deepEqual(compositionModuleWindow(after, 'shape:right'), { left: 448, top: 24, width: 968, height: 250 });
  // A straight line runs the whole width, so both rows follow it.
  assert.deepEqual(compositionModuleWindow(after, 'shape:bottom-left'), { left: 24, top: 298, width: 684, height: 578 });
  assert.deepEqual(compositionModuleWindow(after, 'shape:bottom-right'), { left: 732, top: 298, width: 684, height: 578 });
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before); scope.release();
});

test('left insertion and an upper row preserve a closed grid, authored content and Undo', () => {
  const { scope, root, edit } = fixture(2);
  const first = scope.getCells()[0].id;
  const before = scope.getComposition();
  drawOuterCell(scope, 'left', 'shape:left-added');
  let next = scope.getComposition(); closed(next);
  assert.equal(compositionModuleWindow(next, 'shape:left-added').left, compositionModuleWindow(before, first).left - 344);
  assert.deepEqual(compositionModuleWindow(next,first),compositionModuleWindow(before,first));
  assert.deepEqual(next.texts, before.texts); assert.deepEqual(next.imageModules, before.imageModules);
  root.undo(); assert.deepEqual(scope.getComposition(), before);
  drawOuterCell(scope, 'top', 'shape:upper'); next = scope.getComposition(); closed(next);
  const upper = compositionModuleWindow(next, 'shape:upper'), gap = next.bento.gap;
  for (const cell of before.cells) assert.deepEqual(compositionModuleWindow(next, cell.id), compositionModuleWindow(before,cell.id));
  assert.deepEqual(next.canvas.area, { ...before.canvas.area, top: before.canvas.area.top - upper.height - gap, height: before.canvas.area.height + upper.height + gap });
  root.undo(); assert.deepEqual(scope.getComposition(), before);
  scope.release();
});

// A spanning cell beside two stacked cells exercises independent placement.
function threeCells() {
  const state = fixture(1), left = state.scope.getCells()[0].id;
  seedCellFrames(state, [[left, { left: 24, top: 24, width: 684, height: 852 }],
    ['shape:right', { left: 732, top: 24, width: 684, height: 414 }],
    ['shape:bottom-right', { left: 732, top: 462, width: 684, height: 414 }]]);
  return { ...state, left, top: 'shape:right', bottom: 'shape:bottom-right' };
}

test('readable desktop reflow adds rows before the phone breakpoint without changing authored geometry', () => {
  const { scope } = fixture(16), before = scope.getComposition(), copy = structuredClone(before);
  const full = compositionResponsiveLayout(before, 1440), narrow = compositionResponsiveLayout(before, 700), phone = compositionResponsiveLayout(before, 390);
  assert.equal(full.stacked, false); assert.equal(narrow.stacked, true);
  assert.ok(narrow.height > 900 * 700 / 1440);
  assert.equal(narrow.cells.length, 16); assert.equal(phone.cells.length, 16);
  for (const cell of narrow.cells) { assert.ok(cell.frame.width >= 220 - .01); assert.ok(cell.frame.height >= 80 - 1e-8); }
  assert.deepEqual(before, copy); scope.release();
});
test('long native text retains a bounded responsive preview and its complete saved article', () => {
  const { scope, top } = threeCells(), frame = compositionModuleWindow(scope.getComposition(), top);
  const target = { ...scope, commitCompletedOperation: (candidate, options) => scope.commitInCell(top, candidate, options) };
  const text = addTextModule(target, profile, { cellId: top, frame: frame });
  const value = scope.getComposition(), saved = structuredClone(value);
  const layout = compositionResponsiveLayout(value, 390), long = structuredClone(value);
  long.texts.find(item => item.id === text).article.content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A complete long article. '.repeat(200) }] }] };
  const longer = compositionResponsiveLayout(long, 390);
  assert.deepEqual(longer.windows, layout.windows, 'adding text does not stretch the preview or move neighbouring cells');
  assert.ok(layout.windows[text].height <= layout.windows[top].height);
  assert.deepEqual(value, saved); scope.release();
});


test('Composition frame colors save atomically with undo, publication, recovery and canvas isolation', () => {
  const { root, scope, storage, edit, fail } = fixture();
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  const colors = { frameColor: '#ff5500', backgroundColor: '#345678' };
  edit('settings', colors);
  const saved = structuredClone(scope.getComposition());
  assert.deepEqual(saved, { ...before, showFrame: false, ...colors });
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), saved);
  const published = projectCompositionEditorDocument(saved);
  assert.ok(validCompositionArtwork(published, true));
  const restored = restoreCompositionEditorDocument(published);
  for (const key of Object.keys(colors)) assert.equal(restored[key], colors[key]);
  fail(true); assert.throws(() => edit('settings', { frameColor: '#abcdef' })); fail(false);
  assert.deepEqual(scope.getComposition(), saved);
  for (const key of Object.keys(colors)) for (const invalid of ['red', '#abc', '#12345678', 123, ['#abcdef']]) {
    assert.throws(() => edit('settings', { [key]: invalid }));
    assert.equal(validCompositionArtwork({ ...saved, [key]: invalid }), false);
  }
  scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), saved);
  reopened.generateCellLayout(COMPOSITION_LAYOUT_DEFAULTS, 15, reopened.getGeneration());
  for (const key of Object.keys(colors)) assert.equal(reopened.getComposition()[key], colors[key]);
  reopened.editBento('settings', [{ frameColor: null, backgroundColor: null }], reopened.getGeneration());
  assert.equal(reopened.getComposition().frameColor, null);
  assert.ok(reopened.undo()); assert.equal(reopened.getComposition().frameColor, colors.frameColor);
  reopened.release();
});


test('outer frame radius is independent of cell radii and survives history, storage and publication', () => {
  const { root, scope, storage, edit, fail } = fixture();
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  edit('settings', { frameRadius: 32 });
  const saved = structuredClone(scope.getComposition());
  assert.deepEqual(saved, { ...before, showFrame: false, frameRadius: 32 });
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), saved);
  const published = projectCompositionEditorDocument(saved);
  assert.ok(validCompositionArtwork(published, true));
  assert.equal(restoreCompositionEditorDocument(published).frameRadius, 32);
  fail(true); assert.throws(() => edit('settings', { frameRadius: 64 })); fail(false);
  assert.deepEqual(scope.getComposition(), saved);
  for (const frameRadius of [-1, 161, null, '32', Infinity, NaN]) {
    assert.throws(() => edit('settings', { frameRadius }));
    assert.equal(validCompositionArtwork({ ...saved, frameRadius }), false);
  }
  edit('settings', { showFrame: false }); assert.equal(scope.getComposition().frameRadius, 32);
  edit('settings', { radius: 12 }); assert.equal(scope.getComposition().frameRadius, 32);
  edit('settings', { frameRadius: 0 }); assert.ok(scope.getComposition().cells.every(cell => cell.radius === 12));
  assert.ok(scope.undo());
  const last = structuredClone(scope.getComposition()); scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), last);
  reopened.generateCellLayout(COMPOSITION_LAYOUT_DEFAULTS, 15, reopened.getGeneration());
  assert.equal(reopened.getComposition().frameRadius, 32); reopened.release();
});


for (const opacityKey of ['frameOpacity']) test(`${opacityKey} preserves geometry and saves transparent and partial appearance`, () => {
  const { root, scope, storage, edit, fail } = fixture();
  edit('settings', { frameColor: '#ff5500', backgroundColor: '#001120', frameRadius: 32 });
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  for (const opacity of [0, .35, 1]) {
    edit('settings', { [opacityKey]: opacity });
    const saved = structuredClone(scope.getComposition());
    assert.deepEqual(saved, { ...before, [opacityKey]: opacity });
    assert.deepEqual(root.getDraft().compositions, canvases);
    assert.ok(scope.undo()); assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), saved);
    const published = projectCompositionEditorDocument(saved);
    assert.ok(validCompositionArtwork(published, true));
    assert.equal(restoreCompositionEditorDocument(published)[opacityKey], opacity);
  }
  edit('settings', { [opacityKey]: 0 });
  const transparent = structuredClone(scope.getComposition());
  fail(true); assert.throws(() => edit('settings', { [opacityKey]: .5 })); fail(false);
  assert.deepEqual(scope.getComposition(), transparent);
  for (const opacity of [-1, 1.01, null, '0', Infinity, NaN]) {
    assert.throws(() => edit('settings', { [opacityKey]: opacity }));
    assert.equal(validCompositionArtwork({ ...transparent, [opacityKey]: opacity }), false);
  }
  scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), transparent); reopened.release();
});


test('cell grain coverage is independent of fill opacity and survives history, publication and reload', () => {
  const { root, scope, storage, edit, fail } = fixture(2), id = scope.getCells()[0].id;
  editShape(scope, profile, scope.getSnapshot().shapes.find(item => item.id === id), { grain: .8, opacity: 0 });
  const before = structuredClone(scope.getComposition()), canvases = structuredClone(root.getDraft().compositions);
  assert.equal(before.cells.find(cell => cell.id === id).grainOverContent, undefined);
  edit('cellGrain', id, false);
  const saved = structuredClone(scope.getComposition());
  assert.equal(saved.cells.find(cell => cell.id === id).grainOverContent, false);
  assert.deepEqual(saved.shapes, before.shapes);
  assert.deepEqual(root.getDraft().compositions, canvases);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(), before);
  assert.ok(scope.redo()); assert.deepEqual(scope.getComposition(), saved);
  for (const grainOverContent of [null, 'false', 0]) {
    assert.throws(() => edit('cellGrain', id, grainOverContent));
    assert.equal(validCompositionArtwork({ ...saved, cells: saved.cells.map(cell => cell.id === id ? { ...cell, grainOverContent } : cell) }), false);
  }
  fail(true); assert.throws(() => edit('cellGrain', id, true)); fail(false);
  assert.deepEqual(scope.getComposition(), saved);
  const published = projectCompositionEditorDocument(saved);
  assert.ok(validCompositionArtwork(published, true));
  assert.equal(restoreCompositionEditorDocument(published).cells.find(cell => cell.id === id).grainOverContent, false);
  scope.release();
  const reopened = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  assert.deepEqual(reopened.getComposition(), saved); reopened.release();
});


test('fractional shared edges retain their resize handles and preserve adjoining cells', () => {
  const { scope } = fixture(3), value = structuredClone(scope.getComposition());
  const [a, b, c] = value.cells.map(cell => cell.id);
  const regions = [[a, { left: 24, top: 24, width: 100.3, height: 852 }], [b, { left: 148.3000000001, top: 24, width: 600, height: 852 }], [c, { left: 772.3, top: 24, width: 643.7, height: 852 }]];
  for (const [id, frame] of regions) Object.assign(value.canvas.shapes.find(item => item.id === id).frame, frame);
  assert.ok(compositionBentoDividers(value).some(d => d.before.includes(a) && d.after.includes(b)));
  scope.release();
});

test('empty space cells keep their place on a wide page and drop out when stacked on a phone', async () => {
  const { createStudioDraft } = await import('../saving/domain/studioComposition.js');
  const draft = createStudioDraft('0x' + '1'.repeat(40), 'grid');
  const empty = draft.cells[1].id;
  draft.shapes = draft.shapes.map(shape => shape.id === empty ? { ...shape, opacity: 0, grain: 0 } : shape);
  const ids = width => compositionResponsiveLayout(draft, width).cells.map(cell => cell.id);
  assert.ok(ids(4000).includes(empty));
  assert.ok(!ids(375).includes(empty));
  assert.equal(ids(375).length, draft.cells.length - 1);
});

test('the page font is a known font or the Inscape default, and new text starts in it', async () => {
  const { createStudioDraft } = await import('../saving/domain/studioComposition.js');
  const { compositionTextDefaults } = await import('./compositionTextDefaults.js');
  const draft = createStudioDraft('0x' + '1'.repeat(40), 'grid');
  const styled = setCompositionBentoSettings(draft, { font: 'literata', backgroundColor: '#102030' });
  assert.equal(styled.font, 'literata');
  assert.equal(compositionBentoSettings(styled).backgroundColor, '#102030');
  assert.equal(compositionTextDefaults(styled, styled.cells[0].id, 'dark').font, 'literata');
  assert.throws(() => setCompositionBentoSettings(draft, { font: 'comic' }), /available font/);
  assert.equal(compositionTextDefaults(setCompositionBentoSettings(styled, { font: null }), null, 'dark').font, undefined);
});

test('a tile link accepts https and mailto, and an empty link removes it', async () => {
  const { createStudioDraft } = await import('../saving/domain/studioComposition.js');
  const { setCompositionCellHref } = await import('./compositionBento.js');
  const draft = createStudioDraft('0x' + '1'.repeat(40), 'grid'), id = draft.cells[0].id;
  const linked = setCompositionCellHref(draft, id, ' https://shop.example ');
  assert.equal(linked.cells[0].href, 'https://shop.example');
  assert.equal(setCompositionCellHref(draft, id, 'mailto:me@example.com').cells[0].href, 'mailto:me@example.com');
  assert.throws(() => setCompositionCellHref(draft, id, 'javascript:alert(1)'), /https/);
  assert.equal(setCompositionCellHref(draft, id, 'maravelde.com/contact').cells[0].href, 'https://maravelde.com/contact');
  assert.equal(setCompositionCellHref(draft, id, 'me@example.com').cells[0].href, 'mailto:me@example.com');
  assert.equal('href' in setCompositionCellHref(linked, id, '').cells[0], false);
});

test('each ready-made start builds a closed, publishable page with its own style, and one Undo returns', async () => {
  const { COMPOSITION_STARTERS } = await import('./compositionStarters.js');
  const { compositionBentoDividers } = await import('./compositionBento.js');
  for (const starter of COMPOSITION_STARTERS) {
    const { scope } = fixture(4, 7), before = structuredClone(scope.getComposition());
    scope.applyStarter(starter.id, scope.getGeneration());
    const value = scope.getComposition();
    bounded(value);
    assert.equal(value.cells.length, starter.cells.length);
    assert.equal(value.backgroundColor, starter.page.backgroundColor);
    assert.equal(value.font, starter.page.font);
    assert.equal(value.cells.filter(cell => cell.tile === 'profile').length, 1, 'one profile card');
    const swipes = value.cells.filter(cell => cell.swipeLink);
    assert.equal(new Set(swipes.map(cell => cell.swipeLink)).size, swipes.length ? 1 : 0, 'swipe cells turn together');
    assert.ok(swipes.every(cell => cell.slides.length === 2));
    assert.ok(compositionBentoDividers(value).length > 0, 'the cells share lines, so edges move together');
    assert.ok(projectCompositionEditorDocument(value), 'the start can be published');
    assert.equal(scope.undo(), true); assert.deepEqual(scope.getComposition(), before);
    scope.release();
  }
});

test('each chapter template lays out a publishable page and keeps the page colour and font', async () => {
  const { CHAPTER_TEMPLATES } = await import('./compositionStarters.js');
  for (const template of CHAPTER_TEMPLATES) {
    const { scope } = fixture(4, 7), before = structuredClone(scope.getComposition());
    scope.applyStarter(template.id, scope.getGeneration());
    const value = scope.getComposition(), role = name => value.cells.filter((_, index) => template.cells[index][4] === name);
    bounded(value);
    assert.equal(value.cells.length, template.cells.length);
    assert.equal(value.backgroundColor, before.backgroundColor);
    assert.equal(value.font, before.font);
    assert.ok(role('explore').every(cell => cell.opens === 'explore'), 'the work explores in place');
    assert.ok(role('index').every(cell => cell.tile === 'index'), 'the index lists the chapters');
    assert.ok(role('details').every(cell => value.cells.some(source => source.id === cell.details)), 'details follow a work cell');
    assert.ok(projectCompositionEditorDocument(value), `${template.label} can be published`);
    scope.release();
  }
});

test('a new chapter is the page shown, also when it is the scape\'s first new page', () => {
  const { scope } = fixture(4, 7);
  scope.editPages('chapter', [0, 'Works'], scope.getGeneration());
  assert.equal(scope.getPage(), 1);
  assert.equal(scope.getPages()[1].chapter, 'Works');
  scope.applyStarter('explorer', scope.getGeneration());
  assert.equal(scope.getScape().pages[0].placements.length, 4, 'the landing keeps its cells');
  assert.equal(scope.getScape().pages[1].placements.length, 5);
  scope.release();
});

test('each new chapter is opened by the next free chapter tile of the landing', () => {
  const { scope } = fixture(4, 7);
  scope.applyStarter('landing', scope.getGeneration());
  const tiles = scope.getCells().slice(2).map(cell => cell.id);
  for (const name of ['Works', 'Writing', 'More']) { scope.showPage(0); scope.editPages('chapter', [0, name], scope.getGeneration()); }
  const { pages } = scope.getScape(), opens = id => pages[0].placements.find(item => item.cellId === id).opens;
  const chapter = name => pages.find(page => page.chapter === name).id;
  assert.deepEqual(tiles.map(opens), [{ page: chapter('Works') }, { page: chapter('Writing') }]);
  assert.equal(pages[0].placements.filter(item => item.opens).length, 2, 'a third chapter finds no free tile');
  scope.showPage(0);
  assert.deepEqual(scope.getCells().slice(2).map(cell => cell.opens), [{ page: chapter('Works') }, { page: chapter('Writing') }], 'the landing shows the links');
  scope.release();
});

test('words move to the new template\'s text cell, works to its work cells', () => {
  const { scope } = fixture(4, 7);
  scope.applyStarter('explorer', scope.getGeneration());
  const story = scope.getCells()[1].id, frame = compositionModuleWindow(scope.getComposition(), story);
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(story, candidate, opts) };
  const text = addTextModule(target, profile, { frame, cellId: story });
  scope.applyStarter('writing', scope.getGeneration());
  const [picture, article] = scope.getCells();
  assert.ok(article.members.includes(text), 'the words are in the article cell');
  assert.ok(!picture.members.includes(text));
  scope.release();
});

function inside(value, id, cellId) {
  const frame = compositionModuleWindow(value, id), cell = compositionModuleWindow(value, cellId);
  return frame.left >= cell.left - 0.5 && frame.top >= cell.top - 0.5
    && frame.left + frame.width <= cell.left + cell.width + 0.5 && frame.top + frame.height <= cell.top + cell.height + 0.5;
}

test('a template moves every work into a work cell, never onto the profile card', async () => {
  const { slideCount, slideOf } = await import('./cellSlides.js');
  const { scope } = fixture(4, 7);
  const artwork = createCompositionExample().imageModules[0].artwork;
  const cell = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), cell);
  const target = { ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cell, candidate, opts) };
  const placed = addImageModule(target, profile, { artwork,
    position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  const loose = () => addImageModule(scope, profile, { artwork, position: { left: 40, top: 40 }, size: { width: 300, height: 200 } });
  const works = [placed, loose()];
  const check = () => {
    const value = scope.getComposition();
    for (const id of works) {
      const owner = value.cells.find(item => item.members.includes(id));
      assert.ok(owner, 'every work sits in a cell');
      assert.notEqual(owner.tile, 'profile', 'no work on the profile card');
      assert.notEqual(value.shapes.find(shape => shape.id === owner.id).opacity, 0, 'no work in an empty space');
      assert.ok(inside(value, id, owner.id), 'the work is inside its cell');
      const order = layerIds(value.artworkLayers);
      assert.ok(order.indexOf(owner.id) < order.indexOf(id), 'the work sits in front of its cell');
    }
    return value;
  };
  scope.applyStarter('shop', scope.getGeneration());
  check();
  works.push(loose(), loose(), loose());
  scope.applyStarter('editorial', scope.getGeneration());
  const value = check(), main = value.cells[0];
  assert.equal(slideCount(main), 4, 'works without a free cell become extra pages');
  assert.deepEqual(works.map(id => slideOf(value.cells.find(item => item.members.includes(id)), id)).sort(), [0, 0, 1, 2, 3]);
  assert.equal(scope.getHistory().undo, 'Apply template');
  assert.throws(() => scope.applyStarter('unknown', scope.getGeneration()), /available start/);
  scope.release();
});

test('a slide caption stays with its slide through add, remove and publish', async () => {
  const { createStudioDraft } = await import('../saving/domain/studioComposition.js');
  const { editCellSlides, setCellCaption } = await import('./cellSlides.js');
  const draft = createStudioDraft('0x' + '1'.repeat(40), 'grid'), id = draft.cells[0].id;
  const two = editCellSlides(draft, id, 'add');
  const captioned = setCellCaption(setCellCaption(two, id, 1, '  Beelitz,   2019 '), id, 0, 'Doel');
  assert.deepEqual(captioned.cells[0].captions, ['Doel', 'Beelitz, 2019']);
  assert.ok(validCompositionArtwork(captioned));
  assert.ok(projectCompositionEditorDocument(captioned), 'captions can be published');
  assert.deepEqual(editCellSlides(captioned, id, 'remove').cells[0].captions, ['Doel'], 'a removed slide takes its caption along');
  assert.equal('captions' in setCellCaption(captioned, id, 0, '').cells[0], true);
  assert.equal('captions' in setCellCaption(setCellCaption(captioned, id, 0, ''), id, 1, '').cells[0], false, 'no empty captions are kept');
  assert.throws(() => setCellCaption(two, id, 2, 'x'), /available slide/);
  assert.throws(() => setCellCaption(two, id, 0, 'x'.repeat(81)), /80/);
  assert.equal(validCompositionArtwork({ ...captioned, cells: captioned.cells.map((cell, i) => i ? cell : { ...cell, captions: ['a', 'b', 'c'] }) }), false);
});

test('a page texture is kept, and an unknown texture is refused', () => {
  const { scope } = fixture(4, 7);
  const value = setCompositionBentoSettings(scope.getComposition(), { texture: { kind: 'film', strength: 0.4 } });
  assert.deepEqual(compositionBentoSettings(value).texture, { kind: 'film', strength: 0.4 });
  assert.ok(validCompositionArtwork(value));
  assert.throws(() => setCompositionBentoSettings(value, { texture: { kind: 'glitter', strength: 0.4 } }));
  assert.equal(compositionBentoSettings(setCompositionBentoSettings(value, { texture: null })).texture, null);
  scope.release();
});

test('a work dropped on a cell opens a new page when the page showing is full; as a layer or inside the cell it joins the page', async () => {
  const { slideOf } = await import('./cellSlides.js');
  const { scope } = fixture(2, 3), cellId = scope.getCells()[0].id, frame = compositionModuleWindow(scope.getComposition(), cellId);
  const dropOn = id => addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(id, candidate, opts) }, profile,
    { artwork: createCompositionExample().imageModules[0].artwork, size: { width: 200, height: 200 }, position: { x: frame.left + 10, y: frame.top + 10 }, cellId: id });
  const cell = () => scope.getCells().find(item => item.id === cellId);
  const first = dropOn(cellId);
  assert.equal(cell().slides, undefined, 'an empty page takes the work itself');
  const second = dropOn(cellId);
  assert.equal(cell().slides.length, 1, 'a full page gets a new page');
  assert.equal(slideOf(cell(), first), 0); assert.equal(slideOf(cell(), second), 1);
  assert.equal(scope.getSlidePositions()[cellId], 1, 'the new page is shown');
  const placed = addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cellId, candidate, opts) }, profile,
    { artwork: createCompositionExample().imageModules[0].artwork, size: { width: 200, height: 200 }, position: { x: frame.left + 10, y: frame.top + 10 }, cellId, asLayer: true });
  assert.equal(cell().slides.length, 1, 'a work dropped as a layer joins the page showing');
  assert.equal(slideOf(cell(), placed), 1);
  assert.equal(scope.undo(), true);
  scope.setEditingCell(cellId);
  const third = dropOn(cellId);
  assert.equal(cell().slides.length, 1, 'inside the cell a work becomes a layer');
  assert.equal(slideOf(cell(), third), 1);
  assert.equal(scope.undo(), true); assert.equal(scope.undo(), true);
  assert.equal(cell().slides, undefined, 'one Undo removes the work and its page');
  scope.release();
});

const profileLayoutFixture = () => ({ cells: [{ id: 'a', members: [] }, { id: 'b', members: [] }] });

test('the profile tile layout changes one setting at a time and leaves with the profile text', () => {
  const value = setCompositionCellTile(profileLayoutFixture(), 'a', 'profile');
  const arranged = setCompositionCellProfileLayout(value, 'a', { logo: 'corner', nameSize: 140 });
  const cell = arranged.cells.find(item => item.id === 'a');
  assert.equal(cell.profileLayout.logo, 'corner');
  assert.equal(cell.profileLayout.nameSize, 140);
  assert.equal(cell.profileLayout.textSize, 100);
  assert.throws(() => setCompositionCellProfileLayout(arranged, 'a', { nameSize: 400 }), /profile tile/);
  assert.throws(() => setCompositionCellProfileLayout(arranged, 'b', { logo: 'beside' }), /profile text/);
  const hidden = setCompositionCellTile(arranged, 'a', null).cells.find(item => item.id === 'a');
  assert.equal(Object.hasOwn(hidden, 'profileLayout'), false);
  const elsewhere = setCompositionCellTile(arranged, 'a', 'elsewhere').cells.find(item => item.id === 'a');
  assert.deepEqual([elsewhere.tile, elsewhere.profileLayout], ['elsewhere', undefined]);
});

test('each profile tile shows in one cell, and the picture can be cropped and round', () => {
  const picture = setCompositionCellTile(profileLayoutFixture(), 'a', 'picture');
  const moved = setCompositionCellTile(picture, 'b', 'picture');
  assert.deepEqual(moved.cells.map(cell => cell.tile), [undefined, 'picture']);
  const cropped = setCompositionCellPicture(moved, 'b', { shape: 'round', zoom: 180, x: 20 });
  assert.deepEqual(cropped.cells[1].picture, { shape: 'round', zoom: 180, x: 20, y: 32 });
  assert.throws(() => setCompositionCellPicture(cropped, 'b', { zoom: 50 }), /profile picture/);
  assert.throws(() => setCompositionCellPicture(cropped, 'a', { zoom: 120 }), /profile picture/);
  assert.equal(Object.hasOwn(setCompositionCellTile(cropped, 'b', 'profile').cells[1], 'picture'), false);
});

test('any empty page can be removed, and the pages after it move up', async () => {
  const { createStudioDraft } = await import('../saving/domain/studioComposition.js');
  const { editCellSlides, setCellCaption } = await import('./cellSlides.js');
  const draft = createStudioDraft('0x' + '1'.repeat(40), 'grid'), id = draft.cells[0].id;
  const three = editCellSlides(editCellSlides(draft, id, 'add'), id, 'add');
  const captioned = setCellCaption(setCellCaption(three, id, 1, 'Middle'), id, 2, 'Last');
  const withoutMiddle = editCellSlides(captioned, id, 'remove', 1).cells[0];
  assert.equal(withoutMiddle.slides.length, 1);
  assert.deepEqual(withoutMiddle.captions, ['', 'Last']);
  const withoutFirst = editCellSlides(captioned, id, 'remove', 0).cells[0];
  assert.deepEqual(withoutFirst.captions, ['Middle', 'Last']);
  assert.equal('slides' in editCellSlides(editCellSlides(draft, id, 'add'), id, 'remove', 0).cells[0], false, 'one page left is a plain cell');
  assert.throws(() => editCellSlides(captioned, id, 'remove', 3), /available slide/);
});

test('on a phone the house leaves out cells not filled yet; elsewhere they keep their place', () => {
  const { scope } = fixture(4, 7);
  scope.applyStarter('landing', scope.getGeneration());
  const value = scope.getComposition(), [card, introduction, tile] = value.cells;
  scope.editBento('cellOpens', [tile.id, 'work'], scope.getGeneration());
  const page = scope.getComposition(), shown = options => compositionResponsiveLayout(page, 390, options).cells.map(cell => cell.id);
  assert.ok(shown().includes(introduction.id), 'an empty cell keeps its place outside the house');
  assert.deepEqual(shown({ house: true }), [card.id, tile.id], 'the card and the tile that leads somewhere stay');
  assert.ok(compositionResponsiveLayout(page, 1600, { house: true }).cells.some(cell => cell.id === introduction.id), 'a wide page keeps its shape');
  scope.release();
});

// A Profile page of four cells that each lead somewhere, so a phone shows them
// all, in this order. Each takes one or both of the phone's two columns.
function housePage(columns = [2, 2, 2, 2]) {
  const { scope } = fixture(4, 7);
  scope.applyStarter('landing', scope.getGeneration());
  const page = structuredClone(scope.getComposition());
  scope.release();
  page.cells.forEach((cell, index) => {
    cell.href = 'https://example.com';
    cell.mobile.columns = columns[index];
  });
  return page;
}

test('the house stacks its cells in one phone column below 640 px and shows the whole page from there', () => {
  const page = housePage();
  const phone = compositionResponsiveLayout(page, 500, { house: true });
  assert.equal(phone.mobile, true);
  assert.ok(phone.cells.every(cell => cell.frame.left === 0 && cell.frame.width === 500), 'each cell takes the whole column');
  const whole = compositionResponsiveLayout(page, 640, { house: true });
  assert.equal(whole.mobile, false);
  assert.equal(whole.height, 400, 'the page keeps its proportions');
  for (const cell of whole.cells) {
    const made = compositionModuleWindow(page, cell.id);
    assert.deepEqual(cell.frame, { left: made.left * 0.4, top: made.top * 0.4, width: made.width * 0.4, height: made.height * 0.4 });
  }
  assert.equal(compositionResponsiveLayout(page, 500).mobile, false, 'a scape elsewhere keeps its own widths');
});

test('on a phone the house gives a half-width cell with nothing beside it the whole row', () => {
  const widths = (columns, options) => compositionResponsiveLayout(housePage(columns), 390, options).cells.map(cell => cell.frame.width);
  const half = (390 - COMPOSITION_LAYOUT_DEFAULTS.gap) / 2;
  assert.deepEqual(widths([1, 2, 1, 1], { house: true }), [390, 390, half, half], 'before a full-width cell');
  assert.deepEqual(widths([2, 1, 1, 1], { house: true }), [390, half, half, 390], 'at the end of the page');
  assert.ok(widths([1, 2, 1, 1])[0] < 200, 'elsewhere it keeps its half');
});

test('on a phone the house keeps the gap of its page between cells, and no hairline', () => {
  const layout = (gap, options) => {
    const page = housePage();
    page.bento.gap = gap;
    return compositionResponsiveLayout(page, 390, options);
  };
  const { cells: [first, second], gap } = layout(16, { house: true });
  assert.equal(gap, 16);
  assert.equal(second.frame.top, first.frame.height + 16);
  assert.equal(layout(4, { house: true }).gap, 8);
  assert.equal(layout(0, { house: true }).gap, 0, 'a page made without gaps keeps its cells touching');
  assert.equal(layout(16).gap, 16 * 390 / 1600, 'elsewhere the gap shrinks with the page');
});

test('a work dropped on a filled cell that another page shows changes this page only, and the cell still travels', async () => {
  const { compositionPageDocument, validCompositionPages } = await import('./compositionPages.js');
  const { scope } = fixture(4, 7);
  const [example] = createCompositionExample().imageModules, other = { artwork: { ...structuredClone(example.artwork), id: 'artwork:other' } };
  const drop = (cellId, artwork) => {
    const frame = compositionModuleWindow(scope.getComposition(), cellId);
    return addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cellId, candidate, opts) }, profile,
      { artwork, position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  };
  const cell = scope.getComposition().cells[0].id;
  const first = drop(cell, example.artwork);
  scope.editPages('duplicate', [0], scope.getGeneration());
  const second = drop(cell, other.artwork);
  const scape = scope.getScape(), [one, two] = [0, 1].map(n => compositionPageDocument(scape, n));
  assert.ok(validCompositionPages(scape.pages, scape.cells));
  assert.deepEqual(one.cells.find(item => item.id === cell).members, [first], 'the first page keeps its work');
  const own = two.cells.find(item => item.follows === cell);
  assert.ok(own && own.id !== cell, 'the second page has its own cell, following the first');
  assert.deepEqual(own.members, [second]);
  assert.deepEqual(compositionModuleWindow(two, own.id), compositionModuleWindow(one, cell), 'in the same place');
  assert.ok(!two.cells.some(item => item.id === cell));
  scope.release();
});

test('replacing the work of a cell that another page shows replaces it on this page only', async () => {
  const { compositionPageDocument, validCompositionPages } = await import('./compositionPages.js');
  const { scope } = fixture(4, 7);
  const [example] = createCompositionExample().imageModules;
  const cell = scope.getComposition().cells[0].id, frame = compositionModuleWindow(scope.getComposition(), cell);
  const image = addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cell, candidate, opts) }, profile,
    { artwork: example.artwork, position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  scope.editPages('duplicate', [0], scope.getGeneration());
  const record = scope.getComposition().imageModules.find(item => item.id === image);
  assert.ok(saveImageModule(scope, profile, record, { ...record, artwork: { ...record.artwork, id: 'artwork:new' } }));
  const scape = scope.getScape(), [one, two] = [0, 1].map(n => compositionPageDocument(scape, n));
  assert.ok(validCompositionPages(scape.pages, scape.cells));
  assert.equal(one.imageModules.find(item => item.id === image).artwork.id, record.artwork.id, 'the first page keeps its work');
  const own = two.cells.find(item => item.follows === cell);
  assert.equal(two.imageModules.find(item => item.id === own.members[0]).artwork.id, 'artwork:new');
  // Changing the crop of a shared work keeps it shared.
  scope.showPage(0);
  const kept = scope.getComposition().imageModules.find(item => item.id === image);
  assert.ok(saveImageModule(scope, profile, kept, { ...kept, name: 'Renamed' }));
  assert.equal(scope.getScape().cells.find(item => item.id === cell).members[0], image);
  scope.release();
});

test('a template on a copied page changes that page only', async () => {
  const { compositionPageDocument } = await import('./compositionPages.js');
  const { scope } = fixture(4, 7);
  const look = () => { const doc = compositionPageDocument(scope.getScape(), 0); return doc.cells.map(cell => [cell.id, cell.members, compositionModuleWindow(doc, cell.id),
    doc.shapes.find(shape => shape.id === cell.id)]); };
  scope.editPages('duplicate', [0], scope.getGeneration());
  const first = look();
  scope.applyStarter('collection', scope.getGeneration());
  assert.deepEqual(look(), first, 'the first page is as it was');
  scope.release();
});

test('replacing one work of a cell another page shows keeps its other works on this page', async () => {
  const { compositionPageDocument } = await import('./compositionPages.js');
  const { scope } = fixture(4, 7);
  const [example] = createCompositionExample().imageModules;
  const cell = scope.getComposition().cells[0].id, frame = compositionModuleWindow(scope.getComposition(), cell);
  const drop = () => addImageModule({ ...scope, commitCompletedOperation: (candidate, opts) => scope.commitInCell(cell, candidate, opts) }, profile,
    { artwork: example.artwork, position: { left: frame.left, top: frame.top }, size: { width: frame.width, height: frame.height } });
  const one = drop(), two = drop();
  assert.equal(compositionPageDocument(scope.getScape(), 0).cells.find(item => item.id === cell).members.length, 2);
  scope.editPages('duplicate', [0], scope.getGeneration());
  const view = scope.getComposition();
  const changed = { ...view, imageModules: view.imageModules.map(item => item.id === two
    ? { ...item, artwork: { ...structuredClone(item.artwork), id: 'artwork:other' } } : item) };
  assert.ok(scope.commitCompletedOperation(changed, { expectedGeneration: scope.getGeneration(), historyLabel: 'Replace' }));
  const page = compositionPageDocument(scope.getScape(), 1), own = page.cells.find(item => item.follows === cell);
  assert.equal(own.members.length, 2, 'both works stay on the copy');
  const works = own.members.map(id => page.imageModules.find(item => item.id === id).artwork.id);
  assert.ok(works.includes('artwork:other') && works.length === 2);
  const original = compositionPageDocument(scope.getScape(), 0).cells.find(item => item.id === cell);
  assert.deepEqual(original.members, [one, two], 'the first page keeps its works');
  assert.ok(compositionPageDocument(scope.getScape(), 0).imageModules.every(item => item.artwork.id !== 'artwork:other'));
  scope.release();
});
