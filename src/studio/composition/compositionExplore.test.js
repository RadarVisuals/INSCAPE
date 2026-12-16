import test from 'node:test';
import assert from 'node:assert/strict';
import { clampCamera, zoomCamera, compositionDetails, RESTING } from './compositionExplore.js';

const artwork = { asset: { media: { url: 'ipfs://work', width: 2000, height: 1000 } }, transform: null, crop: null };
const work = (window, url = 'ipfs://work') => ({ artwork: { ...artwork, asset: { media: { ...artwork.asset.media, url } } }, window, alignment: undefined });

test('a camera keeps the cell covered and zooms about the point under the pointer', () => {
  const size = { width: 400, height: 200 };
  assert.deepEqual(clampCamera({ scale: 0.5, x: 30, y: 30 }, size), RESTING);
  const zoomed = zoomCamera(RESTING, 2, { x: 100, y: 50 }, size);
  assert.deepEqual(zoomed, { scale: 2, x: -100, y: -50 });
  assert.deepEqual(clampCamera({ scale: 2, x: -900, y: 10 }, size), { scale: 2, x: -400, y: 0 });
});

test('a cell showing a crop of the explored work turns the explorer to that crop', () => {
  // The explorer shows the whole work 800 x 400; the detail shows its top-right quarter.
  const explorer = { id: 'shape:big', opens: 'explore', frame: { left: 0, top: 0, width: 800, height: 400 } };
  const detail = { id: 'shape:detail', frame: { left: 1000, top: 0, width: 200, height: 100 } };
  const other = { id: 'shape:other', frame: { left: 1000, top: 200, width: 200, height: 100 } };
  const linked = { id: 'shape:linked', opens: { page: 'page:x' }, frame: { left: 1000, top: 400, width: 200, height: 100 } };
  const works = new Map([
    ['shape:big', work({ left: 0, top: 0, width: 800, height: 400 })],
    // The detail's window is the whole work at 400 x 200, cropped by its cell to the top-right quarter.
    ['shape:detail', work({ left: 800, top: 0, width: 400, height: 200 })],
    ['shape:other', work({ left: 1000, top: 200, width: 200, height: 100 }, 'ipfs://other')],
    ['shape:linked', work({ left: 1000, top: 400, width: 200, height: 100 })],
  ]);
  const details = compositionDetails([explorer, detail, other, linked], works);
  assert.deepEqual([...details.keys()], ['shape:detail']);
  assert.deepEqual(details.get('shape:detail'), { explorer: 'shape:big', camera: { scale: 2, x: -800, y: 0 } });
});
