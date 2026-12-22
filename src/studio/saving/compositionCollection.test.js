import { createTextPresentation } from '../../publication/domain/canvasLayout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore, studioDraftKey } from './studioDraftStore.js';
import { createStudioComposition } from './domain/studioComposition.js';
import { FIRST_COMPOSITION_ID, projectCompositionDraft, assertValidCompositionCollection } from './domain/compositionCollection.js';
import { STUDIO_LIMITS, validateStudioDraft } from './domain/studioDraft.js';
import { createArticle } from '../text/domain/article.js';
import { addTextModule } from '../text/textSession.js';
import { addImageModule, saveImageModule } from '../image/imageModuleSession.js';
import { addShape } from '../shape/shapeSession.js';
import { addKeeperDock, saveKeeperDock } from '../../keeper/keeperSession.js';
import { serializeStudioBackup, parseStudioBackup, restoreStudioBackup } from './studioBackup.js';
import { loadSpaceLayout, saveSpaceLayout } from '../editor/spaceLayoutStorage.js';
import { bindTextWindowRecovery, retainTextRecovery, clearTextRecovery, textRecoveries, textRecoveryScope } from '../text/textEditRecovery.js';
import { createProfileDocumentAssetResolver } from '../../publication/domain/profileDocumentAsset.js';
import { STUDIO_REVIEW_ASSETS as assets } from '../editor/editorDevelopmentFixture.js';
import { acquireProfileEditor } from './profileEditorLease.js';

const profile = `0x${'a'.repeat(40)}`;
function fixture() {
  const records = new Map();
  const faults = { read: false, write: false };
  const storage = {
    getItem(key) { if (faults.read) throw Error('unavailable'); return records.get(key) ?? null; },
    setItem(key, value) { if (faults.write) throw Error('quota'); records.set(key, value); },
    removeItem: key => records.delete(key),
  };
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  return { store, storage, records, faults, raw: () => records.get(studioDraftKey(profile)) };
}
function gridContent() {
  const { version, ...content } = createStudioComposition('grid');
  return content;
}
function edit(store, change) {
  const draft = store.getDraft(); change(draft);
  assert.equal(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }), true);
}

test('deleting the last draft saves an empty collection, revokes its scope and preserves shared data', () => {
  const { store, storage, faults, raw } = fixture();
  edit(store, draft => { draft.identityPresentation.alias = 'My profile'; });
  const old = store.getCompositionScope(), before = raw();
  faults.write = true;
  assert.equal(store.deleteComposition(FIRST_COMPOSITION_ID, { fromManager: true }), false);
  assert.equal(raw(), before);
  assert.ok(old.isCurrent());
  faults.write = false;
  assert.equal(store.deleteComposition(FIRST_COMPOSITION_ID, { fromManager: true }), null);
  assert.equal(old.isCurrent(), false);
  assert.equal(old.renameComposition('Late change'), false);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getRecordState().status, 'valid');
  assert.equal(reopened.getCompositionId(), null);
  assert.deepEqual(reopened.listCompositions(), []);
  const empty = reopened.getBackupSnapshot();
  assert.equal(empty.shared.identityPresentation.alias, 'My profile');
  assert.deepEqual(parseStudioBackup(serializeStudioBackup(empty), profile).draft, empty);
  assert.throws(() => assertValidCompositionCollection({ ...empty, activeId: FIRST_COMPOSITION_ID }));
  assert.throws(() => assertValidCompositionCollection({ ...empty, shared: { identityPresentation: {} } }));
  const id = reopened.createComposition('A new beginning');
  assert.deepEqual(reopened.listCompositions(), [{ id, name: 'A new beginning' }]);
  assert.equal(reopened.getDraft().identityPresentation.alias, 'My profile');
});

test('gallery ordering persists atomically without activating, editing or changing the history of a canvas', () => {
  const { store, storage, faults, raw } = fixture();
  addTextModule(store, profile);
  const second = store.createComposition('Second'), third = store.createComposition('Third');
  const ids = [third, FIRST_COMPOSITION_ID, second], before = store.getSnapshot(), activation = store.getActivation(), history = store.getHistory();
  assert.ok(store.reorderSpaces(ids));
  assert.deepEqual(store.listCompositions().map(item => item.id), ids);
  assert.equal(store.getCompositionId(), third); assert.equal(store.getActivation(), activation);
  assert.deepEqual(store.getSnapshot(), before); assert.deepEqual(store.getHistory(), history);
  const saved = raw();
  for (const invalid of [[third], [third, third, second], [third, second, 'composition:missing']]) assert.equal(store.reorderSpaces(invalid), false);
  faults.write = true;
  assert.equal(store.reorderSpaces([...ids].reverse()), false); assert.equal(raw(), saved);
  assert.deepEqual(store.listCompositions().map(item => item.id), ids);
  faults.write = false;
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).listCompositions().map(item => item.id), ids);
  assert.deepEqual(parseStudioBackup(serializeStudioBackup(store.getBackupSnapshot()), profile).draft.compositions.map(item => item.id), ids);
  assert.equal(store.getCompositionScope().reorderSpaces, undefined, 'modules have no collection reorder authority');
  storage.setItem(studioDraftKey(profile), saved + ' ');
  assert.equal(store.reorderSpaces([...ids].reverse()), false, 'another window blocks stale order writes');
});

test('overview details belong to the selected space and roundtrip through reload and backup without activating it', () => {
  const { store, storage, raw } = fixture();
  addTextModule(store, profile);
  const second = store.createComposition('Second');
  const active = store.getSnapshot(), activation = store.getActivation(), history = store.getHistory();
  assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'Lunar Desert', introduction: 'A place to begin.\nA second line.' }));
  assert.equal(store.getCompositionId(), second); assert.equal(store.getActivation(), activation);
  assert.deepEqual(store.getSnapshot(), active); assert.deepEqual(store.getHistory(), history);
  const beforeRead = raw(), selected = store.readComposition(FIRST_COMPOSITION_ID);
  assert.equal(selected.name, 'Lunar Desert'); assert.equal(selected.draft.texts.length, 1);
  assert.ok(Object.isFrozen(selected.draft.texts[0].article)); assert.equal(raw(), beforeRead);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(reopened.readComposition(FIRST_COMPOSITION_ID), selected);
  const backup = parseStudioBackup(serializeStudioBackup(store.getBackupSnapshot()), profile);
  assert.equal(backup.draft.compositions[0].introduction, selected.introduction);
  assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'Lunar Desert', introduction: '' }));
  assert.equal(store.readComposition(FIRST_COMPOSITION_ID).introduction, '');
});

test('details reject invalid input and failed storage without changing saved metadata or content', () => {
  const { store, faults, raw } = fixture();
  store.renameComposition('Original'); const before = raw();
  for (const introduction of ['a'.repeat(281), ' padded ', 'bad\u0000text'])
    assert.throws(() => store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'New', introduction }), /280/);
  faults.write = true;
  assert.equal(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'New', introduction: 'Unsaved' }), false);
  assert.equal(raw(), before); assert.equal(store.readComposition(FIRST_COMPOSITION_ID).name, 'Original');
  faults.write = false;
  assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'New', introduction: 'Saved' }));
});

test('thumbnail framing is per canvas, atomic, reloadable and excluded from composition geometry', () => {
  const { store, storage, faults, raw } = fixture();
  addTextModule(store, profile);
  const other = store.createComposition('Other'), original = store.readComposition(FIRST_COMPOSITION_ID);
  const crop = { x: .3, y: .7, zoom: 2 };
  const details = { name: original.name, introduction: original.introduction, thumbnailCrop: crop };
  const before = raw(), activation = store.getActivation(), history = store.getHistory();
  for (const invalid of [{ ...crop, x: -1 }, { ...crop, y: Infinity }, { ...crop, zoom: 5 }, { ...crop, extra: true }]) {
    assert.throws(() => store.updateSpaceDetails(FIRST_COMPOSITION_ID, { ...details, thumbnailCrop: invalid }), /thumbnail crop/);
    const record = JSON.parse(before); record.compositions[0].thumbnailCrop = invalid;
    assert.throws(() => assertValidCompositionCollection(record), /thumbnail crop/);
  }
  faults.write = true;
  assert.equal(store.updateSpaceDetails(FIRST_COMPOSITION_ID, details), false);
  assert.equal(raw(), before); assert.equal(store.readComposition(FIRST_COMPOSITION_ID).thumbnailCrop, null);
  faults.write = false; assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, details));
  crop.x = .9;
  assert.equal(store.readComposition(FIRST_COMPOSITION_ID).thumbnailCrop.x, .3, 'caller changes cannot mutate accepted framing');
  assert.equal(store.getCompositionId(), other); assert.equal(store.getActivation(), activation);
  assert.deepEqual(store.getHistory(), history);
  assert.deepEqual(store.readComposition(FIRST_COMPOSITION_ID).draft, original.draft);
  assert.equal(store.readComposition(other).thumbnailCrop, null);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(reopened.readComposition(FIRST_COMPOSITION_ID), store.readComposition(FIRST_COMPOSITION_ID));
  const backup = parseStudioBackup(serializeStudioBackup(store.getBackupSnapshot()), profile);
  assert.deepEqual(backup.draft.compositions[0].thumbnailCrop, { x: .3, y: .7, zoom: 2 });
  assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { name: 'Renamed', introduction: 'Still cropped' }));
  assert.equal(store.readComposition(FIRST_COMPOSITION_ID).thumbnailCrop.zoom, 2, 'editing details retains crop');
  assert.ok(store.updateSpaceDetails(FIRST_COMPOSITION_ID, { ...details, thumbnailCrop: null }));
  assert.equal(store.readComposition(FIRST_COMPOSITION_ID).thumbnailCrop, null);
});

test('active saves stay detached and atomic across invalid edits, failed writes and Undo', () => {
  const { store, raw, faults, storage } = fixture();
  addTextModule(store, profile);
  const other = store.createComposition('Other');
  addTextModule(store, profile);
  edit(store, draft => { draft.texts[0].article.title = 'Inactive content'; });
  store.switchComposition(FIRST_COMPOSITION_ID);
  const inactive = JSON.parse(raw()).compositions.find(item => item.id === other);
  const draft = store.getDraft(), before = raw(), generation = store.getGeneration(), history = store.getHistory();
  draft.texts[0].article.title = 'Accepted active edit';
  faults.write = true;
  assert.equal(store.commitCompletedOperation(draft, { expectedGeneration: generation }), false);
  assert.equal(raw(), before); assert.equal(store.getGeneration(), generation);
  assert.deepEqual(store.getHistory(), history);
  faults.write = false;
  assert.ok(store.commitCompletedOperation(draft, { expectedGeneration: generation }));
  draft.texts[0].article.title = 'Mutated caller input';
  assert.equal(store.getSnapshot().texts[0].article.title, 'Accepted active edit');
  const accepted = raw(), invalid = store.getDraft();
  invalid.texts[0].article.content = { type: 'not-a-document' };
  assert.equal(store.commitCompletedOperation(invalid, { expectedGeneration: store.getGeneration() }), false);
  assert.equal(raw(), accepted);
  assert.ok(store.undo()); assert.ok(store.redo());
  const collection = JSON.parse(raw());
  assert.deepEqual(collection.compositions.find(item => item.id === other), inactive);
  assert.doesNotThrow(() => assertValidCompositionCollection(collection));
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getSnapshot().texts[0].article.title, 'Accepted active edit');
});

test('shared changes still validate the byte limit of an inactive full space', () => {
  const { store, raw } = fixture();
  const full = store.getDraft();
  full.texts = Array.from({ length: 3 }, (_, i) => ({
    id: 'text:large-' + i, visibility: 'PRIVATE', article: createArticle('Article ' + i),
  }));
  for (const text of full.texts) text.article.content.content = [{
    type: 'paragraph', content: [{ type: 'text', text: 'a'.repeat(170000) }],
  }];
  full.canvas.texts = full.texts.map((text, i) => createTextPresentation(text.id, i));
  full.artworkLayers = full.texts.map(text => text.id);
  const remaining = STUDIO_LIMITS.maxJsonBytes - 32 - new TextEncoder().encode(JSON.stringify(full)).length;
  assert.ok(remaining > 0 && remaining < 20000);
  full.texts[0].article.content.content[0].content[0].text += 'a'.repeat(remaining);
  assert.ok(store.commitCompletedOperation(full, { expectedGeneration: store.getGeneration() }));
  const smallId = store.createComposition('Small');
  addTextModule(store, profile);
  edit(store, draft => { draft.texts[0].article.title = 'Small edit beside full canvas'; });
  const candidate = store.getDraft(), before = raw();
  candidate.identityPresentation.bio = { mode: 'inscape', customText: 'Shared biography. '.repeat(20) };
  assert.equal(validateStudioDraft(candidate).valid, true, 'the shared change fits the active canvas');
  assert.equal(store.commitCompletedOperation(candidate, { expectedGeneration: store.getGeneration() }), false,
    'a small active canvas cannot enlarge shared data beyond an inactive canvas limit');
  assert.equal(raw(), before); assert.equal(store.getCompositionId(), smallId);
  assert.equal(store.getLastCommitFailure(), 'invalid');
});

test('incremental saves reject external edits and retry only against a fully validated collection', () => {
  const { store, raw, storage } = fixture();
  addTextModule(store, profile); store.createComposition('B'); addTextModule(store, profile);
  const generation = store.getGeneration(), candidate = store.getDraft();
  candidate.texts[0].article.title = 'My edit';
  const external = createStudioDraftStore({ profileAddress: profile, storage });
  edit(external, draft => { draft.identityPresentation.alias = 'Another edit'; });
  const externalRaw = raw();
  assert.equal(store.commitCompletedOperation(candidate, { expectedGeneration: generation }), false);
  assert.equal(raw(), externalRaw);
  assert.ok(store.retryCompletedOperation(draft => {
    draft.texts[0].article.title = 'Rebased edit'; return draft;
  }, { expectedGeneration: generation }));
  assert.equal(store.getSnapshot().identityPresentation.alias, 'Another edit');
  const corrupt = JSON.parse(raw()); corrupt.compositions[0].content.texts = 'broken';
  storage.setItem(studioDraftKey(profile), JSON.stringify(corrupt));
  const corruptRaw = raw();
  assert.equal(store.retryCompletedOperation(draft => draft, { expectedGeneration: store.getGeneration() }), false);
  assert.equal(raw(), corruptRaw); assert.equal(store.getLastCommitFailure(), 'corrupt');
});

test('two named Compositions retain separate modules, dimensions, layout and edits through switching and reload', () => {
  const { store, storage } = fixture();
  addTextModule(store, profile); addImageModule(store, profile); addShape(store, profile); addKeeperDock(store, profile);
  edit(store, draft => {
    draft.texts[0].article.title = 'Lunar article';
    draft.imageModules[0].name = 'Lunar image';
    draft.canvas.area = { width: 1200, height: 900 };
  });
  assert.ok(store.renameComposition('Lunar Desert'));
  const a = store.getDraft();
  const bId = store.createComposition('Studies');
  assert.ok(bId); assert.notEqual(bId, FIRST_COMPOSITION_ID);
  assert.deepEqual(store.getDraft().texts, []);
  assert.deepEqual(store.getDraft().imageModules, []);
  assert.deepEqual(store.getDraft().shapes, []);
  assert.equal(Object.hasOwn(store.getDraft(), 'grids'), false);
  assert.deepEqual(store.getDraft().companions, a.companions, 'one shared Keeper configuration');
  addTextModule(store, profile); addImageModule(store, profile); addShape(store, profile);
  edit(store, draft => { draft.texts[0].article.title = 'Studies article'; draft.canvas.area = { width: 640, height: 480 }; });
  const b = store.getDraft();
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
  assert.deepEqual(store.getDraft(), a);
  assert.ok(store.switchComposition(bId));
  assert.deepEqual(store.getDraft(), b);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getCompositionId(), bId);
  assert.deepEqual(reopened.getDraft(), b);
  assert.ok(reopened.switchComposition(FIRST_COMPOSITION_ID));
  assert.deepEqual(reopened.getDraft(), a);
  assert.deepEqual(reopened.listCompositions().map(item => item.name), ['Lunar Desert', 'Studies']);
});

test('Undo and redo belong to the originating space; switching is not a history entry', () => {
  const { store } = fixture();
  addTextModule(store, profile);
  store.reload(); // Start a deliberate history, excluding setup.
  edit(store, draft => { draft.texts[0].article.title = 'A changed'; });
  const aHistory = store.getHistory();
  const b = store.createComposition('B');
  assert.deepEqual(store.getHistory(), { undo: null, redo: null });
  addShape(store, profile);
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
  assert.deepEqual(store.getHistory(), aHistory);
  assert.ok(store.undo());
  assert.notEqual(store.getDraft().texts[0].article.title, 'A changed');
  assert.ok(store.redo()); assert.equal(store.getDraft().texts[0].article.title, 'A changed');
  assert.ok(store.switchComposition(b));
  assert.equal(store.getDraft().shapes.length, 1);
  assert.ok(store.undo()); assert.deepEqual(store.getDraft().shapes, []);
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
  assert.equal(store.getDraft().texts[0].article.title, 'A changed');
});

test('using the same Library source never shares mutable Image crop, artwork or dimensions', () => {
  const { store, storage } = fixture();
  const asset = createProfileDocumentAssetResolver(assets, { compactContentReference: false })(assets[0].id);
  const side = { id: 'artwork:source', asset, crop: null, transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } };
  addImageModule(store, profile);
  edit(store, draft => { draft.imageModules[0].artwork = side; });
  const a = store.getDraft().imageModules[0];
  const bId = store.createComposition('Same source, different use');
  addImageModule(store, profile);
  edit(store, draft => { draft.imageModules[0].artwork = side; });
  edit(store, draft => {
    draft.imageModules[0].width = 800;
    draft.imageModules[0].artwork.crop = { x: .2, y: .8, zoom: 2 };
  });
  const b = store.getDraft().imageModules[0];
  assert.notEqual(a.id, b.id);
  assert.equal(a.artwork.asset.stableAssetId, b.artwork.asset.stableAssetId);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getCompositionId(), bId);
  assert.deepEqual(reopened.getDraft().imageModules[0], b);
  assert.ok(reopened.switchComposition(FIRST_COMPOSITION_ID));
  assert.deepEqual(reopened.getDraft().imageModules[0], a);
});

test('an unfinished edit blocks switching without writes and its guard is released after completion', () => {
  const { store, raw } = fixture();
  store.renameComposition('A');
  let editing = true;
  const release = store.getCompositionScope().guardSpaceTransition(() => editing ? 'Finish crop' : null);
  const before = raw();
  assert.throws(() => store.createComposition('B'), /Finish crop/);
  assert.equal(raw(), before);
  editing = false;
  assert.ok(store.createComposition('B'));
  release();
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
});

test('a disposed space handle cannot write, retry or undo after A → B → A', () => {
  const { store, raw } = fixture();
  addImageModule(store, profile);
  const old = store.getCompositionScope(), expected = old.getDraft().imageModules[0];
  assert.ok(old.createComposition('B'));
  const beforeB = raw();
  assert.equal(saveImageModule(old, profile, expected, { ...expected, name: 'Late A' }), false);
  assert.equal(old.retryCompletedOperation(draft => draft), false);
  assert.equal(old.undo(), false);
  assert.equal(raw(), beforeB);
  assert.equal(old.getDraft().imageModules[0].id, expected.id, 'old operations still read their original target');
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
  const beforeA = raw();
  assert.equal(saveImageModule(old, profile, expected, { ...expected, name: 'Late again' }), false);
  assert.equal(raw(), beforeA);
  const live = store.getCompositionScope();
  assert.ok(saveImageModule(live, profile, live.getDraft().imageModules[0], { ...expected, name: 'Current A' }));
});

test('failed creation, switching and rename preserve accepted bytes, active space and Undo', () => {
  const { store, faults, raw } = fixture();
  addTextModule(store, profile);
  const before = raw(), history = store.getHistory();
  faults.write = true;
  assert.equal(store.createComposition('B'), false);
  assert.equal(raw(), before); assert.equal(store.listCompositions().length, 1);
  assert.deepEqual(store.getHistory(), history);
  faults.write = false;
  const b = store.createComposition('B');
  const accepted = raw();
  faults.write = true;
  assert.equal(store.switchComposition(FIRST_COMPOSITION_ID), false);
  assert.equal(store.renameComposition('Failed name'), false);
  assert.equal(store.getCompositionId(), b); assert.equal(raw(), accepted);
  faults.write = false; faults.read = true;
  assert.equal(store.switchComposition(FIRST_COMPOSITION_ID), false);
  assert.equal(raw(), accepted); assert.equal(store.getCompositionId(), b);
});

test('invalid or duplicate generated space IDs cannot write or activate a candidate', () => {
  const { store, raw } = fixture();
  store.renameComposition('First');
  const before = raw(), activation = store.getActivation(), history = store.getHistory();
  for (const id of ['main', '', 'bad/id']) {
    assert.equal(store.createComposition('Second', { generateId: () => id }), false);
    assert.equal(store.getLastCommitFailure(), 'invalid');
    assert.equal(raw(), before);
    assert.equal(store.getActivation(), activation);
    assert.deepEqual(store.getHistory(), history);
  }
});

test('corrupt or externally changed collections are never replaced with an empty space', () => {
  const { store, records, storage, raw } = fixture();
  const b = store.createComposition('B'), accepted = store.getDraft();
  const collection = JSON.parse(raw());
  collection.compositions[0].content.texts = 'broken';
  const invalid = JSON.stringify(collection); records.set(studioDraftKey(profile), invalid);
  assert.equal(store.switchComposition(FIRST_COMPOSITION_ID), false);
  assert.equal(store.getCompositionId(), b); assert.deepEqual(store.getDraft(), accepted);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getRecordState().status, 'corrupt');
  assert.throws(() => reopened.getDraft());
  assert.equal(raw(), invalid);
});

test('retry cannot apply an operation to a different externally selected space or a replaced single draft', () => {
  const { store, records, raw } = fixture();
  addTextModule(store, profile);
  const single = raw();
  store.createComposition('B');
  const accepted = store.getDraft(), collection = JSON.parse(raw());
  for (const replacement of [JSON.stringify({ ...collection, activeId: FIRST_COMPOSITION_ID }), single]) {
    records.set(studioDraftKey(profile), replacement);
    let called = false;
    assert.equal(store.retryCompletedOperation(draft => { called = true; return draft; },
      { expectedGeneration: store.getGeneration() }), false);
    assert.equal(called, false);
    assert.equal(raw(), replacement);
    assert.deepEqual(store.getDraft(), accepted);
  }
});

test('shared Keeper edits survive switching and reopening the editor without duplicating configuration', () => {
  const { store, storage, raw } = fixture();
  addKeeperDock(store, profile);
  const keeper = store.getDraft().companions[0];
  store.createComposition('B');
  assert.ok(saveKeeperDock(store, profile, keeper, { name: 'Shared inhabitant' }));
  assert.ok(store.switchComposition(FIRST_COMPOSITION_ID));
  const reopened = createStudioDraftStore({ profileAddress: profile, storage, requireEditor: true });
  assert.equal(reopened.getDraft().companions.length, 1);
  assert.equal(reopened.getDraft().companions[0].name, 'Shared inhabitant');
  assert.ok(saveKeeperDock(reopened, profile, reopened.getDraft().companions[0], { size: 120 }));
  const collection = JSON.parse(raw());
  assert.equal(collection.shared.companions.length, 1);
  assert.ok(collection.compositions.every(item => !Object.hasOwn(item.content, 'companions')));
  assert.ok(collection.compositions.every(item => projectCompositionDraft(collection, item.id).companions[0].size === 120));
});

test('layout caches are composition-scoped and cannot recreate another canvas', () => {
  const { store, storage } = fixture();
  addShape(store, profile); const a = store.getDraft();
  assert.ok(saveSpaceLayout(profile, a, a.canvas, {}, storage, FIRST_COMPOSITION_ID));
  const b = store.createComposition('B'); addTextModule(store, profile);
  const draftB = store.getDraft();
  assert.deepEqual(loadSpaceLayout(profile, draftB, storage, b), { layout: null, views: {} });
  assert.ok(saveSpaceLayout(profile, draftB, draftB.canvas, {}, storage, b));
  assert.deepEqual(loadSpaceLayout(profile, a, storage, FIRST_COMPOSITION_ID).layout, a.canvas);
  assert.deepEqual(loadSpaceLayout(profile, draftB, storage, b).layout, draftB.canvas);
});

test('all-Studio backups roundtrip both compositions and reject partial replacement', () => {
  const source = fixture();
  addTextModule(source.store, profile);
  const single = parseStudioBackup(serializeStudioBackup(source.store.getDraft()), profile);
  source.store.createComposition('B'); addShape(source.store, profile); addKeeperDock(source.store, profile);
  const backup = parseStudioBackup(serializeStudioBackup(source.store.getBackupSnapshot()), profile);
  assert.equal(backup.version, 2);
  const target = fixture();
  assert.ok(restoreStudioBackup(target.store, backup, { expectedGeneration: target.store.getGeneration() }, target.storage).saved);
  assert.deepEqual(target.store.getBackupSnapshot(), backup.draft);
  const portable = JSON.parse(serializeStudioBackup(source.store.getBackupSnapshot())).draft;
  for (const { content } of portable.compositions) {
    assert.equal(Object.hasOwn(content, 'grids'), false);
    assert.equal(Object.hasOwn(content.canvas || {}, 'display'), false);
  }
  const before = target.raw();
  assert.equal(restoreStudioBackup(target.store, single, { expectedGeneration: target.store.getGeneration() }, target.storage).saved, false);
  assert.equal(target.raw(), before);
  const removeGuard = target.store.guardSpaceTransition(() => 'Finish the crop first.');
  assert.deepEqual(restoreStudioBackup(target.store, backup,
    { expectedGeneration: target.store.getGeneration() }, target.storage),
  { saved: false, error: 'Finish the crop first.' });
  assert.equal(target.raw(), before);
  removeGuard();
  const invalid = structuredClone(backup.draft);
  invalid.compositions[1].content.companions = [];
  assert.throws(() => assertValidCompositionCollection(invalid));
});

test('failed Text recovery is isolated even when two compositions have matching module IDs', () => {
  const { store } = fixture();
  const a = store.getCompositionScope(); bindTextWindowRecovery(a);
  const scope = textRecoveryScope(profile, 'text:same');
  retainTextRecovery(a, scope, { title: 'saved' }, { title: 'unsaved' }, 'write_failed');
  assert.throws(() => store.createComposition('B'), /unsaved changes/);
  clearTextRecovery(a, scope);
  store.createComposition('B');
  retainTextRecovery(a, scope, { title: 'saved' }, { title: 'unsaved' }, 'write_failed');
  const b = store.getCompositionScope(); bindTextWindowRecovery(b);
  assert.equal(textRecoveries(b, profile).length, 0);
  assert.equal(textRecoveries(a, profile).length, 1);
  clearTextRecovery(a, scope);
});

test('a space scope exposes only its explicit editing contract, never root lifecycle or scope acquisition', () => {
  const { store } = fixture();
  const scope = store.getCompositionScope();
  assert.deepEqual(Object.keys(scope).sort(), [
    'hasWriteAccess', 'isCurrent', 'release', 'getProfileAddress', 'getCompositionId', 'getSnapshot', 'getDraft',
    'getGeneration', 'getHistory', 'getRecordState', 'getLastCommitFailure', 'isCollection',
    'listCompositions', 'getBackupSnapshot', 'whenCommitted', 'subscribe', 'guardSpaceTransition',
    'beginHistoryGroup', 'endHistoryGroup', 'undo', 'redo', 'commitCompletedOperation',
    'retryCompletedOperation', 'restoreBackup', 'createComposition', 'deleteComposition', 'switchComposition', 'renameComposition', 'leaveSpace',
  ].sort());
  assert.ok(Object.isFrozen(scope));
  assert.equal(store.getCompositionScope(), scope);
  for (const name of ['reload', 'setProfileAddress', 'resetCorruptDraft', 'getActivation', 'getCompositionScope', 'readComposition', 'updateSpaceDetails']) {
    assert.equal(typeof store[name], 'function', `${name} remains root-owned`);
    assert.equal(scope[name], undefined, `${name} cannot escape the originating activation`);
  }
});

test('current scopes preserve edits, retry, grouped history, transitions and backup recovery', () => {
  const { store, storage, raw } = fixture();
  let scope = store.getCompositionScope();
  let notifications = 0;
  const stop = scope.subscribe(() => notifications++);
  scope.beginHistoryGroup();
  edit(scope, draft => { draft.identityPresentation.alias = 'First'; });
  edit(scope, draft => { draft.identityPresentation.alias = 'Grouped'; });
  scope.endHistoryGroup();
  edit(scope, draft => { draft.identityPresentation.alias = 'Separate'; });
  assert.ok(scope.undo()); assert.equal(scope.getDraft().identityPresentation.alias, 'Grouped');
  assert.ok(scope.undo()); assert.equal(scope.getDraft().identityPresentation.alias, '');
  assert.ok(scope.redo()); assert.equal(scope.getDraft().identityPresentation.alias, 'Grouped');
  assert.ok(scope.redo()); assert.equal(scope.getDraft().identityPresentation.alias, 'Separate');
  const external = createStudioDraftStore({ profileAddress: profile, storage });
  edit(external, draft => { draft.identityPresentation.alias = 'External'; });
  let retries = 0;
  assert.ok(scope.retryCompletedOperation(draft => {
    retries++; assert.equal(draft.identityPresentation.alias, 'External');
    draft.identityPresentation.alias = 'Rebased'; return draft;
  }, { expectedGeneration: scope.getGeneration() }));
  assert.equal(retries, 1); assert.equal(JSON.parse(raw()).identityPresentation.alias, 'Rebased');
  assert.ok(scope.renameComposition('A'));
  const retained = scope.getSnapshot(), count = notifications;
  const b = scope.createComposition('B'); assert.ok(b);
  assert.equal(notifications, count, 'departing scope does not observe arriving activation');
  assert.equal(scope.getSnapshot(), retained);
  assert.deepEqual(scope.getDraft(), retained);
  assert.equal(scope.getProfileAddress(), profile);
  assert.equal(scope.getCompositionId(), FIRST_COMPOSITION_ID);
  scope = store.getCompositionScope();
  const release = scope.guardSpaceTransition(() => 'Finish the gesture');
  assert.throws(() => scope.switchComposition(FIRST_COMPOSITION_ID), /Finish the gesture/);
  release(); assert.ok(scope.switchComposition(FIRST_COMPOSITION_ID));
  scope = store.getCompositionScope();
  const backup = scope.getBackupSnapshot();
  edit(scope, draft => { draft.identityPresentation.alias = 'Before restore'; });
  assert.ok(scope.restoreBackup(backup, { expectedGeneration: scope.getGeneration() }));
  assert.deepEqual(store.getBackupSnapshot(), backup);
  assert.equal(scope.isCurrent(), false, 'collection restore revokes its departing scope');
  stop();
});

const scopedWrites = {
  beginHistoryGroup: scope => scope.beginHistoryGroup(),
  endHistoryGroup: scope => scope.endHistoryGroup(),
  undo: scope => scope.undo(),
  redo: scope => scope.redo(),
  commitCompletedOperation: (scope, live) => {
    const draft = live.getDraft(); draft.identityPresentation.alias = 'Late commit';
    return scope.commitCompletedOperation(draft, { expectedGeneration: live.getGeneration() });
  },
  retryCompletedOperation: (scope, live, called) => scope.retryCompletedOperation(draft => {
    called(); draft.identityPresentation.alias = 'Late retry'; return draft;
  }, { expectedGeneration: live.getGeneration() }),
  restoreBackup: (scope, live) => scope.restoreBackup(live.getBackupSnapshot(), { expectedGeneration: live.getGeneration() }),
  createComposition: scope => scope.createComposition('Late Workbench'),
  deleteComposition: scope => scope.deleteComposition(scope.getCompositionId()),
  switchComposition: (scope, live) => scope.switchComposition(live.listCompositions().find(item => item.id !== live.getCompositionId()).id),
  renameComposition: scope => scope.renameComposition('Late rename'),
  leaveSpace: scope => scope.leaveSpace(),
};

for (const departure of ['A to B', 'A to B to A', 'profile A to B', 'profile A to B to A', 'reload', 'editor release', 'editor reacquired']) {
  test(`every scoped writer and late registration rejects ${departure}`, async t => {
    for (const [name, invoke] of Object.entries(scopedWrites)) await t.test(name, async () => {
      const f = fixture(), previousWindow = globalThis.window;
      let lease, replacement;
      try {
        if (departure.startsWith('editor')) {
          globalThis.window = { localStorage: f.storage };
          const locks = { request: async (_name, _options, callback) => callback({}) };
          lease = acquireProfileEditor(profile, locks); assert.equal(await lease.ready, 'editing');
          f.store = createStudioDraftStore({ profileAddress: profile, storage: f.storage, requireEditor: true });
        }
        const root = f.store;
        root.renameComposition('A'); const b = root.createComposition('B'); root.switchComposition(FIRST_COMPOSITION_ID);
        const old = root.getCompositionScope();
        edit(old, draft => { draft.identityPresentation.alias = 'History one'; });
        edit(old, draft => { draft.identityPresentation.alias = 'History two'; });
        assert.ok(old.undo()); // Keep both Undo and Redo meaningful for rejected calls.
        const snapshot = old.getSnapshot();
        if (departure.startsWith('A to B')) {
          root.switchComposition(b);
          if (departure.endsWith('to A')) root.switchComposition(FIRST_COMPOSITION_ID);
        } else if (departure.startsWith('profile')) {
          root.setProfileAddress(`0x${'b'.repeat(40)}`);
          root.renameComposition('Other profile A'); root.createComposition('Other profile B');
          if (departure.endsWith('to A')) root.setProfileAddress(profile);
        } else if (departure === 'reload') root.reload();
        else {
          lease.stop();
          if (departure === 'editor reacquired') {
            replacement = acquireProfileEditor(profile, { request: async (_name, _options, callback) => callback({}) });
            assert.equal(await replacement.ready, 'editing');
          }
        }
        const state = () => ({ bytes: [...f.records], draft: root.getDraft(), history: root.getHistory(),
          generation: root.getGeneration(), activation: root.getActivation(), failure: root.getLastCommitFailure() });
        const before = state(); let called = 0;
        assert.equal(old.hasWriteAccess(), false);
        assert.equal(invoke(old, root, () => called++), false);
        assert.equal(called, 0, 'rejected retry never invokes user operation');
        assert.deepEqual(state(), before, 'no persisted, accepted, history or context change');
        assert.equal(old.getSnapshot(), snapshot, 'originating accepted read remains available');
        const release = old.guardSpaceTransition(() => { called++; return 'Late guard'; });
        assert.equal(typeof release, 'function');
        assert.equal(called, 0);
        // begin/end have no immediate persisted effect; expose an accidental
        // history-group change through the next two successful root edits.
        if (!departure.startsWith('editor')) {
          root.endHistoryGroup();
          if (name === 'beginHistoryGroup') {
            assert.equal(old.beginHistoryGroup(), false);
            edit(root, draft => { draft.identityPresentation.alias = 'Fresh one'; });
            edit(root, draft => { draft.identityPresentation.alias = 'Fresh two'; });
            assert.ok(root.undo()); assert.equal(root.getDraft().identityPresentation.alias, 'Fresh one');
          }
          if (name === 'endHistoryGroup') {
            root.beginHistoryGroup();
            edit(root, draft => { draft.identityPresentation.alias = 'Group one'; });
            assert.equal(old.endHistoryGroup(), false);
            edit(root, draft => { draft.identityPresentation.alias = 'Group two'; });
            root.endHistoryGroup(); assert.ok(root.undo());
            assert.equal(root.getDraft().identityPresentation.alias, before.draft.identityPresentation.alias);
          }
          assert.doesNotThrow(() => root.createComposition('After cancelled guard'));
        }
        release(); release(); assert.equal(called, 0, 'a late guard cannot block the arriving editor');
      } finally {
        replacement?.stop(); lease?.stop();
        if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
      }
    });
  });
}

test('callbacks queued before departure retain their old scope and cannot mutate the arriving space', async () => {
  const { store, raw } = fixture();
  addImageModule(store, profile);
  const scope = store.getCompositionScope(), image = scope.getDraft().imageModules[0];
  let retries = 0, notifications = 0;
  const stop = scope.subscribe(() => notifications++);
  const late = Promise.resolve().then(() => [
    saveImageModule(scope, profile, image, { ...image, name: 'Late image' }),
    scope.retryCompletedOperation(draft => { retries++; return draft; }, { expectedGeneration: store.getGeneration() }),
    scope.undo(), scope.createComposition('Late canvas'),
  ]);
  assert.ok(scope.createComposition('B'));
  const accepted = raw();
  assert.deepEqual(await late, [false, false, false, false]);
  assert.equal(raw(), accepted); assert.equal(retries, 0); assert.equal(notifications, 0);
  stop();
});


test('bulk deletion is atomic, rejects stale reviews, and leaves an explicit empty collection after reload', () => {
  const { store, storage, faults, raw } = fixture();
  edit(store, draft => { draft.identityPresentation.alias = 'Keep identity'; });
  store.createComposition('Second', { generateId: () => 'second' });
  store.createComposition('Third', { generateId: () => 'third' });
  const ids = store.listCompositions().map(item => item.id), generation = store.getGeneration(), before = raw();
  faults.write = true;
  assert.equal(store.deleteCompositions(ids, { expectedGeneration: generation }), false);
  assert.equal(raw(), before); assert.equal(store.listCompositions().length, 3);
  faults.write = false;
  assert.equal(store.deleteCompositions(ids, { expectedGeneration: generation - 1 }), false);
  assert.equal(raw(), before);
  const old = store.getCompositionScope();
  assert.equal(store.deleteCompositions(ids, { expectedGeneration: generation }), true);
  assert.equal(old.isCurrent(), false); assert.equal(old.renameComposition('Late write'), false);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(reopened.listCompositions(), []); assert.equal(reopened.getCompositionId(), null);
  assert.equal(reopened.getBackupSnapshot().shared.identityPresentation.alias, 'Keep identity');
  assert.ok(reopened.createComposition('Fresh start', { generateId: () => 'fresh' }));
  assert.deepEqual(reopened.listCompositions().map(item => item.name), ['Fresh start']);
});


test('bulk deletion removes linked drafts together but protects links owned by surviving drafts', () => {
  const { store, raw } = fixture();
  const first = store.getCompositionId();
  const second = store.createComposition('Second', { generateId: () => 'second' });
  store.switchComposition(first);
  edit(store, draft => {
    Object.assign(draft, gridContent());
    draft.cells[0].content = 'link:second';
    draft.links = [{ id: 'link:second', kind: 'source', destination: null,
      source: { profileAddress: profile, compositionId: second, moduleId: 'text:source' } }];
  });
  const before = raw();
  assert.throws(() => store.deleteCompositions([second]), /“Second” is still placed on/);
  assert.equal(raw(), before);
  assert.equal(store.getCompositionScope().deleteCompositions, undefined);
  assert.ok(store.deleteCompositions([first, second]));
  assert.deepEqual(store.listCompositions(), []);
});

test('bulk deletion keeps the surviving active document and its Undo history', () => {
  const { store, storage } = fixture();
  const first = store.getCompositionId();
  const second = store.createComposition('Second', { generateId: () => 'second' });
  const third = store.createComposition('Third', { generateId: () => 'third' });
  edit(store, draft => { draft.canvas.area.width += 40; });
  const active = store.getCompositionScope(), history = store.getHistory(), draft = store.getDraft();
  assert.ok(store.deleteCompositions([first, second]));
  assert.ok(active.isCurrent());
  assert.deepEqual(store.getDraft(), draft); assert.deepEqual(store.getHistory(), history);
  assert.equal(store.getCompositionId(), third);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).listCompositions().map(item => item.id), [third]);
});

test('camera points set from the Scapes page belong to that scape and leave the active one alone', () => {
  const { store, storage } = fixture();
  const second = store.createComposition('Second');
  const active = store.getSnapshot();
  const points = { points: [{ id: 'camera-point:a', name: 'Point 1', view: { left: 10, top: 20, width: 300, height: 200 }, visibility: 'PUBLIC' }], startId: null };
  assert.ok(store.updateSpaceCameraPoints(FIRST_COMPOSITION_ID, points));
  assert.equal(store.getCompositionId(), second);
  assert.deepEqual(store.getSnapshot(), active);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).readComposition(FIRST_COMPOSITION_ID).draft.cameraPoints, points);
  assert.throws(() => store.updateSpaceCameraPoints(FIRST_COMPOSITION_ID, { points: [{ ...points.points[0], view: { left: 0, top: 0, width: 0, height: 1 } }], startId: null }), /camera point/);
  assert.equal(store.updateSpaceCameraPoints('missing', points), false);
});

test('the Profile page is one landing scape, a bento that starts with the profile card in its largest cell', () => {
  const { store, storage } = fixture();
  assert.equal(store.createLanding(), 'composition:landing');
  assert.equal(store.createLanding(), 'composition:landing', 'a second request keeps the one landing');
  const landing = store.readComposition('composition:landing');
  assert.equal(landing.name, 'Profile page');
  assert.equal(landing.draft.cells.filter(cell => cell.tile === 'profile').length, 1);
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(reopened.listCompositions().map(item => item.id).filter(id => id === 'composition:landing'), ['composition:landing']);
});

test('a saved scape with retired settings still opens without them', () => {
  const { store, storage, records } = fixture();
  store.createLanding();
  const key = studioDraftKey(profile);
  records.set(key, records.get(key).replace('"cells":', '"surface":"#ffffff","surfaceOpacity":1,"cells":').replace('"tile":"profile"', '"profileCard":true'));
  const landing = createStudioDraftStore({ profileAddress: profile, storage }).readComposition('composition:landing').draft;
  assert.equal(Object.hasOwn(landing, 'surface'), false);
  assert.equal(landing.cells.filter(cell => cell.tile === 'profile').length, 1);
});

test('a saved scape with a copied profile tile opens with one profile tile', () => {
  const { store, storage, records } = fixture();
  store.createLanding();
  const key = studioDraftKey(profile);
  const record = JSON.parse(records.get(key));
  const cells = record.compositions.find(item => item.id === 'composition:landing').content.cells;
  const plain = cells.find(cell => !cell.tile);
  Object.assign(plain, { tile: 'profile', profileLayout: structuredClone(cells.find(cell => cell.tile)?.profileLayout ?? {}) });
  if (!Object.keys(plain.profileLayout).length) delete plain.profileLayout;
  const first = cells.findIndex(cell => cell.tile === 'profile');
  records.set(key, JSON.stringify(record));
  const landing = createStudioDraftStore({ profileAddress: profile, storage }).readComposition('composition:landing').draft;
  const tiled = landing.cells.filter(cell => cell.tile === 'profile');
  assert.equal(tiled.length, 1);
  assert.equal(tiled[0].id, cells[first].id);
  assert.equal(landing.cells.length, cells.length);
});
