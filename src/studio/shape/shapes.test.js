import test from 'node:test';
import assert from 'node:assert/strict';
import { addShape, editShape, prepareShapeResize } from './shapeSession.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { artworkLayers, layerIds } from '../saving/domain/artworkLayers.js';
import { chosenCellFill, STARTING_CELL_FILL, validShapes, createShapePresentation, isShapeCommand } from './shapes.js';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { buildCompositionDocument } from '../../publication/domain/profileDocumentBuilder.js';
import { reconcileStudioDraftFromProfileDocument } from '../../publication/domain/profileDocumentReconciliation.js';
import { validateCompositionDocument } from '../../publication/domain/profileDocumentValidation.js';
import { removeCompositionModule } from '../saving/removeCompositionModule.js';
import { commitSpaceSelectionResize } from '../saving/resizeSpaceSelection.js';
import { captureCanvasLayout } from '../editor/canvasLayoutCapture.js';
import { loadSpaceLayout, saveSpaceLayout } from '../editor/spaceLayoutStorage.js';
const profile = `0x${'1'.repeat(40)}`;
function fixture() {
  const entries = new Map(); let fail = false;
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); entries.set(key, value); } };
  return { store: createStudioDraftStore({ profileAddress: profile, storage }), storage, fail: value => { fail = value; } };
}
function addLegacyTexture(store, placed = {}) {
  const draft = store.getDraft(), id = `shape:${crypto.randomUUID()}`;
  const record = { id, kind: 'texture', texture: { scale: 1 }, color: '#ffffff', opacity: .25, visibility: 'PUBLIC', name: 'Legacy texture' };
  const presentation = createShapePresentation(id);
  presentation.frame = { ...presentation.frame, ...placed.position, ...placed.size };
  assert.ok(store.commitCompletedOperation({ ...draft, shapes: [...(draft.shapes || []), record],
    canvas: { ...draft.canvas, shapes: [...(draft.canvas?.shapes || []), presentation] } }, { expectedGeneration: store.getGeneration() }));
  return id;
}
const build = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: [] });

test('Rectangle outline is independent from fill and survives history, duplication, reload and publication', () => {
  const { store, storage } = fixture(), id = addShape(store, profile);
  const before = store.getDraft(), outline = { width: 2.5, color: '#d5f75d', opacity: .8 };
  editShape(store, profile, before.shapes[0], { opacity: 0, outline });
  const outlined = store.getDraft();
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before); assert.ok(store.redo());
  assert.deepEqual(store.getDraft(), outlined);
  addShape(store, profile, null, store.getDraft().shapes[0]);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage }).getDraft();
  assert.ok(reopened.shapes.every(item => item.opacity === 0));
  assert.deepEqual(reopened.shapes.map(item => item.outline), [outline, outline]);
  const published = build(reopened); assert.ok(validateCompositionDocument(published).valid);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(published, reopened).shapes, reopened.shapes);
  editShape(store, profile, store.getDraft().shapes.find(item => item.id === id), { outline: { ...outline, width: 0 } });
  assert.equal(store.getDraft().shapes[0].outline.width, 0);
});

test('Invalid outlines and failed storage cannot change a saved rectangle or pattern', () => {
  const f = fixture(); addShape(f.store, profile);
  const record = f.store.getDraft().shapes[0], outline = { width: 2, color: '#abcdef', opacity: 1 };
  const bad = [null, { ...outline, width: -1 }, { ...outline, width: 65 }, { ...outline, width: NaN },
    { ...outline, color: 'red' }, { ...outline, opacity: 1.1 }, { ...outline, opacity: '1' }, { ...outline, extra: true }, { width: 2, color: '#abcdef' }];
  const before = f.store.getDraft();
  for (const value of bad) {
    assert.throws(() => editShape(f.store, profile, record, { outline: value }));
    assert.deepEqual(f.store.getDraft(), before);
    const invalid = build(before); invalid.shapes[0].outline = value;
    assert.equal(validateCompositionDocument(invalid).valid, false);
  }
  const gridId = addShape(f.store, profile, { kind: 'grid' });
  assert.throws(() => editShape(f.store, profile, f.store.getDraft().shapes.find(item => item.id === gridId), { outline }));
  const saved = f.store.getDraft(); f.fail(true);
  assert.throws(() => editShape(f.store, profile, saved.shapes[0], { outline }));
  assert.deepEqual(f.store.getDraft(), saved);
});

test('Shape blur is bounded and survives editing, history, duplication, reload and publication', () => {
  const f = fixture();
  for (const kind of ['rectangle', 'grid', 'texture']) {
    const id = kind === 'texture' ? addLegacyTexture(f.store) : addShape(f.store, profile, { kind });
    const original = f.store.getDraft();
    const record = original.shapes.find(item => item.id === id);
    editShape(f.store, profile, record, { blur: 6.5 });
    assert.ok(f.store.undo()); assert.deepEqual(f.store.getDraft(), original); assert.ok(f.store.redo());
    const changed = f.store.getDraft().shapes.find(item => item.id === id);
    const copy = addShape(f.store, profile, null, changed);
    assert.equal(f.store.getDraft().shapes.find(item => item.id === copy).blur, 6.5);
    for (const blur of [-.1, 12.1, null, '4', NaN, Infinity]) {
      assert.throws(() => editShape(f.store, profile, changed, { blur }));
      const invalid = build(f.store.getDraft()); invalid.shapes.find(item => item.id === id).blur = blur;
      assert.equal(validateCompositionDocument(invalid).valid, false);
    }
  }
  const saved = f.store.getDraft(), published = build(saved);
  assert.equal(validateCompositionDocument(published).valid, true);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage: f.storage }).getDraft(), saved);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(published, saved).shapes, saved.shapes);
  f.fail(true);
  assert.throws(() => editShape(f.store, profile, saved.shapes[0], { blur: 12 }));
  assert.deepEqual(f.store.getDraft(), saved);
});

test('Grid and noise Texture retain transparent-pattern settings through editing, duplication, resize, undo, reload and publication', () => {
  const { store, storage } = fixture();
  addShape(store, profile);
  const legacy = store.getDraft(), oldDocument = build(legacy);
  for (const kind of ['grid', 'texture']) {
    const before = store.getDraft();
    const placed = { kind, position: { left: 480, top: 240 }, size: { width: 600, height: 400 } };
    const id = kind === 'texture' ? addLegacyTexture(store, placed) : addShape(store, profile, placed);
    let record = store.getDraft().shapes.find(item => item.id === id);
    assert.equal(record.kind, kind);
    assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before); assert.ok(store.redo());
    const settings = kind === 'grid' ? { grid: { spacing: 40, lineWidth: 1.5 } } : { texture: { scale: 2.5 } };
    editShape(store, profile, record, { ...settings, color: '#84aabb', opacity: .65 });
    record = store.getDraft().shapes.find(item => item.id === id);
    const copyId = addShape(store, profile, null, record);
    const copy = store.getDraft().shapes.find(item => item.id === copyId);
    assert.deepEqual(copy[kind], settings[kind]); assert.equal(copy.opacity, .65);
    assert.ok(commitSpaceSelectionResize([{ store, profileAddress: profile, expected: copy, id: copyId,
      layoutKey: 'shapes', prepare: prepareShapeResize, left: 100, top: 200, width: 1200, height: 800 }]));
    assert.deepEqual(store.getDraft().shapes.find(item => item.id === copyId)[kind], settings[kind], 'resizing keeps pattern measurements');
    editArtworkLayers(store, profile, { type: 'order', ids: [copyId], direction: 'back' });
    assert.equal(layerIds(artworkLayers(store.getDraft()))[0], copyId);
    assert.ok(store.undo()); assert.ok(store.redo());
  }
  const draft = store.getDraft(), published = build(draft);
  assert.equal(validateCompositionDocument(published).valid, true);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), draft);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(published, draft).shapes, draft.shapes);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(oldDocument).shapes, legacy.shapes);
  assert.deepEqual(draft.shapes.find(item => item.id === legacy.shapes[0].id), legacy.shapes[0], 'legacy rectangle is never rewritten');
  const restoredOld = reconcileStudioDraftFromProfileDocument(oldDocument, draft);
  assert.ok(restoredOld.shapes.filter(item => item.kind).every(item => item.visibility === 'PRIVATE'));
  const privateGrid = draft.shapes.find(item => item.kind === 'grid');
  editShape(store, profile, privateGrid, { visibility: 'PRIVATE' });
  const publicOnly = build(store.getDraft());
  assert.ok(!publicOnly.shapes.some(item => item.id === privateGrid.id));
  assert.ok(!publicOnly.canvas.shapes.some(item => item.id === privateGrid.id));
});

test('Pattern validation rejects unknown variants, mixed settings and invalid ranges without saving partial changes', () => {
  const f = fixture();
  assert.throws(() => addShape(f.store, profile, { kind: 'unknown' }));
  const id = addShape(f.store, profile, { kind: 'grid' });
  const before = f.store.getDraft(), expected = before.shapes.find(item => item.id === id);
  const changes = [{ kind: null }, { kind: 'rectangle' }, { kind: 'unknown' }, { grain: .5 }, { texture: { scale: 1 } },
    { grid: null }, { grid: { spacing: 7, lineWidth: 1 } }, { grid: { spacing: 513, lineWidth: 1 } },
    { grid: { spacing: '32', lineWidth: 1 } }, { grid: { spacing: 32, lineWidth: NaN } },
    { grid: { spacing: 32, lineWidth: 0 } }, { grid: { spacing: 32, lineWidth: 4.1 } },
    { grid: { spacing: 32, lineWidth: 1, extra: true } }];
  for (const change of changes) {
    assert.throws(() => editShape(f.store, profile, expected, change));
    assert.deepEqual(f.store.getDraft(), before);
    const published = build(before); Object.assign(published.shapes[0], change);
    assert.equal(validateCompositionDocument(published).valid, false);
  }
  const textureId = addLegacyTexture(f.store);
  const texture = f.store.getDraft().shapes.find(item => item.id === textureId);
  for (const scale of [0, .24, 8.01, null, '1', Infinity]) assert.throws(() => editShape(f.store, profile, texture, { texture: { scale } }));
  f.fail(true); const saved = f.store.getDraft();
  assert.throws(() => addShape(f.store, profile, { kind: 'texture' }));
  assert.throws(() => editShape(f.store, profile, texture, { texture: { scale: 2 } }));
  assert.deepEqual(f.store.getDraft(), saved);
});

test('Optional Shape grain preserves old flat records and survives edit, undo, duplicate, reload and publication', () => {
  const { store, storage } = fixture(); addShape(store, profile);
  const legacy = store.getDraft(), oldDocument = build(legacy);
  assert.ok(validShapes(legacy.shapes)); assert.equal(Object.hasOwn(legacy.shapes[0], 'grain'), false);
  editShape(store, profile, legacy.shapes[0], { grain: .65 });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), legacy); assert.ok(store.redo());
  addShape(store, profile, null, store.getDraft().shapes[0]);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage }).getDraft();
  assert.deepEqual(reopened.shapes.map(item => item.grain), [.65, .65]);
  const published = build(reopened);
  assert.deepEqual(published.shapes.map(item => item.grain), [.65, .65]);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(published, reopened).shapes, reopened.shapes);
  assert.equal(Object.hasOwn(reconcileStudioDraftFromProfileDocument(oldDocument).shapes[0], 'grain'), false);
  for (const grain of [-.01, 1.01, null, '0.5', NaN]) {
    assert.throws(() => editShape(store, profile, store.getDraft().shapes[0], { grain }));
    const invalid = structuredClone(published); invalid.shapes[0].grain = grain;
    assert.equal(validateCompositionDocument(invalid).valid, false);
  }
  editShape(store, profile, store.getDraft().shapes[0], { grain: 0 });
  assert.equal(store.getDraft().shapes[0].grain, 0);
});

test('Shape creation, duplication, order, colour and dimensions survive undo and reload', () => {
  const { store, storage } = fixture(), before = store.getDraft();
  const first = addShape(store, profile, { position: { left: 450.5, top: 320.25 } });
  assert.deepEqual(store.getDraft().canvas.shapes[0].frame, { left: 450.5, top: 320.25, width: 288, height: 288 });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before); assert.ok(store.redo());
  editShape(store, profile, store.getDraft().shapes[0], { color: '#ff6600', opacity: .4 });
  const duplicate = addShape(store, profile, null, store.getDraft().shapes[0]);
  assert.deepEqual(store.getDraft().canvas.shapes[1].frame, { left: 474.5, top: 344.25, width: 288, height: 288 });
  assert.equal(store.getDraft().shapes[1].color, '#ff6600');
  editArtworkLayers(store, profile, { type: 'order', ids: [duplicate], direction: 'back' });
  assert.deepEqual(layerIds(artworkLayers(store.getDraft())), [duplicate, first]);
  assert.ok(store.undo()); assert.deepEqual(layerIds(artworkLayers(store.getDraft())), [first, duplicate]); assert.ok(store.redo());
  const expected = store.getDraft().shapes.find(item => item.id === duplicate);
  assert.ok(commitSpaceSelectionResize([{ store, profileAddress: profile, expected, id: duplicate, layoutKey: 'shapes', prepare: prepareShapeResize,
    left: 500, top: 300, width: 8, height: 1500 }]));
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(reopened.getDraft(), store.getDraft());
  assert.ok(removeCompositionModule(store, profile, 'shape', expected));
  assert.equal(store.getDraft().canvas.shapes.length, 1); assert.ok(store.undo());
  assert.equal(store.getDraft().canvas.shapes.length, 2);
});

test('drawn rectangles save their size and clamped position together without changing default shapes', () => {
  const { store, storage } = fixture(), before = store.getDraft();
  const id = addShape(store, profile, { position: { left: 3900, top: -10 }, size: { width: 450.5, height: 120.25 } });
  const rectangle = store.getDraft().canvas.shapes.find(item => item.id === id);
  assert.deepEqual(rectangle.frame, { left: 1461.5, top: 8, width: 450.5, height: 120.25 });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before);
  assert.ok(store.redo());
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), store.getDraft());
  const published = build(store.getDraft());
  assert.deepEqual(published.canvas.shapes[0].frame, rectangle.frame);
  const defaultId = addShape(store, profile);
  assert.deepEqual(store.getDraft().canvas.shapes.find(item => item.id === defaultId).frame,
    { left: 120, top: 120, width: 288, height: 288 });
  const source = store.getDraft().shapes.find(item => item.id === id);
  const duplicateId = addShape(store, profile, { size: { width: 20, height: 20 } }, source);
  const duplicate = store.getDraft().canvas.shapes.find(item => item.id === duplicateId).frame;
  assert.equal(duplicate.width, rectangle.frame.width);
  assert.equal(duplicate.height, rectangle.frame.height);
});

test('drawn rectangle size validation and failed creation never commit a partial shape', () => {
  const f = fixture(), before = f.store.getDraft();
  for (const size of [{ width: 0, height: 40 }, { width: 40, height: 7 }, { width: 3985, height: 40 },
    { width: 40, height: Infinity }, { width: NaN, height: 40 }, { width: '40', height: 40 }]) {
    assert.throws(() => addShape(f.store, profile, { position: { left: 40, top: 50 }, size }));
    assert.deepEqual(f.store.getDraft(), before);
  }
  f.fail(true);
  assert.throws(() => addShape(f.store, profile, { position: { left: 40, top: 50 }, size: { width: 300, height: 80 } }));
  assert.deepEqual(f.store.getDraft(), before);
});

test('Shape publication retains order and geometry, excludes private shapes, and restores old documents safely', () => {
  const { store } = fixture(), old = build(store.getDraft());
  addShape(store, profile); addShape(store, profile); addShape(store, profile);
  editShape(store, profile, store.getDraft().shapes[1], { visibility: 'PRIVATE' });
  const current = store.getDraft(), doc = build(current);
  assert.deepEqual(doc.shapes.map(item => item.id), [current.shapes[0].id, current.shapes[2].id]);
  assert.equal(doc.canvas.shapes.length, 2); assert.ok(validShapes(doc.shapes, true));
  const restored = reconcileStudioDraftFromProfileDocument(doc, current);
  assert.equal(restored.shapes.length, 3);
  assert.deepEqual(restored.shapes.map(item => item.id), current.shapes.map(item => item.id), 'restoring keeps the local order');
  assert.equal(restored.shapes[1].visibility, 'PRIVATE');
  const fromOld = reconcileStudioDraftFromProfileDocument(old, current);
  assert.deepEqual(fromOld.shapes, current.shapes.map(item => ({ ...item, visibility: 'PRIVATE' })));
  assert.deepEqual(fromOld.canvas.shapes, current.canvas.shapes);
  const invalid = structuredClone(doc); invalid.canvas.shapes[0].id = 'shape:missing';
  assert.equal(validateCompositionDocument(invalid).valid, false);
});

test('Shape operations reject failed storage, stale content and wrong profile without changing saved work', () => {
  const f = fixture(); addShape(f.store, profile); const initial = f.store.getDraft(), expected = initial.shapes[0];
  f.fail(true); assert.throws(() => editShape(f.store, profile, expected, { color: '#ffffff' }));
  assert.throws(() => addShape(f.store, profile)); assert.deepEqual(f.store.getDraft(), initial);
  f.fail(false); assert.throws(() => addShape(f.store, `0x${'2'.repeat(40)}`));
  editShape(f.store, profile, expected, { color: '#ffffff' });
  assert.throws(() => editShape(f.store, profile, expected, { opacity: .2 }));
  assert.throws(() => editShape(f.store, profile, f.store.getDraft().shapes[0], { color: 'url(evil)' }));
  assert.equal(f.store.getDraft().shapes[0].opacity, 1);
});

test('Live shape layouts are captured once and removed membership cannot return through the local layout cache', () => {
  const { store, storage } = fixture(); addShape(store, profile);
  const draft = store.getDraft(), id = draft.shapes[0].id;
  const live = { id, open: true, frame: { left: 800, top: 900, width: 48, height: 600 } };
  const layout = captureCanvasLayout({ layout: draft.canvas, shapes: draft.shapes, shapePresentations: { [id]: live },
    hasPrimaryDisplay: false, identityOpen: false }).value;
  assert.deepEqual(layout.shapes, [live]);
  assert.ok(saveSpaceLayout(profile, draft, layout, {}, storage));
  assert.deepEqual(loadSpaceLayout(profile, draft, storage).layout.shapes, [live]);
  assert.deepEqual(loadSpaceLayout(profile, { ...draft, shapes: [] }, storage).layout.shapes, []);
});

test('Texture is retired from creation, legacy records survive, and multi-selection scaling scales grid cells', () => {
  const { store } = fixture();
  assert.equal(isShapeCommand('shape-texture'), false);
  assert.throws(() => addShape(store, profile, { kind: 'texture' }));
  const id = addShape(store, profile, { kind: 'grid' });
  const expected = store.getDraft().shapes.find(item => item.id === id);
  assert.ok(commitSpaceSelectionResize([{ store, profileAddress: profile, expected, id, layoutKey: 'shapes',
    prepare: prepareShapeResize, gridScale: 1.5, left: 200, top: 200, width: 432, height: 432 }]));
  assert.equal(store.getDraft().shapes.find(item => item.id === id).grid.spacing, 36);
  assert.ok(store.undo()); assert.equal(store.getDraft().shapes.find(item => item.id === id).grid.spacing, 24);
  editShape(store, profile, store.getDraft().shapes.find(item => item.id === id), { grid: { spacing: 24, lineWidth: 1, snap: false } });
  assert.equal(build(store.getDraft()).shapes.find(item => item.id === id).grid.snap, false);
});


test('new grids and spacing edits complete cells atomically while existing partial layouts survive reload', () => {
  const { store, storage } = fixture();
  const id = addShape(store, profile, { kind: 'grid', size: { width: 340, height: 420 } });
  assert.deepEqual(store.getDraft().canvas.shapes[0].frame, { left: 120, top: 120, width: 360, height: 432 });
  const old = store.getDraft(); old.canvas.shapes[0].frame.width = 341;
  assert.ok(store.commitCompletedOperation(old, { expectedGeneration: store.getGeneration() }));
  assert.equal(createStudioDraftStore({ profileAddress: profile, storage }).getDraft().canvas.shapes[0].frame.width, 341);
  editShape(store, profile, store.getDraft().shapes[0], { grid: { spacing: 25, lineWidth: 1 } });
  assert.deepEqual(store.getDraft().canvas.shapes[0].frame, { left: 120, top: 120, width: 350, height: 450 });
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), old);
  assert.ok(store.redo());
  assert.ok(validateCompositionDocument(build(store.getDraft())).valid);
  assert.equal(store.getDraft().shapes[0].id, id);
});

test('the first colour of a new cell shows in full, a chosen opacity stays', () => {
  const orange = { color: '#ff6600' };
  assert.deepEqual(chosenCellFill(STARTING_CELL_FILL, orange), { ...orange, opacity: 1 });
  assert.deepEqual(chosenCellFill({ ...STARTING_CELL_FILL, opacity: 0 }, orange), { ...orange, opacity: 1 });
  assert.deepEqual(chosenCellFill({ color: '#0000ff', opacity: 0 }, orange), { ...orange, opacity: 1 });
  assert.deepEqual(chosenCellFill({ ...STARTING_CELL_FILL, opacity: 0.6 }, orange), orange);
  assert.deepEqual(chosenCellFill({ color: '#0000ff', opacity: 0.25 }, orange), orange);
  assert.deepEqual(chosenCellFill(STARTING_CELL_FILL, { opacity: 0.4 }), { opacity: 0.4 });
});
