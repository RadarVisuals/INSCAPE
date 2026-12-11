import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarSource } from './avatarSource.js';

const ipfs = (cid, width, height = width) => ({ kind: 'URL', url: 'https://api.universalprofile.cloud/ipfs/' + cid, width, height });
const uploads = [ipfs('Small', 64), ipfs('Original', 2000), ipfs('Medium', 320)];

test('a profile picture comes from the largest upload, resized to the pixels it covers', () => {
  assert.equal(avatarSource(uploads, null, 46), 'https://api.universalprofile.cloud/image/Original?width=64', 'a header avatar');
  assert.equal(avatarSource(uploads, null, 600), 'https://api.universalprofile.cloud/image/Original?width=1024', 'a large card');
  assert.equal(avatarSource([ipfs('Wide', 2000, 1000)], null, 200), 'https://api.universalprofile.cloud/image/Wide?width=512', 'a wide image fills a square crop');
});

test('a failed copy falls back to the closest upload, and a lone URL is resized too', () => {
  const failed = ['https://api.universalprofile.cloud/image/Original?width=512'];
  assert.equal(avatarSource(uploads, null, 300, failed), uploads[2].url);
  assert.equal(avatarSource([], 'https://api.universalprofile.cloud/ipfs/Only', 40), 'https://api.universalprofile.cloud/image/Only?width=64');
  assert.equal(avatarSource([], 'https://example.com/me.png', 40), 'https://example.com/me.png', 'other hosts are shown as they are');
  assert.equal(avatarSource([], null, 40), null);
});
