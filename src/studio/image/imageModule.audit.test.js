import test from 'node:test';
import assert from 'node:assert/strict';
import { validImageModules } from './imageModule.js';
import { createEmptyStudioDraft, validateStudioDraft } from '../saving/domain/studioDraft.js';
import { createProfileDocumentV9AssetResolver } from '../../publication/domain/profileDocumentV9Asset.js';
import { buildProfileDocumentV9, countProfileDocumentV9Assets } from '../../publication/domain/profileDocumentV9Builder.js';
import { reconcileStudioDraftFromProfileDocumentV9 } from '../../publication/domain/profileDocumentV9Reconciliation.js';
import { OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as assets } from '../editor/editorDevelopmentFixture.js';
const profileAddress = `0x${'1'.repeat(40)}`;
const asset = createProfileDocumentV9AssetResolver(assets, { compactContentReference: false })(assets[0].id);
const record = index => ({ id: `image:audit-${index}`, name: 'Audit image', width: 4096, height: 32, visibility: 'PUBLIC',
  artwork: { id: `artwork:${index}`, asset: structuredClone(asset), crop: { x: .5, y: .5, zoom: 1 }, transform: { quarterTurns: index % 4, mirrorX: false, mirrorY: false } } });
const build = draft => buildProfileDocumentV9({ profileAddress, studioDraft: draft, assetRecords: [] });

test('audit: 16 independent Images survive publication and restoration without truncation', () => {
  const draft = { ...createEmptyStudioDraft(profileAddress), imageModules: Array.from({ length: 16 }, (_, i) => record(i)) };
  assert.equal(validateStudioDraft(draft).valid, true);
  const doc = build(draft);
  assert.equal(countProfileDocumentV9Assets(doc), 16);
  assert.deepEqual(reconcileStudioDraftFromProfileDocumentV9(doc, draft).imageModules, draft.imageModules);
  assert.equal(validImageModules([...draft.imageModules, record(16)]), false);
});
test('audit: over-capacity restore rejects rather than removing local Images', () => {
  const draft = { ...createEmptyStudioDraft(profileAddress), imageModules: Array.from({ length: 16 }, (_, i) => ({ ...record(i), artwork: null, visibility: 'PRIVATE' })) };
  const doc = build({ ...createEmptyStudioDraft(profileAddress), imageModules: [record(16)] });
  const before = structuredClone(draft);
  assert.throws(() => reconcileStudioDraftFromProfileDocumentV9(doc, draft));
  assert.deepEqual(draft, before);
});
test('audit: Image metadata participates in the existing draft byte limit', () => {
  const draft = { ...createEmptyStudioDraft(profileAddress), imageModules: Array.from({ length: 16 }, (_, i) => record(i)) };
  for (const image of draft.imageModules) image.artwork.asset.attributes = Array.from({ length: 128 }, (_, i) => ({ key: `attribute-${i}`, value: 'x'.repeat(400), type: null }));
  const result = validateStudioDraft(draft);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === 'draft_too_large'));
});
