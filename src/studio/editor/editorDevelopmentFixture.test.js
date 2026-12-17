import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEditorPreviewDocument } from '../editorPreviewDocument.js';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import {
  createEditorReviewStorage,
  STUDIO_REVIEW_ACTIVITY,
  STUDIO_REVIEW_ASSETS,
  STUDIO_REVIEW_CATEGORIES,
  STUDIO_REVIEW_PROFILE,
} from './editorDevelopmentFixture.js';

test('development workspace opens independent Image layers from the review collection', () => {
  assert.deepEqual(STUDIO_REVIEW_ASSETS.map(({ name }) => name), [
    'ABYSSAL STUDY', 'SKULL REAPER', 'MOUNTAIN SIGNAL I', 'MOUNTAIN SIGNAL II',
    'DIGITAL MEMBRANE', 'ZEBRA FIELD', 'MOON PURPLE', 'BURNT PIX 1', 'BURNT PIX 2', 'BURNT PIX 3',
  ]);
  assert.equal(STUDIO_REVIEW_ACTIVITY.length, 8);
  assert.deepEqual(STUDIO_REVIEW_CATEGORIES.map(({ id }) => id), ['portfolio', 'field-notes']);
  const store = createStudioDraftStore({ profileAddress: STUDIO_REVIEW_PROFILE, storage: createEditorReviewStorage() });
  const draft = store.getDraft();
  assert.deepEqual(draft.imageModules.map(image => image.name), ['ABYSSAL STUDY', 'MOUNTAIN SIGNAL II']);
  assert.deepEqual(draft.canvas.imageModules.map(image => image.id), draft.imageModules.map(image => image.id));
  const preview = buildEditorPreviewDocument({
    assetRecords: STUDIO_REVIEW_ASSETS,
    profile: { name: 'RADAR VISUALS', avatarUrl: null },
    profileAddress: STUDIO_REVIEW_PROFILE,
    studioDraft: draft,
  });
  assert.equal(preview.grids, undefined);
});
