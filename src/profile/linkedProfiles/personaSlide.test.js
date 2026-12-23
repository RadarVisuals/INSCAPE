import test from 'node:test';
import assert from 'node:assert/strict';
import { areLinkedProfiles, wayOut } from './personaSlide.js';
import { rememberConfirmedLinks } from './confirmedLinks.js';

const view = { left: 0, top: 0, right: 1400, bottom: 900 };
const card = { left: 30, top: 660, right: 490, bottom: 860 };

test('a tile leaves by the shortest way out of view', () => {
  const portrait = { left: 30, top: 80, right: 490, bottom: 660 };
  assert.deepEqual(wayOut(portrait, card, view), { x: -490, y: 0 });
});

test('a tile never crosses the card on its way out', () => {
  const beside = { left: 490, top: 80, right: 800, bottom: 860 };
  // Left is shortest, but the card is there.
  assert.deepEqual(wayOut(beside, card, view), { x: 0, y: 820 });
});

test('only confirmed links count as the same maker', () => {
  const own = `0x${'a'.repeat(40)}`, other = `0x${'b'.repeat(40)}`;
  assert.equal(areLinkedProfiles(own, other), false);
  rememberConfirmedLinks(own, [other]);
  assert.equal(areLinkedProfiles(own, other.toUpperCase().replace('0X', '0x')), true);
});
