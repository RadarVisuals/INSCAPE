import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfileDocumentAsset, validateProfileDocumentAsset } from './profileDocumentAsset.js';

const contractAddress = `0x${'2'.repeat(40)}`, tokenId = `0x${'1'.padStart(64, '0')}`;
const id = `42:${contractAddress}:${tokenId}`;
const maker = { address: `0x${'a'.repeat(40)}`, name: 'Maker' }, other = { address: `0x${'b'.repeat(40)}`, name: 'Other' };
const work = { id, chainId: 42, contractAddress, tokenId, standard: 'LSP8', name: 'Sold work', description: '',
  imageUrl: 'https://art.test/1.webp', creators: [], collectionCreators: [maker], fieldProvenance: { creators: null } };

test('a sold work whose maker is only named on its collection is published with that maker', () => {
  const asset = buildProfileDocumentAsset(work, id);
  assert.deepEqual(asset.creators, [{ ...maker, source: 'LUKSO INDEXER / LSP4 CREATORS', scope: 'contract' }]);
  assert.equal(validateProfileDocumentAsset(asset), true);
});

test('a work with creators of its own keeps those', () => {
  const creators = { scope: 'tokenId', source: 'LUKSO INDEXER / LSP4 CREATORS' };
  const asset = buildProfileDocumentAsset({ ...work, creators: [other], fieldProvenance: { creators } }, id);
  assert.deepEqual(asset.creators, [{ ...other, ...creators }]);
});
