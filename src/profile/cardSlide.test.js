import test from 'node:test';
import assert from 'node:assert/strict';
import { slideRules, wayOut } from './cardSlide.js';
import { areLinkedProfiles, rememberConfirmedLinks } from './linkedProfiles/confirmedLinks.js';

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

test('a door travels when both pages show it, and leaves or fades when only one does', () => {
  const door = (name, tile, size) => ({ name, tile, size, corners: '4px', x: 10, y: 0 });
  const page = doors => ({ tiles: [], doors, corners: '4px' });
  const rules = slideRules(page([door('both', true, 900), door('gone', true, 400)]), page([door('both', false, 90), door('new', false, 90)]));
  assert.match(rules, /-group\(both\)[^}]*560ms/);
  assert.match(rules, /-old\(gone\)[^}]*slide-tile-leave/);
  assert.match(rules, /-new\(new\)[^}]*slide-fade-in/);
  assert.doesNotMatch(rules, /slide-tile-(leave|arrive)[^}]*both\(/);
});
