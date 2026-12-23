import test from 'node:test';
import assert from 'node:assert/strict';
import { pressTravelled } from './press.js';

test('only a press that stayed in place counts as a click', () => {
  assert.equal(pressTravelled({ x: 10, y: 10 }, { x: 13, y: 14 }), false);
  assert.equal(pressTravelled({ x: 10, y: 10 }, { x: 30, y: 10 }), true);
  assert.equal(pressTravelled(null, { x: 0, y: 0 }), true);
});
