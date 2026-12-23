import test from 'node:test';
import assert from 'node:assert/strict';
import { profilePageScale } from './profilePageScale.js';

const page = { canvas: { area: { width: 1600, height: 1000 } } };

test('the Profile page fits whole under the header and never grows', () => {
  assert.equal(profilePageScale(page, { innerWidth: 864, innerHeight: 2000 }), .5);
  assert.equal(profilePageScale(page, { innerWidth: 3000, innerHeight: 604 }), .5);
  assert.equal(profilePageScale(page, { innerWidth: 3000, innerHeight: 2000 }), 1);
});

test('a window too narrow for the page as a whole leaves it at its own size', () => {
  assert.equal(profilePageScale(page, { innerWidth: 390, innerHeight: 800 }), 1);
});
