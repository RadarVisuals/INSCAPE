import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE_TILE_LAYOUT } from './profileTileLayout.js';
import { cardLookFor, keepCardLook } from './cardLook.js';

const memory = () => {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
};
const page = (...cells) => ({ cells });
const look = { ...DEFAULT_PROFILE_TILE_LAYOUT, title: false, founderTempo: 75 };

test('a card that left the page comes back with its look', () => {
  const storage = memory();
  const withCard = page({ id: 'a', tile: 'profile', profileLayout: look }, { id: 'b' });
  const without = page({ id: 'a' }, { id: 'b' });
  keepCardLook(withCard, without, '0x1', 'page', storage);
  assert.deepEqual(cardLookFor(without, '0x1', 'page', storage), look);
  assert.equal(cardLookFor(without, '0x2', 'page', storage), undefined);
});

test('a card that moves to another cell keeps its look', () => {
  assert.equal(cardLookFor(page({ id: 'a', tile: 'profile', profileLayout: look }, { id: 'b' }), '0x1', 'page', memory()), look);
});

test('a plain card that leaves does not bring back an older look', () => {
  const storage = memory();
  keepCardLook(page({ id: 'a', tile: 'profile', profileLayout: look }), page({ id: 'a' }), '0x1', 'page', storage);
  keepCardLook(page({ id: 'a', tile: 'profile' }), page({ id: 'a' }), '0x1', 'page', storage);
  assert.equal(cardLookFor(page({ id: 'a' }), '0x1', 'page', storage), undefined);
});
