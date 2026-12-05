import test from 'node:test';
import assert from 'node:assert/strict';
import { hungDraft } from './hungDraft.js';

test('hanging a work changes only its place and size', () => {
  const draft = { imageModules: [{ id: 'a', width: 100, height: 50 }, { id: 'b', width: 10, height: 10 }],
    canvas: { area: { left: 0, top: 0, width: 600, height: 200 }, imageModules: [{ id: 'a', open: true, position: { left: 1, top: 2 } }] } };
  const hung = hungDraft(draft, 'a', { left: 40, top: 60, width: 200, height: 100 });
  assert.deepEqual(hung.imageModules, [{ id: 'a', width: 200, height: 100 }, { id: 'b', width: 10, height: 10 }]);
  assert.deepEqual(hung.canvas.imageModules, [{ id: 'a', open: true, position: { left: 40, top: 60 } }]);
  assert.deepEqual(hung.canvas.area, draft.canvas.area);
  assert.deepEqual(hungDraft(draft, 'b', { left: 5, top: 6, width: 10, height: 10 }).canvas.imageModules[1], { id: 'b', open: true, position: { left: 5, top: 6 } });
});
