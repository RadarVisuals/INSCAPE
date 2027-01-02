import assert from 'node:assert/strict';
import test from 'node:test';
import { codeEdge } from './signInModalStyle.js';

test('the code is trimmed to its own edge, however many blocks it has', () => {
  for (const blocks of [45, 53, 57, 61, 65, 73]) {
    for (const margin of [0, 10, 42]) {
      const edge = codeEdge(320, margin, blocks);
      const side = 320 - 2 * edge;
      assert.ok(edge >= margin);
      assert.ok(side >= blocks * Math.floor((320 - 2 * margin) / blocks), `${blocks}`);
      assert.ok(side - blocks * Math.floor((320 - 2 * margin) / blocks) < 2, `${blocks}`);
    }
  }
});
