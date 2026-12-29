import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { livePictureUrl } from '../../publication/domain/livePicture.js';
import { parseProfileDocumentJson } from '../../publication/domain/profileDocumentValidation.js';
import { publishedCompositionCollection } from '../../publication/storage/ownerDraftReconciliation.js';
import { assertValidCompositionCollection } from './domain/compositionCollection.js';
import { readCompositionRecord } from './readCompositionRecord.js';
import { parseStudioBackup, serializeStudioBackup } from './studioBackup.js';
import { mergeBackup } from './workspaceBackupMerge.js';

// Work that older versions saved must keep opening. These are real pages as they
// stand on IPFS, and a backup written by the version of 9 December 2026, with
// options the editor no longer has. Never change a file here to make a test pass.
const folder = new URL('./fixtures/saved/', import.meta.url);
const read = name => readFileSync(new URL(name, folder), 'utf8');
const pages = readdirSync(folder).filter(name => name.startsWith('published-'));
const layerIds = content => [...content.texts, ...content.imageModules, ...content.shapes].map(item => item.id).sort();

for (const name of pages) test(`${name} opens with everything on it, and can be edited again`, () => {
  const text = read(name), file = JSON.parse(text);
  const page = parseProfileDocumentJson(text);
  assert.equal(page.articles?.length ?? 0, file.articles?.length ?? 0);
  const drafts = assertValidCompositionCollection(publishedCompositionCollection(page));
  assert.deepEqual(drafts.compositions.map(item => item.name).sort(), file.compositions.map(item => item.name).sort());
  for (const scape of file.compositions)
    assert.deepEqual(layerIds(drafts.compositions.find(item => item.id === scape.id).content), scape.layers.map(layer => layer.id).sort());
});

const backup = read('backup-2026-12-09.json');
const { profileAddress, workspace: { compositions: oldDraft } } = JSON.parse(backup);

test('an old draft and an old backup open as the same work', () => {
  const { state, record } = readCompositionRecord(JSON.stringify(oldDraft), profileAddress);
  assert.equal(state.status, 'valid');
  for (const { id, content } of oldDraft.compositions)
    assert.deepEqual(layerIds(record.compositions.find(item => item.id === id).content), layerIds(content));
  const words = JSON.stringify(record);
  assert.ok(words.includes('First page') && words.includes('Second page'));

  assert.deepEqual(parseStudioBackup(backup, profileAddress).workspace.compositions, record);
  const older = JSON.stringify({ type: 'inscape-private-space', version: 2, createdAt: '2026-12-09T08:30:00.000Z', draft: oldDraft });
  assert.deepEqual(parseStudioBackup(older, profileAddress).draft, record);
  assert.deepEqual(JSON.parse(serializeStudioBackup(record)).draft, record);
});

test('an old draft on this device takes in a backup of the same work', () => {
  const empty = { library: null, textRecovery: null, writing: null };
  const { stats } = mergeBackup({ ...empty, compositions: oldDraft }, { ...empty, compositions: oldDraft }, 'imported', 'key');
  assert.deepEqual([stats.conflicts, stats.identical.length], [[], oldDraft.compositions.length]);
});

test('a page that names a living picture by its web3 address still opens', () => {
  const file = JSON.parse(read('published-2026-12-24.json'));
  const contract = '0x3983151e0442906000dab83c8b1cf3f2d2535f82', tokenId = '0x' + '0'.repeat(63) + '1';
  const image = file.compositions.flatMap(scape => scape.layers).find(layer => layer.type === 'image' && layer.asset);
  const facts = file.assets.find(asset => asset.id === image.asset.id);
  const id = `42:${contract}:${tokenId}`, url = livePictureUrl({ contractAddress: contract, tokenId });
  file.assets.push({ ...facts, id, contract, tokenId, standard: 'LSP8', attributes: [] });
  const size = { width: image.asset.media.width, height: image.asset.media.height, type: 'image' };
  const opened = media => {
    image.asset = { id, media };
    const used = new Set(file.compositions.flatMap(scape => scape.layers).map(layer => layer.asset?.id));
    const assets = file.assets.filter(asset => used.has(asset.id) || asset.id === file.identityPresentation.avatar.asset?.id
      || file.companions?.some(item => item.asset?.id === asset.id));
    return parseProfileDocumentJson(JSON.stringify({ ...file, assets }));
  };
  assert.deepEqual(opened({ url, ...size }), opened({ address: contract, tokenId, ...size }));
  assert.throws(() => opened({ address: contract, tokenId: '0x' + '0'.repeat(63) + '2', ...size }));
});
