import test from 'node:test';
import assert from 'node:assert/strict';
import { sameCreationCamera, spaceCreationPlacement } from './spaceCreationGeometry.js';

test('rectangle drawing removes camera pan and zoom in both drag directions', () => {
  const camera = { scale: .5, offset: { x: 50, y: -20 } };
  const forward = spaceCreationPlacement({ x: 100, y: 30 }, { x: 250, y: 130 }, camera, true);
  assert.deepEqual(forward, { position: { left: 100, top: 100 }, size: { width: 300, height: 200 } });
  assert.deepEqual(spaceCreationPlacement({ x: 250, y: 130 }, { x: 100, y: 30 }, camera, true), forward);
});
test('click keeps existing rectangle size; Text takes a place from a click and a box from a drag', () => {
  const camera = { scale: 1, offset: { x: 0, y: 0 } };
  assert.deepEqual(spaceCreationPlacement({ x: 100, y: 100 }, { x: 102, y: 102 }, camera, true).size, { width: 288, height: 288 });
  assert.deepEqual(spaceCreationPlacement({ x: 100, y: 100 }, { x: 102, y: 102 }, camera), { position: { left: 100, top: 100 } });
  assert.deepEqual(spaceCreationPlacement({ x: 100, y: 100 }, { x: 300, y: 160 }, camera),
    { position: { left: 100, top: 100 }, size: { width: 200, height: 60 } });
});
test('what is drawn past the edge of the canvas falls off without moving the rest', () => {
  const camera = { scale: 1, offset: { x: 0, y: 0 } };
  assert.deepEqual(spaceCreationPlacement({ x: 1900, y: 100 }, { x: 2200, y: 200 }, camera, true),
    { position: { left: 1900, top: 100 }, size: { width: 92, height: 100 } });
  assert.deepEqual(spaceCreationPlacement({ x: 2100, y: 100 }, { x: 2200, y: 200 }, camera, true),
    { position: { left: 1892, top: 100 }, size: { width: 100, height: 100 } }, 'a drawing beside the canvas moves onto it');
});
test('shape stays inside space bounds and changed cameras invalidate gestures', () => {
  const camera = { scale: .25, offset: { x: 0, y: 0 } };
  assert.deepEqual(spaceCreationPlacement({ x: -10, y: -20 }, { x: 2000, y: 2000 }, camera, true),
    { position: { left: 8, top: 8 }, size: { width: 1984, height: 3984 } });
  assert.equal(sameCreationCamera(camera, { ...camera, offset: { x: 1, y: 0 } }), false);
});
