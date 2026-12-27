import test from 'node:test';
import assert from 'node:assert/strict';
import { doorWork, pageDoors } from './doors.js';

const address = `0x${'a'.repeat(40)}`;
const frame = (left, top, width, height) => ({ left, top, width, height });
const image = id => ({ id, artwork: { asset: { name: id } } });

// Cells with one image each, side by side; `card` puts the profile card first.
function scape(works, { card = true } = {}) {
  const placed = works.map(({ id, width, slides }) => ({ id, slides, position: { left: 0, top: 0 }, width }));
  return {
    imageModules: placed.map(({ id, width }) => ({ ...image(id), width, height: 100 })),
    texts: [], shapes: [],
    canvas: { imageModules: placed.map(({ id, position }) => ({ id, open: true, position })), shapes: [], texts: [] },
    cells: [...(card ? [{ id: 'shape:card', members: [], tile: 'profile' }] : []),
      ...placed.map(({ id, slides }) => ({ id: `shape:${id}`, members: [id], ...(slides && { slides }) }))],
  };
}
const link = id => ({ id: `link:${id}`, kind: 'source', source: { profileAddress: address, compositionId: id }, destination: null });
function page(tiles) {
  return {
    cells: tiles.map(({ id, scapeWork }, index) => ({ id: `shape:${index}`, members: [], content: `link:${id}`, ...(scapeWork && { scapeWork }) })),
    links: tiles.map(({ id }) => link(id)),
    canvas: { shapes: tiles.map(({ left }, index) => ({ id: `shape:${index}`, open: true, frame: frame(left, 0, 100, 100) })) },
  };
}

test('a tile is a door once a work is chosen for it, and shows the largest in view when that work is gone', () => {
  const draft = scape([{ id: 'image:small', width: 100 }, { id: 'image:large', width: 300 },
    { id: 'image:hidden', width: 900, slides: [['image:hidden']] }]);
  assert.equal(doorWork(draft), null);
  assert.equal(doorWork(scape([]), 'image:gone'), null);
  assert.equal(doorWork(draft, 'image:small').id, 'image:small');
  assert.equal(doorWork(draft, 'image:gone').id, 'image:large');
});

test('an empty folder still has a door, without a work', () => {
  const [door] = pageDoors(page([{ id: 'composition:night', left: 0, scapeWork: 'image:gone' }]),
    [{ id: 'composition:night', name: 'Night', draft: scape([]) }]);
  assert.deepEqual(door, { id: 'composition:night', name: 'Night', count: 0, work: null });
});

test('only a scape with the profile card has a door, once, in reading order', () => {
  const entries = [
    { id: 'composition:night', name: 'Night', draft: scape([{ id: 'image:a', width: 100 }]) },
    { id: 'composition:waves', name: 'Waves', draft: scape([{ id: 'image:b', width: 100 }, { id: 'image:c', width: 200 }]) },
    { id: 'composition:plain', name: 'Plain', draft: scape([{ id: 'image:d', width: 100 }], { card: false }) },
  ];
  const doors = pageDoors(page([{ id: 'composition:night', left: 400, scapeWork: 'image:a' },
    { id: 'composition:plain', left: 200, scapeWork: 'image:d' }, { id: 'composition:waves', left: 0, scapeWork: 'image:b' },
    { id: 'composition:waves', left: 600, scapeWork: 'image:c' }]), entries);
  assert.deepEqual(doors.map(door => [door.name, door.count, door.work.id]),
    [['Waves', 2, 'image:b'], ['Night', 1, 'image:a']]);
});
