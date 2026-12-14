import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_TILE_LAYOUT, isValidProfileTileLayout } from './profileTileLayout.js';

test('the profile tile logo can sit in any corner, and nowhere unknown', () => {
  for (const logo of ['corner', 'top-left', 'bottom-left', 'bottom-right']) {
    assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, logo }), true);
  }
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, logo: 'middle' }), false);
});

test('a founder card may choose ink or its picture, and nothing else', () => {
  assert.equal(isValidProfileTileLayout(DEFAULT_PROFILE_TILE_LAYOUT), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'ink' }), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'picture' }), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'rainbow' }), false);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, extra: true }), false);
});
