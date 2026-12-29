import test from 'node:test';
import assert from 'node:assert/strict';
import { createTiles, fittingPictureUrl } from './fittingPicture.js';

const CID = 'QmSFeBTAsV2gDEtpec4FBdNR81dsqjzCRCk2UnpVpfYKZi';
const original = `https://api.universalprofile.cloud/ipfs/${CID}/work.webp`;
const widthOf = url => Number(new URL(url).searchParams.get('width'));

test('a tile asks for at least as many pixels as it shows', () => {
  for (const pixels of [1, 480, 481, 1170, 1290, 1600]) {
    const url = fittingPictureUrl(original, pixels, 4000);
    assert.ok(url.startsWith(`https://api.universalprofile.cloud/image/${CID}/work.webp?`));
    assert.ok(widthOf(url) >= pixels, `${widthOf(url)} for ${pixels}`);
  }
});

test('a large tile, or a picture that is hardly larger, shows the original', () => {
  assert.equal(fittingPictureUrl(original, 1601, 4000), original);
  assert.equal(fittingPictureUrl(original, 1170, 1400), original);
  assert.notEqual(fittingPictureUrl(original, 1170, 2000), original);
  // A size the document does not know: the service never enlarges.
  assert.notEqual(fittingPictureUrl(original, 1170, null), original);
});

test('what the image service does not hold, or must stay as it is, shows the original', () => {
  for (const source of [original.replace('.webp', '.gif'), original.replace('.webp', '.svg'),
    'https://artist.example/work.png', 'data:image/png;base64,AAAA', 'blob:https://inscape.id/1', null]) {
    assert.equal(fittingPictureUrl(source, 300, 4000), source);
  }
});

test('two tiles with one picture ask for the size of the largest', () => {
  const tiles = createTiles();
  let told = 0;
  tiles.subscribe(() => { told += 1; });
  tiles.need(original, 1300);
  tiles.need(original, 400);
  assert.equal(tiles.pixels(original), 1300);
  assert.equal(told, 1);
});
