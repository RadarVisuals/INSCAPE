import test from 'node:test';
import assert from 'node:assert/strict';
import { describedWork, detailsSources, pointedWork, setCompositionCellDetails, setCompositionCellStrips, shownWork, stripWorks, workStats, workTraits } from './nftDetails.js';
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

test('a details cell following a strips cell shows the picked work, the first until one is picked', () => {
  const strips = { ...composition, cells: [{ id: 'shape:gallery', members: ['image:a', 'image:b'], strips: true }, composition.cells[1]] };
  assert.deepEqual(stripWorks(strips, strips.cells[0]).map(item => item.id), ['image:a', 'image:b']);
  const info = { id: 'shape:info', members: [], details: 'shape:gallery' };
  assert.equal(describedWork(strips, info, {}).name, 'First');
  assert.equal(describedWork(strips, info, {}, null, { 'shape:gallery': 'image:b' }).name, 'Second');
  assert.equal(describedWork(strips, info, {}, null, { 'shape:gallery': 'image:gone' }).name, 'First');
});

test('strips exclude pages, a tile and details', () => {
  assert.throws(() => setCompositionCellStrips(composition, 'shape:gallery', true), /slides/);
  const plain = { ...composition, cells: [{ id: 'shape:gallery', members: ['image:a'] }, { id: 'shape:info', members: [], tile: 'profile' }] };
  assert.equal(setCompositionCellStrips(plain, 'shape:gallery', true).cells[0].strips, true);
  assert.deepEqual(setCompositionCellStrips(plain, 'shape:info', true).cells[1], { id: 'shape:info', members: [], strips: true });
  const off = setCompositionCellStrips(setCompositionCellStrips(plain, 'shape:gallery', true), 'shape:gallery', false);
  assert.equal(off.cells[0].strips, undefined);
  const detailed = setCompositionCellDetails(setCompositionCellStrips(plain, 'shape:info', true), 'shape:info', 'shape:gallery');
  assert.equal(detailed.cells[1].strips, undefined);
  assert.equal(setCompositionCellTile(setCompositionCellStrips(plain, 'shape:gallery', true), 'shape:gallery', null).cells[0].strips, undefined);
});

test('Burnt Pix figures read as stats, apart from the other traits', () => {
  const burnt = { attributes: [{ key: 'Iterations', type: 'number', value: 420000 }, { key: 'GasUsed', type: 'string', value: '5.07B' },
    { key: 'FeesBurnt', type: 'string', value: '515.00mLYX' }, { key: 'TipsPaid', type: 'string', value: '107.27µLYX' }, { key: 'Eyes', value: 'Violet' }] };
  assert.deepEqual(workStats(burnt), [{ name: 'Iterations', value: '420,000' }, { name: 'Fees burnt', value: '515.00 mLYX' },
    { name: 'Gas used', value: '5.07B' }, { name: 'Tips paid', value: '107.27 µLYX' }]);
  assert.deepEqual(workTraits(burnt), [{ name: 'Eyes', value: 'Violet' }]);
  assert.deepEqual(workStats({ attributes: [{ key: 'Eyes', value: 'Violet' }] }), []);
});

test('a click on a cell points at one work, or at none when it could be several', () => {
  const image = id => ({ id, artwork: { asset: { name: id } } });
  const page = { imageModules: ['image:a', 'image:b', 'image:c'].map(image) };
  const pointed = (cell, positions = {}, picks = {}) => pointedWork(page, { id: 'shape:x', ...cell }, positions, picks)?.id;
  const members = ['image:a', 'image:b'];
  assert.equal(pointed({ members: ['image:a'] }), 'image:a');
  assert.equal(pointed({ members: [] }), undefined);
  assert.equal(pointed({ members }), undefined);
  assert.equal(pointed({ members, slides: [['image:b']] }, { 'shape:x': 1 }), 'image:b');
  assert.equal(pointed({ members, strips: true }), undefined);
  assert.equal(pointed({ members, strips: true }, {}, { 'shape:x': 'image:b' }), 'image:b');
});
