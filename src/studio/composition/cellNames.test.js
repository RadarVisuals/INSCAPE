import test from 'node:test';
import assert from 'node:assert/strict';
import { deletionName, namedRecords, newCellName } from './cellNames.js';

const cell = (id, content = {}) => ({ id, members: [], ...content });
const image = (id, title, name = 'Image') => ({ id, name, artwork: { asset: { name: title, tokenId: title && '0x' + '4'.padStart(64, '0') } } });

test('a new cell takes the lowest number that is free', () => {
  assert.equal(newCellName([]), 'Cell 1');
  assert.equal(newCellName(['Cell 1', 'Cell 3', 'Title'].map(name => ({ name }))), 'Cell 2');
});

test('a numbered cell goes by what it shows, and a name of its own stays', () => {
  const draft = {
    shapes: ['Cell 1', 'Cell 5', 'Cell 5', 'Cell 7', 'Cell 7', 'Best one'].map((name, index) => ({ id: `shape:${index}`, name })),
    imageModules: [image('image:a', 'Creep'), image('image:b', null), image('image:c', 'Creep #9', 'My favourite')],
    texts: [],
    links: [{ id: 'link:x', source: { compositionId: 'composition:halo' } }],
    cells: [cell('shape:0'), cell('shape:1', { members: ['image:a'] }), cell('shape:2', { members: ['image:c', 'image:b'] }),
      cell('shape:3', { tile: 'profile' }), cell('shape:4', { content: 'link:x' }), cell('shape:5', { members: ['image:a'] })],
  };
  const names = Object.fromEntries(namedRecords(draft, [{ id: 'composition:halo', name: 'HALO' }]).map(item => [item.id, item.name]));
  assert.deepEqual(names, { 'image:a': 'Creep · #4', 'image:b': 'Image', 'image:c': 'My favourite', 'shape:0': 'Cell 1', 'shape:1': 'Creep · #4',
    'shape:2': 'My favourite +1', 'shape:3': 'Your card', 'shape:4': 'HALO', 'shape:5': 'Best one' });
});

test('the question before deleting says which works go along', () => {
  const names = new Map([['shape:a', 'Your series'], ['shape:b', 'Cell 2'], ['image:a', 'Creep']]);
  const cells = [cell('shape:a', { members: ['image:a', 'image:b'] }), cell('shape:b'), cell('shape:c', { members: ['image:c', 'text:a'] })];
  const question = (...ids) => deletionName(ids, cells, names);
  assert.equal(question('image:a'), 'Creep');
  assert.equal(question('image:a', 'image:b'), '2 layers');
  assert.equal(question('shape:b'), 'cell “Cell 2”');
  assert.equal(deletionName(['shape:d'], [cell('shape:d', { content: 'link:x' })], new Map([['shape:d', 'HALO']])), 'tile “HALO” (its scape stays)');
  assert.equal(deletionName(['shape:d'], [cell('shape:d', { content: 'link:x', scapeWork: 'image:x' })], new Map([['shape:d', 'HALO']])),
    'folder “HALO” from the page (its works stay in your Library)');
  assert.equal(question('shape:a'), 'cell “Your series” and its 2 works');
  assert.equal(question('shape:a', 'shape:b'), '2 cells and their 2 works');
  assert.equal(question('shape:a', 'shape:c'), '2 cells and everything inside');
});
