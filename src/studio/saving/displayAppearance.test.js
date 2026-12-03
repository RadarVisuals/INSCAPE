import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDraftStore } from './studioDraftStore.js';
import { assertValidStudioDraft, validateStudioDraft, studioPlacementSnapStep } from './domain/studioDraft.js';
import { displayGuideMode } from './domain/displayAppearance.js';
import { buildProfileDocumentV9 } from '../../publication/domain/profileDocumentV9Builder.js';
import { validateProfileDocumentV9, parseProfileDocumentV9Json } from '../../publication/domain/profileDocumentV9Validation.js';
import { canonicalSerializeProfileDocumentV9 } from '../../publication/domain/profileDocumentV9Serialization.js';
import { createEditorReviewStorage, OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE as profile, OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as assets } from '../editor/editorDevelopmentFixture.js';

const fixture = () => {
  const storage = createEditorReviewStorage();
  return { storage, store: createStudioDraftStore({ profileAddress: profile, storage }) };
};
const publish = draft => buildProfileDocumentV9({ profileAddress: profile, studioDraft: draft, assetRecords: assets });

test('old draft and public appearance read without rewriting; malformed new fields are rejected', () => {
  const { store } = fixture(), draft = store.getDraft();
  const bytes = JSON.stringify(draft);
  assert.equal(JSON.stringify(assertValidStudioDraft(draft)), bytes);
  assert.equal(studioPlacementSnapStep(draft.appearance), 1);
  assert.equal(displayGuideMode({ ...draft.appearance, guideMode: 'NONE' }), 'NONE');
  const doc = publish(draft), publicBytes = canonicalSerializeProfileDocumentV9(doc);
  assert.equal(canonicalSerializeProfileDocumentV9(parseProfileDocumentV9Json(publicBytes)), publicBytes);
  for (const invalid of [{ backgroundColor: 'red' }, { backgroundColor: ['#123456'] }, { backgroundColor: '#123' }, { guideVisible: 1 }, { snapToGrid: null }, { unknown: true }]) {
    assert.equal(validateStudioDraft({ ...draft, appearance: { ...draft.appearance, ...invalid } }).valid, false);
    assert.equal(validateProfileDocumentV9({ ...doc, appearance: { ...doc.appearance, ...invalid } }).valid, false);
  }
});
