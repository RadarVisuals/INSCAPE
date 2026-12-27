import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { pageDoors } from '../../profile/doors.js';
import { compositionPublicationCandidates, compositionPublicationChanges } from '../../publication/domain/compositionPublication.js';
import { createCompositionExample } from './compositionExample.js';
import { setCompositionCellTile } from './compositionBento.js';
import { cellIsFree } from './compositionEditorDocument.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { restoreMenus } from './doorNeeds.js';
import { folderWorks } from './folderWorks.js';
import prepareSpacePreview from '../editor/prepareSpacePreview.js';

const profile = '0x' + '6'.repeat(40);
const { artwork } = createCompositionExample().imageModules[0];
const works = (...names) => names.map(name => ({ ...artwork, id: `artwork:${name}`, asset: { ...artwork.asset, name, media: { ...artwork.asset.media, url: `${artwork.asset.media.url}?${name}` } } }));

// A Profile page that is open, with a folder of three works on it.
function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  root.createLanding();
  root.switchComposition(LANDING_ID);
  const { version, ...grid } = createStudioComposition('contents');
  assert.ok(root.commitCompletedOperation({ ...root.getDraft(), ...grid }, { expectedGeneration: root.getGeneration() }));
  const page = createCompositionEditorScope(root), cellId = page.getCells().find(cellIsFree).id;
  const id = page.folders.create(cellId, works('one', 'two', 'three'));
  const inFolder = () => folderWorks(root.readComposition(id).draft);
  return { root, storage, page, cellId, id, inFolder, names: () => inFolder().map(work => work.artwork.asset.name),
    doors: () => pageDoors(page.getComposition(), [root.readComposition(id)].filter(Boolean)) };
}

test('a new folder is on its tile at once, while the Profile page stays open', () => {
  const { root, page, doors, inFolder } = fixture();
  assert.equal(root.getCompositionId(), LANDING_ID);
  assert.ok(page.isCurrent());
  assert.deepEqual(doors().map(door => [door.name, door.count, door.work.id]), [['Folder 1', 3, inFolder()[0].id]]);
  assert.equal(page.getHistory().undo, 'Add a folder');
});

test('undo takes a new name back, then the new folder; redo brings both back, but never over a folder that was worked on', () => {
  const { root, page, cellId, id, names } = fixture();
  page.folders.rename(cellId, 'Tides');
  assert.equal(page.getHistory().undo, 'Rename the folder');
  assert.ok(page.undo());
  assert.equal(root.readComposition(id).name, 'Folder 1');
  assert.ok(page.undo());
  assert.equal(root.readComposition(id), null);
  assert.ok(cellIsFree(page.getCells().find(cell => cell.id === cellId)));
  assert.ok(page.redo());
  assert.equal(root.readComposition(id).name, 'Folder 1');
  assert.ok(page.redo());
  assert.equal(root.readComposition(id).name, 'Tides');
  assert.deepEqual(names(), ['one', 'two', 'three']);
  root.updateSpaceContent(id, draft => ({ ...draft, bentoColor: '#112233' }), 'Color');
  assert.ok(page.undo() && page.undo());
  assert.equal(root.readComposition(id).name, 'Folder 1');
  assert.ok(cellIsFree(page.getCells().find(cell => cell.id === cellId)));
});

test('works go in, out and to another place, each as one step to undo on the page', () => {
  const { page, cellId, inFolder, names, doors } = fixture();
  page.folders.add(cellId, works('four', 'five'));
  page.folders.move(cellId, inFolder()[4].id, 0);
  assert.deepEqual(names(), ['five', 'one', 'two', 'three', 'four']);
  page.folders.remove(cellId, inFolder()[2].id);
  assert.deepEqual(names(), ['five', 'one', 'three', 'four']);
  for (const expected of [['five', 'one', 'two', 'three', 'four'], ['one', 'two', 'three', 'four', 'five'], ['one', 'two', 'three']]) {
    assert.ok(page.undo());
    assert.deepEqual(names(), expected);
  }
  assert.ok(page.redo());
  assert.deepEqual(names(), ['one', 'two', 'three', 'four', 'five']);
  assert.equal(doors()[0].work.artwork.asset.name, 'one');
});

test('the tile keeps its work while the order changes, and shows the next one when it is taken out', () => {
  const { page, cellId, inFolder, doors } = fixture();
  const front = () => doors()[0].work.artwork.asset.name;
  page.folders.move(cellId, inFolder()[0].id, 2);
  assert.equal(front(), 'one');
  page.folders.remove(cellId, inFolder()[2].id);
  assert.equal(front(), 'two');
  assert.ok(page.undo());
  assert.equal(front(), 'one');
});

test('an emptied folder stays on the page, and the maker reads that before publishing', () => {
  const { root, page, cellId, inFolder, names } = fixture();
  while (inFolder().length) page.folders.remove(cellId, inFolder()[0].id);
  const empty = () => compositionPublicationChanges(compositionPublicationCandidates({ record: root.getBackupSnapshot(), assetRecords: new Map() }), null)
    .find(item => item.id === LANDING_ID).emptyFolders;
  assert.deepEqual(empty(), ['Folder 1']);
  page.folders.add(cellId, works('new'));
  assert.deepEqual(names(), ['new']);
  assert.deepEqual(empty(), []);
});

test('a step on a folder that was changed inside since is not undone over that', () => {
  const { root, page, cellId, inFolder, id, names } = fixture();
  page.folders.remove(cellId, inFolder()[0].id);
  root.updateSpaceContent(id, draft => ({ ...draft, imageModules: draft.imageModules.map(image => ({ ...image, name: 'Mine' })) }), 'Rename');
  assert.equal(page.undo(), false);
  assert.deepEqual(names(), ['two', 'three']);
  assert.equal(page.getHistory().undo, null);
});

test('a folder that cannot be saved leaves nothing behind', () => {
  const { root, storage, page } = fixture(), before = root.getBackupSnapshot();
  storage.setItem = () => { throw new Error('full'); };
  assert.throws(() => page.folders.create(page.getCells().find(cellIsFree).id, works('a')), /could not be saved/);
  assert.deepEqual(root.getBackupSnapshot(), before);
});

test('the preview of a folder is the Profile page with that folder open, as it is on this device', async () => {
  const { root, id } = fixture();
  root.switchComposition(id);
  const { name, draft } = root.readComposition(id);
  const { entry, folderId, snapshot } = await prepareSpacePreview({
    current: () => true, activeWork: { id, name }, draft, canvas: draft.canvas,
    profileAddress: profile, publicationProfile: { name: 'Maker' }, store: root,
    library: { assetsById: new Map(), decodedDimensions: new Map(), records: [] },
  });
  assert.equal(entry.id, LANDING_ID);
  assert.equal(folderId, id);
  assert.equal(snapshot.entries.find(item => item.id === id).draft.imageModules.length, 3);
});

test('the menu of a folder stays, and a folder that lost it gets it back', () => {
  const { root, page, id: folder } = fixture();
  const draft = () => root.readComposition(folder).draft;
  const menu = () => draft().cells.find(cell => cell.tile === 'profile');
  const { id } = menu(), others = draft().cells.filter(cell => cell.id !== id);
  page.release();
  root.switchComposition(folder);
  const scope = createCompositionEditorScope(root);
  assert.throws(() => scope.editBento('cellTile', [id, null], scope.getGeneration()), /menu stays/);
  assert.throws(() => editArtworkLayers(scope, scope.getProfileAddress(), { type: 'delete', ids: [id] }, scope.getGeneration()), /menu stays/);
  scope.release();
  root.updateSpaceContent(folder, value => setCompositionCellTile(value, id, null), 'Remove the menu');
  assert.equal(menu(), undefined);
  restoreMenus(root, folder);
  assert.equal(menu().id, id);
  assert.deepEqual(draft().cells.filter(cell => cell.id !== id), others);
  const before = root.getGeneration();
  restoreMenus(root, folder);
  assert.equal(root.getGeneration(), before);
  // The Profile page puts back those of all its folders.
  root.updateSpaceContent(folder, value => setCompositionCellTile(value, id, null), 'Remove the menu');
  root.switchComposition(LANDING_ID);
  restoreMenus(root, LANDING_ID);
  assert.equal(menu().id, id);
});
