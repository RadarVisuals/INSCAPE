import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createStudioComposition } from '../saving/domain/studioComposition.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { pageDoors } from '../../profile/doors.js';
import { createCompositionExample } from './compositionExample.js';
import { cellIsFree, compositionModuleWindow } from './compositionEditorDocument.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { doorNeeds } from './doorNeeds.js';
import { withWaitingPage } from './scapeTiles.js';
import { addFirstWork } from './firstWork.js';
import { compositionPublicationCandidates, compositionPublicationChanges } from '../../publication/domain/compositionPublication.js';

const profile = '0x' + '6'.repeat(40);
const { artwork } = createCompositionExample().imageModules[0];

function edit(root, id, change) {
  root.switchComposition(id);
  const scope = createCompositionEditorScope(root);
  try { return change(scope); } finally { scope.release(); }
}

// A Profile page, and a scape with a grid without a card, whose
// first `works` cells hold a work.
function fixture(works) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage });
  const waves = root.createComposition('Waves', { start: 'contents' });
  edit(root, waves, scope => {
    const card = scope.getCells().find(cell => cell.tile);
    if (card) scope.editBento('cellTile', [card.id, null], scope.getGeneration());
    for (const cell of scope.getCells().slice(0, works)) {
      const { left, top, width, height } = compositionModuleWindow(scope.getComposition(), cell.id);
      addImageModule(scope, profile, { cellId: cell.id, artwork, position: { left, top }, size: { width, height } });
    }
  });
  root.createLanding();
  root.switchComposition(LANDING_ID);
  const { version, ...grid } = createStudioComposition('contents');
  assert.ok(root.commitCompletedOperation({ ...root.getDraft(), ...grid }, { expectedGeneration: root.getGeneration() }));
  return { root, waves, storage };
}
const freeCell = scope => scope.getCells().find(cellIsFree).id;
const doorsOf = root => pageDoors(root.readComposition(LANDING_ID).draft, [root.readComposition(root.listCompositions().find(item => item.name === 'Waves').id)]);
const cardOf = draft => draft.cells.find(cell => cell.tile === 'profile');

test('one press makes a door, and the profile card takes an empty cell of the scape', () => {
  const { root, waves } = fixture(1), before = root.readComposition(waves).draft;
  assert.equal(doorNeeds(root.readComposition(waves)).card, 'cell');
  edit(root, LANDING_ID, scope => {
    scope.placeDoor(freeCell(scope), waves, scope.getGeneration());
    assert.equal(scope.getHistory().undo, 'Add a page');
  });
  const after = root.readComposition(waves).draft;
  assert.equal(after.cells.length, before.cells.length);
  assert.ok(cellIsFree(before.cells.find(cell => cell.id === cardOf(after).id)));
  assert.deepEqual(after.imageModules, before.imageModules);
  assert.deepEqual(doorsOf(root).map(door => [door.name, door.count]), [['Waves', 1]]);
});

test('a scape without an empty cell only changes once its maker agrees to a column, and keeps every work', () => {
  const { root, waves } = fixture(16), before = root.readComposition(waves).draft;
  assert.equal(doorNeeds(root.readComposition(waves)).card, 'column');
  edit(root, LANDING_ID, scope => {
    const cell = freeCell(scope);
    assert.throws(() => scope.placeDoor(cell, waves, scope.getGeneration()), /no empty cell/);
    assert.deepEqual(root.readComposition(waves).draft, before);
    scope.placeDoor(cell, waves, scope.getGeneration(), undefined, { addColumn: true });
  });
  const after = root.readComposition(waves).draft, card = cardOf(after);
  assert.equal(after.cells.length, before.cells.length + 1);
  assert.deepEqual(card.members, []);
  assert.deepEqual(after.imageModules.map(image => image.id), before.imageModules.map(image => image.id));
  for (const cell of before.cells) {
    assert.deepEqual(after.cells.find(item => item.id === cell.id).members, cell.members);
    const [room, work] = [cell.id, cell.members[0]].map(id => compositionModuleWindow(after, id));
    assert.ok(work.left >= room.left - 1 && work.left + work.width <= room.left + room.width + 1, 'its work moved along');
  }
  assert.equal(doorsOf(root).length, 1);
  edit(root, waves, scope => {
    assert.equal(scope.getHistory().undo, 'Give the profile card a place');
    assert.ok(scope.undo());
    assert.deepEqual(scope.getComposition().cells, before.cells);
    assert.deepEqual(scope.getComposition().canvas, before.canvas);
    assert.ok(scope.redo());
    assert.deepEqual(scope.getComposition().canvas, after.canvas);
  });
});

test('a scape without works, or on a cell already in use, is refused and nothing changes', () => {
  const { root, waves } = fixture(0), before = root.readComposition(waves).draft;
  assert.match(doorNeeds(root.readComposition(waves)).reason, /no works/);
  edit(root, LANDING_ID, scope => {
    assert.throws(() => scope.placeDoor(freeCell(scope), waves, scope.getGeneration()), /no works/);
  });
  const full = fixture(1), draft = full.root.readComposition(full.waves).draft;
  edit(full.root, LANDING_ID, scope => {
    const card = scope.getCells().find(cell => cell.tile);
    assert.throws(() => scope.placeDoor(card.id, full.waves, scope.getGeneration()), /already shows something/);
  });
  assert.deepEqual(full.root.readComposition(full.waves).draft, draft);
  assert.deepEqual(root.readComposition(waves).draft, before);
});

test('undo on the page takes the door away, and undo on the scape its card and then its own steps', () => {
  const { root, waves } = fixture(2);
  edit(root, LANDING_ID, scope => {
    scope.placeDoor(freeCell(scope), waves, scope.getGeneration());
    scope.undo();
  });
  assert.equal(doorsOf(root).length, 0);
  assert.ok(cardOf(root.readComposition(waves).draft));
  edit(root, waves, scope => {
    assert.ok(scope.undo());
    assert.equal(cardOf(scope.getComposition()), undefined);
    assert.equal(scope.getComposition().imageModules.length, 2);
    assert.ok(scope.undo());
    assert.equal(scope.getComposition().imageModules.length, 1);
  });
});

test('a cell with only private work is not empty, and camera points are counted for the question', () => {
  const { root, waves } = fixture(16);
  edit(root, waves, scope => {
    const draft = scope.getDraft();
    draft.imageModules[0].visibility = 'PRIVATE';
    draft.cameraPoints = { startId: null, points: [{ id: 'camera-point:a', name: 'Eye', visibility: 'PUBLIC', view: { left: 0, top: 0, width: 100, height: 100 } }] };
    assert.ok(scope.commitCompletedOperation(draft, { expectedGeneration: scope.getGeneration() }));
  });
  assert.deepEqual(doorNeeds(root.readComposition(waves)), { card: 'column', loses: { points: 1, texts: 0 } });
});

test('a page made from the Profile page opens with its first work, and undo there takes it off again', () => {
  const { root } = fixture(1);
  const cellId = edit(root, LANDING_ID, freeCell);
  const id = root.createComposition('Tides', { start: 'series-page', placeOn: { id: LANDING_ID, label: 'Add a page',
    change: (page, made) => withWaitingPage(page, cellId, { profileAddress: profile, compositionId: made }) } });
  const doors = () => pageDoors(root.readComposition(LANDING_ID).draft, [root.readComposition(id)]);
  assert.deepEqual(doors(), []);
  const waiting = () => compositionPublicationChanges(compositionPublicationCandidates({ record: root.getBackupSnapshot(), assetRecords: new Map() }), null)
    .find(item => item.id === LANDING_ID).emptyPages;
  assert.deepEqual(waiting(), ['Tides'], 'the maker reads this before publishing');
  edit(root, id, scope => {
    const series = scope.getCells().find(cell => cell.strips);
    assert.equal(scope.getCells().find(cell => cell.details).details, series.id);
    const { left, top, width, height } = compositionModuleWindow(scope.getComposition(), series.id);
    addImageModule(scope, profile, { cellId: series.id, artwork, position: { left, top }, size: { width, height } });
  });
  assert.deepEqual(doors().map(door => [door.name, door.count]), [['Tides', 1]]);
  assert.deepEqual(waiting(), []);
  edit(root, LANDING_ID, scope => assert.ok(scope.undo()));
  assert.deepEqual(doors(), []);
});

test('a new page that cannot be saved leaves no scape and no tile behind', () => {
  const { root, storage } = fixture(1);
  const cellId = edit(root, LANDING_ID, freeCell), before = root.getBackupSnapshot();
  storage.setItem = () => { throw new Error('full'); };
  assert.equal(root.createComposition('Tides', { start: 'series-page', placeOn: { id: LANDING_ID, label: 'Add a page',
    change: (page, made) => withWaitingPage(page, cellId, { profileAddress: profile, compositionId: made }) } }), false);
  assert.deepEqual(root.getBackupSnapshot(), before);
  assert.equal(root.getCompositionId(), LANDING_ID);
});

test('a page made with a work already chosen shows that work on its tile', () => {
  const { root } = fixture(1);
  const cellId = edit(root, LANDING_ID, freeCell);
  const id = root.createComposition('Tides', { start: 'series-page', placeOn: { id: LANDING_ID, label: 'Add a page',
    change: (page, made) => withWaitingPage(page, cellId, { profileAddress: profile, compositionId: made }) } });
  const work = edit(root, id, scope => addFirstWork(scope, artwork));
  assert.deepEqual(root.readComposition(id).draft.cells.find(cell => cell.strips).members, [work]);
  assert.deepEqual(pageDoors(root.readComposition(LANDING_ID).draft, [root.readComposition(id)]).map(door => [door.name, door.work.id]), [['Tides', work]]);
});
