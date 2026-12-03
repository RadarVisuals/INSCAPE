import test from 'node:test';
import assert from 'node:assert/strict';
import { addKeeperDock, saveKeeperDock } from './keeperSession.js';
import { validKeeperDocks, MAX_KEEPER_DOCKS, keeperSize, keeperMovement } from './keeper.js';
import { KEEPER_SWIM_DEFAULTS, keeperSwim } from './keeperSwim.js';
import { createStudioDraftStore } from '../studio/saving/studioDraftStore.js';
import { validateStudioDraft } from '../studio/saving/domain/studioDraft.js';
import { buildCompositionDocument, countCompositionDocumentAssets } from '../publication/domain/profileDocumentBuilder.js';
import { validateCompositionDocument } from '../publication/domain/profileDocumentValidation.js';
import { reconcileStudioDraftFromProfileDocument } from '../publication/domain/profileDocumentReconciliation.js';
import { removeWorkbenchModule } from '../studio/saving/removeWorkbenchModule.js';
import { captureWorkbenchPresentation } from '../studio/editor/workbenchPresentationCapture.js';
import { createDefaultWorkbenchPresentation } from '../publication/domain/workbenchPresentation.js';
import { workbenchGroupModules } from '../studio/saving/domain/canvasGroups.js';
import { loadWorkbenchLayout, saveWorkbenchLayout } from '../studio/editor/workbenchLayoutStorage.js';
import { resolveLibraryImageAsset } from '../library/resolveLibraryImageAsset.js';
import { resolveImageLibraryArtwork } from '../studio/image/imageLibraryArtwork.js';
import { OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as assets } from '../studio/editor/editorDevelopmentFixture.js';
const profile = `0x${'1'.repeat(40)}`;
function fixture() {
  const entries = new Map(); let fail = false;
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); entries.set(key, value); } };
  return { store: createStudioDraftStore({ profileAddress: profile, storage }), storage, fail: value => { fail = value; } };
}
const build = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: assets });

test('Swim tuning is per Keeper, optional for old documents, undoable and retained through reload, publication and mode switches', () => {
  const { store, storage } = fixture(); addKeeperDock(store, profile); addKeeperDock(store, profile);
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { movement: 'swim', visibility: 'PUBLIC' }));
  const old = store.getDraft(), oldDocument = build(old);
  assert.ok(validateCompositionDocument(oldDocument).valid);
  assert.equal(Object.hasOwn(oldDocument.companions[0], 'swim'), false);
  assert.deepEqual(keeperSwim(reconcileStudioDraftFromProfileDocument(oldDocument).companions[0]), KEEPER_SWIM_DEFAULTS);
  const swim = { speed: 650, gatherSeconds: .2, spreadSeconds: .3, turnSeconds: .25, staggerSeconds: .1 };
  assert.ok(saveKeeperDock(store, profile, old.companions[0], { swim }));
  assert.deepEqual(keeperSwim(store.getDraft().companions[1]), KEEPER_SWIM_DEFAULTS);
  assert.equal(Object.hasOwn(store.getDraft().companions[1], 'swim'), false);
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), old); assert.ok(store.redo());
  const reopened = createStudioDraftStore({ profileAddress: profile, storage }).getDraft();
  assert.deepEqual(reopened.companions[0].swim, swim);
  const document = build(reopened); assert.ok(validateCompositionDocument(document).valid);
  assert.deepEqual(document.companions[0].swim, swim);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(document).companions[0].swim, swim);
  for (const invalid of [null, {}, [], { ...swim, speed: '650' }, { ...swim, speed: 901 }, { ...swim, speed: 79 },
    { ...swim, gatherSeconds: 0 }, { ...swim, spreadSeconds: Infinity }, { ...swim, turnSeconds: NaN },
    { ...swim, staggerSeconds: -.01 }, { ...swim, staggerSeconds: .21 }, { ...swim, unexpected: true }]) {
    assert.equal(saveKeeperDock(store, profile, store.getDraft().companions[0], { swim: invalid }), false);
    const malformed = structuredClone(document); malformed.companions[0].swim = invalid;
    assert.equal(validateCompositionDocument(malformed).valid, false);
  }
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { movement: 'flip' }));
  assert.deepEqual(store.getDraft().companions[0].swim, swim);
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { movement: 'swim', swim: { ...KEEPER_SWIM_DEFAULTS } }));
  assert.ok(store.undo()); assert.deepEqual(store.getDraft().companions[0].swim, swim);
});

test('Movement is per Keeper, preserves old flip records, and survives undo, reload and publication', () => {
  const { store, storage } = fixture(); addKeeperDock(store, profile); addKeeperDock(store, profile);
  const old = store.getDraft();
  assert.equal(keeperMovement(old.companions[0]), 'flip');
  assert.equal(Object.hasOwn(old.companions[0], 'movement'), false);
  assert.ok(saveKeeperDock(store, profile, old.companions[0], { movement: 'swim', visibility: 'PUBLIC' }));
  const swimming = store.getDraft();
  assert.equal(keeperMovement(swimming.companions[1]), 'flip');
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), old); assert.ok(store.redo());
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), swimming);
  const document = build(swimming); assert.ok(validateCompositionDocument(document).valid);
  assert.equal(document.companions[0].movement, 'swim');
  assert.equal(reconcileStudioDraftFromProfileDocument(document).companions[0].movement, 'swim');
  for (const movement of [null, '', 'rotate', {}, 1])
    assert.equal(saveKeeperDock(store, profile, store.getDraft().companions[0], { movement }), false);
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { movement: 'flip' }));
  assert.equal(keeperMovement(store.getDraft().companions[0]), 'flip');
});

test('SVG float is a separate persisted choice; undo, reload and publication retain all three modes', () => {
  const { store, storage } = fixture();
  for (let i = 0; i < 3; i++) addKeeperDock(store, profile);
  const old = store.getDraft();
  for (const [index, movement] of ['flip', 'swim', 'svg'].entries())
    assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[index], { movement, visibility: 'PUBLIC' }));
  const saved = store.getDraft();
  assert.deepEqual(saved.companions.map(keeperMovement), ['flip', 'swim', 'svg']);
  assert.ok(store.undo()); assert.equal(keeperMovement(store.getDraft().companions[2]), 'flip');
  assert.ok(store.redo()); assert.deepEqual(store.getDraft(), saved);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), saved);
  const document = build(saved); assert.ok(validateCompositionDocument(document).valid);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(document).companions.map(keeperMovement), ['flip', 'swim', 'svg']);
  assert.deepEqual(old.companions.map(keeperMovement), ['flip', 'flip', 'flip']);
  assert.ok(old.companions.every(record => !Object.hasOwn(record, 'movement')));
});

test('Keeper size survives edit, undo, reload and publication; old records keep their original 128px size', () => {
  const { store, storage } = fixture(); addKeeperDock(store, profile);
  assert.equal(keeperSize(store.getDraft().companions[0]), 192);
  const legacy = store.getDraft(); delete legacy.companions[0].size; legacy.companions[0].visibility = 'PUBLIC';
  assert.ok(store.commitCompletedOperation(legacy, { expectedGeneration: store.getGeneration() }));
  assert.equal(keeperSize(store.getDraft().companions[0]), 128);
  const oldDocument = build(legacy); assert.ok(validateCompositionDocument(oldDocument).valid);
  assert.equal(Object.hasOwn(oldDocument.companions[0], 'size'), false);
  assert.equal(Object.hasOwn(reconcileStudioDraftFromProfileDocument(oldDocument).companions[0], 'size'), false);
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { size: 320 }));
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), legacy); assert.ok(store.redo());
  const reopened = createStudioDraftStore({ profileAddress: profile, storage }).getDraft();
  assert.equal(keeperSize(reopened.companions[0]), 320);
  assert.equal(build(reopened).companions[0].size, 320);
  assert.equal(reconcileStudioDraftFromProfileDocument(build(reopened)).companions[0].size, 320);
  for (const size of [null, '192', 63, 385, 100.5, NaN])
    assert.equal(saveKeeperDock(store, profile, store.getDraft().companions[0], { size }), false);
});

test('Keeper creation, artwork replacement and removal are atomic, undoable and recover on reload', async () => {
  const { store, storage } = fixture(), old = store.getDraft();
  assert.ok(validateStudioDraft(old).valid); assert.ok(validateCompositionDocument(build(old)).valid);
  const id = addKeeperDock(store, profile, { position: { left: 420, top: 80 } });
  assert.deepEqual(store.getDraft().canvas, old.canvas, 'adding a shared Keeper does not place canvas content');
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), old); assert.ok(store.redo());
  const asset = await resolveLibraryImageAsset(assets[0]);
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { asset, faces: 'left' }));
  const before = store.getDraft();
  assert.ok(saveKeeperDock(store, profile, before.companions[0], { asset: await resolveLibraryImageAsset(assets[1]) }));
  assert.equal(store.getDraft().companions[0].asset.name, assets[1].name);
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getDraft(), before);
  assert.ok(removeWorkbenchModule(store, profile, 'keeper', before.companions[0]));
  assert.deepEqual(store.getDraft().companions, []); assert.deepEqual(store.getDraft().canvas, old.canvas);
  assert.ok(store.undo()); assert.deepEqual(store.getDraft(), before);
  assert.deepEqual(store.getDraft().companions, before.companions);
});

test('Only public Keepers publish; legacy restoration retains local artwork and layout privately', async () => {
  const { store } = fixture(), oldDocument = build(store.getDraft());
  addKeeperDock(store, profile); addKeeperDock(store, profile);
  const asset = await resolveLibraryImageAsset(assets[0]);
  const beforeCount = countCompositionDocumentAssets(build(store.getDraft()));
  assert.ok(saveKeeperDock(store, profile, store.getDraft().companions[0], { asset, visibility: 'PUBLIC' }));
  const draft = store.getDraft(), document = build(draft);
  assert.ok(validateCompositionDocument(document).valid); assert.ok(validKeeperDocks(document.companions, true));
  assert.equal(document.companions.length, 1); assert.equal(document.canvas?.companions, undefined);
  assert.equal(countCompositionDocumentAssets(document), beforeCount + 1);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(document, draft).companions, draft.companions);
  const restored = reconcileStudioDraftFromProfileDocument(oldDocument, draft);
  assert.deepEqual(restored.companions, draft.companions.map(item => ({ ...item, visibility: 'PRIVATE' })));
  assert.deepEqual(restored.canvas?.companions, draft.canvas?.companions);
  const invalid = structuredClone(document); invalid.canvas = { ...createDefaultWorkbenchPresentation(), companions: [{ id: 'companion:missing', position: { left: 0, top: 0 } }] };
  assert.equal(validateCompositionDocument(invalid).valid, false);
  const animated = structuredClone(draft); animated.companions[0].phase = 'free';
  assert.equal(validateStudioDraft(animated).valid, false, 'temporary motion cannot enter saved schema');
  const malformed = structuredClone(document); malformed.companions[0].id = [malformed.companions[0].id];
  assert.equal(validateCompositionDocument(malformed).valid, false, 'module IDs must be strings, not coerced arrays');
});

test('Keeper refuses stale/profile/failed edits and bounds module count without overwriting work', () => {
  const f = fixture(); addKeeperDock(f.store, profile); const initial = f.store.getDraft(), expected = initial.companions[0];
  f.fail(true); assert.equal(saveKeeperDock(f.store, profile, expected, { name: 'Changed' }), false);
  assert.throws(() => addKeeperDock(f.store, profile)); assert.deepEqual(f.store.getDraft(), initial);
  f.fail(false); assert.equal(saveKeeperDock(f.store, `0x${'2'.repeat(40)}`, expected, { name: 'Changed' }), false);
  assert.ok(saveKeeperDock(f.store, profile, expected, { name: 'Changed' }));
  assert.equal(saveKeeperDock(f.store, profile, expected, { name: 'Obsolete' }), false);
  assert.equal(saveKeeperDock(f.store, profile, f.store.getDraft().companions[0], { faces: 'up' }), false);
  for (let i = 1; i < MAX_KEEPER_DOCKS; i++) addKeeperDock(f.store, profile);
  assert.throws(() => addKeeperDock(f.store, profile)); assert.equal(f.store.getDraft().companions.length, MAX_KEEPER_DOCKS);
});

test('Keeper screen positions never enter canvas capture or its saved layout', () => {
  const { store, storage } = fixture(); const id = addKeeperDock(store, profile), draft = store.getDraft();
  assert.equal(workbenchGroupModules(draft).has(id), false, 'a shared companion is not canvas group content');
  const live = { id, position: { left: 700, top: 300 } };
  const layout = captureWorkbenchPresentation({ layout: draft.canvas || createDefaultWorkbenchPresentation(), companions: draft.companions, keeperPresentations: { [id]: live }, hasPrimaryDisplay: false, identityOpen: false }).value;
  assert.equal(layout.companions, undefined); assert.ok(saveWorkbenchLayout(profile, draft, layout, {}, storage));
  assert.equal(loadWorkbenchLayout(profile, draft, storage).layout.companions, undefined);
  assert.equal(loadWorkbenchLayout(profile, { ...draft, companions: [] }, storage).layout.companions, undefined);
  assert.equal(captureWorkbenchPresentation({ layout: { ...layout, companions: [live] }, hasPrimaryDisplay: false, identityOpen: false }).value.companions, undefined);
});

test('Library resolver preserves selected attachment metadata for both Image and Keeper', async () => {
  const input = { ...assets[0], selectedMedia: { url: 'https://example.com/creature.svg', width: 600, height: 900 } };
  const asset = await resolveLibraryImageAsset(input), side = await resolveImageLibraryArtwork(input);
  assert.deepEqual(side.asset, asset); assert.equal(asset.media.url, input.selectedMedia.url);
  assert.equal(asset.media.width, 600); assert.equal(asset.media.height, 900);
  assert.equal(asset.stableAssetId, assets[0].id);
});
