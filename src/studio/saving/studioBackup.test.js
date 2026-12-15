import { currentStudioDraft } from './domain/studioComposition.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore, studioDraftKey } from './studioDraftStore.js';
import { createEmptyStudioDraft } from './domain/studioDraft.js';
import { addTextModule } from '../text/textSession.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { addShape } from '../shape/shapeSession.js';
import { parseStudioBackup, serializeStudioBackup, restoreStudioBackup, STUDIO_BACKUP_LIMIT } from './studioBackup.js';
import { createEmptyWorkspace, createFolder } from '../../library/domain/libraryWorkspace.js';
import { mergeBackup } from './workspaceBackupMerge.js';
import { canvasLayoutKey } from './canvasLayoutKey.js';
import { retainTextRecovery, clearTextRecovery } from '../text/textEditRecovery.js';

const profile = `0x${'1'.repeat(40)}`, other = `0x${'2'.repeat(40)}`;
function setup(raw) {
  const records = new Map(raw === undefined ? [] : [[studioDraftKey(profile), raw]]);
  let failed = false;
  const storage = { getItem: key => records.get(key) ?? null, removeItem: key => records.delete(key), setItem: (key, value) => { if (failed) throw Error('QuotaExceededError'); records.set(key, value); } };
  return { storage, records, fail: value => { failed = value; }, store: createStudioDraftStore({ profileAddress: profile, storage }) };
}
test('private Studio backup restores complete content and geometry into empty browser storage', () => {
  const { store } = setup();
  addTextModule(store, profile, { position: { left: 140, top: 190 } });
  addImageModule(store, profile); addShape(store, profile, { position: { left: 600, top: 240 } });
  const draft = store.getDraft(); draft.texts[0].article.title = 'Private writing';
  draft.texts[0].article.content.content[0].content = [{ type: 'text', text: 'Keep this unpublished.' }];
  assert.equal(draft.texts[0].visibility, 'PRIVATE');
  const source = serializeStudioBackup(draft), backup = parseStudioBackup(source, profile);
  const file = JSON.parse(source).draft;
  assert.equal(Object.hasOwn(file, 'grids'), false);
  assert.equal(Object.hasOwn(file, 'displays'), false);
  assert.equal(Object.hasOwn(file.canvas, 'display'), false);
  assert.equal(Object.hasOwn(file.canvas, 'displays'), false);
  assert.deepEqual(backup.draft, draft);
  const target = setup();
  assert.equal(target.store.restoreBackup(backup.draft, { expectedGeneration: 0 }), true);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage: target.storage }).getDraft(), backup.draft);
  assert.deepEqual(target.store.getHistory(), { undo: null, redo: null });
  assert.deepEqual(Object.keys(JSON.parse(source)), ['type', 'version', 'createdAt', 'draft']);
});
test('backup rejects another profile, unsupported formats, unsafe content and oversized files', () => {
  const draft = createEmptyStudioDraft(profile), source = serializeStudioBackup(draft), value = JSON.parse(source);
  assert.throws(() => parseStudioBackup(source, other), /different Universal Profile/);
  for (const input of ['bad', '{}', 'null', JSON.stringify({ ...value, version: 2 }), JSON.stringify({ ...value, secret: 'extra' }),
    JSON.stringify({ ...value, draft: { ...draft, credentials: 'extra' } }), JSON.stringify({ ...value, createdAt: 'broken' }), ' '.repeat(STUDIO_BACKUP_LIMIT + 1)])
    assert.throws(() => parseStudioBackup(input, profile));
});
test('failed and stale replacement leave accepted content, saved bytes and undo unchanged', () => {
  const f = setup(); addTextModule(f.store, profile);
  const before = f.store.getDraft(), raw = f.storage.getItem(studioDraftKey(profile)), history = f.store.getHistory();
  const generation = f.store.getGeneration(), backup = createEmptyStudioDraft(profile);
  f.fail(true);
  assert.equal(f.store.restoreBackup(backup, { expectedGeneration: generation }), false);
  assert.deepEqual(f.store.getDraft(), before); assert.equal(f.storage.getItem(studioDraftKey(profile)), raw); assert.deepEqual(f.store.getHistory(), history);
  f.fail(false);
  const external = { ...before, identityPresentation: { ...before.identityPresentation, alias: 'Changed elsewhere' } };
  f.storage.setItem(studioDraftKey(profile), JSON.stringify(external));
  assert.equal(f.store.restoreBackup(backup, { expectedGeneration: generation }), false);
  assert.equal(f.store.getLastCommitFailure(), 'changed'); assert.deepEqual(f.store.getHistory(), history);
  f.store.reload();
  assert.equal(f.store.restoreBackup(backup, { expectedGeneration: generation }), false);
  assert.deepEqual(f.store.getDraft(), external);
});
test('corruption requires the reviewed fingerprint and can be replaced without first deleting saved bytes', () => {
  const f = setup('{corrupt'), fingerprint = f.store.getRecordState().fingerprint, draft = createEmptyStudioDraft(profile);
  assert.equal(f.store.restoreBackup(draft, { expectedGeneration: 0 }), false);
  f.fail(true);
  assert.equal(f.store.restoreBackup(draft, { expectedGeneration: 0, expectedFingerprint: fingerprint }), false);
  assert.equal(f.storage.getItem(studioDraftKey(profile)), '{corrupt');
  f.fail(false);
  assert.equal(f.store.restoreBackup(draft, { expectedGeneration: 0, expectedFingerprint: fingerprint }), true);
  assert.deepEqual(f.store.getDraft(), currentStudioDraft(draft));
});
test('restore rejects profile switches and never accepts unreadable storage as empty', () => {
  const f = setup(), draft = f.store.getDraft(); f.store.setProfileAddress(other);
  assert.equal(f.store.restoreBackup(draft, { expectedGeneration: f.store.getGeneration() }), false);
  assert.equal(f.records.size, 0);
  const unavailable = createStudioDraftStore({ profileAddress: profile, storage: { getItem() { throw Error('blocked'); }, setItem() { assert.fail('must not write'); } } });
  assert.equal(unavailable.restoreBackup(draft, { expectedGeneration: 0 }), false);
});

test('restoration invalidates derived layout only after confirmed save, and blocks pending Text', () => {
  const f = setup(); addTextModule(f.store, profile);
  const backup = parseStudioBackup(serializeStudioBackup(f.store.getDraft()), profile), options = { expectedGeneration: f.store.getGeneration() };
  const keys = [canvasLayoutKey(profile)];
  keys.forEach(key => f.records.set(key, 'derived'));
  f.fail(true); assert.equal(restoreStudioBackup(f.store, backup, options, f.storage).saved, false);
  keys.forEach(key => assert.equal(f.records.get(key), 'derived'));
  f.fail(false);
  const scope = { profile, id: f.store.getDraft().texts[0].id };
  retainTextRecovery(f.store, scope, {}, { unsaved: 'text' }, { message: 'not saved' });
  assert.equal(restoreStudioBackup(f.store, backup, options, f.storage).saved, false);
  clearTextRecovery(f.store, scope);
  assert.deepEqual(restoreStudioBackup(f.store, backup, options, f.storage), { saved: true, warning: null });
  keys.forEach(key => assert.equal(f.records.has(key), false));
  f.storage.removeItem = () => { throw Error('blocked'); };
  const result = restoreStudioBackup(f.store, backup, { expectedGeneration: f.store.getGeneration() }, f.storage);
  assert.equal(result.saved, true); assert.match(result.warning, /draft was restored.*could not be cleared/);
});

test('merge keeps local order, nested filing, selections and shared work when a backup omits them', () => {
  const local = createFolder(createEmptyWorkspace(profile), 'Props');
  const [props] = local.folders;
  props.assetIds = ['one']; props.imageSelections = [{ assetId:'one', url:'https://example.test/a.webp' }];
  local.curatedAssetIds = ['one','local-only']; local.favorites = ['local-only'];
  local.curatedImageSelections = structuredClone(props.imageSelections);
  const incoming = createFolder(structuredClone(local), 'Heads', 2, props.id);
  incoming.curatedAssetIds = ['two','one']; incoming.favorites = ['two'];
  incoming.curatedImageSelections = [{ assetId:'one', url:'https://example.test/incoming.webp' }];
  incoming.folders[0].name = 'Other name'; incoming.folders[0].assetIds.push('two');
  incoming.folders[1].assetIds = ['two'];
  const rows = library => ({library, compositions:null, textRecovery:null});
  const { workspace, stats } = mergeBackup(rows(local), rows(incoming));
  assert.deepEqual(workspace.library.curatedAssetIds, ['one','local-only','two']);
  assert.deepEqual(workspace.library.favorites, ['local-only','two']);
  assert.deepEqual(workspace.library.curatedImageSelections,local.curatedImageSelections);
  assert.deepEqual(workspace.library.folders.map(folder => folder.name), ['Props','Heads']);
  assert.equal(workspace.library.folders[1].parentId,props.id);
  assert.deepEqual(workspace.library.folders[0].assetIds,['one','two']);
  assert.deepEqual(props.assetIds,['one']);
  assert.ok(stats.conflicts.some(item => item.includes('Image selection')));
});


test('a workspace backup carries Writing and refuses articles that belong to another profile', async () => {
  const { addArticle, createEmptyWriting, createWritingArticle } = await import('../../writing/domain/writingCollection.js');
  const writing = addArticle(createEmptyWriting(profile), createWritingArticle('2026-12-01T10:00:00.000Z', 'article:one'));
  const envelope = writingValue => JSON.stringify({ kind: 'inscape.backup', schemaVersion: 1, chainId: 42, profileAddress: profile,
    exportedAt: '2026-12-02T10:00:00.000Z', workspaceRevision: 3, publication: { status: 'local-only' },
    workspace: { library: null, compositions: null, textRecovery: null, writing: writingValue } });
  assert.deepEqual(parseStudioBackup(envelope(writing), profile).workspace.writing, writing);
  assert.throws(() => parseStudioBackup(envelope({ ...writing, profileAddress: other }), profile), /different profile|Invalid Writing/u);
  const older = JSON.parse(envelope(writing));
  older.schemaVersion = 5;
  assert.throws(() => parseStudioBackup(JSON.stringify(older), profile), /schema version: 5/u);
});

test('a backup carries pending text that could not be saved, as it is', async () => {
  const { createCompositionCollection } = await import('./domain/compositionCollection.js');
  const compositions = createCompositionCollection(createEmptyStudioDraft(profile, { generateId: () => 'home' }));
  const id = compositions.compositions[0].id;
  // Saving failed because the text was not acceptable yet: here a title far over the limit.
  const rejected = { documentType: 'inscape.article', version: 1, title: 'x'.repeat(5000), font: 'inscape',
    content: { type: 'doc', content: [] } };
  const textRecovery = [[profile + '/' + id, [{ scope: { profile, id: 'article:one', moduleId: 'text:one', gridId: 'grid:one' },
    expected: { id: 'article:one' }, value: rejected, failure: { message: 'Too large' } }]]];
  const envelope = JSON.stringify({ kind: 'inscape.backup', schemaVersion: 1, chainId: 42, profileAddress: profile,
    exportedAt: '2026-12-02T10:00:00.000Z', workspaceRevision: 3, publication: { status: 'local-only' },
    workspace: { library: null, compositions, textRecovery, writing: null } });
  assert.deepEqual(parseStudioBackup(envelope, profile).workspace.textRecovery[0][1][0].value, rejected);
});
