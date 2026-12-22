import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { serializeStudioBackup, parseStudioBackup } from '../saving/studioBackup.js';
import { buildCompositionPublication, buildGalleryRemoval, compositionPublicationCandidates,
  withPlacedScapes } from '../../publication/domain/compositionPublication.js';
import { placedScapes } from '../../publication/domain/compositionLinks.js';
import { assertValidProfileDocument } from '../../publication/domain/profileDocumentValidation.js';
import { compositionResponsiveLayout } from './compositionEditorDocument.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { placeableScapes, placedScapeEntries } from './scapeTiles.js';
import prepareSpacePreview from '../editor/prepareSpacePreview.js';

const profile = '0x' + '6'.repeat(40);

// A Profile page and two scapes, each with a grid of four empty cells.
function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const waves = root.createComposition('Waves', { start: 'photographer' });
  const night = root.createComposition('Night', { start: 'photographer' });
  root.createLanding();
  root.switchComposition(LANDING_ID);
  const { version, ...grid } = createStudioComposition('photographer');
  assert.ok(root.commitCompletedOperation({ ...root.getDraft(), ...grid }, { expectedGeneration: root.getGeneration() }));
  return { root, storage, waves, night };
}
function edit(root, id, change) {
  root.switchComposition(id);
  const scope = createCompositionEditorScope(root);
  try { return change(scope); } finally { scope.release(); }
}
const freeCell = scope => scope.getCells().find(cell => !cell.tile && !cell.content).id;
const place = (scope, cellId, scapeId) => scope.editBento('cellScape', [cellId, scapeId], scope.getGeneration());
const placeOn = (root, page, scapeId) => edit(root, page, scope => place(scope, freeCell(scope), scapeId));
const candidatesOf = root => compositionPublicationCandidates({ record: root.getBackupSnapshot(), assetRecords: [], profile: {} });
const publish = (root, selectedIds, previousDocument = null) => buildCompositionPublication({
  candidates: candidatesOf(root), selectedIds, previousDocument, includeShared: !previousDocument });

test('a scape is placed in a cell, replaced, removed and undone, and survives a reload and a backup', () => {
  const { root, storage, waves, night } = fixture();
  edit(root, LANDING_ID, scope => {
    const cell = freeCell(scope);
    place(scope, cell, waves);
    assert.deepEqual(placedScapes(scope.getComposition()), [waves]);
    place(scope, cell, night);
    assert.deepEqual(placedScapes(scope.getComposition()), [night]);
    assert.equal(scope.getComposition().links.length, 1);
    scope.undo();
    assert.deepEqual(placedScapes(scope.getComposition()), [waves]);
    scope.editBento('cellTile', [cell, null], scope.getGeneration());
    assert.deepEqual(placedScapes(scope.getComposition()), []);
    assert.equal(scope.getComposition().links, undefined);
    scope.undo();
  });
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(placedScapes(reopened.readComposition(LANDING_ID).draft), [waves]);
  const backup = parseStudioBackup(serializeStudioBackup(root.getBackupSnapshot()), profile).draft;
  assert.deepEqual(placedScapes(backup.compositions.find(item => item.id === LANDING_ID).content), [waves]);
});

test('a scape never replaces what a cell already shows', () => {
  const { root, waves } = fixture();
  edit(root, LANDING_ID, scope => {
    const card = scope.getCells().find(cell => cell.tile);
    const before = scope.getComposition();
    assert.throws(() => place(scope, card.id, waves), /already shows something/);
    assert.deepEqual(scope.getComposition(), before);
  });
});

test('a scape cannot show itself, directly or through another, and the Profile page is not offered', () => {
  const { root, waves, night } = fixture();
  placeOn(root, night, waves);
  edit(root, waves, scope => {
    const offered = placeableScapes(scope);
    assert.equal(offered.some(item => [LANDING_ID, waves].includes(item.id)), false);
    assert.match(offered.find(item => item.id === night).reason, /already shows this scape/);
    for (const id of [night, waves, LANDING_ID]) assert.throws(() => place(scope, freeCell(scope), id));
  });
});

test('publishing a page publishes the scapes on it, and the scapes on those', () => {
  const { root, waves, night } = fixture();
  placeOn(root, night, waves);
  placeOn(root, LANDING_ID, night);
  assert.deepEqual(withPlacedScapes(candidatesOf(root), [LANDING_ID]), [LANDING_ID, night, waves]);
  const document = publish(root, [LANDING_ID]);
  assert.deepEqual(document.compositions.map(item => item.id).sort(), [LANDING_ID, night, waves].sort());
});

test('a published scape still on a page cannot be taken out, nor published into a loop', () => {
  const { root, waves, night } = fixture();
  placeOn(root, LANDING_ID, night);
  const document = publish(root, [LANDING_ID, waves]);
  assert.throws(() => buildGalleryRemoval(document, night), /Still placed on .*Profile page/);
  assert.ok(buildGalleryRemoval(document, [night, LANDING_ID]));
  const looped = structuredClone(document);
  const [page, scape] = [LANDING_ID, night].map(id => looped.compositions.find(item => item.id === id).content);
  scape.links = [{ ...page.links[0], id: 'link:loop' }];
  scape.cells.find(cell => !cell.tile).content = 'link:loop';
  assert.throws(() => assertValidProfileDocument(looped), /contains itself/);
});

test('a scape still on a page cannot be deleted, and the message names both', () => {
  const { root, waves } = fixture();
  placeOn(root, LANDING_ID, waves);
  assert.throws(() => root.deleteCompositions([waves]), /“Waves” is still placed on “Profile page”/);
  assert.ok(root.listCompositions().some(item => item.id === waves));
});

test('View as visitor shows placed scapes as they are on this device', async () => {
  const { root, waves } = fixture();
  placeOn(root, LANDING_ID, waves);
  root.switchComposition(LANDING_ID);
  const draft = root.getDraft();
  assert.deepEqual(placedScapeEntries(draft, root.readComposition).map(item => item.id), [waves]);
  const { snapshot } = await prepareSpacePreview({
    current: () => true, activeWork: { id: LANDING_ID, name: 'Profile page' }, draft, canvas: draft.canvas,
    profileAddress: profile, publicationProfile: { name: 'Maker' }, store: root,
    library: { assetsById: new Map(), decodedDimensions: new Map(), records: [] },
  });
  assert.deepEqual(snapshot.entries.map(item => item.name), ['Waves', 'Profile page']);
});

test('on a phone a scape tile keeps its shape, but never becomes a sliver or a tower', () => {
  const { root, waves } = fixture();
  placeOn(root, LANDING_ID, waves);
  const draft = root.readComposition(LANDING_ID).draft;
  const id = draft.cells.find(cell => cell.content).id;
  const { frame } = compositionResponsiveLayout(draft, 390).cells.find(cell => cell.id === id);
  assert.ok(frame.height >= frame.width * 0.5 && frame.height <= frame.width * 1.5);
});
