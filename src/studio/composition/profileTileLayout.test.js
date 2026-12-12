import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_TILE_LAYOUT, isValidProfileTileLayout } from './profileTileLayout.js';

test('the profile tile logo can sit in any corner, and nowhere unknown', () => {
  for (const logo of ['corner', 'top-left', 'bottom-left', 'bottom-right']) {
    assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, logo }), true);
  }
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, logo: 'middle' }), false);
});
