import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_REVIEW_ASSETS as assets } from '../../studio/editor/editorDevelopmentFixture.js';
import { layersDraft, layersProfile as profile } from '../../studio/saving/artworkLayers.fixture.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
import { livePictureUrl } from './livePicture.js';
import { restoreSharedProfile } from './profileDocumentReconciliation.js';
import { publishedAvatarRecord } from './publishedAvatarRecord.js';

test('the picture that is online publishes again as it is, without the Library', () => {
  const draft = layersDraft();
  const picture = { ...assets[0], creators: [{ address: profile, name: 'Maker' }], attributes: [{ key: 'Mood', value: 'Quiet', type: 'string' }],
    fieldProvenance: { creators: { scope: 'contract', source: 'LSP4Creators[]' } } };
  const url = 'https://example.com/picture.png';
  draft.identityPresentation.avatar = { mode: 'inscape', stableAssetId: picture.id, shape: 'square', selectedMedia: { url, width: 20, height: 10 } };
  const build = assetRecords => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords });
  const online = build([picture]);
  assert.equal(online.identityPresentation.avatar.asset.creators.length, 1);
  const record = publishedAvatarRecord(draft.identityPresentation, online);
  assert.deepEqual(build([record]).identityPresentation, online.identityPresentation);

  draft.identityPresentation.avatar.selectedMedia.url = 'https://example.com/other.png';
  assert.equal(publishedAvatarRecord(draft.identityPresentation, online), null, 'another picture of the same NFT comes from the Library');
  assert.equal(publishedAvatarRecord(draft.identityPresentation, null), null);
});

test('a Burnt Pix that is online publishes again without the Library, from a new and from an older draft', () => {
  const contractAddress = '0x3983151e0442906000dab83c8b1cf3f2d2535f82', tokenId = `0x${'0'.repeat(63)}1`;
  const copy = 'https://example.com/copy.svg', address = livePictureUrl({ contractAddress, tokenId });
  const picture = { ...assets[0], id: `42:${contractAddress}:${tokenId}`, contractAddress, tokenId, standard: 'LSP8',
    originalImageUrl: copy, imageUrl: copy, imageWidth: 768, imageHeight: 768 };
  const draft = layersDraft();
  const wear = url => {
    draft.identityPresentation.avatar = { mode: 'inscape', stableAssetId: picture.id, shape: 'square', selectedMedia: { url, width: 768, height: 768 } };
    return draft.identityPresentation;
  };
  const build = assetRecords => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords });
  wear(address);
  const online = build([picture]);
  assert.equal(online.identityPresentation.avatar.asset.media.url, address);
  const before = structuredClone(online);
  before.identityPresentation.avatar.asset.media.url = copy;
  for (const url of [address, copy]) for (const previous of [online, before]) {
    const record = publishedAvatarRecord(wear(url), previous);
    assert.deepEqual(build([record]).identityPresentation, online.identityPresentation);
  }
  assert.deepEqual(restoreSharedProfile(online).identityPresentation.avatar.selectedMedia, { url: address, width: 768, height: 768 },
    'a device without drafts gets the address, not a copy');
});
