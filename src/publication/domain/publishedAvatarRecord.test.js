import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_REVIEW_ASSETS as assets } from '../../studio/editor/editorDevelopmentFixture.js';
import { layersDraft, layersProfile as profile } from '../../studio/saving/artworkLayers.fixture.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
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
