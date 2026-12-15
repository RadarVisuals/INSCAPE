import test from 'node:test';
import assert from 'node:assert/strict';
import { describedWork, detailsSources, setCompositionCellDetails, shownWork, workTraits } from './nftDetails.js';
import { setCompositionCellTile } from './compositionBento.js';

const asset = name => ({ stableAssetId: name, name, attributes: [] });
const composition = {
  imageModules: [
    { id: 'image:a', artwork: { asset: asset('First') } },
    { id: 'image:b', artwork: { asset: asset('Second') } },
  ],
  cells: [
    { id: 'shape:gallery', members: ['image:a', 'image:b'], slides: [['image:b']], swipeLink: 'swipe:g' },
    { id: 'shape:info', members: [] },
  ],
};

test('a details cell describes the work its source shows on the current page', () => {
  const [gallery] = composition.cells;
  assert.equal(shownWork(composition, gallery, 0).name, 'First');
  assert.equal(shownWork(composition, gallery, 1).name, 'Second');
  const info = { id: 'shape:info', members: [], details: 'shape:gallery' };
  assert.equal(describedWork(composition, info, { 'swipe:g': 1 }).name, 'Second');
  assert.equal(describedWork(composition, { ...info, details: 'shape:gone' }, {}), null);
});

test('only other cells holding a work can be followed', () => {
  assert.deepEqual(detailsSources(composition, 'shape:info').map(cell => cell.id), ['shape:gallery']);
  assert.deepEqual(detailsSources(composition, 'shape:gallery'), []);
});

test('traits keep their order and leave out empty ones', () => {
  const traits = workTraits({ attributes: [{ key: 'Eyes', value: 'Violet' }, { key: 'Edition', value: 3 },
    { key: '', value: 'x' }, { key: 'Glow', value: true }, { key: 'Empty', value: ' ' }] });
  assert.deepEqual(traits, [{ name: 'Eyes', value: 'Violet' }, { name: 'Edition', value: '3' }, { name: 'Glow', value: 'Yes' }]);
});

test('a cell shows either details or a profile tile', () => {
  const tiled = setCompositionCellTile({ ...composition, cells: composition.cells }, 'shape:info', 'profile');
  const detailed = setCompositionCellDetails(tiled, 'shape:info', 'shape:gallery');
  assert.deepEqual(detailed.cells[1], { id: 'shape:info', members: [], details: 'shape:gallery' });
  assert.equal(setCompositionCellTile(detailed, 'shape:info', 'profile').cells[1].details, undefined);
  assert.equal(setCompositionCellDetails(detailed, 'shape:info', null).cells[1].details, undefined);
  assert.throws(() => setCompositionCellDetails(detailed, 'shape:info', 'shape:info'));
});
