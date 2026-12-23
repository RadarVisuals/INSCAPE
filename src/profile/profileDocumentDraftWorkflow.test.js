import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const runtimeSource = readFileSync(new URL('../studio/editor/EditorRuntime.jsx', import.meta.url), 'utf8');
const reconciliationSource = readFileSync(new URL('../studio/editor/EditorReconciliationBoundary.jsx', import.meta.url), 'utf8');
const controllerSource = readFileSync(new URL('../studio/editor/useSpaceController.js', import.meta.url), 'utf8');
const publicationSource = readFileSync(new URL('../studio/editor/EditorPublicationRack.jsx', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../app/App.jsx', import.meta.url), 'utf8');

test('Studio opens the selected composition in its read-only viewer', () => {
  assert.match(runtimeSource, /<CompositionPreview\b/u);
  assert.doesNotMatch(runtimeSource, /<ProfileDocumentPreview\b|<CompositionEditorPreview\b/u);
});

test('System Workflow persistence uses the profile-isolated draft v4 store', () => {
  assert.match(reconciliationSource, /createStudioDraftStore/u);
  assert.match(controllerSource, /createSpaceSession/u);
  assert.doesNotMatch(controllerSource, /focus-draft|profileDocumentStorage|useProfileDocumentStore/u);
});

test('owner entry opens local drafts without restoring published scapes automatically', () => {
  assert.match(reconciliationSource, /startEmpty: true/u);
  assert.doesNotMatch(reconciliationSource, /reconcileOwnerDraftWithPublishedProfile/u);
  assert.match(reconciliationSource, /ProfileEditingBoundary/u);
  assert.match(reconciliationSource, /getRecordState/u);
  assert.match(reconciliationSource, /<EditorRuntime/u);
  assert.match(reconciliationSource, /needsPublication && publishedResolution\?\.status === 'LOADING'/u);
  assert.doesNotMatch(appSource, /GridWalkerCanvas|KeeperDock|residentHandoff|keeperReactions|selectResidentActorVisible/u);
});

test('publishing starts with a press, the transaction has its own, and CID verification is snapshot-bound', () => {
  assert.match(publicationSource, /if \(step === 1\) return startLabel;/u);
  assert.match(publicationSource, /if \(step === 3\) return 'Confirm in wallet';/u);
  assert.equal(publicationSource.match(/[^.]\bpublish\(\)/gu), null, 'nothing calls the transaction but its button');
  assert.match(publicationSource, /cidRef\.current = uploaded\.cid;[\s\S]*publication\.verifyCid\(snapshot, cidRef\.current/u);
  assert.match(publicationSource, /publication\.publish\(\)/u);
  assert.match(publicationSource, /What becomes public\?/u);
  assert.doesNotMatch(publicationSource, /CID \/ MANUAL FALLBACK|PUBLISH VERSION 9/u);
  assert.doesNotMatch(publicationSource, /OwnerRackBoard|profileRackPresentation|buildProfileDocumentV8/u);
});
