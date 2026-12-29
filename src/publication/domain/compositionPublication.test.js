import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createCompositionCollection, appendComposition } from '../../studio/saving/domain/compositionCollection.js';
import { compositionPublicationCandidates, compositionPublicationChanges, ticksAtOpening, withPlacedScapes, sharedProfileChanged, buildCompositionPublication, buildGalleryRemoval, canReplaceInvalidPublication, resolvePublicationBaseline,
  assertPublicationBaselineCurrent } from './compositionPublication.js';
import { createStudioComposition } from '../../studio/saving/domain/studioComposition.js';
import { createTextPresentation } from './canvasLayout.js';
import { createArticle } from '../../studio/text/domain/article.js';
import { publishedCompositions, compositionDocument, COMPOSITION_CONTENT_KEYS } from './publishedCompositions.js';
import { validateProfileDocument, validateCompositionDocument, parseProfileDocumentJson } from './profileDocumentValidation.js';
import { canonicalSerializeProfileDocument } from './profileDocumentSerialization.js';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { createScape, ensureProfilePage, openStudioSpace, publishedCompositionCollection } from '../storage/ownerDraftReconciliation.js';

const restorePublished = (store, document) =>
  store.restoreBackup(publishedCompositionCollection(document), { expectedGeneration: store.getGeneration() });

const address = '0x' + '1'.repeat(40);
function fixture() {
  const draft = createEmptyStudioDraft(address, { generateId: () => 'first' });
  let record = createCompositionCollection(draft);
  record.compositions[0].name = 'First canvas';
  record = appendComposition(record, 'composition:second', 'Second canvas', draft);
  record = appendComposition(record, 'composition:private', 'Never published', draft);
  return record;
}
function setComposition(entry, composition) {
  const { version, ...content } = composition;
  Object.assign(entry.content, content);
}
const project = record => compositionPublicationCandidates({ record, profile: { name: 'Artist' }, assetRecords: [] });
const publish = (record, selectedIds, previousDocument = null, includeShared = !previousDocument) => buildCompositionPublication({ candidates: project(record), selectedIds, previousDocument, includeShared, exportedAt: new Date('2026-10-26T12:00:00Z') });


test('Studio opens a published-only work and its linked source in one local save, preserving private drafts', () => {
  const record = fixture();
  const [, work, source] = record.compositions;
  work.introduction = 'A linked study';
  work.thumbnailCrop = { x: 0.4, y: 0.6, zoom: 2 };
  for (const [entry, target] of [[work, source], [source, work]]) {
    const composition = createStudioComposition('grid');
    const text = 'text:caption';
    composition.texts.push({ id: text, visibility: 'PUBLIC', article: createArticle(entry.name) });
    composition.canvas.texts.push(createTextPresentation(text));
    composition.artworkLayers.push(text);
    composition.links = [{ id: 'link:caption', kind: 'source', destination: null,
      source: { profileAddress: address, compositionId: target.id, moduleId: text } }];
    composition.cells[0].content = 'link:caption';
    setComposition(entry, composition);
  }
  record.compositions.push({ ...work, id: 'composition:other', name: 'Another published work' });
  const resolution = { status: 'RESOLVED', document: publish(record, record.compositions.map(item => item.id)) };
  const values = new Map();
  let writes = 0;
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { writes++; values.set(key, value); } };
  const store = createStudioDraftStore({ profileAddress: address, storage });
  const privateId = store.createComposition('My private work');
  const before = store.getBackupSnapshot();
  const write = storage.setItem;
  storage.setItem = () => { throw Error('Storage full'); };
  assert.equal(openStudioSpace(store, work.id, resolution), false);
  assert.deepEqual(store.getBackupSnapshot(), before);
  storage.setItem = write;
  assert.throws(() => openStudioSpace(store, work.id, { ...resolution, status: 'INVALID' }), /cannot be opened for editing/);
  assert.throws(() => openStudioSpace(store, 'composition:unknown', resolution), /cannot be opened for editing/);
  const count = writes;
  assert.equal(openStudioSpace(store, work.id, resolution), true);
  assert.equal(writes, count + 1);
  const loaded = createStudioDraftStore({ profileAddress: address, storage });
  assert.equal(loaded.getCompositionId(), work.id);
  const saved = loaded.getBackupSnapshot();
  assert.deepEqual(saved.shared, before.shared);
  assert.deepEqual(saved.compositions.slice(0, 2), before.compositions);
  assert.deepEqual(saved.compositions.slice(2).map(item => item.id), [work.id, source.id]);
  assert.deepEqual(loaded.readComposition(work.id).draft.links, work.content.links);
  assert.deepEqual(loaded.readComposition(work.id).thumbnailCrop, work.thumbnailCrop);
  assert.equal(loaded.readComposition(work.id).introduction, work.introduction);
  assert.ok(loaded.renameComposition('Edited locally'));
  assert.ok(loaded.switchComposition(privateId));
  assert.ok(openStudioSpace(loaded, work.id, resolution));
  assert.equal(loaded.readComposition(work.id).name, 'Edited locally');
});

test('an invalid document can be replaced explicitly from selected local content without reading or retaining it', () => {
  const record = fixture(), before = structuredClone(record);
  const resolution = { status: 'INVALID', address, errorCode: 'INVALID_DOCUMENT', document: { untrusted: true, revision: 8 } };
  assert.equal(canReplaceInvalidPublication(resolution, address), true);
  assert.throws(() => resolvePublicationBaseline(resolution, address), /Confirm replacement/);
  const previousDocument = resolvePublicationBaseline(resolution, address, { replaceInvalid: true });
  assert.equal(previousDocument, null);
  const document = publish(record, ['composition:second'], previousDocument);
  assert.equal(document.revision, 1);
  assert.deepEqual(publishedCompositions(document).map(item => item.id), ['composition:second']);
  assert.doesNotMatch(canonicalSerializeProfileDocument(document), /Private scene|Never published|untrusted/);
  assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(document)), document);
  assert.deepEqual(record, before);
});

test('replacement consent cannot bypass pending reads, integrity failures or another profile', () => {
  const invalid = { status: 'INVALID', address, errorCode: 'INVALID_DOCUMENT' };
  for (const change of [{ status: 'LOADING' }, { status: 'ERROR' }, { status: 'STALE' }, { busy: true },
    { errorCode: 'HASH_MISMATCH' }, { errorCode: 'RPC_POINTER_CONFLICT' }, { address: '0x' + '2'.repeat(40) }, { address: undefined }]) {
    const resolution = { ...invalid, ...change };
    assert.equal(canReplaceInvalidPublication(resolution, address), false);
    assert.throws(() => resolvePublicationBaseline(resolution, address, { replaceInvalid: true }), /latest publication|could not be read/);
  }
  const document = publish(fixture(), ['composition:main', 'composition:second']);
  assert.deepEqual(resolvePublicationBaseline({ status: 'RESOLVED', document }, address), document);
  assert.throws(() => resolvePublicationBaseline({ status: 'RESOLVED', document }, '0x' + '2'.repeat(40)), /belong to this profile/);
  assert.throws(() => resolvePublicationBaseline({ status: 'RESOLVED', document: { untrusted: true } }, address));
  assert.equal(resolvePublicationBaseline({ status: 'UNAVAILABLE' }, address), null);
});

test('scoped publication publishes selected canvases only, retains unselected revisions and excludes private content', () => {
  const record = fixture(), before = structuredClone(record);
  const first = publish(record, ['composition:main', 'composition:second']);
  assert.deepEqual(record, before);
  assert.equal(publishedCompositions(first).length, 2);
  assert.ok(!canonicalSerializeProfileDocument(first).includes('Private scene'));
  assert.ok(!canonicalSerializeProfileDocument(first).includes('Never published'));
  record.compositions[0].name = 'Changed first';
  record.compositions[1].name = 'Unpublished second edit';
  record.shared.identityPresentation.alias = 'Local identity edit';
  const next = publish(record, ['composition:main'], first);
  assert.equal(next.compositions[0].name, 'Changed first');
  assert.deepEqual(next.compositions[1], first.compositions[1]);
  assert.deepEqual(next.identityPresentation, first.identityPresentation);
  assert.equal(next.revision, 2);
  assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(next)), next);
  assert.equal(publish(record, [], next, true).identityPresentation.alias, 'Local identity edit');
  assert.equal(compositionPublicationChanges(project(record), next).find(item => item.id === 'composition:second').changed, true);
  assert.equal(compositionPublicationChanges(project(record), next).find(item => item.id === 'composition:main').changed, false);
});

test('Publish opens with what is online and changed ticked, never with new drafts', () => {
  const record = fixture(), online = publish(record, ['composition:main']);
  const ticked = (previous, cameFrom) => ticksAtOpening(compositionPublicationChanges(project(record), previous), cameFrom);
  assert.deepEqual(ticked(null), [], 'a first publication ticks nothing');
  assert.deepEqual(ticked(online), [], 'a new draft beside unchanged work stays out');
  assert.deepEqual(ticked(online, 'composition:second'), ['composition:second'], 'the scape the maker came from is ticked');
  record.compositions[0].name = 'Changed first';
  assert.deepEqual(ticked(online), ['composition:main']);
});

test('publication rejects empty/unknown scope and invalid shared, nested, duplicate and private canvas records', () => {
  const record = fixture(), first = publish(record, ['composition:main', 'composition:second']);
  assert.throws(() => publish(record, [], first), /Select/);
  assert.throws(() => publish(record, ['composition:missing']), /unavailable/);
  assert.throws(() => publish(record, ['composition:main'], null, false), /profile details/);
  for (const change of [
    doc => { doc.compositions[1].id = doc.compositions[0].id; },
    doc => { doc.compositions[1].content.profile = { address }; },
    doc => { doc.compositions[1].content.compositions = []; },
    doc => { doc.compositions[1].content.miniApps = []; },
    doc => { doc.compositions[1].content.metadata = { worldCover: { grid: {} } }; },
    doc => { doc.compositions[1].content.appearance = { menuSurfaceId: 'mist' }; },
    doc => { doc.compositions[1].content.grids = []; },
    doc => { doc.texts = []; },
    doc => { delete doc.compositions; },
    doc => { doc.compositions = Array.from({ length: 31 }, (_, i) => ({ ...doc.compositions[1], id: `composition:extra-${i}` })); },
  ]) {
    const invalid = structuredClone(first); change(invalid);
    assert.equal(validateProfileDocument(invalid).valid, false);
  }
  assert.equal(validateCompositionDocument(compositionDocument(first, first.compositions[1])).valid, true);
});

test('a published collection restores all public canvases in order', () => {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const store = createStudioDraftStore({ profileAddress: address, storage });
  const draft = createEmptyStudioDraft(address);
  let record = createCompositionCollection(draft);
  for (let i = 2; i <= 30; i++) record = appendComposition(record, `composition:piece-${i}`, `Piece ${i}`, draft);
  const ids = record.compositions.map(item => item.id);
  const document = parseProfileDocumentJson(canonicalSerializeProfileDocument(publish(record, ids)));
  assert.ok(restorePublished(store, document));
  assert.deepEqual(store.listCompositions().map(item => item.id), ids);
  assert.equal(store.listCompositions().at(-1).name, 'Piece 30');
  store.dispose?.();
});

test('named Studio composition survives publication and fresh restore with private layers excluded', () => {
  const record = fixture();
  const composition = createStudioComposition('grid');
  const free = { id: 'text:free', article: createArticle('Free title'), visibility: 'PUBLIC' };
  const member = { id: 'text:cell', article: createArticle('Cell caption'), visibility: 'PUBLIC' };
  const secret = { id: 'text:secret', article: createArticle('Private story'), visibility: 'PRIVATE' };
  for (const text of [free, member, secret]) {
    composition.texts.push(text);
    composition.artworkLayers.push(text.id);
    composition.canvas.texts.push(createTextPresentation(text.id));
  }
  composition.cells[0].members = [member.id];
  setComposition(record.compositions[1], composition);
  const bytes = canonicalSerializeProfileDocument(publish(record, ['composition:main', 'composition:second']));
  const doc = parseProfileDocumentJson(bytes);
  for (const content of [doc, doc.compositions[1].content]) {
    for (const key of ['grids', 'artboard', 'appearance', 'geometry']) assert.equal(Object.hasOwn(content, key), false);
  }
  assert.equal(canonicalSerializeProfileDocument(doc), bytes);
  const partial = structuredClone(doc);
  partial.compositions[1].content.grids = [];
  assert.equal(validateProfileDocument(partial).valid, false);
  const published = doc.compositions[1].content;
  assert.equal(Object.hasOwn(published, 'composition'), false);
  assert.equal(doc.version, 1);
  assert.deepEqual(published.texts.map(t => t.id), [free.id, member.id]);
  assert.deepEqual(published.cells[0].members, [member.id]);
  assert.equal(published.cells.length, composition.cells.length);
  assert.doesNotMatch(canonicalSerializeProfileDocument(doc), /text:secret|Private story/);
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const store = createStudioDraftStore({ profileAddress: address, storage });
  assert.ok(restorePublished(store, doc));
  const restored = store.readComposition('composition:second').draft;
  assert.deepEqual(restored.texts.map(t => t.id), [free.id, member.id]);
  assert.deepEqual(restored.cells, published.cells);
});

test('named Grid sources resolve against selected and retained named works, including after hydration', () => {
  const record = fixture();
  const link = { id: 'link:title', kind: 'source', source: { profileAddress: address, compositionId: 'composition:second', moduleId: 'text:title' }, destination: null };
  const linked = createStudioComposition('grid');
  linked.links = [link]; linked.cells[0].content = link.id;
  setComposition(record.compositions[0], linked);
  const source = createStudioComposition();
  source.texts.push({ id: 'text:title', visibility: 'PUBLIC', article: createArticle('Title') });
  source.canvas.texts.push(createTextPresentation('text:title'));
  source.artworkLayers.push('text:title');
  setComposition(record.compositions[1], source);
  assert.throws(() => publish(record, ['composition:main']), /Linked content/);
  const first = publish(record, ['composition:second']);
  const document = publish(record, ['composition:main'], first);
  assert.deepEqual(document.compositions.find(entry => entry.id === 'composition:main').content.links, [link]);
  assert.throws(() => buildGalleryRemoval(document, 'composition:second'), /Still placed on .*First canvas/);
  const empty = buildGalleryRemoval(document, ['composition:main', 'composition:second']);
  assert.deepEqual(publishedCompositions(empty), []);
  source.texts[0].visibility = 'PRIVATE';
  assert.throws(() => publish(record, ['composition:second'], document), /Linked content/);
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const store = createStudioDraftStore({ profileAddress: address, storage });
  assert.ok(restorePublished(store, document));
  assert.deepEqual(store.readComposition('composition:main').draft.links, [link]);
});

test('physical removal handles primary and secondary works without altering retained works', () => {
  const record = fixture();
  setComposition(record.compositions[0], createStudioComposition('grid'));
  const doc = buildCompositionPublication({ candidates: project(record), includeShared: true,
    selectedIds: ['composition:main', 'composition:second'] });
  const [primary, second] = publishedCompositions(doc);
  const original = structuredClone(doc);
  const removedPrimary = buildGalleryRemoval(doc, primary.id, doc.exportedAt);
  assert.deepEqual(publishedCompositions(removedPrimary), [second]);
  assert.doesNotMatch(canonicalSerializeProfileDocument(removedPrimary), /Removed source|First canvas/);
  assert.deepEqual(removedPrimary.identityPresentation, doc.identityPresentation);
  const removedSecondary = buildGalleryRemoval(doc, second.id);
  assert.deepEqual(publishedCompositions(removedSecondary), [primary]);
  assert.deepEqual(buildGalleryRemoval(doc, primary.id, doc.exportedAt), removedPrimary);
  assert.deepEqual(doc, original);
});

test('removing the last work leaves an empty verified profile and supports a later publication', () => {
  const record = fixture();
  setComposition(record.compositions[0], createStudioComposition('grid'));
  record.shared.identityPresentation.alias = 'Public identity';
  const named = publish(record, ['composition:main']);
  for (const doc of [named]) {
    const id = publishedCompositions(doc)[0].id;
    const empty = buildGalleryRemoval(doc, id, doc.exportedAt);
    assert.deepEqual(empty.compositions, []);
    assert.equal(Object.hasOwn(empty, 'grids'), false);
    assert.deepEqual(COMPOSITION_CONTENT_KEYS.filter(key => Object.hasOwn(empty, key)), []);
    assert.doesNotMatch(canonicalSerializeProfileDocument(empty), /Public scene|First canvas/);
    assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(empty)), empty);
    assert.deepEqual(publishedCompositions(empty), []);
    for (const key of ['profile', 'documentId', 'identityPresentation', 'createdAt', 'companions']) assert.deepEqual(empty[key], doc[key]);
    assert.equal(empty.revision, doc.revision + 1);
    assert.throws(() => buildGalleryRemoval(empty, id), /no longer in the published Gallery/);
    assert.throws(() => buildGalleryRemoval({ ...empty, revision: -1 }, id), /Revision/);
    for (const extra of [{ cells: record.compositions[0].content.cells }, { grids: [] }, { compositions: [{ id }] }]) {
      assert.equal(validateProfileDocument({ ...empty, ...extra }).valid, false);
    }
    const shared = buildCompositionPublication({ candidates: project(record), selectedIds: [], includeShared: true, previousDocument: empty });
    assert.deepEqual(publishedCompositions(shared), []);
    const again = buildCompositionPublication({ candidates: project(record), selectedIds: ['composition:second'], previousDocument: empty });
    assert.deepEqual(publishedCompositions(again).map(item => item.id), ['composition:second']);
  }
});

test('batch Gallery removal keeps the surviving works in one revision', () => {
  const record = fixture();
  const [first, second, third] = record.compositions.map(item => item.id);
  const ids = [first, second, third];
  const common = { candidates: project(record), includeShared: true, selectedIds: ids };
  const published = buildCompositionPublication(common);
  const original = structuredClone(published);
  const remove = selection => buildGalleryRemoval(published, selection, published.exportedAt);
  const selection = [first, second];
  const result = remove(selection);
  assert.equal(result.revision, published.revision + 1);
  assert.deepEqual(result, remove([...selection].reverse()));
  assert.deepEqual(publishedCompositions(result), [published.compositions[2]]);
  assert.deepEqual(publishedCompositions(result).map(item => item.id), [third]);
  assert.deepEqual(result.identityPresentation, published.identityPresentation);
  assert.deepEqual(result.profile, published.profile);
  assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(result)), result);
  for (const invalid of [[], [first, first], [second, 'composition:missing']]) assert.throws(() => remove(invalid), /Select|selected scape/);
  assert.throws(() => buildGalleryRemoval(result, [first, third]), /no longer in the published Gallery/);
  assert.deepEqual(published, original);

  const allGallery = buildCompositionPublication({ ...common });
  const empty = buildGalleryRemoval(allGallery, ids);
  assert.deepEqual(publishedCompositions(empty), []);
  assert.equal(empty.revision, allGallery.revision + 1);
  assert.equal(Object.hasOwn(empty, 'grids'), false);
  assert.equal(Object.hasOwn(empty, 'reception'), false);
});

test('mutually linked Gallery works can be removed together, and only surviving link owners block removal', () => {
  const record = fixture();
  const [first, second, third] = record.compositions.map(item => item.id);
  function linkedTo(id) {
    const composition = createStudioComposition('grid');
    composition.links = [{ id: 'link:title', kind: 'source', source: { profileAddress: address, compositionId: id, moduleId: 'text:title' }, destination: null }];
    composition.cells[0].content = 'link:title';
    composition.texts.push({ id: 'text:title', visibility: 'PUBLIC', article: createArticle('Title') });
    composition.canvas.texts.push(createTextPresentation('text:title'));
    composition.artworkLayers.push('text:title');
    return composition;
  }
  setComposition(record.compositions[0], linkedTo(second));
  setComposition(record.compositions[1], linkedTo(first));
  const both = publish(record, [first, second]);
  assert.throws(() => buildGalleryRemoval(both, first), /Still placed on .*Second canvas/);
  assert.throws(() => buildGalleryRemoval(both, second), /Still placed on .*First canvas/);
  const empty = buildGalleryRemoval(both, [second, first]);
  assert.deepEqual(publishedCompositions(empty), []);
  assert.equal(empty.revision, both.revision + 1);

  record.compositions[2].name = 'Third canvas';
  setComposition(record.compositions[2], linkedTo(first));
  const shared = publish(record, [third], both);
  const before = structuredClone(shared);
  assert.throws(() => buildGalleryRemoval(shared, [first, second]), error =>
    error.message.includes('Third canvas') && !/First canvas|Second canvas/.test(error.message));
  assert.deepEqual(shared, before);


});

test('publishing named compositions omits retired profile data and placement controls', () => {
  const record = fixture();
  record.shared.reception = { corrupt: true };
  record.compositions[0].name = 'The Last one';
  setComposition(record.compositions[0], createStudioComposition('grid'));
  const document = publish(record, ['composition:main']);
  assert.deepEqual(publishedCompositions(document).map(entry => entry.name), ['The Last one']);
  assert.equal(Object.hasOwn(document.compositions[0], 'destinations'), false);
  assert.doesNotMatch(JSON.stringify(document), /"reception(?:Destinations)?"/iu);
});


test('an NFT published earlier with older facts takes the Library facts in every scape', () => {
  const contract = '0x' + '2'.repeat(40), id = `42:${contract}:0x01`;
  const record = (description) => ({ id, chainId: 42, contractAddress: contract, tokenId: '0x01', standard: 'LSP8',
    name: 'Work', description, collectionName: 'Collection', imageUrl: 'https://assets.example/work.png',
    thumbnailUrl: null, originalImageUrl: null, imageWidth: 10, imageHeight: 10, creators: [], attributes: [] });
  const collection = fixture();
  collection.shared.identityPresentation.avatar = { mode: 'inscape', stableAssetId: id, shape: 'square' };
  const candidates = assetRecords => compositionPublicationCandidates({ record: collection, profile: { name: 'Artist' }, assetRecords });
  const first = buildCompositionPublication({ candidates: candidates([record('Before')]), selectedIds: [collection.compositions[0].id], includeShared: true,
    exportedAt: new Date('2026-10-26T12:00:00Z') });
  assert.equal(first.identityPresentation.avatar.asset.description, 'Before');
  const later = buildCompositionPublication({ candidates: candidates([record('After')]), selectedIds: [collection.compositions[1].id],
    includeShared: false, previousDocument: first, assetRecords: [record('After')], exportedAt: new Date('2026-10-27T12:00:00Z') });
  assert.equal(later.identityPresentation.avatar.asset.description, 'After');
});

test('facts of an NFT that the Library could not load are no change by the maker', () => {
  const id = '42:0x01', work = description => ({ stableAssetId: id, tokenStandard: 'LSP8', description });
  const online = description => ({ compositions: [{ id: 'composition:one', name: 'One', content: { cells: [], imageModules: [{ left: 0, artwork: { asset: work(description) } }] } }] });
  const scape = (description, left = 0) => {
    const [entry] = publishedCompositions(online(description));
    entry.content.imageModules[0].left = left;
    return entry;
  };
  const changed = (candidate, records) => compositionPublicationChanges([candidate], online('After'), records)[0].changed;
  assert.equal(changed(scape('Before'), new Map()), false, 'the draft holds the facts of the day it was placed');
  assert.equal(changed(scape('Before', 5), new Map()), true, 'moved by the maker');
  assert.equal(changed(scape('Newest'), new Map([[id, {}]])), true, 'the Library knows newer facts');
  const card = description => ({ identityPresentation: { avatar: { asset: work(description) } } });
  assert.equal(sharedProfileChanged([{ document: card('Before') }], card('After'), new Map()), false);
});

test('profile details count as changed only when the card or Keeper differs', () => {
  const published = { identityPresentation: { alias: 'a', brand: { role: 'Old' } }, companions: [] };
  const same = [{ document: { ...published, exportedAt: 'later' } }];
  const edited = [{ document: { ...published, identityPresentation: { alias: 'a', brand: { role: 'New' } } } }];
  assert.equal(sharedProfileChanged(same, published), false);
  assert.equal(sharedProfileChanged(edited, published), true);
  assert.equal(sharedProfileChanged(edited, null), true);
});

test('a publication sends only while the live Gallery is the one it was prepared on', () => {
  const record = fixture();
  const [first, second] = record.compositions;
  const opened = publish(record, [first.id]);
  // Another device publishes a second scape after this one opened Studio.
  const newer = publish(record, [second.id], opened, false);
  const live = document => ({ status: 'RESOLVED', address, document, busy: false });
  assert.doesNotThrow(() => assertPublicationBaselineCurrent(live(structuredClone(opened)), opened, address));
  assert.throws(() => assertPublicationBaselineCurrent(live(newer), opened, address), /Gallery changed/);
  // A first publication must not replace one that appeared meanwhile.
  assert.throws(() => assertPublicationBaselineCurrent(live(opened), null, address), /Gallery changed/);
  assert.doesNotThrow(() => assertPublicationBaselineCurrent({ status: 'UNAVAILABLE', address, busy: false }, null, address));
  assert.throws(() => assertPublicationBaselineCurrent({ status: 'UNAVAILABLE', address, busy: false }, opened, address),
    /Gallery changed/);
  // An unreadable Gallery stops the send instead of guessing.
  for (const latest of [{ status: 'ERROR', address, busy: false }, { status: 'STALE', address, document: opened, busy: true }])
    assert.throws(() => assertPublicationBaselineCurrent(latest, opened, address), /could not be verified/);
  const invalid = { status: 'INVALID', errorCode: 'INVALID_DOCUMENT', address, busy: false };
  assert.doesNotThrow(() => assertPublicationBaselineCurrent(invalid, null, address));
});

test('a published scape opened on a device without Studio work brings its profile details along', () => {
  const record = fixture();
  record.shared.identityPresentation.alias = 'Night shift';
  const [work] = record.compositions;
  const resolution = { status: 'RESOLVED', document: publish(record, [work.id]) };
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const fresh = createStudioDraftStore({ profileAddress: address, storage, startEmpty: true });
  assert.equal(fresh.getRecordState().status, 'absent');
  assert.equal(openStudioSpace(fresh, work.id, resolution), true);
  const saved = createStudioDraftStore({ profileAddress: address, storage }).getBackupSnapshot();
  assert.equal(saved.shared.identityPresentation.alias, 'Night shift');
  // Saved local profile details stay as they are.
  const local = createStudioDraftStore({ profileAddress: address, storage });
  const draft = local.getDraft();
  assert.ok(local.commitCompletedOperation({ ...draft, identityPresentation: { ...draft.identityPresentation, alias: 'Day' } },
    { expectedGeneration: local.getGeneration() }));
  const second = record.compositions[1];
  const newer = { status: 'RESOLVED', document: publish(record, [work.id, second.id]) };
  assert.equal(openStudioSpace(local, second.id, newer), true);
  assert.equal(local.getBackupSnapshot().shared.identityPresentation.alias, 'Day');
});

test('the first scape made on a device without drafts keeps the published profile details', () => {
  const record = fixture();
  record.shared.identityPresentation.alias = 'The published name';
  record.shared.identityPresentation.bio = { mode: 'inscape', customText: 'The published words' };
  const online = publish(record, ['composition:main']);
  const withoutScapes = buildGalleryRemoval(online, ['composition:main']);
  const emptyDevice = () => {
    const values = new Map();
    return createStudioDraftStore({ profileAddress: address, startEmpty: true,
      storage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } });
  };
  const make = {
    scape: (store, resolution) => createScape(store, 'New work', { resolution }),
    page: (store, resolution) => ensureProfilePage(store, resolution),
  };
  for (const create of Object.values(make)) for (const document of [online, withoutScapes]) {
    const store = emptyDevice();
    const id = create(store, { status: 'RESOLVED', document });
    const candidates = project(store.getBackupSnapshot());
    assert.equal(sharedProfileChanged(candidates, document), false);
    const next = buildCompositionPublication({ candidates, selectedIds: [id], previousDocument: document,
      includeShared: sharedProfileChanged(candidates, document) });
    assert.deepEqual(next.identityPresentation, online.identityPresentation);
  }
  for (const resolution of [{ status: 'LOADING' }, { status: 'ERROR' }, undefined]) {
    const store = emptyDevice();
    assert.throws(() => createScape(store, 'New work', { resolution }), /could not check/);
    assert.equal(store.listCompositions().length, 0);
  }
  assert.ok(createScape(emptyDevice(), 'New work', { resolution: { status: 'UNAVAILABLE', address } }));
  const used = emptyDevice();
  createScape(used, 'First', { resolution: { status: 'UNAVAILABLE', address } });
  const own = used.getBackupSnapshot().shared;
  assert.ok(createScape(used, 'Second', { resolution: { status: 'ERROR' } }), 'with drafts here it also works offline');
  createScape(used, 'Third', { resolution: { status: 'RESOLVED', document: online } });
  assert.deepEqual(used.getBackupSnapshot().shared, own, 'details of this device are never replaced');
});

test('work that may be older than what is online gets no tick, and does not go along unseen', () => {
  const changes = [{ id: 'composition:one', changed: true }, { id: 'composition:two', changed: true }];
  assert.deepEqual(ticksAtOpening(changes, null, { 'composition:one': 'newer' }), ['composition:two']);
  const placed = id => ({ cells: [{ content: 'link:a' }], links: [{ id: 'link:a', source: { compositionId: id } }] });
  const candidates = [{ id: 'composition:page', content: placed('composition:folder') }, { id: 'composition:folder', content: placed('composition:deep') },
    { id: 'composition:deep', content: {} }];
  const held = { 'composition:folder': 'newer' };
  assert.deepEqual(withPlacedScapes(candidates, ['composition:page']).length, 3);
  assert.deepEqual(withPlacedScapes(candidates, ['composition:page'], held), ['composition:page']);
  assert.deepEqual(withPlacedScapes(candidates, ['composition:page', 'composition:folder'], held).length, 3);
});
