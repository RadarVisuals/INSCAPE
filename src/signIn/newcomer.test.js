import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { isNewcomer, rememberSignIn } from './newcomer.js';

const before = globalThis.window;
beforeEach(() => { globalThis.window = {}; window.parent = window; });
afterEach(() => { globalThis.window = before; });

test('the introduction is for who never signed in on this device', () => {
  const saved = new Map();
  const storage = () => ({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) });
  assert.equal(isNewcomer(storage), true);
  rememberSignIn(storage);
  assert.equal(isNewcomer(storage), false);
});

test('without storage, or inside a LUKSO host, signing in comes at once', () => {
  const blocked = () => { throw new Error('blocked'); };
  assert.equal(isNewcomer(blocked), false);
  rememberSignIn(blocked);
  window.parent = {};
  assert.equal(isNewcomer(() => ({ getItem: () => null })), false);
});
