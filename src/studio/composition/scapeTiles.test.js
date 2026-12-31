import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { FIRST_COMPOSITION_ID, LANDING_ID, MAX_COMPOSITIONS } from '../saving/domain/compositionCollection.js';
import { serializeStudioBackup, parseStudioBackup } from '../saving/studioBackup.js';
import { buildCompositionPublication, buildGalleryRemoval, compositionPublicationCandidates,
  withFoldersOfPage, withPlacedScapes } from '../../publication/domain/compositionPublication.js';
import { placedScapes } from '../../publication/domain/compositionLinks.js';
import { publishedPresentationSnapshot, resolvePresentationSource, studioPresentationSnapshot } from '../../gallery/presentationSources.js';
import { openStudioSpace } from '../../publication/storage/ownerDraftReconciliation.js';
import { assertValidProfileDocument } from '../../publication/domain/profileDocumentValidation.js';
import { compositionModuleWindow, compositionResponsiveLayout, validCompositionArtwork } from './compositionEditorDocument.js';
import { addTextModule } from '../text/textSession.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { asVisitorsSeeIt, placeableScapes, placedScapeEntries } from './scapeTiles.js';
import prepareSpacePreview from '../editor/prepareSpacePreview.js';

const profile = '0x' + '6'.repeat(40);

// A Profile page and two scapes, each with a grid of four empty cells.
function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const waves = root.createComposition('Waves', { start: 'contents' });
  const night = root.createComposition('Night', { start: 'contents' });
  root.createLanding();
  root.switchComposition(LANDING_ID);
  const { version, ...grid } = createStudioComposition('contents');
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

test('every cell takes a text, except one that a scape or a part of the profile fills', () => {
  const contents = {
    empty: () => null, scape: (id, other, waves) => ['cellScape', [id, waves]],
    profile: id => ['cellTile', [id, 'profile']], picture: id => ['cellTile', [id, 'picture']],
    details: (id, other) => ['cellDetails', [id, other]], strips: id => ['cellStrips', [id, true]],
  };
  for (const [name, content] of Object.entries(contents)) {
    const { root, waves } = fixture();
    edit(root, LANDING_ID, scope => {
      const [cell, other] = scope.getCells().filter(item => !item.tile && !item.content);
      const change = content(cell.id, other.id, waves);
      if (change) scope.editBento(...change, scope.getGeneration());
      const value = scope.getComposition();
      const store = { ...scope, commitCompletedOperation: (next, options) => scope.commitInCell(cell.id, next, options) };
      const add = () => addTextModule(store, profile, { frame: compositionModuleWindow(value, cell.id), cellId: cell.id });
      if (['scape', 'profile', 'picture'].includes(name)) assert.throws(add, /could not be saved/);
      else assert.ok(add(), name);
    });
  }
});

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

test('a tile keeps its own part of the scape through undo, a reload, a backup and a publication', () => {
  const { root, storage, waves, night } = fixture();
  const view = { left: 1200.5, top: -4766, width: 640, height: 360 };
  const viewOf = (draft, id) => draft.cells.find(cell => cell.id === id).scapeView;
  let cell;
  edit(root, LANDING_ID, scope => {
    cell = freeCell(scope);
    const frame = value => scope.editBento('cellScapeView', [cell, value], scope.getGeneration());
    assert.throws(() => frame(view), /Place a scape/);
    place(scope, cell, waves);
    assert.throws(() => frame({ ...view, width: 0 }));
    assert.throws(() => frame('cover'));
    const scape = root.readComposition(waves).draft;
    frame(view);
    assert.deepEqual(root.readComposition(waves).draft, scape);
    scope.undo();
    assert.equal(viewOf(scope.getComposition(), cell), undefined);
    scope.redo();
    // Another scape starts with its own whole picture.
    place(scope, cell, night);
    assert.equal(viewOf(scope.getComposition(), cell), undefined);
    scope.undo();
  });
  assert.deepEqual(viewOf(createStudioDraftStore({ profileAddress: profile, storage }).readComposition(LANDING_ID).draft, cell), view);
  const backup = parseStudioBackup(serializeStudioBackup(root.getBackupSnapshot()), profile).draft;
  assert.deepEqual(viewOf(backup.compositions.find(item => item.id === LANDING_ID).content, cell), view);
  const document = assertValidProfileDocument(JSON.parse(JSON.stringify(publish(root, [LANDING_ID]))));
  assert.deepEqual(viewOf(document.compositions.find(item => item.id === LANDING_ID).content, cell), view);
  edit(root, LANDING_ID, scope => {
    scope.editBento('cellTile', [cell, null], scope.getGeneration());
    assert.equal(viewOf(scope.getComposition(), cell), undefined);
  });
});

test('a tile keeps its own color through undo, a reload, a backup and a publication, and the scape keeps its own', () => {
  const { root, storage, waves, night } = fixture();
  const colorOf = (draft, id) => draft.cells.find(cell => cell.id === id).scapeColor;
  const scape = root.readComposition(waves).draft;
  let cell;
  edit(root, LANDING_ID, scope => {
    cell = freeCell(scope);
    const paint = value => scope.editBento('cellScapeColor', [cell, value], scope.getGeneration());
    assert.throws(() => paint('#112233'), /Place a scape/);
    place(scope, cell, waves);
    assert.throws(() => paint('red'), /valid color/);
    paint('#112233');
    paint('#445566');
    scope.undo();
    assert.equal(colorOf(scope.getComposition(), cell), '#112233');
    paint(null);
    assert.equal(colorOf(scope.getComposition(), cell), undefined);
    scope.undo();
    place(scope, cell, night);
    assert.equal(colorOf(scope.getComposition(), cell), undefined, 'another scape starts with its own color');
    scope.undo();
  });
  assert.deepEqual(root.readComposition(waves).draft, scape);
  assert.equal(colorOf(createStudioDraftStore({ profileAddress: profile, storage }).readComposition(LANDING_ID).draft, cell), '#112233');
  const backup = parseStudioBackup(serializeStudioBackup(root.getBackupSnapshot()), profile).draft;
  assert.equal(colorOf(backup.compositions.find(item => item.id === LANDING_ID).content, cell), '#112233');
  const document = assertValidProfileDocument(JSON.parse(JSON.stringify(publish(root, [LANDING_ID]))));
  const contentOf = id => document.compositions.find(item => item.id === id).content;
  assert.equal(colorOf(contentOf(LANDING_ID), cell), '#112233');
  assert.deepEqual(contentOf(waves).backgroundColor, scape.backgroundColor);
  const onEmptyCell = structuredClone(document);
  onEmptyCell.compositions.find(item => item.id === LANDING_ID).content.cells.find(item => !item.content).scapeColor = '#112233';
  assert.throws(() => assertValidProfileDocument(onEmptyCell));
  edit(root, LANDING_ID, scope => {
    scope.editBento('cellTile', [cell, null], scope.getGeneration());
    assert.equal(colorOf(scope.getComposition(), cell), undefined);
  });
});

test('Fill stays a fill when its cell changes shape, and is saved and published as one', () => {
  const { root, storage, waves } = fixture();
  let cell;
  edit(root, LANDING_ID, scope => {
    cell = freeCell(scope);
    place(scope, cell, waves);
    scope.editBento('cellScapeView', [cell, 'fill'], scope.getGeneration());
    scope.editBento('settings', [{ gap: 60, padding: 60 }], scope.getGeneration());
    assert.equal(scope.getCells().find(item => item.id === cell).scapeView, 'fill');
  });
  const reopened = createStudioDraftStore({ profileAddress: profile, storage }).readComposition(LANDING_ID).draft;
  assert.equal(reopened.cells.find(item => item.id === cell).scapeView, 'fill');
  const document = assertValidProfileDocument(JSON.parse(JSON.stringify(publish(root, [LANDING_ID]))));
  assert.equal(document.compositions.find(item => item.id === LANDING_ID).content.cells.find(item => item.id === cell).scapeView, 'fill');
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

test('the folders of the Profile page go offline with it, unless other work online shows them', () => {
  const { root, waves, night } = fixture();
  const loose = root.createComposition('Loose', { start: 'contents' });
  placeOn(root, LANDING_ID, night);
  placeOn(root, LANDING_ID, waves);
  const published = () => {
    const document = publish(root, [LANDING_ID, loose]);
    const page = document.compositions.find(item => item.id === LANDING_ID).content;
    const link = page.links.find(item => item.source.compositionId === night).id;
    page.cells.find(cell => cell.content === link).scapeWork = 'image:front';
    return assertValidProfileDocument(document);
  };
  const document = published();
  assert.deepEqual(withFoldersOfPage(document, [LANDING_ID]), [LANDING_ID, night], 'a scape on the page is no folder');
  assert.deepEqual(withFoldersOfPage(document, [loose]), [loose]);
  const left = buildGalleryRemoval(document, withFoldersOfPage(document, [LANDING_ID])).compositions.map(item => item.id);
  assert.deepEqual(left.sort(), [loose, waves].sort());
  placeOn(root, loose, night);
  assert.deepEqual(withFoldersOfPage(published(), [LANDING_ID]), [LANDING_ID]);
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

// A second device: its own Profile page, and a publication with Waves on Night.
function otherDevice() {
  const first = fixture();
  placeOn(first.root, first.night, first.waves);
  const resolution = { status: 'RESOLVED', document: publish(first.root, [LANDING_ID, first.night]) };
  const second = fixture();
  second.root.deleteCompositions([second.waves, second.night, FIRST_COMPOSITION_ID]);
  second.root.switchComposition(LANDING_ID);
  const scope = createCompositionEditorScope(second.root, { publication: () => resolution });
  return { ...first, root: second.root, storage: second.storage, resolution, scope };
}

test('a scape that is only published is offered once, and placing it keeps the page open with its history', () => {
  const { root, storage, scope, night, waves } = otherDevice();
  assert.deepEqual(placeableScapes(scope).map(item => item.id).sort(), [night, waves].sort());
  const cell = freeCell(scope);
  scope.editBento('settings', [{ gap: 30 }], scope.getGeneration());
  place(scope, cell, night);
  assert.ok(scope.isCurrent());
  assert.equal(root.getCompositionId(), LANDING_ID);
  assert.deepEqual(placedScapes(scope.getComposition()), [night]);
  assert.deepEqual(placeableScapes(scope).map(item => item.id).sort(), [night, waves].sort());
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.deepEqual(placedScapes(reopened.readComposition(LANDING_ID).draft), [night]);
  assert.equal(reopened.readComposition(waves).name, 'Waves');
  assert.ok(parseStudioBackup(serializeStudioBackup(root.getBackupSnapshot()), profile));
  assert.ok(publish(root, [LANDING_ID]).compositions.some(item => item.id === waves));
  assert.ok(scope.undo());
  assert.deepEqual(placedScapes(scope.getComposition()), []);
  assert.equal(scope.getComposition().bento.gap, 30);
  assert.ok(scope.undo());
  assert.notEqual(scope.getComposition().bento.gap, 30);
  assert.ok(scope.redo());
  assert.ok(scope.redo());
  assert.deepEqual(placedScapes(scope.getComposition()), [night]);
});

test('a refused published scape leaves nothing behind on this device', () => {
  const { root, scope, night, resolution } = otherDevice();
  const card = scope.getCells().find(cell => cell.tile);
  assert.throws(() => place(scope, card.id, night), /already shows something/);
  assert.equal(root.listCompositions().length, 1);
  while (root.listCompositions().length < MAX_COMPOSITIONS) root.createComposition('Study');
  scope.release();
  root.switchComposition(LANDING_ID);
  const full = createCompositionEditorScope(root, { publication: () => resolution });
  assert.throws(() => place(full, freeCell(full), night), /up to 30/);
  assert.equal(root.listCompositions().length, MAX_COMPOSITIONS);
});

test('loops through scapes that are only published are refused, and a draft wins from its published version', () => {
  const { root, waves, night } = fixture();
  placeOn(root, night, waves);
  const resolution = { status: 'RESOLVED', document: publish(root, [LANDING_ID, night]) };
  root.deleteCompositions([night]);
  root.switchComposition(waves);
  root.renameComposition('Waves again');
  const scope = createCompositionEditorScope(root, { publication: () => resolution });
  assert.match(placeableScapes(scope).find(item => item.id === night).reason, /already shows this scape/);
  assert.throws(() => place(scope, freeCell(scope), night), /already shows this scape/);
  assert.deepEqual(scope.listScapes().filter(item => item.id === waves), [{ id: waves, name: 'Waves again' }]);
});

test('the shelf can tell an empty publication from one that is loading or unreadable', () => {
  const { root } = fixture();
  let resolution;
  const scope = createCompositionEditorScope(root, { publication: () => resolution });
  const statusOf = value => { resolution = value; return scope.getPublished().status; };
  assert.equal(statusOf({ status: 'LOADING' }), 'loading');
  assert.equal(statusOf({ status: 'INVALID' }), 'failed');
  assert.equal(statusOf({ status: 'UNAVAILABLE', address: profile }), 'ready');
});

test('a scape that is only published shows once the publication arrives', () => {
  const { root, resolution, night } = otherDevice();
  let arrived = { status: 'LOADING' };
  const scope = createCompositionEditorScope(root, { publication: () => arrived });
  const before = scope.getPublished();
  assert.equal(scope.getPublished(), before, 'nothing to draw again while nothing arrived');
  assert.equal(scope.readComposition(night), null);
  arrived = resolution;
  assert.notEqual(scope.getPublished(), before);
  assert.equal(scope.readComposition(night).name, 'Night');
});

// A new device, or a cleared browser: the publication has a page with a scape on it, this device has neither.
function emptyDevice() {
  const first = fixture();
  placeOn(first.root, LANDING_ID, first.waves);
  const document = publish(first.root, [LANDING_ID]);
  const data = new Map();
  const root = createStudioDraftStore({ profileAddress: profile, storage: { getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) } });
  return { ...first, root, document, resolution: { status: 'RESOLVED', document } };
}
const local = root => ({ kind: 'local', profileAddress: profile,
  entries: root.listCompositions().map(item => root.readComposition(item.id)) });

test('the Studio overview finds a scape on a page also when it is only published, and its draft wins', () => {
  const { root, document, waves } = emptyDevice();
  const published = publishedPresentationSnapshot(document);
  const tile = published.entries.find(item => item.id === LANDING_ID).draft.links[0].source;
  assert.equal(resolvePresentationSource(local(root), tile).status, 'unavailable');
  assert.equal(resolvePresentationSource(studioPresentationSnapshot(local(root), published), tile).entry.name, 'Waves');
  const draft = { id: waves, name: 'Waves again', draft: {} };
  const both = studioPresentationSnapshot({ ...local(root), entries: [draft] }, published);
  assert.equal(resolvePresentationSource(both, tile).entry, draft);
  assert.equal(both.entries.filter(item => item.id === waves).length, 1);
});

test('publishing a page from a new device keeps the scape on it, also without a draft of that scape', () => {
  const { root, document, resolution, waves } = emptyDevice();
  openStudioSpace(root, LANDING_ID, resolution);
  assert.ok(root.listCompositions().some(item => item.id === waves), 'opening the page brings its scape along');
  const candidates = candidatesOf(root).map(item => item.id === LANDING_ID ? { ...item, name: 'Changed' } : item);
  for (const available of [candidates, candidates.filter(item => item.id !== waves)]) {
    const next = buildCompositionPublication({ candidates: available, selectedIds: [LANDING_ID], previousDocument: document });
    const page = next.compositions.find(item => item.id === LANDING_ID);
    assert.equal(page.name, 'Changed');
    assert.deepEqual(placedScapes(publishedPresentationSnapshot(next).entries.find(item => item.id === LANDING_ID).draft), [waves]);
    assert.deepEqual(next.compositions.find(item => item.id === waves), document.compositions.find(item => item.id === waves));
  }
  const withoutScape = { ...document, compositions: document.compositions.filter(item => ![waves, LANDING_ID].includes(item.id)) };
  assert.throws(() => buildCompositionPublication({ candidates: candidates.filter(item => item.id !== waves),
    selectedIds: [LANDING_ID], previousDocument: withoutScape }), /not in this publication/, 'a page is refused rather than published without its scape');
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

test('a tile in Studio leaves out private works, like the published page', () => {
  const { root, waves } = fixture();
  const scape = root.readComposition(waves), [hidden, ...shown] = scape.draft.shapes;
  const draft = { ...scape.draft, shapes: [{ ...hidden, visibility: 'PRIVATE' }, ...shown] };
  assert.deepEqual(asVisitorsSeeIt({ ...scape, draft }).draft.shapes.map(item => item.id), shown.map(item => item.id));
});

test('the work on a door survives publication and leaves with its scape', () => {
  const { root, waves, night } = fixture();
  edit(root, LANDING_ID, scope => {
    const cell = freeCell(scope);
    place(scope, cell, waves);
    scope.editBento('cellScapeWork', [cell, 'image:chosen'], scope.getGeneration());
    const chosen = () => scope.getCells().find(item => item.id === cell).scapeWork;
    assert.equal(chosen(), 'image:chosen');
    const document = publish(root, [LANDING_ID, waves]);
    const page = publishedPresentationSnapshot(document).entries.find(entry => entry.id === LANDING_ID);
    assert.equal(page.draft.cells.find(item => item.id === cell).scapeWork, 'image:chosen');
    place(scope, cell, night);
    assert.equal(chosen(), undefined);
  });
});

test('a folder frames the work on its tile, and another work or a visitor page never gets a wrong frame', () => {
  const { root, waves } = fixture(), crop = { x: .25, y: .5, zoom: .5 };
  edit(root, LANDING_ID, scope => {
    const cell = freeCell(scope), run = (action, ...values) => scope.editBento(action, [cell, ...values], scope.getGeneration());
    const tile = () => scope.getCells().find(item => item.id === cell);
    place(scope, cell, waves);
    assert.throws(() => run('cellScapeView', crop));
    run('cellScapeWork', 'image:chosen');
    assert.throws(() => run('cellScapeView', { left: 0, top: 0, width: 640, height: 360 }));
    assert.throws(() => run('cellScapeView', { ...crop, zoom: 9 }));
    run('cellScapeView', 'fit');
    run('cellScapeView', crop);
    run('cellScapeColor', '#ff2d8a');
    const document = publish(root, [LANDING_ID, waves]);
    assertValidProfileDocument(document);
    const published = publishedPresentationSnapshot(document).entries.find(entry => entry.id === LANDING_ID).draft.cells.find(item => item.id === cell);
    assert.deepEqual([published.scapeView, published.scapeColor], [crop, '#ff2d8a']);
    run('merge', 'right');
    assert.deepEqual([tile().scapeView, tile().scapeWork], [crop, 'image:chosen']);
    run('cellScapeWork', 'image:other');
    assert.deepEqual([tile().scapeView, tile().scapeColor, tile().scapeWork], [undefined, '#ff2d8a', 'image:other']);
  });
});

test('a scape framed before it became a folder still opens', () => {
  const { root, waves } = fixture();
  const cell = placeFramed(root, waves);
  const draft = root.readComposition(LANDING_ID).draft;
  const folder = { ...draft, cells: draft.cells.map(item => item.id === cell ? { ...item, scapeWork: 'image:chosen' } : item) };
  assert.equal(validCompositionArtwork(folder), true);
});
function placeFramed(root, scape) {
  return edit(root, LANDING_ID, scope => {
    const cell = freeCell(scope);
    place(scope, cell, scape);
    scope.editBento('cellScapeView', [cell, { left: 0, top: 0, width: 640, height: 360 }], scope.getGeneration());
    return cell;
  });
}
