import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLibraryImageAsset } from './resolveLibraryImageAsset.js';

const contract = `0x${'1'.repeat(40)}`;
const work = { id: `42:${contract}:0x01`, name: 'Night', contractAddress: contract, tokenId: '0x01', tokenStandard: 'LSP8',
  imageUrl: 'https://assets.test/night.png', originalImageUrl: 'https://assets.test/night.png', imageWidth: 800, imageHeight: 600 };

test('a work is placed without its attributes when the indexer does not answer', async () => {
  // Keeps Node alive: a timeout signal alone does not.
  const alive = setTimeout(() => {}, 5000);
  const silent = { enrich: (_ids, { signal }) => new Promise((_resolve, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); }) };
  const asset = await resolveLibraryImageAsset(work, null, { attributeRepository: silent, attributesWait: 10 });
  clearTimeout(alive);
  assert.equal(asset.name, 'Night');
  assert.deepEqual(asset.attributes, []);
});
