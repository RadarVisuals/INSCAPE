import test from 'node:test';
import assert from 'node:assert/strict';
import { profilePortraitSource } from './profilePortraitSource.js';

const big = { kind: 'URL', url: 'https://api.universalprofile.cloud/ipfs/QmPortrait', width: 2000, height: 1000 };

test('a large profile image comes resized near the card size, with the original as fallback', () => {
  const resized = profilePortraitSource([big], null, 200);
  assert.equal(resized, 'https://api.universalprofile.cloud/image/QmPortrait?width=512', 'the wide image needs twice the width for a square crop');
  assert.equal(profilePortraitSource([big], null, 200, [resized]), big.url);
  assert.equal(profilePortraitSource([big], null, 200, [resized, big.url]), null);
});

test('an image off IPFS is shown as it is', () => {
  const own = { kind: 'URL', url: 'https://example.com/me.png', width: 400, height: 400 };
  assert.equal(profilePortraitSource([own], null, 300), own.url);
  assert.equal(profilePortraitSource([], 'https://example.com/avatar.png', 300), 'https://example.com/avatar.png');
});
