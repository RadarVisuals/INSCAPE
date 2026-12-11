import test from 'node:test';
import assert from 'node:assert/strict';
import { profileTileInk } from './profileTileInk.js';

test('the profile tile ink follows the colour the cell shows', () => {
  assert.equal(profileTileInk({ color: '#808080', opacity: 0.25 }, null), '#ecebe6', 'a faint fill on the dark field');
  assert.equal(profileTileInk({ color: '#808080', opacity: 0.25 }, '#f2efe9'), '#1b1b1a', 'a faint fill on a light page');
  assert.equal(profileTileInk({ color: '#101010', opacity: 1 }, '#f2efe9'), '#ecebe6', 'a solid dark tile on a light page');
  assert.equal(profileTileInk({ color: '#ffffff', opacity: 0 }, '#101014'), '#ecebe6', 'empty space shows the page');
});
