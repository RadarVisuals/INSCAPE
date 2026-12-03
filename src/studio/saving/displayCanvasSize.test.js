import assert from 'node:assert/strict';
import test from 'node:test';
import { displayFormat, displayPreset, isDisplayFormat } from './domain/displayModules.js';
import { createStudioDraftStore } from './studioDraftStore.js';
import { createEmptyStudioDraft, assertValidStudioDraft, validateStudioDraft } from './domain/studioDraft.js';
import { buildCompositionDocument, profileDocumentFromComposition } from '../../publication/domain/profileDocumentBuilder.js';
import { validateCompositionDocument, parseProfileDocumentJson } from '../../publication/domain/profileDocumentValidation.js';
import { canonicalSerializeProfileDocument } from '../../publication/domain/profileDocumentSerialization.js';
import { createEditorReviewStorage, OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE as profile, OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as assets } from '../editor/editorDevelopmentFixture.js';

function fixture() {
  const storage = createEditorReviewStorage();
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  return { store, storage };
}
const publish = draft => buildCompositionDocument({ profileAddress: profile, studioDraft: draft, assetRecords: assets });

test('custom dimensions use existing geometry and canonical ratios; old formats retain exact bytes', () => {
  for (const size of [{ width: 24, height: 24 }, { width: 73, height: 19 }, { width: 512, height: 1 }, { width: 1, height: 512 }]) {
    const format = displayFormat(size);
    assert.ok(isDisplayFormat(format.artboard, format.geometry));
    assert.equal(displayPreset(format.geometry), 'CUSTOM');
    assertValidStudioDraft({ ...createEmptyStudioDraft(profile), ...format });
  }
  for (const [preset, size] of [['LANDSCAPE', { width: 32, height: 18 }], ['PORTRAIT', { width: 18, height: 32 }]]) {
    assert.deepEqual(displayFormat(preset), displayFormat(size));
    const old = { ...createEmptyStudioDraft(profile), ...displayFormat(preset) };
    const bytes = JSON.stringify(old);
    assert.equal(JSON.stringify(assertValidStudioDraft(old)), bytes);
    const publicBytes = canonicalSerializeProfileDocument(profileDocumentFromComposition(publish(old)));
    assert.equal(canonicalSerializeProfileDocument(parseProfileDocumentJson(publicBytes)), publicBytes);
  }
  for (const bad of [0, -1, 1.5, 513, Infinity, NaN, '32', null]) {
    assert.throws(() => displayFormat({ width: bad, height: 18 }));
    assert.throws(() => displayFormat({ width: 32, height: bad }));
    const invalid = { ...createEmptyStudioDraft(profile), geometry: { columns: bad, rows: 18 } };
    assert.equal(validateStudioDraft(invalid).valid, false);
  }
  assert.equal(isDisplayFormat({ aspectWidth: 16, aspectHeight: 9 }, { columns: 24, rows: 24 }), false);
  const invalidPublic = publish(createEmptyStudioDraft(profile));
  invalidPublic.geometry = { columns: 24, rows: 24 };
  assert.equal(validateCompositionDocument(invalidPublic).valid, false);
});
