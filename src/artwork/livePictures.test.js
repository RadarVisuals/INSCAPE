import assert from 'node:assert/strict';
import test from 'node:test';
import { keccak256 } from 'viem';
import { createLivePictures } from './livePictures.js';
import { livePictureUrl } from '../publication/domain/livePicture.js';

const contractAddress = '0x3983151e0442906000dab83c8b1cf3f2d2535f82';
const tokenId = `0x${'0'.repeat(63)}1`;
const url = livePictureUrl({ contractAddress, tokenId });
const picture = colour => `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect fill="${colour}" width="1" height="1"/></svg>`).toString('base64')}`;
const verified = src => ({ url: src, width: 768, height: 768, verification: { method: 'keccak256(bytes)',
  data: keccak256(Buffer.from(src.split(',')[1], 'base64')) } });
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

// A blockchain that answers with `chain.src`, or not at all when it is null.
function setup({ seen = null } = {}) {
  const chain = { src: picture('black'), iterations: 0 }, clock = { time: 0 }, waiting = [];
  const stored = new Map(seen ? [[url, seen]] : []);
  const page = new EventTarget();
  page.visibilityState = 'visible';
  const pictures = createLivePictures({
    resolver: { resolve: async (contract, [token]) => {
      assert.equal(contract, contractAddress);
      if (!chain.src) throw new Error('No answer');
      return new Map([[token.tokenId, { images: [verified(chain.src)],
        attributes: [{ key: 'Iterations', value: chain.iterations, attributeType: 'number' }] }]]);
    } },
    cache: { read: async key => stored.get(key) || null, write: async (key, value) => { stored.set(key, value); } },
    now: () => clock.time, later: run => { waiting.push(run); }, page,
  });
  return { chain, clock, page, pictures, stored, waiting };
}

test('a refined work shows its new picture when the visitor comes back to the page', async () => {
  const { chain, clock, page, pictures } = setup();
  pictures.subscribe(url, () => {});
  await settle();
  assert.equal(pictures.snapshot(url).src, picture('black'));
  chain.src = picture('red');
  chain.iterations = 5000;
  clock.time = 61_000;
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(pictures.snapshot(url).src, picture('red'));
  assert.equal(pictures.snapshot(url).attributes[0].value, 5000);
});

test('without an answer the last version seen stays, and it reads again by itself', async () => {
  const { chain, pictures, waiting } = setup({ seen: { src: picture('blue'), attributes: [] } });
  chain.src = null;
  pictures.subscribe(url, () => {});
  await settle();
  assert.deepEqual([pictures.snapshot(url).src, pictures.snapshot(url).failed], [picture('blue'), false]);
  chain.src = picture('red');
  waiting.shift()();
  await settle();
  assert.equal(pictures.snapshot(url).src, picture('red'));
});

test('a picture nobody could read says so, until a retry works', async () => {
  const { chain, pictures } = setup();
  chain.src = null;
  pictures.subscribe(url, () => {});
  await settle();
  assert.deepEqual([pictures.snapshot(url).src, pictures.snapshot(url).failed], [null, true]);
  chain.src = picture('red');
  await pictures.retry(url);
  assert.deepEqual([pictures.snapshot(url).src, pictures.snapshot(url).failed], [picture('red'), false]);
});

test('the copy stored in a page shows while the blockchain does not answer, and a newer one replaces it', async () => {
  const { chain, pictures } = setup();
  chain.src = null;
  pictures.offer(url, picture('grey'));
  pictures.subscribe(url, () => {});
  await settle();
  assert.deepEqual([pictures.snapshot(url).src, pictures.snapshot(url).failed], [picture('grey'), false]);
  chain.src = picture('red');
  await pictures.retry(url);
  assert.equal(pictures.snapshot(url).src, picture('red'));
});

test('the last version seen is preferred over the copy stored in a page', async () => {
  const { chain, pictures } = setup({ seen: { src: picture('blue'), attributes: [] } });
  chain.src = null;
  pictures.offer(url, picture('grey'));
  pictures.subscribe(url, () => {});
  await settle();
  assert.equal(pictures.snapshot(url).src, picture('blue'));
});
