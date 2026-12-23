import assert from 'node:assert/strict';
import test from 'node:test';
import { visitorPageUrl } from './publicationOrigin.js';

const ADDRESS = '0x1111111111111111111111111111111111111111';

test('a page link leads to the site it is opened on', () => {
  assert.equal(visitorPageUrl('https://inscape.id', ADDRESS), `https://inscape.id/?view=${ADDRESS}`);
  assert.equal(visitorPageUrl('https://preview.example', ADDRESS), `https://preview.example/?view=${ADDRESS}`);
});

test('a page published from a local copy is linked on the public site', () => {
  assert.equal(visitorPageUrl('http://localhost:5173', ADDRESS), `https://www.inscape.id/?view=${ADDRESS}`);
});
