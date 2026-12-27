import assert from 'node:assert/strict';
import test from 'node:test';
import { livePictureUrl } from '../publication/domain/livePicture.js';
import { resolveLibraryImageAsset } from './resolveLibraryImageAsset.js';

const BURNT_PIX = '0x3983151e0442906000dab83c8b1cf3f2d2535f82', OTHER = `0x${'2'.repeat(40)}`;
const tokenId = `0x${'0'.repeat(63)}1`;
// What the Library holds when the indexer answered first: a copy on IPFS.
const copy = 'https://api.universalprofile.cloud/ipfs/bafkreigqxqdi3c46m6c5mitpxxehjkkneqi5s2vbernusnqxcsl7ayvut4';
const work = contractAddress => ({ id: `42:${contractAddress}:${tokenId}`, contractAddress, tokenId, standard: 'LSP8',
  name: 'Work', imageUrl: copy, originalImageUrl: copy, imageWidth: 768, imageHeight: 768 });
const chain = (...urls) => ({ resolve: async () => new Map([[tokenId, { images: urls.map(url => ({ url })) }]]) });
const place = async (contractAddress, metadataResolver) =>
  (await resolveLibraryImageAsset(work(contractAddress), null, { metadataResolver })).media.url;

test('a Burnt Pix is placed by its address on the blockchain, also when the Library holds a copy', async () => {
  assert.equal(await place(BURNT_PIX, null), livePictureUrl({ contractAddress: BURNT_PIX, tokenId }));
});

test('the metadata of any other work tells whether its picture is stored on the blockchain', async () => {
  const live = livePictureUrl({ contractAddress: OTHER, tokenId });
  assert.equal(await place(OTHER, chain('data:image/svg+xml;base64,AAAA')), live);
  assert.equal(await place(OTHER, chain('ipfs://copy')), copy);
  assert.equal(await place(OTHER, chain('data:image/svg+xml;base64,AAAA', 'data:image/svg+xml;base64,BBBB')), copy,
    'the address cannot say which of several pictures was chosen');
  assert.equal(await place(OTHER, { resolve: async () => { throw new Error('No answer'); } }), copy);
});

test('a source that stays silent does not hold up placing a work', { timeout: 5_000 }, async () => {
  const silent = () => new Promise(() => {});
  const started = Date.now();
  const placed = await resolveLibraryImageAsset(work(OTHER), null, { metadataResolver: { resolve: silent }, attributeRepository: { enrich: silent } });
  assert.equal(placed.media.url, copy);
  assert.deepEqual(placed.attributes, []);
  assert.ok(Date.now() - started < 3_000);
});
