import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDraftStore } from './studioDraftStore.js';
import { assertValidStudioDraft, validateStudioDraft, studioPlacementSnapStep } from './domain/studioDraft.js';
import { displayGuideMode } from './domain/displayAppearance.js';
import { buildCompositionDocument, profileDocumentFromComposition } from '../../publication/domain/profileDocumentBuilder.js';
import { validateCompositionDocument, parseProfileDocumentJson } from '../../publication/domain/profileDocumentValidation.js';
import { canonicalSerializeProfileDocument } from '../../publication/domain/profileDocumentSerialization.js';
import { createEditorReviewStorage, OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE as profile, OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as assets } from '../editor/editorDevelopmentFixture.js';

const fixture = () => {
  const storage = createEditorReviewStorage();
  return { storage, store: createStudioDraftStore({ profileAddress: profile, storage }) };
};
const publish = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: assets });

test('old draft and public appearance read without rewriting; malformed new fields are rejected', () => {
  const { store } = fixture(), draft = store.getDraft();
  const bytes = JSON.stringify(draft);
  assert.equal(JSON.stringify(assertValidStudioDraft(draft)), bytes);
  assert.equal(studioPlacementSnapStep(draft.appearance), 1);
  assert.equal(displayGuideMode({ ...draft.appearance, guideMode: 'NONE' }), 'NONE');
  const doc = publish(draft), publicBytes = canonicalSerializeProfileDocument(profileDocumentFromComposition(doc));
  assert.equal(canonicalSerializeProfileDocument(parseProfileDocumentJson(publicBytes)), publicBytes);
  for (const invalid of [{ backgroundColor: 'red' }, { backgroundColor: ['#123456'] }, { backgroundColor: '#123' }, { guideVisible: 1 }, { snapToGrid: null }, { unknown: true }]) {
    assert.equal(validateStudioDraft({ ...draft, appearance: { ...draft.appearance, ...invalid } }).valid, false);
    assert.equal(validateCompositionDocument({ ...doc, appearance: { ...doc.appearance, ...invalid } }).valid, false);
  }
});
