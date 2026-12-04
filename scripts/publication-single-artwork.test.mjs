import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyStudioDraft } from '../src/studio/saving/domain/studioDraft.js';
import { buildProfileDocument } from '../src/publication/domain/profileDocumentBuilder.js';
import { createProfileDocumentAssetResolver } from '../src/publication/domain/profileDocumentAsset.js';
import { uploadProfileDocument } from '../src/publication/storage/profileDocumentUploadClient.js';
import { createPinProfileDocumentHandler } from '../netlify/functions/pin-profile-document.mjs';
import { STUDIO_REVIEW_ASSETS } from '../src/studio/editor/editorDevelopmentFixture.js';
import { memoryQuotaStore, uploadTestContext, uploadTestPolicy, uploadTestVerifier,
  UPLOAD_TEST_NOW, UPLOAD_TEST_ORIGIN } from './fixtures/publicationUpload.mjs';

const PROFILE = `0x${'1'.repeat(40)}`;
const CID = 'QmYwAPJzv5CZsnAzt8auVZRnGi2CWF7rP3pVYdWrJwEmQw';

test('local single-artwork Image publishes through challenge, signature and hosted upload without rewriting bytes', async () => {
  const draft = createEmptyStudioDraft(PROFILE, { generateId: () => 'home' });
  const asset = createProfileDocumentAssetResolver(STUDIO_REVIEW_ASSETS,
    { compactContentReference: false })(STUDIO_REVIEW_ASSETS[0].id);
  draft.imageModules = [{ id: 'image:publication', name: 'Artwork', width: 400, height: 400,
    visibility: 'PUBLIC', artwork: { id: 'artwork:publication', asset, crop: null,
      transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } } }];
  const document = buildProfileDocument({ profileAddress: PROFILE, assetRecords: [],
    createdAt: 1, exportedAt: 2, studioDraft: draft });
  const origin = 'http://localhost:5173';
  const context = uploadTestContext(document);
  const store = memoryQuotaStore();
  let uploadedBytes;
  const responses = [];
  const handler = createPinProfileDocumentHandler({ now: () => UPLOAD_TEST_NOW,
    getPolicy: uploadTestPolicy, getQuotaStore: () => store, verifySignature: uploadTestVerifier(PROFILE),
    getJwt: () => 'synthetic-test-credential', fetchImpl: async (_url, init) => {
      uploadedBytes = await init.body.get('file').text();
      return Response.json({ data: { cid: CID } });
    } });
  const result = await uploadProfileDocument(document, { origin,
    endpoint: `${UPLOAD_TEST_ORIGIN}/api/profile-publications`, getContext: () => context,
    now: () => UPLOAD_TEST_NOW, fetchImpl: async (url, init) => {
      const response = await handler(new Request(url, { ...init,
        headers: { ...init.headers, origin } }));
      responses.push({ status: response.status, origin: response.headers.get('access-control-allow-origin') });
      return response;
    } });
  assert.deepEqual(responses, [{ status: 200, origin }, { status: 201, origin }]);
  assert.equal(result.cid, CID);
  assert.equal(uploadedBytes, result.artifact.text);
  const image = JSON.parse(uploadedBytes).compositions[0].layers.find(layer => layer.type === 'image');
  const artwork = document.compositions[0].content.imageModules[0].artwork;
  assert.deepEqual({ id: image.artworkId, crop: image.crop, transform: image.transform, media: image.asset.media, asset: image.asset.id },
    { id: artwork.id, crop: artwork.crop, transform: artwork.transform, media: artwork.asset.media, asset: artwork.asset.stableAssetId });
});
