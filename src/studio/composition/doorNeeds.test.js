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
import { doorReason } from './doorNeeds.js';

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

test('one press makes a door, and the scape itself stays as it is', () => {
  const { root, waves } = fixture(1), before = root.readComposition(waves).draft;
  assert.equal(doorReason(root.readComposition(waves)), null);
  edit(root, LANDING_ID, scope => {
    scope.placeDoor(freeCell(scope), waves, scope.getGeneration());
    assert.equal(scope.getHistory().undo, 'Make it a folder');
  });
  assert.deepEqual(root.readComposition(waves).draft, before);
  assert.deepEqual(doorsOf(root).map(door => [door.name, door.count]), [['Waves', 1]]);
  edit(root, LANDING_ID, scope => scope.undo());
  assert.equal(doorsOf(root).length, 0);
});

test('a scape without works, or on a cell already in use, is refused and nothing changes', () => {
  const { root, waves } = fixture(0), before = root.readComposition(waves).draft;
  assert.match(doorReason(root.readComposition(waves)), /no works/);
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
