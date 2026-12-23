import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseProfileFit, profileForm, PROFILE_FIT_LEVELS } from './profileTileFit.js';

test('a tile lets go of only as much as it must', () => {
  assert.equal(chooseProfileFit(level => level >= 0), 0);
  assert.equal(chooseProfileFit(level => level >= 4), 4);
});

test('a tile too small for anything keeps the name alone', () => {
  assert.equal(chooseProfileFit(() => false), PROFILE_FIT_LEVELS - 1);
});

test('only a wide tile sets the text beside the name', () => {
  assert.equal(profileForm(794, 280), 'columns');
  assert.equal(profileForm(436, 330), 'columns');
  assert.equal(profileForm(300, 230), 'stack');
  assert.equal(profileForm(880, 750), 'stack');
  assert.equal(profileForm(440, 734), 'stack');
});
