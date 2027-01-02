import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_TEXTS } from '../../profile/identity/domain/identityEdits.js';
import { canHide, DEFAULT_PROFILE_TILE_LAYOUT, hasFounderVeil, isValidProfileTileLayout, profileTileLayout, showsFounderCard,
  showsFounderMark } from './profileTileLayout.js';

test('a page published with settings the card no longer has still opens, and drops them on its next save', () => {
  const old = { ...DEFAULT_PROFILE_TILE_LAYOUT, alignY: 'bottom', alignX: 'center', logo: 'corner', logoSize: 100, nameSize: 140, textSize: 100,
    aliases: false, founderTempo: 75, founderEdge: 45, founderScale: 100, founderTwist: 0 };
  assert.equal(isValidProfileTileLayout(old), true);
  assert.equal(isValidProfileTileLayout({ ...old, nameSize: {} }), false);
  assert.deepEqual(profileTileLayout({ profileLayout: old }), { ...DEFAULT_PROFILE_TILE_LAYOUT, founderTempo: 75 });
});

test('a founder card may choose ink or its picture, and nothing else', () => {
  assert.equal(isValidProfileTileLayout(DEFAULT_PROFILE_TILE_LAYOUT), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'ink' }), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'picture' }), true);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'rainbow' }), false);
  assert.equal(isValidProfileTileLayout({ ...DEFAULT_PROFILE_TILE_LAYOUT, extra: true }), false);
});

test('a founder card sets its strength and tempo from 0 to 100', () => {
  const layout = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderStrength: 0, founderTempo: 100 };
  assert.equal(isValidProfileTileLayout(layout), true);
  assert.equal(isValidProfileTileLayout({ ...layout, founderStrength: 101 }), false);
  assert.equal(isValidProfileTileLayout({ ...layout, founderTempo: 2.5 }), false);
});

test('a founder can choose plasma or lava, and their own two colours', () => {
  const own = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'plasma', founderColours: 'custom',
    founderAccent: '#7a2cff', founderSecond: '#2A0A4A' };
  assert.equal(isValidProfileTileLayout(own), true);
  assert.equal(isValidProfileTileLayout({ ...own, founderLook: 'lava' }), true);
  assert.equal(isValidProfileTileLayout({ ...own, founderColours: 'rainbow' }), false);
  assert.equal(isValidProfileTileLayout({ ...own, founderAccent: 'purple' }), false);
});

test('a founder keeps the founder mark on a card like everyone\'s, until they turn it off', () => {
  const like = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderCard: false };
  assert.equal(showsFounderMark(like), true);
  assert.equal(showsFounderMark({ ...like, founderMark: false }), false);
  assert.equal(isValidProfileTileLayout({ ...like, founderMark: false }), true);
  assert.equal(isValidProfileTileLayout({ ...like, founderMark: 'no' }), false);
  const lines = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderLook: 'contours' };
  assert.equal(isValidProfileTileLayout(lines), true);
  const gradient = { ...lines, founderLook: 'gradient' };
  assert.equal(isValidProfileTileLayout(gradient), true);
  assert.deepEqual([undefined, lines, gradient, like].map(hasFounderVeil), [true, false, false, false]);
});

test('a founder can turn the founder card off, and it shows when left out', () => {
  const off = { ...DEFAULT_PROFILE_TILE_LAYOUT, founderCard: false };
  assert.equal(isValidProfileTileLayout(off), true);
  assert.equal(isValidProfileTileLayout({ ...off, founderCard: 'no' }), false);
  assert.equal(showsFounderCard(off), false);
  assert.equal(showsFounderCard(DEFAULT_PROFILE_TILE_LAYOUT), true);
  assert.equal(showsFounderCard(undefined), true);
});

test('every text of the card can be taken off it, except the name', () => {
  const texts = Object.keys(CARD_TEXTS);
  assert.deepEqual(texts.filter(field => !canHide(field)), ['name']);
});
