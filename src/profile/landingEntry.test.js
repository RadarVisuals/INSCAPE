import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryEntries, landingEntry } from './landingEntry.js';

test('the landing scape is the Profile page and stays out of the Gallery', () => {
  const work = { id: 'composition:a' }, landing = { id: 'composition:landing' };
  assert.equal(landingEntry({ entries: [work, landing] }), landing);
  assert.equal(landingEntry({ entries: [work] }), null);
  assert.equal(landingEntry(null), null);
  assert.deepEqual(galleryEntries([work, landing]), [work]);
});

test('a folder is not in the Gallery while the page that holds it is online', () => {
  const tile = (id, compositionId, rest) => ({ cell: { id, members: [], content: `link:${id}`, ...rest },
    link: { id: `link:${id}`, kind: 'source', source: { compositionId } } });
  const tiles = [tile('shape:a', 'composition:folder', { scapeWork: 'image:a' }), tile('shape:b', 'composition:shown')];
  const landing = { id: 'composition:landing', draft: { cells: tiles.map(item => item.cell), links: tiles.map(item => item.link) } };
  const [folder, shown, work] = ['folder', 'shown', 'work'].map(name => ({ id: `composition:${name}` }));
  assert.deepEqual(galleryEntries([folder, landing, shown, work]), [shown, work]);
  assert.deepEqual(galleryEntries([folder, work]), [folder, work]);
});
