import assert from 'node:assert/strict';
import test from 'node:test';
import { groupOwnedCollections, ownedCollectionTokens } from './ownedCollectionGroups.js';

const PLATTIES = '0x' + '1'.repeat(40);
const SINGLE = '0x' + '2'.repeat(40);
const LSP7 = '0x' + '3'.repeat(40);
const token = (contract, id, extra = {}) => ({
  stableAssetId: `42:${contract}:0x${String(id).padStart(64, '0')}`,
  owned: true, collection: 'Platties', previewCandidates: [`https://img.example/${contract}/${id}.png`], ...extra,
});

test('owned tokens of one collection become one folder tile in the place of the first', () => {
  const lsp7 = { stableAssetId: `42:${LSP7}:contract`, owned: true, previewCandidates: [] };
  const assets = [lsp7, token(PLATTIES, 1), token(SINGLE, 1), token(PLATTIES, 2), token(PLATTIES, 3)];
  const grouped = groupOwnedCollections(assets);
  assert.deepEqual(grouped.map(asset => asset.stableAssetId), [
    lsp7.stableAssetId, `group:${PLATTIES}`, assets[2].stableAssetId,
  ]);
  const folder = grouped[1];
  assert.equal(folder.groupCount, 3);
  assert.equal(folder.title, 'Platties');
  assert.equal(folder.isCollection, true);
  assert.deepEqual(folder.assetRecord, { ownedCollection: true, contractAddress: PLATTIES, name: 'Platties', isCollection: true });
  assert.equal(folder.previewCandidates.length, 3, 'the cover falls back to the next token when one image is gone');
});

test('opening the folder shows every owned token of that collection, nothing else', () => {
  const assets = [token(PLATTIES, 1), token(SINGLE, 1), token(PLATTIES, 2), token(PLATTIES, 3, { owned: false })];
  assert.deepEqual(ownedCollectionTokens(assets, PLATTIES), [assets[0], assets[2]]);
});
