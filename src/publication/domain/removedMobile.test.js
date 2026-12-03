import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyStudioDraft, validateStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { validateCompositionDocument } from './profileDocumentValidation.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
import { reconcileStudioDraftFromProfileDocument } from './profileDocumentReconciliation.js';
const profileAddress = '0x1111111111111111111111111111111111111111';

test('remaining draft content publishes and restores without Mobile', () => {
  const draft = createEmptyStudioDraft(profileAddress);
  draft.identityPresentation.alias = 'My work';
  const document = buildCompositionDocument({ profileAddress, studioDraft: draft });
  assert.equal(Object.hasOwn(document, 'mobile'), false);
  assert.equal(validateCompositionDocument(document).valid, true);
  const restored = reconcileStudioDraftFromProfileDocument(document);
  assert.equal(Object.hasOwn(restored, 'mobile'), false);
  assert.equal(validateStudioDraft(restored).valid, true);
  assert.equal(restored.identityPresentation.alias, 'My work');
});

test('removed Mobile data is unsupported in drafts and publications', () => {
  const draft = createEmptyStudioDraft(profileAddress);
  const document = buildCompositionDocument({ profileAddress, studioDraft: draft });
  draft.mobile = {};
  const draftResult = validateStudioDraft(draft);
  assert.equal(draftResult.valid, false);
  assert.ok(draftResult.errors.some(error => error.code === 'invalid_draft_structure'));
  assert.throws(() => buildCompositionDocument({ profileAddress, studioDraft: draft }), /mobile/i);
  document.mobile = {};
  const documentResult = validateCompositionDocument(document);
  assert.equal(documentResult.valid, false);
  assert.ok(documentResult.errors.some(error => error.code === 'unexpected_fields'));
});
