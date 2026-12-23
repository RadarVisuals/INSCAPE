import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseProfileFit, PROFILE_FIT_LEVELS } from './profileTileFit.js';

// A fake tile: each arrangement has room from a given level on.
const room = needs => (layout, level) => level >= needs[layout];

test('a tile lets go of only as much as it must', () => {
  assert.deepEqual(chooseProfileFit(room({ stack: 0 }), 1), { layout: 'stack', level: 0 });
  assert.deepEqual(chooseProfileFit(room({ stack: 4 }), 1), { layout: 'stack', level: 4 });
});

test('a low, wide tile goes side by side unless stacking keeps more text', () => {
  assert.deepEqual(chooseProfileFit(room({ stack: 8, row: 2 }), 3), { layout: 'row', level: 2 });
  assert.deepEqual(chooseProfileFit(room({ stack: 2, row: 2 }), 3), { layout: 'row', level: 2 });
  assert.deepEqual(chooseProfileFit(room({ stack: 1, row: 4 }), 3), { layout: 'stack', level: 1 });
  assert.deepEqual(chooseProfileFit(room({ stack: 8, row: 2 }), 1), { layout: 'stack', level: 8 });
});

test('a tile a little wider than square stacks unless side by side keeps more', () => {
  assert.deepEqual(chooseProfileFit(room({ stack: 2, row: 2 }), 1.6), { layout: 'stack', level: 2 });
  assert.deepEqual(chooseProfileFit(room({ stack: 5, row: 2 }), 1.6), { layout: 'row', level: 2 });
});

test('a tile too small for anything keeps the name alone', () => {
  const none = () => false;
  assert.deepEqual(chooseProfileFit(none, 3), { layout: 'stack', level: PROFILE_FIT_LEVELS - 1 });
});

test('a very low strip never goes side by side', () => {
  assert.deepEqual(chooseProfileFit(room({ stack: 8, row: 2 }), 4, 120), { layout: 'stack', level: 8 });
  assert.deepEqual(chooseProfileFit(room({ stack: 8, row: 2 }), 4, 200), { layout: 'row', level: 2 });
});
