import { mergeBackup } from '../../studio/saving/workspaceBackupMerge.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioComposition, currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import { validCompositionArtwork as validComposition } from '../../studio/composition/compositionEditorDocument.js';
import { validCompositionLinks } from './compositionLinks.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createCompositionCollection, appendComposition, projectCompositionDraft } from '../../studio/saving/domain/compositionCollection.js';
import { createArticle } from '../../studio/text/domain/article.js';
import { compositionPublicationCandidates, buildCompositionPublication } from './compositionPublication.js';
import { assertValidProfileDocument } from './profileDocumentValidation.js';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { serializeStudioBackup, parseStudioBackup } from '../../studio/saving/studioBackup.js';
const profile = '0x' + '1'.repeat(40);
const source = (moduleId = 'text:story', compositionId = 'composition:second') => ({ profileAddress: profile, compositionId, moduleId });
const link = () => ({ id: 'link:story', kind: 'source', source: source(), destination: null });
const withLink = () => {
  const draft = createEmptyStudioDraft(profile, { generateId: () => 'first' });
  draft.texts = [{ id: 'text:story', article: createArticle('Story'), visibility: 'PUBLIC' }];
  const record = appendComposition(createCompositionCollection(draft), 'composition:second', 'Second canvas', currentStudioDraft(draft));
  const composition = createStudioComposition('bento');
  composition.links = [link()];
  composition.cells[0].content = link().id;
  const { version, ...content } = composition;
  const first = record.compositions[0].content;
  content.texts = first.texts;
  content.canvas.texts = first.canvas.texts;
  content.artworkLayers.push(...first.artworkLayers);
  Object.assign(first, content);
  record.activeId = record.compositions[0].id;
  return record;
};
const publish = (record, selectedIds, previousDocument = null, includeShared = true) => buildCompositionPublication({
  candidates: compositionPublicationCandidates({ record, assetRecords: [], profile: {} }), selectedIds, previousDocument, includeShared });

test('links validate exact bounded references and preserve unresolved local sources for repair', () => {
  const value = withLink().compositions[0].content;
  assert.equal(validComposition(value), true);
  for (const mutate of [item => item.source.profileAddress = 'javascript:bad', item => item.source.extra = true,
    item => item.id = '__proto__', item => item.destination = { ...source(), destinationId: 'no' }]) {
    const invalid = structuredClone(value); mutate(invalid.links[0]); assert.equal(validComposition(invalid), false);
  }
  const missing = structuredClone(value); missing.links[0].source.compositionId = 'composition:missing'; assert.equal(validComposition(missing), true);
  assert.equal(validCompositionLinks([link(), link()]), false);
});
test('assembled publication blocks missing/private sources without automatically publishing a canvas', () => {
  const record = withLink(), before = structuredClone(record);
  assert.throws(() => publish(record, ['composition:main']), /Linked content/);
  assert.deepEqual(record, before);
  const publicDocument = publish(record, ['composition:main', 'composition:second']);
  assert.deepEqual(publicDocument.compositions[0].content.links, record.compositions[0].content.links);
  record.compositions[1].content.texts[0].visibility = 'PRIVATE';
  assert.throws(() => publish(record, ['composition:second'], publicDocument, false), /Linked content/);
  // Retained public content remains the authority when its local revision is excluded.
  assert.deepEqual(publish(record, [], publicDocument).compositions, publicDocument.compositions);
  const corrupt = structuredClone(publicDocument); corrupt.compositions[0].content.links[0].source.profileAddress = '0x' + '2'.repeat(40);
  assert.throws(() => assertValidProfileDocument(corrupt), /Linked content/);
});
test('publication rejects links to a retired Display controller', () => {
  const record = withLink(), composition = record.compositions[0].content;
  composition.links[0] = { id: 'link:story', kind: 'scene', controller: source('display:primary'), sources: { 'grid:first': source() }, destination: null };
  assert.throws(() => publish(record, ['composition:main', 'composition:second']), /Invalid Studio cells or artwork/);
});
test('link edits use canonical save, undo, redo, quota failure, reload and private recovery', () => {
  const values = new Map(); let fail = false;
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('full'); values.set(key, value); }, removeItem: key => values.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(root.restoreBackup(withLink(), { expectedGeneration: root.getGeneration() }), true);
  const store = root.getCompositionScope(), original = store.getSnapshot();
  const edited = { ...original, links: [{ ...link(), source: source('text:missing') }] };
  const saveComposition = (scope, before, next) => {
    if (!scope.isCurrent() || !scope.commitCompletedOperation(next, { expectedGeneration: scope.getGeneration() }))
      throw Error('The composition changed or could not be saved.');
  };
  fail = true; assert.throws(() => saveComposition(store, original, edited), /could not be saved/);
  assert.deepEqual(store.getSnapshot(), original);
  fail = false; saveComposition(store, original, edited);
  assert.equal(store.undo(), true); assert.deepEqual(store.getSnapshot(), original);
  assert.equal(store.redo(), true); assert.deepEqual(store.getSnapshot(), edited);
  assert.deepEqual(createStudioDraftStore({ profileAddress: profile, storage }).getSnapshot(), edited);
  const backup = parseStudioBackup(serializeStudioBackup(root.getBackupSnapshot()), profile);
  assert.deepEqual(projectCompositionDraft(backup.draft), edited);
  const restored = createStudioDraftStore({ profileAddress: profile, storage: { getItem: () => null, setItem: () => {} } });
  assert.equal(restored.restoreBackup(backup.draft, { expectedGeneration: restored.getGeneration() }), true);
  assert.deepEqual(restored.getSnapshot(), edited);
  store.release(); assert.throws(() => saveComposition(store, edited, original), /changed/);
});

test('Merge copies conflicting Studio sources and rewrites their imported cell links only', () => {
  const incoming = withLink();
  const local = structuredClone(incoming);
  local.compositions[1].name = 'Local source';
  local.shared.reception = { broken: true };
  const original = structuredClone(local);
  const { workspace } = mergeBackup({ compositions: local, library: null }, { compositions: incoming, library: null });
  const works = workspace.compositions.compositions;
  const [originalWork, originalSource, importedWork, importedSource] = works;
  assert.equal(works.length, 4);
  assert.equal(originalWork.content.links[0].source.compositionId, originalSource.id);
  assert.equal(importedWork.content.links[0].source.compositionId, importedSource.id);
  assert.notEqual(importedSource.id, originalSource.id);
  assert.deepEqual(local, original);
  assert.equal(Object.hasOwn(workspace.compositions.shared, 'reception'), false);
  const identical = mergeBackup({ compositions: local, library: null }, { compositions: original, library: null });
  assert.equal(identical.workspace.compositions.compositions.length, 2);
  assert.equal(Object.hasOwn(identical.workspace.compositions.shared, 'reception'), false);
});
