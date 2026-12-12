import test from 'node:test';
import assert from 'node:assert/strict';
import { layersDraft, layersProfile as profile } from '../../studio/saving/artworkLayers.fixture.js';
import { STUDIO_REVIEW_ASSETS as assets } from '../../studio/editor/editorDevelopmentFixture.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';

const placedAssets = document => document.imageModules.map(module => module.artwork.asset);

test('one NFT placed at two moments with different facts still publishes, described once', () => {
  const draft = layersDraft();
  const older = draft.imageModules[1].artwork.asset;
  older.description = 'An older description';
  older.attributes = [];
  const fromLibrary = buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: assets });
  const [first, second] = placedAssets(fromLibrary);
  assert.equal(first.description, second.description);
  assert.deepEqual(first.attributes, second.attributes);
  assert.notEqual(first.description, 'An older description');
  const withoutLibrary = buildCompositionDocument({ profileAddress: profile, studioDraft: draft });
  const [kept, other] = placedAssets(withoutLibrary);
  assert.deepEqual(kept, other);
  assert.equal(draft.imageModules[1].artwork.asset.description, 'An older description');
});
