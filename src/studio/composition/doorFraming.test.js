import test from 'node:test';
import assert from 'node:assert/strict';
import { doorCrop } from './doorFraming.js';

const work = crop => ({ artwork: { crop } });

test('the work covers its tile until the maker frames it there', () => {
  assert.deepEqual(doorCrop(work(null)), { x: .5, y: .5, zoom: 1 });
  assert.deepEqual(doorCrop(work({ x: .2, y: .3, zoom: .4 })), { x: .2, y: .3, zoom: 1 });
  assert.equal(doorCrop(work(null), 'fit'), null);
  assert.deepEqual(doorCrop(work(null), { x: .5, y: .5, zoom: .5 }), { x: .5, y: .5, zoom: .5 });
});

test('a region of the scape, kept from before it was a folder, does not frame the work', () => {
  for (const view of ['fill', { left: 0, top: 0, width: 640, height: 360 }])
    assert.deepEqual(doorCrop(work(null), view), { x: .5, y: .5, zoom: 1 });
});
