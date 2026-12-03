import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioComposition, currentStudioDraft } from '../saving/domain/studioComposition.js';
import { validCompositionArtwork as validComposition } from './compositionEditorDocument.js';
import { createEmptyStudioDraft } from '../saving/domain/studioDraft.js';
import { createWorkbenchCollection, appendWorkbench } from '../saving/domain/workbenchCollection.js';
import { compositionPublicationCandidates, buildCompositionPublication } from '../../publication/domain/compositionPublication.js';
import { assertValidProfileDocument } from '../../publication/domain/profileDocumentValidation.js';
import { publishedPresentationSnapshot, resolvePresentationSource } from '../../gallery/presentationSources.js';
import { serializeWorkbenchBackup, parseWorkbenchBackup, summarizeWorkbenchBackup } from '../saving/workbenchBackup.js';
import { createArticle } from '../text/domain/article.js';

const profileAddress = '0x' + '1'.repeat(40);
function fixture() {
  const draft = createEmptyStudioDraft(profileAddress, { generateId: () => 'first' });
  draft.texts = [{ id: 'text:story', article: createArticle('Linked story'), visibility: 'PUBLIC' }];
  const collection = appendWorkbench(createWorkbenchCollection(draft), 'composition:story', 'Story', currentStudioDraft(draft));
  const old = createStudioComposition('bento');
  old.links = [{ id: 'link:story', kind: 'source', source: { profileAddress, compositionId: 'composition:story', moduleId: 'text:story' }, destination: null }];
  old.cells[0].content = 'link:story';
  const { version, ...content } = old;
  const first = collection.compositions[0].content;
  content.texts = first.texts;
  content.canvas.texts = first.canvas.texts;
  content.artworkLayers.push(...first.artworkLayers);
  Object.assign(first, content);
  collection.activeId = collection.compositions[0].id;
  return collection;
}
const publish = (record, selectedIds, previousDocument = null) => buildCompositionPublication({
  candidates: compositionPublicationCandidates({ record, assetRecords: [], profile: {} }), selectedIds, previousDocument, includeShared: true,
});

test('native Composition retains linked sources through selective publication and validates the assembled document', () => {
  const record = fixture(), before = structuredClone(record);
  assert.throws(() => publish(record, ['composition:main']), /Linked content/);
  assert.deepEqual(record, before);
  const document = publish(record, ['composition:main', 'composition:story']);
  assert.equal(document.version, 10);
  const main = document.compositions[0].content;
  assert.equal(validComposition(main, true), true);
  assert.doesNotThrow(() => assertValidProfileDocument(document));
  const snapshot = publishedPresentationSnapshot(document);
  assert.equal(resolvePresentationSource(snapshot, main.links[0].source).article.title, 'Linked story');
  record.compositions[1].content.texts[0].visibility = 'PRIVATE';
  assert.throws(() => publish(record, ['composition:story'], document), /Linked content/);
  assert.equal(publish(record, [], document).compositions[0].content.cells[0].content, 'link:story');
});

test('private native cells do not expose linked references in public Composition', () => {
  const record = fixture(), composition = record.compositions[0].content;
  composition.shapes.find(shape => shape.id === composition.cells[0].id).visibility = 'PRIVATE';
  const published = publish(record, ['composition:main']).compositions[0].content;
  assert.equal(published.cells.length, composition.cells.length - 1);
  assert.equal(published.links.length, 0);
  assert.ok(record.compositions[0].content.cells.length > 0);
});

test('native Composition can be backed up with the real canvas collection and summarized', () => {
  const record = fixture();
  const restored = parseWorkbenchBackup(serializeWorkbenchBackup(record), profileAddress).draft;
  assert.deepEqual(restored, record);
  assert.match(summarizeWorkbenchBackup(restored), new RegExp(restored.compositions[0].content.cells.length + ' Bento cells'));
});

