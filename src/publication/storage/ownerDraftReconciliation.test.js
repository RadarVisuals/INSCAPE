import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptySystemWorkflowDraft } from '../../studio/saving/domain/systemWorkflowDraft.js';
import { buildProfileDocumentV9Asset } from '../domain/profileDocumentV9Asset.js';
import { buildProfileDocumentV9 } from '../domain/profileDocumentV9Builder.js';
import { createOwnerDraftFromPublishedProfile } from './ownerDraftReconciliation.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const ASSET = '42:0x2222222222222222222222222222222222222222:0x01';

function publication(revision = 1, title = 'PUBLISHED HOME') {
  const draft = createEmptySystemWorkflowDraft(PROFILE, { generateId: () => 'published-home' });
  const source = {
      id: ASSET, chainId: 42, contractAddress: '0x2222222222222222222222222222222222222222',
      tokenId: '0x01', standard: 'LSP8', name: 'Published asset', description: '', collectionName: null,
      originalImageUrl: 'https://example.com/art.png', imageUrl: null, thumbnailUrl: null,
      imageWidth: 100, imageHeight: 100, creators: [], attributes: [],
    };
  draft.imageModules = [{ id: 'image:work', name: title, visibility: 'PUBLIC', width: 100, height: 100,
    artwork: { id: 'artwork:work', crop: null, transform: { mirrorX: false, mirrorY: false, quarterTurns: 0 },
      asset: buildProfileDocumentV9Asset(source, ASSET) } }];
  return buildProfileDocumentV9({
    createdAt: 1, exportedAt: revision + 1, profileAddress: PROFILE, profileIdentity: {}, revision,
    systemWorkflowDraft: draft,
  });
}

test('a published v9 document reconstructs a valid editable owner draft', () => {
  const draft = createOwnerDraftFromPublishedProfile(publication());
  assert.equal(draft.profileAddress, PROFILE);
  assert.equal(draft.imageModules[0].name, 'PUBLISHED HOME');
  assert.equal(draft.imageModules[0].artwork.asset.stableAssetId, ASSET);
  assert.equal(draft.imageModules[0].width, 100);
});

test('restoring a published scape retains alternate media and dimensions', () => {
  const document = publication();
  document.imageModules[0].artwork.asset.media = { type: 'image', url: 'https://example.com/alternate.png', width: 900, height: 600 };
  assert.deepEqual(createOwnerDraftFromPublishedProfile(document).imageModules[0].artwork.asset.media,
    { type: 'image', url: 'https://example.com/alternate.png', width: 900, height: 600 });
});
