import assert from 'node:assert/strict';
import test from 'node:test';
import { firstStepsProgress } from './firstSteps.js';

const landing = images => JSON.stringify({
  compositions: [
    { id: 'composition:main', content: { imageModules: [{ id: 'image:a' }] } },
    { id: 'composition:landing', content: { imageModules: images } },
  ],
});

test('a new profile has done no first steps', () => {
  assert.deepEqual(firstStepsProgress({ library: null, compositions: null }), { library: false, profilePage: false });
});

test('the Library step is done once the Library holds a work, also inside a folder', () => {
  assert.equal(firstStepsProgress({ library: JSON.stringify({ curatedAssetIds: [], folders: [] }) }).library, false);
  assert.equal(firstStepsProgress({ library: JSON.stringify({ curatedAssetIds: ['asset:1'] }) }).library, true);
  const folder = { folders: [{ id: 'f', assetIds: ['asset:2'] }] };
  assert.equal(firstStepsProgress({ library: JSON.stringify(folder) }).library, true);
});

test('the Profile page step needs a work on the Profile page, not on another scape', () => {
  assert.equal(firstStepsProgress({ compositions: landing([]) }).profilePage, false);
  assert.equal(firstStepsProgress({ compositions: landing([{ id: 'image:b' }]) }).profilePage, true);
});

test('unreadable rows count as not done', () => {
  assert.deepEqual(firstStepsProgress({ library: '{', compositions: 'nope' }), { library: false, profilePage: false });
});
