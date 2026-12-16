import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_TILE_LAYOUT, isValidProfileTileLayout, showsFounderCard } from './profileTileLayout.js';

test('a page saved with the logo in a corner still opens, and nowhere unknown', () => {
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

test('a founder card sets its smoke and rim light from 0 to 100', () => {
  const layout = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderStrength: 0, founderEdge: 100 };
  assert.equal(isValidProfileTileLayout(layout), true);
  assert.equal(isValidProfileTileLayout({ ...layout, founderStrength: 101 }), false);
  assert.equal(isValidProfileTileLayout({ ...layout, founderEdge: 2.5 }), false);
});

test('a founder can choose plasma or lava, and their own two colours', () => {
  const own = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'plasma', founderColours: 'custom',
    founderAccent: '#7a2cff', founderSecond: '#2A0A4A' };
  assert.equal(isValidProfileTileLayout(own), true);
  assert.equal(isValidProfileTileLayout({ ...own, founderLook: 'lava' }), true);
  assert.equal(isValidProfileTileLayout({ ...own, founderColours: 'rainbow' }), false);
  assert.equal(isValidProfileTileLayout({ ...own, founderAccent: 'purple' }), false);
});

test('a founder can turn the founder card off, and it shows when left out', () => {
  const off = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderCard: false };
  assert.equal(isValidProfileTileLayout(off), true);
  assert.equal(isValidProfileTileLayout({ ...off, founderCard: 'no' }), false);
  assert.equal(showsFounderCard(off), false);
  assert.equal(showsFounderCard(DEFAULT_PROFILE_TILE_LAYOUT), true);
  assert.equal(showsFounderCard(undefined), true);
});
